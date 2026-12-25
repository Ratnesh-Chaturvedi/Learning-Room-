import crypto from "node:crypto";
import type { Server, Socket } from "socket.io";
import { roomStateManager } from "../state/roomState.manager.ts";
import { getAuthorizedRoomContext } from "../utils/roomAuth.ts";
import type {
  AddDoubtPayload,
  UpvoteDoubtPayload,
  ResolveDoubtPayload,
  DeleteDoubtPayload,
  DoubtItem,
} from "../types/socket.types.ts";

const MAX_DOUBT_LENGTH = 500;

/**
 * Socket.io handlers for Tool 2: Dedicated Doubt Board (isolated from SideChat).
 */
export const registerDoubtHandlers = (io: Server, socket: Socket): void => {
  socket.on("doubt:get-history", (payload: { roomId: string }) => {
    const ctx = getAuthorizedRoomContext(payload?.roomId, socket);
    if (!ctx) return;
    socket.emit("doubt:history", roomStateManager.getDoubts(ctx.canonicalId));
  });

  socket.on("doubt:add", (payload: AddDoubtPayload) => {
    const ctx = getAuthorizedRoomContext(payload?.roomId, socket);
    if (!ctx) return;

    const rawText = typeof payload?.text === "string" ? payload.text.trim() : "";
    if (!rawText) return;

    const doubt: DoubtItem = {
      id: crypto.randomUUID(),
      roomId: ctx.canonicalId,
      text: rawText.slice(0, MAX_DOUBT_LENGTH),
      status: "pending",
      author: {
        id: ctx.userId,
        name: ctx.userName,
        avatar: ctx.userAvatar,
      },
      createdAt: new Date().toISOString(),
      upvoterIds: [],
      upvoteCount: 0,
      solutionNote: null,
      resolvedAt: null,
      resolvedBy: null,
    };

    roomStateManager.addDoubt(ctx.canonicalId, doubt);
    io.to(ctx.targetRooms).emit("doubt:added", doubt);
  });

  socket.on("doubt:upvote", (payload: UpvoteDoubtPayload) => {
    const ctx = getAuthorizedRoomContext(payload?.roomId, socket);
    if (!ctx || typeof payload?.doubtId !== "string" || !payload.doubtId) return;

    const updated = roomStateManager.toggleUpvoteDoubt(
      ctx.canonicalId,
      payload.doubtId,
      ctx.userId
    );
    if (!updated) return;

    io.to(ctx.targetRooms).emit("doubt:updated", updated);
  });

  socket.on("doubt:resolve", (payload: ResolveDoubtPayload) => {
    const ctx = getAuthorizedRoomContext(payload?.roomId, socket);
    if (!ctx || typeof payload?.doubtId !== "string" || !payload.doubtId) return;

    const updated = roomStateManager.toggleResolveDoubt(
      ctx.canonicalId,
      payload.doubtId,
      { id: ctx.userId, name: ctx.userName },
      ctx.isHost,
      payload.solutionNote
    );
    if (!updated) return;

    io.to(ctx.targetRooms).emit("doubt:resolved", updated);
  });

  socket.on("doubt:delete", (payload: DeleteDoubtPayload) => {
    const ctx = getAuthorizedRoomContext(payload?.roomId, socket);
    if (!ctx || typeof payload?.doubtId !== "string" || !payload.doubtId) return;

    const deleted = roomStateManager.deleteDoubt(
      ctx.canonicalId,
      payload.doubtId,
      ctx.userId,
      ctx.isHost
    );
    if (!deleted) return;

    io.to(ctx.targetRooms).emit("doubt:deleted", {
      roomId: ctx.canonicalId,
      doubtId: payload.doubtId,
    });
  });
};

export default registerDoubtHandlers;
