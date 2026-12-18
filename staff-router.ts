import { z } from "zod";
import { and, desc, eq, ne, or, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { staffMessages, users } from "@db/schema";
import { staffMessageInputSchema, type StaffContact } from "@contracts/rooms";

function assertStaff(ctxUser: { role: string; platformRole: string }) {
  if (ctxUser.role !== "admin" && ctxUser.platformRole === "student") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Қызметтік чат тек оқытушы және әкімші үшін" });
  }
}

export const staffRouter = createRouter({
  contacts: authedQuery.query(async ({ ctx }) => {
    assertStaff(ctx.user);
    const db = getDb();
    const staffRows = await db.select({
      id: users.id,
      name: users.name,
      role: users.role,
      platformRole: users.platformRole,
    }).from(users).where(ne(users.id, ctx.user.id)).orderBy(users.name);

    const lastMessages = await db.select({
      senderId: staffMessages.senderId,
      recipientId: staffMessages.recipientId,
      createdAt: staffMessages.createdAt,
    }).from(staffMessages).orderBy(desc(staffMessages.createdAt));

    const unreadRows = ctx.user.role === "admin"
      ? await db.select({ senderId: staffMessages.senderId, count: sql<number>`count(*)` })
          .from(staffMessages).where(eq(staffMessages.read, false)).groupBy(staffMessages.senderId)
      : await db.select({ senderId: staffMessages.senderId, count: sql<number>`count(*)` })
          .from(staffMessages)
          .where(and(eq(staffMessages.recipientId, ctx.user.id), eq(staffMessages.read, false)))
          .groupBy(staffMessages.senderId);
    const unreadMap = new Map(unreadRows.map((row) => [row.senderId, Number(row.count)]));

    const lastFor = (otherId: number) =>
      lastMessages.find((message) =>
        (message.senderId === ctx.user.id && message.recipientId === otherId)
        || (message.senderId === otherId && message.recipientId === ctx.user.id))?.createdAt ?? null;

    const contacts: StaffContact[] = staffRows
      .filter((row) => row.role === "admin" || row.platformRole !== "student")
      .map((row) => ({
        id: row.id,
        name: row.name,
        role: row.role === "admin" ? "admin" : row.platformRole === "manager" ? "manager" : "teacher",
        lastMessageAt: lastFor(row.id),
        unreadCount: unreadMap.get(row.id) ?? 0,
      }));
    return contacts.sort((a, b) => (b.lastMessageAt?.getTime() ?? 0) - (a.lastMessageAt?.getTime() ?? 0));
  }),

  thread: authedQuery
    .input(z.object({ otherUserId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      assertStaff(ctx.user);
      const db = getDb();
      const [other] = await db.select({ id: users.id, name: users.name }).from(users).where(eq(users.id, input.otherUserId)).limit(1);
      if (!other) throw new TRPCError({ code: "NOT_FOUND", message: "Пайдаланушы табылмады" });
      const rows = await db.select().from(staffMessages).where(or(
        and(eq(staffMessages.senderId, ctx.user.id), eq(staffMessages.recipientId, input.otherUserId)),
        and(eq(staffMessages.senderId, input.otherUserId), eq(staffMessages.recipientId, ctx.user.id)),
      )).orderBy(staffMessages.createdAt).limit(200);
      await db.update(staffMessages).set({ read: true })
        .where(and(eq(staffMessages.recipientId, ctx.user.id), eq(staffMessages.senderId, input.otherUserId)));
      return { other, messages: rows };
    }),

  send: authedQuery
    .input(staffMessageInputSchema)
    .mutation(async ({ ctx, input }) => {
      assertStaff(ctx.user);
      const db = getDb();
      const [recipient] = await db.select({ id: users.id, platformRole: users.platformRole, role: users.role })
        .from(users).where(eq(users.id, input.recipientId)).limit(1);
      if (!recipient) throw new TRPCError({ code: "NOT_FOUND", message: "Алушы табылмады" });
      if (recipient.role !== "admin" && recipient.platformRole === "student") {
        throw new TRPCError({ code: "FORBIDDEN", message: "Оқушыға қызметтік хабарлама жіберуге болмайды" });
      }
      await db.insert(staffMessages).values({ senderId: ctx.user.id, recipientId: input.recipientId, body: input.body });
      return { ok: true };
    }),
});
