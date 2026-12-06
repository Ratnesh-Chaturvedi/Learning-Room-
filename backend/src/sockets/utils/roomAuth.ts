import type { Socket } from "socket.io";
import { roomStateManager } from "../state/roomState.manager.ts";
import type { PeerUser } from "../types/socket.types.ts";

export interface AuthorizedRoomContext {
  canonicalId: string;
  targetRooms: string[];
  peer: PeerUser;
  userId: string;
  userName: string;
  userAvatar?: string;
  isHost: boolean;
}

/**
 * Verifies that `socket` is an admitted, unbanned active peer inside the requested non-ended room,
 * and returns the room's canonical ID and channel aliases.
 */
export function getAuthorizedRoomContext(
  roomId: unknown,
  socket: Socket
): AuthorizedRoomContext | null {
  if (typeof roomId !== "string" || !roomId.trim()) return null;

  const requestedCanonicalId = roomStateManager.getCanonicalKey(roomId);
  if (!requestedCanonicalId) return null;

  if (
    roomStateManager.isRoomEnded(requestedCanonicalId) ||
    roomStateManager.isRoomEnded(roomId)
  ) {
    return null;
  }

  const activePeers = roomStateManager.getRoomPeers(requestedCanonicalId);
  const peer = activePeers.find((p) => p.socketId === socket.id);
  if (!peer) return null;

  const meta = roomStateManager.getRoomMeta(requestedCanonicalId);
  const canonicalCode = meta?.roomCode;
  const targetRooms = Array.from(
    new Set(
      [
        requestedCanonicalId,
        canonicalCode,
        canonicalCode?.toUpperCase(),
        roomId.trim(),
        roomId.trim().toUpperCase(),
      ].filter(Boolean) as string[]
    )
  );

  const authUser = socket.data?.user;
  const userId = socket.data?.userId || authUser?.id || peer.userId;
  if (roomStateManager.isUserBanned(requestedCanonicalId, userId, socket.id)) {
    return null;
  }

  const isHost = Boolean(
    socket.data?.isHost || (meta?.creatorId && meta.creatorId === userId)
  );

  return {
    canonicalId: requestedCanonicalId,
    targetRooms,
    peer,
    userId,
    userName: authUser?.name || peer.name || "Collaborator",
    userAvatar: authUser?.avatar || peer.avatar,
    isHost,
  };
}
