import { Hono } from "hono";
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { createHmac, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { users } from "@db/schema";
import { Session } from "@contracts/constants";
import { getSessionCookieOptions } from "../lib/cookies";
import { getDb } from "../queries/connection";
import { findUserByEmail, findUserByUnionId } from "../queries/users";
import { signSessionToken } from "../kimi/session";

const googleStateCookie = "pyser_google_state";

function secretKey() {
  return process.env.SECRET_KEY || "";
}

function signState(state: string) {
  return createHmac("sha256", secretKey()).update(state).digest("base64url");
}

function verifyState(state: string, signature: string) {
  const expected = signState(state);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function requestOrigin(c: Context) {
  const url = new URL(c.req.url);
  const protocol = c.req.header("x-forwarded-proto")?.split(",")[0].trim() ?? url.protocol.replace(":", "");
  const host = c.req.header("x-forwarded-host") ?? c.req.header("host") ?? url.host;
  return `${protocol}://${host}`;
}

function googleRedirectUri(c: Context) {
  // Серверде ғана оқылады. GOOGLE_REDIRECT_URI көрсетілсе ол басым; әйтпесе ағымдағы домен.
  return process.env.GOOGLE_REDIRECT_URI || `${requestOrigin(c)}/auth/google/callback`;
}

async function createSession(c: Context, unionId: string) {
  const { env } = await import("../lib/env");
  const token = await signSessionToken({ unionId, clientId: env.appId });
  setCookie(c, Session.cookieName, token, {
    ...getSessionCookieOptions(c.req.raw.headers),
    maxAge: Session.maxAgeMs / 1000,
  });
}

export const googleAuthRoutes = new Hono();

googleAuthRoutes.get("/login", (c) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return c.redirect("/login?google=missing", 302);

  const state = crypto.randomUUID();
  setCookie(c, googleStateCookie, `${state}.${signState(state)}`, {
    ...getSessionCookieOptions(c.req.raw.headers),
    maxAge: 600,
  });
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", googleRedirectUri(c));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "select_account");
  return c.redirect(url.toString(), 302);
});

googleAuthRoutes.get("/callback", async (c) => {
  const state = c.req.query("state");
  const code = c.req.query("code");
  const saved = getCookie(c, googleStateCookie);
  deleteCookie(c, googleStateCookie, { path: "/" });
  const [savedState, savedSig] = (saved ?? "").split(".");
  if (!state || !savedState || state !== savedState || !savedSig || !verifyState(state, savedSig) || !code) {
    return c.redirect("/login?google=failed", 302);
  }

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
    let needsSetup = false;
    if (existing) {
      unionId = existing.unionId;
      await getDb().update(users).set({
        name: profile.name || existing.name,
        avatar: profile.picture || existing.avatar,
        lastSignInAt: new Date(),
      }).where(eq(users.id, existing.id));
      // Профиль толық емес (жас көрсетілмеген) және рөлі қолданушы болса — дозаполнение экраны.
      needsSetup = existing.role === "user" && existing.platformRole !== "manager" && existing.age === null;
    } else {
      // Жаңа Google аккаунты: платформалық рөл әдепкі "student", бірақ SECRET_KEY-пен қол қойылған
      // сессиямен бірге дозаполнение экранына жібереміз; Админ/Руководитель рөлі берілмейді.
      await getDb().insert(users).values({
        unionId,
        name: profile.name || email.split("@")[0],
        email,
        avatar: profile.picture,
        role: "user",
        platformRole: "student",
        character: "basic",
        lastSignInAt: new Date(),
      });
      needsSetup = true;
    }
    await createSession(c, unionId);
    return c.redirect(needsSetup ? "/app?setup=1" : "/app", 302);
  } catch {
    return c.redirect("/login?google=failed", 302);
  }
});
