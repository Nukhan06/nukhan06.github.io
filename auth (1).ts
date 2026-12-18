import { Hono } from "hono";
import type { Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { users } from "@db/schema";
import { Session } from "@contracts/constants";
import { env } from "../lib/env";
import { getSessionCookieOptions } from "../lib/cookies";
import { getDb } from "../queries/connection";
import { findUserByEmail, findUserByUnionId } from "../queries/users";
import { signSessionToken } from "../kimi/session";
import { authenticateRequest } from "../kimi/auth";
import { hashPassword, verifyPassword } from "../local-auth";

const emailSchema = z.string().trim().toLowerCase().email().max(320);
const passwordSchema = z.string().min(8).max(128);
const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: emailSchema,
  password: passwordSchema,
  platformRole: z.enum(["student", "teacher"]).default("student"),
  age: z.number().int().min(5).max(100).optional(),
  grade: z.string().trim().max(60).default(""),
  school: z.string().trim().max(255).default(""),
});
const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(128) });
const changePasswordSchema = z.object({ currentPassword: z.string().min(1).max(128), newPassword: passwordSchema });
const googleStateCookie = "pyser_google_state";
const authBodyLimit = bodyLimit({ maxSize: 16 * 1024, onError: (c) => c.body(null, 413) });

async function createSession(c: Context, unionId: string) {
  const token = await signSessionToken({ unionId, clientId: env.appId });
  setCookie(c, Session.cookieName, token, {
    ...getSessionCookieOptions(c.req.raw.headers),
    maxAge: Session.maxAgeMs / 1000,
  });
}

function requestOrigin(c: Context) {
  const url = new URL(c.req.url);
  const protocol = c.req.header("x-forwarded-proto")?.split(",")[0].trim() ?? url.protocol.replace(":", "");
  const host = c.req.header("x-forwarded-host") ?? c.req.header("host") ?? url.host;
  return `${protocol}://${host}`;
}

function googleRedirectUri(c: Context) {
  return `${requestOrigin(c)}/api/auth/google/callback`;
}

export const accountAuthRoutes = new Hono();

accountAuthRoutes.get("/config", (c) => c.json({
  googleEnabled: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
}));

accountAuthRoutes.post("/register", authBodyLimit, async (c) => {
  const parsed = registerSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ ok: false, message: "Аты, email және кемінде 8 таңбадан тұратын құпиясөзді дұрыс енгізіңіз" }, 400);
  const input = parsed.data;
  if (await findUserByEmail(input.email)) return c.json({ ok: false, message: "Бұл email бұрын тіркелген. Кіру бетін қолданыңыз." }, 409);

  const unionId = `email:${input.email}`;
  await getDb().insert(users).values({
    unionId,
    name: input.name,
    email: input.email,
    passwordHash: await hashPassword(input.password),
    platformRole: input.platformRole,
    age: input.age,
    grade: input.grade,
    school: input.school,
    character: "basic",
    lastSignInAt: new Date(),
  });
  await createSession(c, unionId);
  return c.json({ ok: true });
});

accountAuthRoutes.post("/login", authBodyLimit, async (c) => {
  const parsed = loginSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ ok: false, message: "Email мен құпиясөзді енгізіңіз" }, 400);
  const user = await findUserByEmail(parsed.data.email);
  if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
    return c.json({ ok: false, message: "Email немесе құпиясөз қате" }, 401);
  }
  await getDb().update(users).set({ lastSignInAt: new Date() }).where(eq(users.id, user.id));
  await createSession(c, user.unionId);
  return c.json({ ok: true });
});

accountAuthRoutes.post("/change-password", authBodyLimit, async (c) => {
  try {
    const user = await authenticateRequest(c.req.raw.headers);
    const parsed = changePasswordSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ ok: false, message: "Жаңа құпиясөз кемінде 8 таңбадан тұруы керек" }, 400);
    if (!(await verifyPassword(parsed.data.currentPassword, user.passwordHash))) {
      return c.json({ ok: false, message: "Ағымдағы құпиясөз қате" }, 401);
    }
    await getDb().update(users).set({ passwordHash: await hashPassword(parsed.data.newPassword) }).where(eq(users.id, user.id));
    return c.json({ ok: true });
  } catch {
    return c.json({ ok: false, message: "Құпиясөзді ауыстыру үшін аккаунтқа кіріңіз" }, 401);
  }
});

accountAuthRoutes.get("/google", (c) => c.redirect("/auth/google/login", 302));

accountAuthRoutes.get("/google/callback", async (c) => {
  const state = c.req.query("state");
  const code = c.req.query("code");
  const savedState = getCookie(c, googleStateCookie);
  deleteCookie(c, googleStateCookie, { path: "/" });
  if (!state || !savedState || state !== savedState || !code) return c.redirect("/login?google=failed", 302);

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return c.redirect("/login?google=missing", 302);

  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: googleRedirectUri(c),
        grant_type: "authorization_code",
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!tokenResponse.ok) throw new Error("Google token exchange failed");
    const tokens = await tokenResponse.json() as { access_token?: string };
    if (!tokens.access_token) throw new Error("Google access token missing");

    const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
      signal: AbortSignal.timeout(15_000),
    });
    if (!profileResponse.ok) throw new Error("Google profile request failed");
    const profile = await profileResponse.json() as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };
    if (!profile.sub || !profile.email || !profile.email_verified) throw new Error("Verified Google email required");

    const email = profile.email.toLowerCase();
    const googleUnionId = `google:${profile.sub}`;
    const existing = await findUserByUnionId(googleUnionId) ?? await findUserByEmail(email);
    let unionId = googleUnionId;
    if (existing) {
      unionId = existing.unionId;
      await getDb().update(users).set({
        name: profile.name || existing.name,
        avatar: profile.picture || existing.avatar,
        lastSignInAt: new Date(),
      }).where(eq(users.id, existing.id));
    } else {
      await getDb().insert(users).values({
        unionId,
        name: profile.name || email.split("@")[0],
        email,
        avatar: profile.picture,
        character: "basic",
        lastSignInAt: new Date(),
      });
    }
    await createSession(c, unionId);
    return c.redirect("/app", 302);
  } catch {
    return c.redirect("/login?google=failed", 302);
  }
});
