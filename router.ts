import { authRouter } from "./auth-router";
import { learningRouter } from "./learning-router";
import { roomRouter } from "./room-router";
import { staffRouter } from "./staff-router";
import { createRouter, publicQuery } from "./middleware";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  auth: authRouter,
  learning: learningRouter,
  room: roomRouter,
  staff: staffRouter,
});

export type AppRouter = typeof appRouter;
