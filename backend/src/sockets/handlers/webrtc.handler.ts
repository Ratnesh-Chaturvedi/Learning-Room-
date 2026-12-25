import type { Server, Socket } from "socket.io";
import prisma from "../../config/db.ts";
import { roomStateManager } from "../state/roomState.manager.ts";
import {
  broadcastRoomTerminated,
  broadcastRoomUpdated,
  scheduleEmptyRoomTermination,
  cancelEmptyRoomTermination,
} from "../services/roomSocket.service.ts";
import type {
  JoinRoomPayload,
  KnockDecisionPayload,
  WebRtcOfferPayload,
  WebRtcAnswerPayload,
  WebRtcIceCandidatePayload,
  PeerUser,
  WaitingPeer,
  KickPeerPayload,
  MutePeerPayload,
  MuteAllPayload,
  RoomMeta,
} from "../types/socket.types.ts";

function emitScheduledStatus(socket: Socket, targetRooms: string[], meta: RoomMeta): void {
  targetRooms.forEach((r) => socket.join(r));
  socket.emit("room:scheduled", {
    roomId: meta.id,
    roomCode: meta.roomCode,
    scheduledAt: meta.scheduledAt,
    scheduledEndTime: meta.scheduledEndTime,
    title: meta.title,
    message: "This meeting is scheduled for a future time.",
  });
}

function enqueueWaitingPeer(
  io: Server,
  socket: Socket,
  canonicalId: string,
  targetRooms: string[],
  requestedRoomId: string,
  waitingPeer: WaitingPeer,
  message: string
): void {
  roomStateManager.addWaitingPeer(canonicalId, waitingPeer);
  socket.emit("room:waiting", {
    roomId: requestedRoomId,
    message,
    user: waitingPeer,
    ...(waitingPeer.isRejoin ? { isRejoin: true } : {}),
  });
  io.to(targetRooms).emit("room:knock-request", waitingPeer);
}

function admitPeerToRoom(params: {
  targetSocket: Socket;
  requestedRoomId: string;
  canonicalId: string;
  canonicalCode: string;
  peer: PeerUser;
  isHost: boolean;
  maxParticipants: number;
  isKnockApproval?: boolean;
}): { admitted: boolean; currentCount: number; maxParticipants: number } {
  const {
    targetSocket,
    requestedRoomId,
    canonicalId,
    canonicalCode,
    peer,
    isHost,
    maxParticipants,
    isKnockApproval,
  } = params;

  const admission = roomStateManager.tryAdmitPeerAtomically(
    canonicalId,
    peer,
    maxParticipants,
    isHost
  );
  if (!admission.admitted) {
    return {
      admitted: false,
      currentCount: admission.currentCount,
      maxParticipants: admission.maxParticipants,
    };
  }

  const existingPeers = admission.existingPeers;
  roomStateManager.recordAttendance(canonicalId, {
    userId: peer.userId,
    name: peer.name,
    avatar: peer.avatar,
    joinedAt: peer.joinedAt,
    isHost,
  });

  cancelEmptyRoomTermination(canonicalId);

  const { targetRooms } = roomStateManager.getRoomChannels(requestedRoomId, targetSocket);
  targetRooms.forEach((r) => targetSocket.join(r));

  if (peer.userId && !peer.userId.startsWith("user-") && canonicalId) {
    const dbTargetId = roomStateManager.getRoomMeta(canonicalId)?.id || canonicalId;
    prisma.room
      .update({
        where: { id: dbTargetId },
        data: { participants: { connect: { id: peer.userId } } },
      })
      .catch(() => {});
  }

  const existingPeersForClient = isKnockApproval
    ? existingPeers
    : existingPeers.filter((p) => p.socketId !== targetSocket.id && p.userId !== peer.userId);

  if (isKnockApproval) {
    targetSocket.emit("room:knock-approved", {
      roomId: requestedRoomId,
      self: peer,
      peers: existingPeersForClient,
    });
  }

  targetSocket.emit("webrtc:room-peers", {
    self: peer,
    peers: existingPeersForClient,
  });
  targetSocket.emit("chat:history", roomStateManager.getChatHistory(canonicalId));
  targetSocket.emit("doubt:history", roomStateManager.getDoubts(canonicalId));
  targetSocket.emit("resource:history", roomStateManager.getResources(canonicalId));
  const currentScratchpad = roomStateManager.getScratchpad(canonicalId);
  if (currentScratchpad) {
    targetSocket.emit("scratchpad:sync", currentScratchpad);
  }

  const currentTimer = roomStateManager.getRoomTimer(canonicalId);
  if (currentTimer) {
    targetSocket.emit("timer:sync", { ...currentTimer, serverNow: Date.now() });
  }

  targetSocket.to(targetRooms).emit("webrtc:peer-joined", peer);

  const label = isKnockApproval ? `[Knock Queue] Host approved` : `[WebRTC] Peer`;
  console.log(
    `${label} ${peer.name} (${targetSocket.id}) admitted to room ${canonicalCode} (${canonicalId}). Total: ${admission.currentCount}/${admission.maxParticipants}`
  );
  return {
    admitted: true,
    currentCount: admission.currentCount,
    maxParticipants: admission.maxParticipants,
  };
}

function isSenderBannedInRoom(socket: Socket): { roomId?: string; banned: boolean } {
  const roomId = roomStateManager.getRoomIdBySocketId(socket.id);
  const userId = socket.data?.userId || socket.data?.user?.id;
  return {
    roomId,
    banned: Boolean(roomId && roomStateManager.isUserBanned(roomId, userId, socket.id)),
  };
}

function applyRemoteMute(
  io: Server,
  canonicalId: string,
  targetRooms: string[],
  targetSocketId: string,
  fallbackUserId: string,
  reason: string
): void {
  const updated = roomStateManager.updatePeerMedia(canonicalId, targetSocketId, {
    isAudioMuted: true,
  });
  const targetSocket = io.sockets.sockets.get(targetSocketId);
  if (targetSocket) {
    targetSocket.emit("media:force-mute", { reason });
  }
  io.to(targetRooms).emit("media:audio-status-changed", {
    socketId: targetSocketId,
    userId: updated?.userId || fallbackUserId,
    isAudioMuted: true,
  });
}

export const registerWebRtcHandlers = (io: Server, socket: Socket) => {
  // Join room
  socket.on("webrtc:join-room", async (payload: JoinRoomPayload) => {
    const { roomId, inviteToken, user, initialMediaState } = payload;
    if (!roomId) return;

    const authUser = socket.data?.user;
    const userId =
      authUser?.id ||
      (user?.id && !user.id.startsWith("guest-") && !user.id.startsWith("anonymous-")
        ? user.id
        : null);

    // Authentication is strictly required to join any collaborative room
    if (!userId) {
      socket.emit("room:error", {
        message: "Authentication is required to join this room. Please sign in.",
        code: "AUTH_REQUIRED",
      });
      return;
    }

    const pickDisplayName = (...candidates: Array<string | null | undefined>) => {
      for (const value of candidates) {
        const trimmed = typeof value === "string" ? value.trim() : "";
        if (trimmed && trimmed.toLowerCase() !== "collaborator") return trimmed;
      }
      const emailPrefix =
        typeof authUser?.email === "string" && authUser.email.includes("@")
          ? authUser.email.split("@")[0]
          : "";
      return emailPrefix || "Member";
    };
    const name = pickDisplayName(authUser?.name, user?.name);
    const avatar = authUser?.avatar || user?.avatar;

    // 1. Check if room is ended in cache or ended registry
    if (roomStateManager.isRoomEnded(roomId)) {
      socket.emit("room:terminated", {
        roomId,
        reason: "This room session has already been ended by the host.",
      });
      return;
    }

    const cachedMeta = roomStateManager.getRoomMeta(roomId);

    // Check room privacy in cache or database
    let isPrivate = false;
    let isHost = false;
    let isAlreadyParticipant = false;
    let hasValidInvite = false;
    let hostCreatorId: string | null = null;
    let maxParticipants = 10;
    let canonicalId: string = cachedMeta?.id || roomId.trim();
    let canonicalCode: string = cachedMeta?.roomCode || roomId.trim().toUpperCase();

    if (cachedMeta) {
      hostCreatorId = cachedMeta.creatorId || null;
      isPrivate = cachedMeta.isPrivate;
      maxParticipants = cachedMeta.maxParticipants ?? 10;
      isHost = cachedMeta.creatorId === userId;
      isAlreadyParticipant = Boolean(
        userId &&
          roomStateManager.getAttendance(canonicalId).some((attendee) => attendee.userId === userId)
      );
      hasValidInvite = Boolean(
        cachedMeta.inviteToken && inviteToken && cachedMeta.inviteToken === inviteToken
      );

      if (cachedMeta.status === "SCHEDULED" && cachedMeta.scheduledAt) {
        if (new Date(cachedMeta.scheduledAt).getTime() <= Date.now()) {
          cachedMeta.status = "ACTIVE";
          roomStateManager.setRoomMeta(cachedMeta.id, cachedMeta);
        } else {
          const { targetRooms } = roomStateManager.getRoomChannels(roomId, socket);
          emitScheduledStatus(socket, targetRooms, cachedMeta);
          return;
        }
      }
    } else {
      try {
        const DB_LOOKUP_TIMEOUT = Symbol("DB_LOOKUP_TIMEOUT");
        const DB_LOOKUP_ERROR = Symbol("DB_LOOKUP_ERROR");

        const dbLookupPromise = prisma.room
          .findFirst({
            where: {
              OR: [
                { roomCode: roomId.trim().toUpperCase() },
                { id: roomId.trim() },
                { id: roomId.trim().toLowerCase() },
              ],
            },
            include: {
              participants: { select: { id: true } },
            },
          })
          .catch((dbErr) => {
            console.warn("[WebRTC] DB lookup rejected:", dbErr?.message || dbErr);
            return DB_LOOKUP_ERROR;
          });

        const timeoutPromise = new Promise<typeof DB_LOOKUP_TIMEOUT>((resolve) =>
          setTimeout(() => resolve(DB_LOOKUP_TIMEOUT), 8000)
        );
        const lookupResult = await Promise.race([dbLookupPromise, timeoutPromise]);

        if (typeof lookupResult === "symbol") {
          throw new Error(
            lookupResult === DB_LOOKUP_TIMEOUT ? "Database lookup timed out" : "Database lookup failed"
          );
        }

        const room = lookupResult;
        if (!room) {
          socket.emit("room:not-found", {
            roomId: roomId.trim().toUpperCase(),
            message: `The room '${roomId.trim().toUpperCase()}' does not exist.`,
          });
          return;
        }

        if (room.status === "ENDED") {
          roomStateManager.markRoomEnded(room.id);
          socket.emit("room:terminated", {
            roomId,
            reason: "This room session has already been ended by the host.",
          });
          return;
        }

        canonicalId = room.id;
        canonicalCode = room.roomCode.toUpperCase();
        hostCreatorId = room.creatorId;
        isPrivate = room.isPrivate;
        maxParticipants = room.maxParticipants ?? 10;
        isHost = room.creatorId === userId;
        isAlreadyParticipant = room.participants.some((p: { id: string }) => p.id === userId);
        hasValidInvite = Boolean(room.inviteToken && inviteToken && room.inviteToken === inviteToken);

        if (room.status === "SCHEDULED" && room.scheduledAt && room.scheduledAt <= new Date()) {
          await prisma.room
            .update({ where: { id: room.id }, data: { status: "ACTIVE" } })
            .catch(() => {});
          room.status = "ACTIVE";
          broadcastRoomUpdated(room.id, room.roomCode, {
            status: "ACTIVE",
            message: "Room is now active.",
          });
        }

        const roomMeta: RoomMeta = {
          id: room.id,
          roomCode: room.roomCode,
          isPrivate: room.isPrivate,
          maxParticipants,
          creatorId: room.creatorId,
          inviteToken: room.inviteToken,
          status: room.status,
          scheduledAt: room.scheduledAt,
          scheduledEndTime: room.scheduledEndTime,
          title: room.title,
        };
        roomStateManager.setRoomMeta(room.id, roomMeta);

        if (room.status === "SCHEDULED" && room.scheduledAt && room.scheduledAt > new Date()) {
          const { targetRooms } = roomStateManager.getRoomChannels(roomId, socket);
          emitScheduledStatus(socket, targetRooms, roomMeta);
          return;
        }
      } catch (err) {
        console.warn("[WebRTC] DB lookup skipped or failed:", err);
        socket.emit("room:not-found", {
          roomId: roomId.trim().toUpperCase(),
          message: `The room '${roomId.trim().toUpperCase()}' does not exist or is unavailable.`,
        });
        return;
      }
    }

    socket.data.canonicalId = canonicalId;
    socket.data.canonicalCode = canonicalCode;
    socket.data.userId = userId;
    socket.data.isHost = isHost;
    socket.data.hostCreatorId = hostCreatorId;

    const { targetRooms } = roomStateManager.getRoomChannels(roomId, socket);

    // Check if user was previously kicked/banned from this room
    if (roomStateManager.isUserBanned(canonicalId, userId, socket.id)) {
      enqueueWaitingPeer(
        io,
        socket,
        canonicalId,
        targetRooms,
        roomId,
        {
          socketId: socket.id,
          userId,
          name,
          avatar,
          requestedAt: new Date().toISOString(),
          isRejoin: true,
        },
        "You were previously removed from this meeting. A request has been sent to the host to allow you to rejoin."
      );
      console.log(`[Rejoin Queue] Kicked user ${name} (${socket.id}) requested rejoin for room ${canonicalCode}`);
      return;
    }

    // Private room knock gate (preserve deskStatus so peers see it immediately after admission)
    if (isPrivate && !isHost && !isAlreadyParticipant && !hasValidInvite) {
      const knockDeskStatus =
        typeof initialMediaState?.deskStatus === "string"
          ? initialMediaState.deskStatus.trim().slice(0, 48)
          : "";
      enqueueWaitingPeer(
        io,
        socket,
        canonicalId,
        targetRooms,
        roomId,
        {
          socketId: socket.id,
          userId,
          name,
          avatar,
          ...(knockDeskStatus ? { deskStatus: knockDeskStatus } : {}),
          requestedAt: new Date().toISOString(),
        },
        "Waiting for the host to let you in..."
      );
      console.log(`[Knock Queue] ${name} (${socket.id}) is knocking to join private room ${canonicalCode}`);
      return;
    }

    // Direct join flow with synchronous atomic capacity check for public rooms
    const cleanDeskStatus =
      typeof initialMediaState?.deskStatus === "string"
        ? initialMediaState.deskStatus.trim().slice(0, 48)
        : "";
    const admission = admitPeerToRoom({
      targetSocket: socket,
      requestedRoomId: roomId,
      canonicalId,
      canonicalCode,
      isHost,
      maxParticipants,
      peer: {
        socketId: socket.id,
        userId,
        name,
        avatar,
        isAudioMuted: initialMediaState?.isAudioMuted ?? false,
        isVideoOff: initialMediaState?.isVideoOff ?? false,
        isHandRaised: false,
        ...(cleanDeskStatus ? { deskStatus: cleanDeskStatus } : {}),
        joinedAt: new Date().toISOString(),
      },
    });

    if (!admission.admitted) {
      socket.emit("room:full", {
        roomId: canonicalCode,
        currentCount: admission.currentCount,
        maxParticipants: admission.maxParticipants,
        message: `This room has reached its limit of ${admission.maxParticipants} participants.`,
      });
      console.log(
        `[Capacity] Rejected ${name} (${socket.id}) from full room ${canonicalCode} (${admission.currentCount}/${admission.maxParticipants})`
      );
    }
  });

  // Approve knock request (private room host explicitly controls admission; keeps waiter queued if full)
  socket.on("room:approve-knock", async (payload: KnockDecisionPayload) => {
    const { roomId, targetSocketId } = payload;
    if (!roomId || !targetSocketId) return;

    const canonicalId = roomStateManager.getCanonicalKey(roomId);
    const meta = roomStateManager.getRoomMeta(canonicalId);
    const canonicalCode = meta?.roomCode || canonicalId;
    const senderUserId = socket.data?.userId || socket.data?.user?.id;
    const isSenderHost = Boolean(
      socket.data?.isHost || (meta?.creatorId && senderUserId && meta.creatorId === senderUserId)
    );
    if (!isSenderHost) {
      socket.emit("room:error", { message: "Only the room host can admit participants." });
      return;
    }

    const waitingPeer = roomStateManager
      .getWaitingPeers(canonicalId)
      .find((p) => p.socketId === targetSocketId);
    if (!waitingPeer) return;

    const targetSocket = io.sockets.sockets.get(targetSocketId);
    if (!targetSocket) {
      roomStateManager.removeWaitingPeer(canonicalId, targetSocketId);
      return;
    }

    const maxParticipants = meta?.maxParticipants ?? 10;
    const admission = admitPeerToRoom({
      targetSocket,
      requestedRoomId: roomId,
      canonicalId,
      canonicalCode,
      isHost: false,
      maxParticipants,
      isKnockApproval: true,
      peer: {
        socketId: waitingPeer.socketId,
        userId: waitingPeer.userId,
        name: waitingPeer.name,
        avatar: waitingPeer.avatar,
        isAudioMuted: false,
        isVideoOff: false,
        isHandRaised: false,
        ...(waitingPeer.deskStatus ? { deskStatus: waitingPeer.deskStatus } : {}),
        joinedAt: new Date().toISOString(),
      },
    });

    if (!admission.admitted) {
      socket.emit("room:error", {
        code: "ROOM_FULL",
        message: `Room is full (${admission.currentCount}/${admission.maxParticipants}). Remove a participant first to admit ${waitingPeer.name}.`,
      });
      return;
    }

    roomStateManager.unbanUser(canonicalId, waitingPeer.userId, targetSocketId);
  });

  // Deny knock request
  socket.on("room:deny-knock", (payload: KnockDecisionPayload) => {
    const { roomId, targetSocketId } = payload;
    if (!roomId || !targetSocketId) return;

    const canonicalId = roomStateManager.getCanonicalKey(roomId);
    const removed = roomStateManager.removeWaitingPeer(canonicalId, targetSocketId);
    const targetSocket = io.sockets.sockets.get(targetSocketId);

    if (targetSocket) {
      targetSocket.emit("room:knock-denied", {
        roomId,
        message: "The host has denied your request to join this meeting.",
      });
    }

    console.log(`[Knock Queue] Host denied ${removed?.name || targetSocketId} from room ${canonicalId}`);
  });

  // Get waiting queue
  socket.on("room:get-waiting-queue", (payload: { roomId: string }) => {
    if (!payload.roomId) return;
    const canonicalId = roomStateManager.getCanonicalKey(payload.roomId);
    const queue = roomStateManager.getWaitingPeers(canonicalId);
    socket.emit("room:waiting-queue", { roomId: payload.roomId, queue });
  });

  // Relay WebRTC offer (preserve explicit screen share stream/track/mid metadata)
  socket.on("webrtc:offer", (payload: WebRtcOfferPayload) => {
    const { targetSocketId, sdp, screenStreamId, screenTrackId, screenMid } = payload;
    if (!targetSocketId || !sdp) return;

    const { roomId, banned } = isSenderBannedInRoom(socket);
    if (banned) return;

    const callerPeer = roomId ? roomStateManager.getPeer(roomId, socket.id) : null;
    io.to(targetSocketId).emit("webrtc:offer", {
      callerSocketId: socket.id,
      sdp,
      caller: callerPeer,
      screenStreamId: screenStreamId ?? callerPeer?.screenStreamId ?? null,
      screenTrackId: screenTrackId ?? callerPeer?.screenTrackId ?? null,
      screenMid: screenMid ?? callerPeer?.screenMid ?? null,
    });
  });

  // Relay WebRTC answer (preserve explicit screen share stream/track/mid metadata)
  socket.on("webrtc:answer", (payload: WebRtcAnswerPayload) => {
    const { targetSocketId, sdp, screenStreamId, screenTrackId, screenMid } = payload;
    if (!targetSocketId || !sdp) return;

    const { roomId, banned } = isSenderBannedInRoom(socket);
    if (banned) return;

    const responderPeer = roomId ? roomStateManager.getPeer(roomId, socket.id) : null;
    io.to(targetSocketId).emit("webrtc:answer", {
      responderSocketId: socket.id,
      sdp,
      screenStreamId: screenStreamId ?? responderPeer?.screenStreamId ?? null,
      screenTrackId: screenTrackId ?? responderPeer?.screenTrackId ?? null,
      screenMid: screenMid ?? responderPeer?.screenMid ?? null,
    });
  });

  // Relay ICE candidate
  socket.on("webrtc:ice-candidate", (payload: WebRtcIceCandidatePayload) => {
    const { targetSocketId, candidate } = payload;
    if (!targetSocketId || !candidate) return;
    if (isSenderBannedInRoom(socket).banned) return;

    io.to(targetSocketId).emit("webrtc:ice-candidate", {
      senderSocketId: socket.id,
      candidate,
    });
  });

  // Leave room
  socket.on("webrtc:leave-room", () => {
    const { roomId, removedPeer, wasWaiting, remainingPeers } = roomStateManager.removePeer(socket.id);
    if (!roomId) return;

    const { targetRooms } = roomStateManager.getRoomChannels(roomId, socket);
    targetRooms.forEach((r) => socket.leave(r));

    if (!wasWaiting && removedPeer) {
      io.to(targetRooms).emit("webrtc:peer-left", {
        socketId: socket.id,
        userId: removedPeer.userId,
      });

      if (remainingPeers.length === 0) {
        scheduleEmptyRoomTermination(roomId);
      }
    }
  });

  // End room session
  socket.on("room:end-session", (payload: { roomId: string }) => {
    const { roomId } = payload;
    if (!roomId) return;

    const { canonicalId, canonicalCode } = roomStateManager.getRoomChannels(roomId, socket);
    const resolvedCode = canonicalCode || canonicalId;

    broadcastRoomTerminated(
      canonicalId,
      resolvedCode,
      "The meeting host has ended this room session for everyone."
    );

    prisma.room
      .findFirst({
        where: { OR: [{ id: canonicalId }, { roomCode: resolvedCode.toUpperCase() }] },
        select: { id: true, createdAt: true },
      })
      .then((existingRoom) => {
        if (!existingRoom) return;
        const endedAt = new Date();
        const duration = Math.max(
          0,
          Math.floor((endedAt.getTime() - existingRoom.createdAt.getTime()) / 1000)
        );
        return prisma.room.update({
          where: { id: existingRoom.id },
          data: { status: "ENDED", endedAt, duration },
        });
      })
      .catch(() => {});

    console.log(`[WebRTC] Host ended room session: ${resolvedCode} (${canonicalId})`);
  });

  // Kick participant
  socket.on("room:kick-peer", async (payload: KickPeerPayload) => {
    const { roomId, targetSocketId, targetUserId, reason } = payload;
    if (!roomId || !targetSocketId) return;

    const { canonicalId, canonicalCode, targetRooms } = roomStateManager.getRoomChannels(roomId, socket);
    const resolvedCode = canonicalCode || canonicalId;
    const meta = roomStateManager.getRoomMeta(canonicalId);

    const senderUserId = socket.data?.user?.id || socket.data?.userId;
    let hostCreatorId = meta?.creatorId || socket.data?.hostCreatorId;

    if (!hostCreatorId && !socket.data?.isHost) {
      const dbRoom = await prisma.room
        .findFirst({
          where: {
            OR: [
              { id: canonicalId },
              { id: roomId },
              { roomCode: resolvedCode.toUpperCase() },
              { roomCode: roomId.toUpperCase() },
            ],
          },
          select: { creatorId: true },
        })
        .catch(() => null);
      if (dbRoom) hostCreatorId = dbRoom.creatorId;
    }

    const isHost = Boolean(
      socket.data?.isHost || (hostCreatorId && senderUserId && hostCreatorId === senderUserId)
    );
    if (!isHost) {
      socket.emit("room:error", { message: "Only the room host can remove participants." });
      return;
    }

    const targetSocket = io.sockets.sockets.get(targetSocketId);
    const targetPeer =
      roomStateManager.getPeer(canonicalId, targetSocketId) ||
      roomStateManager.getPeer(roomId, targetSocketId);
    const peerName = targetPeer?.name || "A participant";

    const uniqueBanIds = Array.from(
      new Set([targetUserId, targetPeer?.userId, targetSocketId].filter(Boolean) as string[])
    );
    uniqueBanIds.forEach((id) => roomStateManager.banUser(canonicalId, id));

    const kickPayload = {
      roomId: resolvedCode,
      targetSocketId,
      targetUserId: targetUserId || targetPeer?.userId,
      reason: reason || "You were removed from this meeting by the host.",
    };

    if (targetSocket) {
      targetSocket.data.isKicked = true;
      targetSocket.emit("room:kicked", kickPayload);
      targetRooms.forEach((r) => targetSocket.leave(r));
      setImmediate(() => {
        try {
          targetSocket.disconnect(false);
        } catch {
          // Ignore disconnect error
        }
      });
    }

    const { remainingPeers } = roomStateManager.removePeer(targetSocketId);
    io.to(targetRooms).emit("room:kicked", kickPayload);
    io.to(targetRooms).emit("webrtc:peer-left", {
      socketId: targetSocketId,
      userId: targetUserId || targetPeer?.userId || targetSocketId,
      kicked: true,
      name: peerName,
    });

    const systemMsg = {
      id: crypto.randomUUID(),
      roomId: canonicalId,
      sender: { id: "system", name: "Host Moderation", avatar: "" },
      text: `${peerName} was removed from the meeting by the host.`,
      timestamp: new Date().toISOString(),
    };
    roomStateManager.addChatMessage(canonicalId, systemMsg);
    io.to(targetRooms).emit("chat:new-message", systemMsg);

    socket.emit("room:kick-success", {
      targetSocketId,
      targetUserId: targetUserId || targetPeer?.userId,
      name: peerName,
    });

    if (remainingPeers.length === 0) {
      scheduleEmptyRoomTermination(canonicalId);
    }

    console.log(
      `[Kick] Host kicked ${peerName} (${targetSocketId}) from room ${resolvedCode}. Remaining: ${remainingPeers.length}`
    );
  });

  // Remote mute participant
  socket.on("room:mute-peer", (payload: MutePeerPayload) => {
    const { roomId, targetSocketId } = payload;
    if (!roomId || !targetSocketId) return;

    const { canonicalId, canonicalCode, targetRooms } = roomStateManager.getRoomChannels(roomId, socket);
    const meta = roomStateManager.getRoomMeta(canonicalId);
    const senderUserId = socket.data?.userId || socket.data?.user?.id;
    const isHost = Boolean(meta?.creatorId && senderUserId && meta.creatorId === senderUserId);

    if (!isHost) {
      socket.emit("room:error", { message: "Only the room host can mute participants." });
      return;
    }

    applyRemoteMute(
      io,
      canonicalId,
      targetRooms,
      targetSocketId,
      targetSocketId,
      "You were muted by the meeting host."
    );
    console.log(`[Host Moderation] Host muted peer ${targetSocketId} in room ${canonicalCode || canonicalId}`);
  });

  // Remote mute all participants
  socket.on("room:mute-all", (payload: MuteAllPayload) => {
    const { roomId } = payload;
    if (!roomId) return;

    const { canonicalId, canonicalCode, targetRooms } = roomStateManager.getRoomChannels(roomId, socket);
    const meta = roomStateManager.getRoomMeta(canonicalId);
    const senderUserId = socket.data?.userId || socket.data?.user?.id;
    const isHost = Boolean(meta?.creatorId && senderUserId && meta.creatorId === senderUserId);

    if (!isHost) {
      socket.emit("room:error", { message: "Only the room host can mute all participants." });
      return;
    }

    roomStateManager.getRoomPeers(canonicalId).forEach((p) => {
      if (p.socketId !== socket.id) {
        applyRemoteMute(
          io,
          canonicalId,
          targetRooms,
          p.socketId,
          p.userId,
          "All participants have been muted by the host."
        );
      }
    });

    console.log(`[Host Moderation] Host muted all participants in room ${canonicalCode || canonicalId}`);
  });
};

export default registerWebRtcHandlers;
