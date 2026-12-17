import type { Server, Socket } from "socket.io";
import { roomStateManager } from "../state/roomState.manager.ts";
import { getAuthorizedRoomContext } from "../utils/roomAuth.ts";
import type { DeskStatusUpdatePayload } from "../types/socket.types.ts";

const MAX_STATUS_LENGTH = 48;

/**
 * Socket.io handlers for Tool 3: Desk Status & Activity Badges.
 */
export const registerPresenceHandlers = (io: Server, socket: Socket): void => {
  socket.on("user:status_update", (payload: DeskStatusUpdatePayload) => {
    const ctx = getAuthorizedRoomContext(payload?.roomId, socket);
    if (!ctx) return;

    const cleanStatus =
      typeof payload?.status === "string"
        ? payload.status.trim().slice(0, MAX_STATUS_LENGTH)
        : "";

    // Update active peer record if present; still broadcast for admitted fallback sockets
    roomStateManager.updatePeerDeskStatus(ctx.canonicalId, socket.id, cleanStatus);

    io.to(ctx.targetRooms).emit("user:status_update", {
      roomId: ctx.canonicalId,
      socketId: socket.id,
      userId: ctx.userId,
      status: cleanStatus,
    });
  });
};

export default registerPresenceHandlers;
