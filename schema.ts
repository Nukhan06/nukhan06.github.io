import {
  mysqlTable,
  mysqlEnum,
  serial,
  varchar,
  text,
  timestamp,
  bigint,
  int,
  boolean,
  uniqueIndex,
} from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: serial("id").primaryKey(),
  unionId: varchar("unionId", { length: 255 }).notNull().unique(),
  name: varchar("name", { length: 255 }),
  email: varchar("email", { length: 320 }),
  avatar: text("avatar"),
  passwordHash: varchar("passwordHash", { length: 255 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  platformRole: mysqlEnum("platformRole", ["student", "teacher", "manager"]).default("student").notNull(),
  age: int("age"),
  grade: varchar("grade", { length: 60 }),
  school: varchar("school", { length: 255 }),
  points: int("points").default(0).notNull(),
  character: varchar("character", { length: 60 }).default("basic").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt")
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
  lastSignInAt: timestamp("lastSignInAt").defaultNow().notNull(),
}, (table) => ({
  emailUnique: uniqueIndex("users_email_unique").on(table.email),
}));

export const submissions = mysqlTable("submissions", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  taskId: int("taskId").notNull(),
  code: text("code").notNull(),
  passed: boolean("passed").notNull(),
  pointsAwarded: int("pointsAwarded").default(0).notNull(),
  issueCount: int("issueCount").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const purchases = mysqlTable("purchases", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  itemId: varchar("itemId", { length: 60 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  userItemUnique: uniqueIndex("purchases_user_item_unique").on(table.userId, table.itemId),
}));

export const supportMessages = mysqlTable("supportMessages", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  body: text("body").notNull(),
  fromSupport: boolean("fromSupport").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const rooms = mysqlTable("rooms", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 16 }).notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  teacherId: bigint("teacherId", { mode: "number", unsigned: true }).notNull(),
  archived: boolean("archived").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  codeUnique: uniqueIndex("rooms_code_unique").on(table.code),
}));

export const roomTasks = mysqlTable("roomTasks", {
  id: serial("id").primaryKey(),
  roomId: bigint("roomId", { mode: "number", unsigned: true }).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description").notNull(),
  starterCode: text("starterCode"),
  points: int("points").default(10).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const roomMembers = mysqlTable("roomMembers", {
  id: serial("id").primaryKey(),
  roomId: bigint("roomId", { mode: "number", unsigned: true }).notNull(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (table) => ({
  memberUnique: uniqueIndex("roomMembers_member_unique").on(table.roomId, table.userId),
}));

export const roomSubmissions = mysqlTable("roomSubmissions", {
  id: serial("id").primaryKey(),
  roomTaskId: bigint("roomTaskId", { mode: "number", unsigned: true }).notNull(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  code: text("code").notNull(),
  passed: boolean("passed").default(false).notNull(),
  feedback: text("feedback"),
  issueCount: int("issueCount").default(0).notNull(),
  pointsAwarded: int("pointsAwarded").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const staffMessages = mysqlTable("staffMessages", {
  id: serial("id").primaryKey(),
  senderId: bigint("senderId", { mode: "number", unsigned: true }).notNull(),
  recipientId: bigint("recipientId", { mode: "number", unsigned: true }).notNull(),
  body: text("body").notNull(),
  read: boolean("read").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type Submission = typeof submissions.$inferSelect;
export type Purchase = typeof purchases.$inferSelect;
export type Room = typeof rooms.$inferSelect;
export type RoomTask = typeof roomTasks.$inferSelect;
export type RoomMember = typeof roomMembers.$inferSelect;
export type RoomSubmission = typeof roomSubmissions.$inferSelect;
export type StaffMessage = typeof staffMessages.$inferSelect;
