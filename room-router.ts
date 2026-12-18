import { z } from "zod";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { generateObject } from "ai";
import { TRPCError } from "@trpc/server";
import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { roomMembers, rooms, roomSubmissions, roomTasks, users } from "@db/schema";
import {
  createRoomInputSchema,
  createRoomTaskInputSchema,
  joinRoomInputSchema,
  submitRoomTaskInputSchema,
  type RoomStudentStat,
  type RoomSummary,
} from "@contracts/rooms";
import { checkCode } from "@contracts/checker";
import { kimiGw } from "./ai/provider";
import { classifyAiError } from "./ai/ai-client";
import { generateExternalObject } from "./ai/external-feedback";

const roomGradeSchema = z.object({
  passed: z.boolean(),
  confidence: z.enum(["low", "medium", "high"]),
  issues: z.array(z.object({
    line: z.number().int().positive().optional(),
    type: z.enum(["syntax", "logic", "quality", "sensor", "loop"]),
    title: z.string(),
    explanation: z.string(),
    suggestion: z.string(),
  })).max(5),
  feedback: z.string(),
});

type RoomGrade = z.infer<typeof roomGradeSchema>;

function assertTeacher(ctxUser: { role: string; platformRole: string }) {
  if (ctxUser.role !== "admin" && ctxUser.platformRole !== "teacher") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Бұл әрекет тек оқытушыға арналған" });
  }
}

function assertStudent(ctxUser: { role: string; platformRole: string }) {
  if (ctxUser.role === "admin" || ctxUser.platformRole !== "student") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Тапсырма орындау тек оқушыға арналған" });
  }
}

function assertStaffReader(ctxUser: { role: string; platformRole: string }) {
  if (ctxUser.role !== "admin" && ctxUser.platformRole === "student") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Бұл мәліметтерді көруге рұқсат жоқ" });
  }
}

function generateRoomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 6 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
}

async function buildRoomSummaries(roomRows: typeof rooms.$inferSelect[]): Promise<RoomSummary[]> {
  if (!roomRows.length) return [];
  const db = getDb();
  const roomIds = roomRows.map((room) => room.id);
  const teacherRows = await db.select({ id: users.id, name: users.name }).from(users)
    .where(inArray(users.id, [...new Set(roomRows.map((room) => room.teacherId))]));
  const teacherNames = new Map(teacherRows.map((teacher) => [teacher.id, teacher.name]));
  const memberCounts = await db.select({ roomId: roomMembers.roomId, count: sql<number>`count(*)` })
    .from(roomMembers).where(inArray(roomMembers.roomId, roomIds)).groupBy(roomMembers.roomId);
  const taskCounts = await db.select({ roomId: roomTasks.roomId, count: sql<number>`count(*)` })
    .from(roomTasks).where(inArray(roomTasks.roomId, roomIds)).groupBy(roomTasks.roomId);
  const passedCounts = await db.select({
    roomId: roomTasks.roomId,
    count: sql<number>`count(distinct ${roomSubmissions.userId}, ${roomSubmissions.roomTaskId})`,
  }).from(roomSubmissions).innerJoin(roomTasks, eq(roomSubmissions.roomTaskId, roomTasks.id))
    .where(and(inArray(roomTasks.roomId, roomIds), eq(roomSubmissions.passed, true)))
    .groupBy(roomTasks.roomId);
  const countMap = (rows: Array<{ roomId: number; count: number }>) => new Map(rows.map((row) => [row.roomId, Number(row.count)]));
  const memberMap = countMap(memberCounts);
  const taskMap = countMap(taskCounts);
  const passedMap = countMap(passedCounts);
  return roomRows.map((room) => ({
    id: room.id,
    code: room.code,
    name: room.name,
    description: room.description,
    archived: room.archived,
    teacherId: room.teacherId,
    teacherName: teacherNames.get(room.teacherId) ?? null,
    memberCount: memberMap.get(room.id) ?? 0,
    taskCount: taskMap.get(room.id) ?? 0,
    passedCount: passedMap.get(room.id) ?? 0,
    createdAt: room.createdAt,
  }));
}

async function gradeRoomSubmission(task: typeof roomTasks.$inferSelect, code: string): Promise<RoomGrade> {
  const syntheticTask = {
    id: 0,
    level: 1 as unknown as import("@contracts/tasks").Level,
    title: task.title,
    summary: task.description,
    concept: "bolumge_zhuktekgen_tapsyrma",
    functionName: "solve",
    required: [] as string[],
    points: task.points,
    starterCode: task.starterCode ?? "",
  };
  const deterministic = checkCode(syntheticTask, code);
  const prompt = `Сен робототехника сабағының қазақша код тексерушісісің. Мұғалім жүктеген тапсырманың орындалған-орындалмағанын шеш. Барлық title, explanation, suggestion және feedback мәтінін тек сапалы қазақ тілінде, кириллица әріптерімен жаз; транслитерация мен орысша сөздерді қолданба. Python синтаксисін, логиканы және тапсырма шартын салыстыр. Дайын шешімді қайтарма. Тапсырма атауы: ${task.title}. Тапсырма сипаттамасы: ${task.description}. Алдын ала анықталған ережелер нәтижесі: ${JSON.stringify({ passed: deterministic.passed, issues: deterministic.issues })}. Оқушы коды:\n${code}\nЕгер код тапсырма шартын орындаса passed=true деп белгіле, ал жоқ болса нақты қателерді көрсет.`;

  try {
    const external = await generateExternalObject(roomGradeSchema, prompt);
    if (external) {
      return { ...external, issues: external.issues.length ? external.issues : deterministic.issues };
    }
  } catch {
    // Сырткі провайдерлер сәтсіз болса, платформаның резервтік ЖИ-сына өтеміз.
  }

  try {
    const { listModels } = await import("./ai/ai-client");
    const { defaultModelId } = await listModels();
    const { object } = await generateObject({
      model: kimiGw(defaultModelId),
      schema: roomGradeSchema,
      prompt,
    });
    return { ...object, issues: object.issues.length ? object.issues : deterministic.issues };
  } catch (error) {
    const classified = classifyAiError(error);
    return {
      passed: deterministic.passed,
      confidence: "low",
      issues: deterministic.issues,
      feedback: `ЖИ тексеру уақытша қолжетімсіз (${classified.message}). Автоматты ережелер нәтижесі қолданылды: код ${deterministic.passed ? "шартты орындайды" : "әлі толық орындалмаған"}.`,
    };
  }
}

export const roomRouter = createRouter({
  myRooms: authedQuery.query(async ({ ctx }) => {
    assertTeacher(ctx.user);
    const db = getDb();
    const roomRows = await db.select().from(rooms)
      .where(ctx.user.role === "admin" ? undefined : eq(rooms.teacherId, ctx.user.id))
      .orderBy(desc(rooms.createdAt));
    return buildRoomSummaries(roomRows);
  }),

  allRooms: authedQuery.query(async ({ ctx }) => {
    assertStaffReader(ctx.user);
    const db = getDb();
    const roomRows = await db.select().from(rooms).orderBy(desc(rooms.createdAt));
    return buildRoomSummaries(roomRows);
  }),

  createRoom: authedQuery
    .input(createRoomInputSchema)
    .mutation(async ({ ctx, input }) => {
      assertTeacher(ctx.user);
      if (ctx.user.role !== "admin" && ctx.user.platformRole !== "teacher") {
        throw new TRPCError({ code: "FORBIDDEN", message: "Бөлме ашу тек оқытушыға арналған" });
      }
      const db = getDb();
      let code = generateRoomCode();
      for (let attempt = 0; attempt < 8; attempt++) {
        const existing = await db.select({ id: rooms.id }).from(rooms).where(eq(rooms.code, code)).limit(1);
        if (!existing.length) break;
        code = generateRoomCode();
      }
      const [created] = await db.insert(rooms).values({
        code,
        name: input.name,
        description: input.description || null,
        teacherId: ctx.user.id,
      }).$returningId();
      return { id: created.id, code };
    }),

  setRoomArchived: authedQuery
    .input(z.object({ roomId: z.number().int().positive(), archived: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      assertTeacher(ctx.user);
      const db = getDb();
      const [room] = await db.select().from(rooms).where(eq(rooms.id, input.roomId)).limit(1);
      if (!room) throw new TRPCError({ code: "NOT_FOUND", message: "Бөлме табылмады" });
      if (ctx.user.role !== "admin" && room.teacherId !== ctx.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Бұл бөлмеге рұқсат жоқ" });
      }
      await db.update(rooms).set({ archived: input.archived }).where(eq(rooms.id, input.roomId));
      return { ok: true };
    }),

  joinRoom: authedQuery
    .input(joinRoomInputSchema)
    .mutation(async ({ ctx, input }) => {
      assertStudent(ctx.user);
      const db = getDb();
      const [room] = await db.select().from(rooms).where(eq(rooms.code, input.code.toUpperCase())).limit(1);
      if (!room) throw new TRPCError({ code: "NOT_FOUND", message: "Мұндай коды бар бөлме табылмады" });
      if (room.archived) throw new TRPCError({ code: "FORBIDDEN", message: "Бұл бөлме жабылған" });
      const existing = await db.select({ id: roomMembers.id }).from(roomMembers)
        .where(and(eq(roomMembers.roomId, room.id), eq(roomMembers.userId, ctx.user.id))).limit(1);
      if (!existing.length) {
        await db.insert(roomMembers).values({ roomId: room.id, userId: ctx.user.id });
      }
      return { ok: true, roomId: room.id, name: room.name };
    }),

  myJoinedRooms: authedQuery.query(async ({ ctx }) => {
    assertStudent(ctx.user);
    const db = getDb();
    const memberships = await db.select({ room: rooms }).from(roomMembers)
      .innerJoin(rooms, eq(roomMembers.roomId, rooms.id))
      .where(eq(roomMembers.userId, ctx.user.id))
      .orderBy(desc(roomMembers.createdAt));
    return memberships.map((membership) => membership.room);
  }),

  roomDetail: authedQuery
    .input(z.object({ roomId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const db = getDb();
      const [room] = await db.select().from(rooms).where(eq(rooms.id, input.roomId)).limit(1);
      if (!room) throw new TRPCError({ code: "NOT_FOUND", message: "Бөлме табылмады" });
      const isOwner = room.teacherId === ctx.user.id || ctx.user.role === "admin";
      const isMember = (await db.select({ id: roomMembers.id }).from(roomMembers)
        .where(and(eq(roomMembers.roomId, room.id), eq(roomMembers.userId, ctx.user.id))).limit(1)).length > 0;
      const canView = isOwner || isMember || ctx.user.platformRole !== "student" || ctx.user.role === "admin";
      if (!canView) throw new TRPCError({ code: "FORBIDDEN", message: "Бұл бөлмеге рұқсат жоқ" });
      const [teacher] = await db.select({ id: users.id, name: users.name }).from(users).where(eq(users.id, room.teacherId)).limit(1);
      const tasks = await db.select().from(roomTasks).where(eq(roomTasks.roomId, room.id)).orderBy(desc(roomTasks.createdAt));
      let mySubmissions: (typeof roomSubmissions.$inferSelect)[] = [];
      if (ctx.user.platformRole === "student") {
        const taskIds = tasks.map((task) => task.id);
        mySubmissions = taskIds.length
          ? await db.select().from(roomSubmissions)
              .where(and(eq(roomSubmissions.userId, ctx.user.id), inArray(roomSubmissions.roomTaskId, taskIds)))
              .orderBy(desc(roomSubmissions.createdAt))
          : [];
      }
      return {
        room: { ...room, teacherName: teacher?.name ?? null },
        tasks,
        mySubmissions,
        isOwner,
      };
    }),

  createTask: authedQuery
    .input(createRoomTaskInputSchema)
    .mutation(async ({ ctx, input }) => {
      assertTeacher(ctx.user);
      const db = getDb();
      const [room] = await db.select().from(rooms).where(eq(rooms.id, input.roomId)).limit(1);
      if (!room) throw new TRPCError({ code: "NOT_FOUND", message: "Бөлме табылмады" });
      if (ctx.user.role !== "admin" && room.teacherId !== ctx.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Бұл бөлмеге тапсырма жүктеуге рұқсат жоқ" });
      }
      const [created] = await db.insert(roomTasks).values({
        roomId: input.roomId,
        title: input.title,
        description: input.description,
        starterCode: input.starterCode || null,
        points: input.points,
      }).$returningId();
      return { id: created.id };
    }),

  deleteTask: authedQuery
    .input(z.object({ roomTaskId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      assertTeacher(ctx.user);
      const db = getDb();
      const [task] = await db.select().from(roomTasks).where(eq(roomTasks.id, input.roomTaskId)).limit(1);
      if (!task) throw new TRPCError({ code: "NOT_FOUND", message: "Тапсырма табылмады" });
      const [room] = await db.select().from(rooms).where(eq(rooms.id, task.roomId)).limit(1);
      if (!room || (ctx.user.role !== "admin" && room.teacherId !== ctx.user.id)) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Бұл тапсырманы өшіруге рұқсат жоқ" });
      }
      await db.delete(roomSubmissions).where(eq(roomSubmissions.roomTaskId, task.id));
      await db.delete(roomTasks).where(eq(roomTasks.id, task.id));
      return { ok: true };
    }),

  submitRoomTask: authedQuery
    .input(submitRoomTaskInputSchema)
    .mutation(async ({ ctx, input }) => {
      assertStudent(ctx.user);
      const db = getDb();
      const [task] = await db.select().from(roomTasks).where(eq(roomTasks.id, input.roomTaskId)).limit(1);
      if (!task) throw new TRPCError({ code: "NOT_FOUND", message: "Тапсырма табылмады" });
      const membership = await db.select({ id: roomMembers.id }).from(roomMembers)
        .where(and(eq(roomMembers.roomId, task.roomId), eq(roomMembers.userId, ctx.user.id))).limit(1);
      if (!membership.length) throw new TRPCError({ code: "FORBIDDEN", message: "Алдымен бөлмеге қосылу керек" });

      const grade = await gradeRoomSubmission(task, input.code);
      const pointsAwarded = await db.transaction(async (tx) => {
        await tx.select({ id: users.id }).from(users).where(eq(users.id, ctx.user.id)).for("update");
        const previous = await tx.select({ id: roomSubmissions.id }).from(roomSubmissions)
          .where(and(eq(roomSubmissions.roomTaskId, task.id), eq(roomSubmissions.userId, ctx.user.id), eq(roomSubmissions.passed, true)))
          .limit(1);
        const awarded = grade.passed && previous.length === 0 ? task.points : 0;
        await tx.insert(roomSubmissions).values({
          roomTaskId: task.id,
          userId: ctx.user.id,
          code: input.code,
          passed: grade.passed,
          feedback: grade.feedback,
          issueCount: grade.issues.length,
          pointsAwarded: awarded,
        });
        if (awarded > 0) {
          await tx.update(users).set({ points: sql`${users.points} + ${awarded}` }).where(eq(users.id, ctx.user.id));
        }
        return awarded;
      });
      return { grade, pointsAwarded };
    }),

  roomStudents: authedQuery
    .input(z.object({ roomId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const db = getDb();
      const [room] = await db.select().from(rooms).where(eq(rooms.id, input.roomId)).limit(1);
      if (!room) throw new TRPCError({ code: "NOT_FOUND", message: "Бөлме табылмады" });
      const isOwner = room.teacherId === ctx.user.id || ctx.user.role === "admin";
      if (!isOwner && ctx.user.platformRole === "student") {
        throw new TRPCError({ code: "FORBIDDEN", message: "Оқушы статистикасын тек бөлме иесі көре алады" });
      }
      const members = await db.select({
        userId: roomMembers.userId,
        joinedAt: roomMembers.createdAt,
        name: users.name,
        age: users.age,
        grade: users.grade,
        school: users.school,
      }).from(roomMembers).innerJoin(users, eq(roomMembers.userId, users.id))
        .where(eq(roomMembers.roomId, input.roomId)).orderBy(roomMembers.createdAt);
      if (!members.length) return [] as RoomStudentStat[];
      const tasks = await db.select({ id: roomTasks.id }).from(roomTasks).where(eq(roomTasks.roomId, input.roomId));
      const taskIds = tasks.map((task) => task.id);
      const submissionsRows = taskIds.length
        ? await db.select().from(roomSubmissions).where(inArray(roomSubmissions.roomTaskId, taskIds)).orderBy(desc(roomSubmissions.createdAt))
        : [];
      const stats: RoomStudentStat[] = members.map((member) => {
        const own = submissionsRows.filter((submission) => submission.userId === member.userId);
        return {
          userId: member.userId,
          name: member.name,
          age: member.age,
          grade: member.grade,
          school: member.school,
          joinedAt: member.joinedAt,
          totalTasks: tasks.length,
          passedTasks: new Set(own.filter((submission) => submission.passed).map((submission) => submission.roomTaskId)).size,
          lastSubmissionAt: own[0]?.createdAt ?? null,
        };
      });
      return stats;
    }),

  roomTaskSubmissions: authedQuery
    .input(z.object({ roomTaskId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const db = getDb();
      const [task] = await db.select().from(roomTasks).where(eq(roomTasks.id, input.roomTaskId)).limit(1);
      if (!task) throw new TRPCError({ code: "NOT_FOUND", message: "Тапсырма табылмады" });
      const [room] = await db.select().from(rooms).where(eq(rooms.id, task.roomId)).limit(1);
      const isOwner = room && (room.teacherId === ctx.user.id || ctx.user.role === "admin");
      if (!isOwner && ctx.user.platformRole === "student") {
        // Оқушы тек өз нәтижелерін көреді.
        const rows = await db.select().from(roomSubmissions)
          .where(and(eq(roomSubmissions.roomTaskId, task.id), eq(roomSubmissions.userId, ctx.user.id)))
          .orderBy(desc(roomSubmissions.createdAt));
        return rows;
      }
      if (!isOwner) throw new TRPCError({ code: "FORBIDDEN", message: "Бұл нәтижелерді көруге рұқсат жоқ" });
      return db.select().from(roomSubmissions).where(eq(roomSubmissions.roomTaskId, task.id)).orderBy(desc(roomSubmissions.createdAt));
    }),

  overviewStats: authedQuery.query(async ({ ctx }) => {
    assertStaffReader(ctx.user);
    const db = getDb();
    const [studentCount] = await db.select({ count: sql<number>`count(*)` }).from(users)
      .where(and(eq(users.platformRole, "student"), eq(users.role, "user")));
    const [teacherCount] = await db.select({ count: sql<number>`count(*)` }).from(users)
      .where(eq(users.platformRole, "teacher"));
    const [roomCount] = await db.select({ count: sql<number>`count(*)` }).from(rooms);
    const [roomTaskCount] = await db.select({ count: sql<number>`count(*)` }).from(roomTasks);
    const [passedRoomCount] = await db.select({ count: sql<number>`count(distinct ${roomSubmissions.userId}, ${roomSubmissions.roomTaskId})` })
      .from(roomSubmissions).where(eq(roomSubmissions.passed, true));
    const [submissionCount] = await db.select({ count: sql<number>`count(*)` }).from(roomSubmissions);
    const recentRooms = await db.select().from(rooms).orderBy(desc(rooms.createdAt)).limit(10);
    return {
      studentCount: Number(studentCount?.count ?? 0),
      teacherCount: Number(teacherCount?.count ?? 0),
      roomCount: Number(roomCount?.count ?? 0),
      roomTaskCount: Number(roomTaskCount?.count ?? 0),
      passedRoomCount: Number(passedRoomCount?.count ?? 0),
      submissionCount: Number(submissionCount?.count ?? 0),
      recentRooms: (await buildRoomSummaries(recentRooms)),
    };
  }),
});
