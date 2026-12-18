import { z } from "zod";

export const roomCodeSchema = z
  .string()
  .trim()
  .regex(/^[A-Z0-9]{4,16}$/i, "Бөлме коды 4–16 таңба (әріп немесе сан)");

export const createRoomInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).default(""),
});

export const createRoomTaskInputSchema = z.object({
  roomId: z.number().int().positive(),
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().min(10).max(5000),
  starterCode: z.string().max(8000).default(""),
  points: z.number().int().min(0).max(100).default(10),
});

export const joinRoomInputSchema = z.object({
  code: roomCodeSchema,
});

export const submitRoomTaskInputSchema = z.object({
  roomTaskId: z.number().int().positive(),
  code: z.string().trim().min(1).max(20000),
});

export const staffMessageInputSchema = z.object({
  recipientId: z.number().int().positive(),
  body: z.string().trim().min(1).max(3000),
});

export type RoomSummary = {
  id: number;
  code: string;
  name: string;
  description: string | null;
  archived: boolean;
  teacherId: number;
  teacherName: string | null;
  memberCount: number;
  taskCount: number;
  passedCount: number;
  createdAt: Date;
};

export type RoomStudentStat = {
  userId: number;
  name: string | null;
  age: number | null;
  grade: string | null;
  school: string | null;
  joinedAt: Date;
  totalTasks: number;
  passedTasks: number;
  lastSubmissionAt: Date | null;
};

export type StaffContact = {
  id: number;
  name: string | null;
  role: "admin" | "manager" | "teacher";
  lastMessageAt: Date | null;
  unreadCount: number;
};
