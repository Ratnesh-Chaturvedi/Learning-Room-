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

  const cleanRoomId = roomId.trim();
  const requestedCanonicalId = roomStateManager.getCanonicalKey(cleanRoomId);
  if (!requestedCanonicalId) return null;

  const socketCanonicalId =
    typeof socket.data?.canonicalId === "string" && socket.data.canonicalId.trim()
      ? roomStateManager.getCanonicalKey(socket.data.canonicalId)
      : undefined;

  const meta =
    roomStateManager.getRoomMeta(requestedCanonicalId) ||
    roomStateManager.getRoomMeta(cleanRoomId) ||
    (socketCanonicalId ? roomStateManager.getRoomMeta(socketCanonicalId) : undefined);

  const canonicalId = meta?.id || requestedCanonicalId;
  const canonicalCode =
    meta?.roomCode ||
    (typeof socket.data?.canonicalCode === "string" ? socket.data.canonicalCode : undefined);

  if (
    roomStateManager.isRoomEnded(canonicalId) ||
    roomStateManager.isRoomEnded(requestedCanonicalId) ||
    roomStateManager.isRoomEnded(cleanRoomId)
  ) {
    return null;
  }

  // Waiting-room guests must not use active room tools before admission
  if (
    roomStateManager.isWaiting(canonicalId, socket.id) ||
    roomStateManager.isWaiting(cleanRoomId, socket.id) ||
    (socketCanonicalId ? roomStateManager.isWaiting(socketCanonicalId, socket.id) : false)
  ) {
    return null;
  }

  let peer =
    roomStateManager.getPeer(canonicalId, socket.id) ||
    roomStateManager.getPeer(cleanRoomId, socket.id) ||
    (socketCanonicalId ? roomStateManager.getPeer(socketCanonicalId, socket.id) : undefined);

  const { targetRooms } = roomStateManager.getRoomChannels(cleanRoomId, socket);
  const allTargetRooms = Array.from(
    new Set(
      [
        canonicalId,
        requestedCanonicalId,
        canonicalCode,
        canonicalCode?.toUpperCase(),
        cleanRoomId,
        cleanRoomId.toUpperCase(),
        cleanRoomId.toLowerCase(),
        ...targetRooms,
      ].filter(Boolean) as string[]
    )
  );

  const authUser = socket.data?.user;
  const userId = socket.data?.userId || authUser?.id || peer?.userId;

  // Fallback for admitted multi-tab or reconnecting sockets already in Socket.io channels
  if (!peer) {
    if (meta?.status === "SCHEDULED") return null;
    const isInSocketRoom = allTargetRooms.some((roomAlias) => socket.rooms.has(roomAlias));
    if (!isInSocketRoom || !userId) return null;

    peer = {
      socketId: socket.id,
      userId,
      name: authUser?.name || "Collaborator",
      avatar: authUser?.avatar,
      isAudioMuted: false,
      isVideoOff: false,
      isHandRaised: false,
      joinedAt: new Date().toISOString(),
    };
  }

  if (roomStateManager.isUserBanned(canonicalId, userId, socket.id)) {
    return null;
  }

  const isHost = Boolean(
    socket.data?.isHost || (meta?.creatorId && meta.creatorId === userId)
  );

  const resolvedUserName =
    (authUser?.name && authUser.name.trim() && authUser.name.trim().toLowerCase() !== "collaborator"
      ? authUser.name.trim()
      : "") ||
    (peer.name && peer.name.trim() && peer.name.trim().toLowerCase() !== "collaborator"
      ? peer.name.trim()
      : "") ||
    (typeof authUser?.email === "string" && authUser.email.includes("@")
      ? authUser.email.split("@")[0]
      : "") ||
    "Member";

  return {
    canonicalId,
    targetRooms: allTargetRooms,
    peer,
    userId,
    userName: resolvedUserName,
    userAvatar: authUser?.avatar || peer.avatar,
    isHost,
  };
}

/**
 * Security gate for real-time room channels (Chat, Canvas):
 * Emits `room:kicked`, disconnects banned sockets, and returns `true` when blocked.
 */
export function rejectIfBannedSocket(
  socket: Socket,
  canonicalId: string,
  canonicalCode: string | undefined,
  userId?: string
): boolean {
  if (!roomStateManager.isUserBanned(canonicalId, userId, socket.id)) {
    return false;
  }
  socket.emit("room:kicked", {
    roomId: canonicalCode || canonicalId,
    reason: "You were removed from this meeting by the host.",
  });
  socket.disconnect(true);
  return true;
}
