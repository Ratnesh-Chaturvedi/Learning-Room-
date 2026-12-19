import type { Server, Socket } from "socket.io";
import { roomStateManager } from "../state/roomState.manager.ts";
import type { ToggleMediaPayload, PeerUser } from "../types/socket.types.ts";

export const registerMediaHandlers = (io: Server, socket: Socket) => {
  const broadcastMediaUpdate = (
    rawRoomId: string | undefined,
    updates: Partial<
      Pick<
        PeerUser,
        | "isAudioMuted"
        | "isVideoOff"
        | "isHandRaised"
        | "isScreenSharing"
        | "screenStreamId"
        | "screenTrackId"
        | "screenMid"
      >
    >,
    eventName: string
  ) => {
    const targetRoom = rawRoomId || roomStateManager.getRoomIdBySocketId(socket.id);
    if (!targetRoom) return;

    const { canonicalId, targetRooms } = roomStateManager.getRoomChannels(targetRoom, socket);
    const userId = socket.data?.userId || socket.data?.user?.id;

    if (roomStateManager.isUserBanned(canonicalId, userId, socket.id)) {
      return;
    }

    const updated = roomStateManager.updatePeerMedia(canonicalId, socket.id, updates);
    const isInSocketRoom = targetRooms.some((roomAlias) => socket.rooms.has(roomAlias));

    // Broadcast even for reconnecting/multi-tab fallback sockets already admitted to the Socket.io room
    if (updated || isInSocketRoom) {
      io.to(targetRooms).emit(eventName, {
        socketId: socket.id,
        userId: updated?.userId || userId,
        ...updates,
      });
    }
  };

  /**
   * Toggles microphone mute state across peers in room.
   */
  socket.on("media:toggle-audio", (payload: ToggleMediaPayload) => {
    broadcastMediaUpdate(
      payload?.roomId,
      { isAudioMuted: payload?.isMuted },
      "media:audio-status-changed"
    );
  });

  /**
   * Toggles camera video state across peers in room.
   */
  socket.on("media:toggle-video", (payload: ToggleMediaPayload) => {
    broadcastMediaUpdate(
      payload?.roomId,
      { isVideoOff: payload?.isVideoOff },
      "media:video-status-changed"
    );
  });

  /**
   * Toggles hand raise reaction across peers in room.
   */
  socket.on("media:raise-hand", (payload: ToggleMediaPayload) => {
    broadcastMediaUpdate(
      payload?.roomId,
      { isHandRaised: payload?.isHandRaised },
      "media:hand-raise-changed"
    );
  });

  /**
   * Toggles screen sharing state (and explicit stream/track/mid metadata) across peers in room.
   */
  socket.on("media:toggle-screenshare", (payload: ToggleMediaPayload) => {
    const isSharing = Boolean(payload?.isScreenSharing);
    broadcastMediaUpdate(
      payload?.roomId,
      {
        isScreenSharing: isSharing,
        screenStreamId: isSharing ? payload?.streamId || null : null,
        screenTrackId: isSharing ? payload?.trackId || null : null,
        screenMid: isSharing ? payload?.screenMid || null : null,
      },
      "media:screenshare-status-changed"
    );
  });
};

export default registerMediaHandlers;
