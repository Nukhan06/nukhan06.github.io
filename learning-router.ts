import { z } from "zod";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { generateObject } from "ai";
import { TRPCError } from "@trpc/server";
import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { purchases, submissions, supportMessages, users } from "@db/schema";
import { getTask, isLevelUnlocked, TASKS } from "@contracts/tasks";
import { checkCode } from "@contracts/checker";
import { SHOP_ITEMS, type LearningState } from "@contracts/shop";
import { kimiGw } from "./ai/provider";
import { classifyAiError } from "./ai/ai-client";
import { externalFeedbackSchema, generateExternalFeedback } from "./ai/external-feedback";

function assertLearner(ctxUser: { role: string; platformRole: string }) {
  if (ctxUser.role !== "user" || ctxUser.platformRole !== "student") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Тапсырма орындау мен дүкен тек оқушы аккаунтында қолжетімді" });
  }
}

async function withAiFeedback(taskId: number, code: string, base: ReturnType<typeof checkCode>) {
  if (base.passed) return base;
  const task = getTask(taskId);
  const prompt = `Сен робототехника сабағының қазақша код ревьюерісің. Барлық title, explanation және suggestion мәтінін тек сапалы қазақ тілінде, кириллица әріптерімен жаз; латынша транслитерация мен орысша сөздерді қолданба. Python командалары мен айнымалы атауларын код ретінде қалдыр. Оқушыға қысқа, нақты және қолдау көрсететін кері байланыс бер. Тапсырма: ${task.title}. Шарты: ${task.summary}. Қажетті элементтер: ${task.required.join(", ")}. Алдын ала анықталған мәселелер: ${JSON.stringify(base.issues)}. Оқушы коды:\n${code}\nЕң маңызды 1-3 мәселені қайтар. Дайын толық шешімді жазба; қай жол, не себепті қате және қалай түзету керегін түсіндір.`;

  try {
    const external = await generateExternalFeedback(prompt);
    if (external) {
      return {
        ...base,
        issues: external.issues.length ? external.issues : base.issues,
        aiNote: "Pyser ЖИ талдауы ережелер нәтижесімен біріктірілді",
      };
    }
  } catch {
    // Сыртқы провайдерлер сәтсіз болса, платформаның резервтік ЖИ-сына өтеміз.
  }

  try {
    const { defaultModelId } = await listModelsSafe();
    const { object } = await generateObject({
      model: kimiGw(defaultModelId),
      schema: externalFeedbackSchema,
      prompt,
    });
    return {
      ...base,
      issues: object.issues.length ? object.issues : base.issues,
      aiNote: "Pyser ЖИ талдауы резервтік байланыс арқылы орындалды",
    };
  } catch (error) {
    const classified = classifyAiError(error);
    return {
      ...base,
      aiNote: `ЖИ талдау уақытша қолжетімсіз. Автоматты ережелер нәтижесі сақталды. ${classified.message}`,
    };
  }
}

async function listModelsSafe() {
  const { listModels } = await import("./ai/ai-client");
  return listModels();
}

async function readState(userId: number): Promise<LearningState> {
  const db = getDb();
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  const userSubmissions = await db.select().from(submissions).where(eq(submissions.userId, userId)).orderBy(desc(submissions.createdAt));
  const userPurchases = await db.select().from(purchases).where(eq(purchases.userId, userId));
  const completed = [...new Set(userSubmissions.filter((item) => item.passed).map((item) => item.taskId))];
  const attempts: Record<number, number> = {};
  userSubmissions.forEach((item) => { attempts[item.taskId] = (attempts[item.taskId] ?? 0) + 1; });
  const days = ["Жс", "Дс", "Сс", "Ср", "Бс", "Жм", "Жк"];
  const history = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    const daily = userSubmissions.filter((item) => new Date(item.createdAt).toDateString() === date.toDateString());
    return {
      label: days[date.getDay() === 0 ? 6 : date.getDay() - 1],
      points: daily.reduce((sum, item) => sum + item.pointsAwarded, 0),
      completed: new Set(daily.filter((item) => item.passed).map((item) => item.taskId)).size,
    };
  });
  return {
    completed,
    attempts,
    points: user?.points ?? 0,
    purchased: userPurchases.map((item) => item.itemId),
    character: user?.character ?? "basic",
    history,
  };
}

export const learningRouter = createRouter({
  state: authedQuery.query(({ ctx }) => readState(ctx.user.id)),

  submit: authedQuery
    .input(z.object({ taskId: z.number().int().min(1).max(100), code: z.string().min(1).max(20000) }))
    .mutation(async ({ ctx, input }) => {
      assertLearner(ctx.user);
      const task = getTask(input.taskId);
      const currentState = await readState(ctx.user.id);
      if (!isLevelUnlocked(task.level, currentState.completed)) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Бұл деңгейді ашу үшін алдыңғы деңгейден кемінде 10 тапсырма орындаңыз" });
      }
      const base = checkCode(task, input.code);
      const result = await withAiFeedback(input.taskId, input.code, base);
      const db = getDb();
      const pointsAwarded = await db.transaction(async (tx) => {
        await tx.select({ id: users.id }).from(users).where(eq(users.id, ctx.user.id)).for("update");
        const previous = await tx.select({ id: submissions.id }).from(submissions)
          .where(and(eq(submissions.userId, ctx.user.id), eq(submissions.taskId, task.id), eq(submissions.passed, true))).limit(1);
        const awarded = result.passed && previous.length === 0 ? task.points : 0;
        await tx.insert(submissions).values({
          userId: ctx.user.id,
          taskId: task.id,
          code: input.code,
          passed: result.passed,
          pointsAwarded: awarded,
          issueCount: result.issues.length,
        });
        if (awarded > 0) {
          await tx.update(users).set({ points: sql`${users.points} + ${awarded}` }).where(eq(users.id, ctx.user.id));
        }
        return awarded;
      });
      return { result, pointsAwarded, state: await readState(ctx.user.id) };
    }),

  completeProfile: authedQuery
    .input(z.object({
      platformRole: z.enum(["student", "teacher"]),
      name: z.string().trim().min(2).max(100),
      age: z.number().int().min(5).max(100),
      grade: z.string().trim().min(1).max(60),
      school: z.string().trim().min(2).max(255),
    }))
    .mutation(async ({ ctx, input }) => {
      // Тек алғашқы рет: жас көрсетілмеген жаңа аккаунт ғана рөл таңдай алады.
      // Админ/Руководитель рөлі осында берілмейді — ол тек базада қолмен қойылады.
      if (ctx.user.role !== "user" || ctx.user.platformRole === "manager") {
        throw new TRPCError({ code: "FORBIDDEN", message: "Бұл аккаунтта рөл таңдау қолжетімсіз" });
      }
      if (ctx.user.age !== null) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Профиль бір рет толтырылған, рөлді ауыстыруға болмайды" });
      }
      await getDb().update(users).set({
        platformRole: input.platformRole,
        name: input.name,
        age: input.age,
        grade: input.grade,
        school: input.school,
      }).where(eq(users.id, ctx.user.id));
      return { ok: true };
    }),

  updateProfile: authedQuery
    .input(z.object({
      name: z.string().trim().min(2).max(100),
      age: z.number().int().min(5).max(100),
      grade: z.string().trim().min(1).max(60),
      school: z.string().trim().min(2).max(255),
    }))
    .mutation(async ({ ctx, input }) => {
      await getDb().update(users).set(input).where(eq(users.id, ctx.user.id));
      return { ok: true };
    }),

  buy: authedQuery
    .input(z.object({ itemId: z.string().min(1).max(60) }))
    .mutation(async ({ ctx, input }) => {
      assertLearner(ctx.user);
      const item = SHOP_ITEMS.find((candidate) => candidate.id === input.itemId);
      if (!item) return { ok: false, message: "Бұл зат табылмады", state: await readState(ctx.user.id) };
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        await tx.select({ id: users.id }).from(users).where(eq(users.id, ctx.user.id)).for("update");
        const [user] = await tx.select().from(users).where(eq(users.id, ctx.user.id)).limit(1);
        const existing = await tx.select().from(purchases).where(and(eq(purchases.userId, ctx.user.id), eq(purchases.itemId, item.id))).limit(1);
        if (existing.length) return { ok: true, message: "Бұл зат сізде бар" };
        if (!user || user.points < item.price) return { ok: false, message: "Ұпай әлі жеткіліксіз" };
        await tx.insert(purchases).values({ userId: ctx.user.id, itemId: item.id });
        await tx.update(users).set({ points: sql`${users.points} - ${item.price}` }).where(eq(users.id, ctx.user.id));
        return { ok: true, message: `${item.name} сатып алынды` };
      });
      return { ...outcome, state: await readState(ctx.user.id) };
    }),

  equip: authedQuery
    .input(z.object({ itemId: z.string().min(1).max(60) }))
    .mutation(async ({ ctx, input }) => {
      assertLearner(ctx.user);
      const item = SHOP_ITEMS.find((candidate) => candidate.id === input.itemId);
      if (!item) return { ok: false, state: await readState(ctx.user.id) };
      const owned = item.price === 0 || await getDb().select().from(purchases)
        .where(and(eq(purchases.userId, ctx.user.id), eq(purchases.itemId, item.id))).limit(1);
      if (!owned || (Array.isArray(owned) && owned.length === 0)) return { ok: false, state: await readState(ctx.user.id) };
      await getDb().update(users).set({ character: item.id }).where(eq(users.id, ctx.user.id));
      return { ok: true, state: await readState(ctx.user.id) };
    }),

  students: authedQuery.query(async ({ ctx }) => {
    if (ctx.user.role !== "admin" && ctx.user.platformRole !== "manager") {
      throw new TRPCError({ code: "FORBIDDEN", message: "Жалпы оқушылар тізімін тек Админ немесе Руководитель көре алады" });
    }
    const db = getDb();
    const studentRows = await db.select({
      id: users.id,
      name: users.name,
      email: users.email,
      age: users.age,
      grade: users.grade,
      school: users.school,
      points: users.points,
    }).from(users).where(and(eq(users.platformRole, "student"), eq(users.role, "user"))).orderBy(users.name);
    if (!studentRows.length) return [];

    const results = await db.select({
      userId: submissions.userId,
      taskId: submissions.taskId,
      passed: submissions.passed,
    }).from(submissions).where(inArray(submissions.userId, studentRows.map((student) => student.id)));

    return studentRows.map((student) => {
      const own = results.filter((result) => result.userId === student.id);
      const done = new Set(own.filter((result) => result.passed).map((result) => result.taskId)).size;
      const passedAttempts = own.filter((result) => result.passed).length;
      return {
        ...student,
        done,
        attempts: own.length,
        accuracy: own.length ? Math.round(passedAttempts / own.length * 100) : 0,
      };
    });
  }),

  support: authedQuery.query(async ({ ctx }) => {
    const rows = await getDb().select().from(supportMessages).where(eq(supportMessages.userId, ctx.user.id)).orderBy(desc(supportMessages.createdAt)).limit(50);
    return rows.reverse();
  }),

  sendSupport: authedQuery
    .input(z.object({ body: z.string().trim().min(2).max(2000), localHour: z.number().min(0).max(23) }))
    .mutation(async ({ ctx, input }) => {
      if (ctx.user.platformRole === "manager" && ctx.user.role !== "admin") {
        return { ok: false, message: "Руководитель режимінде деректерді өзгерту шектелген" };
      }
      if (input.localHour < 10 || input.localHour >= 21) return { ok: false, message: "Қолдау чаты 10:00–21:00 аралығында жұмыс істейді" };
      await getDb().insert(supportMessages).values({ userId: ctx.user.id, body: input.body });
      return { ok: true, message: "Хабарлама жіберілді" };
    }),

  catalogStats: authedQuery.query(() => ({
    total: TASKS.length,
    levels: [1, 2, 3, 4].map((index) => ({ level: index, count: TASKS.filter((task) => Math.ceil(task.id / 25) === index).length })),
  })),
});
