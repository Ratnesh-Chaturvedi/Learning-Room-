import crypto from "node:crypto";
import type { Server, Socket } from "socket.io";
import { getAuthorizedRoomContext } from "../utils/roomAuth.ts";
import type { GoalCompletedPayload, GoalHighFivePayload } from "../types/socket.types.ts";

const MAX_GOAL_TITLE_LENGTH = 140;

/**
 * Socket.io handlers for Tool 4: Goal Celebrations & Live High-Fives.
 */
export const registerGoalHandlers = (io: Server, socket: Socket): void => {
  socket.on("goal:completed", (payload: GoalCompletedPayload) => {
    const ctx = getAuthorizedRoomContext(payload?.roomId, socket);
    if (!ctx) return;

    const rawTitle =
      typeof payload?.goalTitle === "string" ? payload.goalTitle.trim() : "";
    if (!rawTitle) return;

    io.to(ctx.targetRooms).emit("goal:celebration", {
      id: crypto.randomUUID(),
      roomId: ctx.canonicalId,
      goalId: typeof payload?.goalId === "string" ? payload.goalId : undefined,
      goalTitle: rawTitle.slice(0, MAX_GOAL_TITLE_LENGTH),
      user: {
        id: ctx.userId,
        name: ctx.userName,
        avatar: ctx.userAvatar,
      },
      timestamp: new Date().toISOString(),
    });
  });

  socket.on("goal:high_five", (payload: GoalHighFivePayload) => {
    const ctx = getAuthorizedRoomContext(payload?.roomId, socket);
    if (!ctx || typeof payload?.celebrationId !== "string" || !payload.celebrationId) {
      return;
    }

    io.to(ctx.targetRooms).emit("goal:high_five", {
      id: crypto.randomUUID(),
      roomId: ctx.canonicalId,
      celebrationId: payload.celebrationId,
      sender: {
        id: ctx.userId,
        name: ctx.userName,
      },
      emoji: "🙌",
      startX: Math.floor(35 + Math.random() * 30),
      timestamp: new Date().toISOString(),
    });
  });
};

export default registerGoalHandlers;
