import type { Server, Socket } from "socket.io";
import { roomStateManager } from "../state/roomState.manager.ts";
import type {
  StartTimerPayload,
  PauseTimerPayload,
  ResumeTimerPayload,
  ResetTimerPayload,
  RoomTimerState,
  TimerMode,
} from "../types/socket.types.ts";

/**
 * Modular Socket.io handlers for the Synchronized Room Pomodoro Timer.
 * Provides target-timestamp-based synchronization with zero server CPU overhead.
 */
export const registerTimerHandlers = (io: Server, socket: Socket): void => {
  /**
   * Starts a shared Pomodoro focus or break timer for the entire room.
   */
  socket.on("timer:start", (payload: StartTimerPayload) => {
    const { roomId, durationMinutes = 25, mode = "focus" } = payload || {};
    if (!roomId) return;

    const { canonicalId, targetRooms } = roomStateManager.getRoomChannels(roomId, socket);
    const peer = roomStateManager.getPeer(canonicalId, socket.id);
    const authUser = socket.data?.user;
    const userId = socket.data?.userId || authUser?.id || peer?.userId;

    if (roomStateManager.isUserBanned(canonicalId, userId, socket.id)) return;

    const validDuration = Math.min(Math.max(1, Math.round(durationMinutes)), 180);
    const validMode: TimerMode = mode === "break" ? "break" : "focus";
    const now = Date.now();
    const endsAt = now + validDuration * 60 * 1000;

    const timerState: RoomTimerState = {
      roomId: canonicalId,
      mode: validMode,
      durationMinutes: validDuration,
      endsAt,
      remainingSeconds: validDuration * 60,
      isRunning: true,
      startedBy: {
        userId: userId || socket.id,
        name: authUser?.name || peer?.name || "Collaborator",
      },
      lastUpdatedAt: new Date().toISOString(),
    };

    roomStateManager.setRoomTimer(canonicalId, timerState);
    io.to(targetRooms).emit("timer:sync", timerState);
  });

  /**
   * Pauses the active room timer, freezing remaining seconds.
   */
  socket.on("timer:pause", (payload: PauseTimerPayload) => {
    const { roomId } = payload || {};
    if (!roomId) return;

    const { canonicalId, targetRooms } = roomStateManager.getRoomChannels(roomId, socket);
    const currentTimer = roomStateManager.getRoomTimer(canonicalId);
    if (!currentTimer || !currentTimer.isRunning) return;

    const now = Date.now();
    const remainingSeconds = currentTimer.endsAt
      ? Math.max(0, Math.round((currentTimer.endsAt - now) / 1000))
      : currentTimer.remainingSeconds;

    const updatedTimer: RoomTimerState = {
      ...currentTimer,
      isRunning: false,
      endsAt: null,
      remainingSeconds,
      lastUpdatedAt: new Date().toISOString(),
    };

    roomStateManager.setRoomTimer(canonicalId, updatedTimer);
    io.to(targetRooms).emit("timer:sync", updatedTimer);
  });

  /**
   * Resumes a paused room timer from its frozen remaining seconds.
   */
  socket.on("timer:resume", (payload: ResumeTimerPayload) => {
    const { roomId } = payload || {};
    if (!roomId) return;

    const { canonicalId, targetRooms } = roomStateManager.getRoomChannels(roomId, socket);
    const currentTimer = roomStateManager.getRoomTimer(canonicalId);
    if (!currentTimer || currentTimer.isRunning) return;

    const remainingSec = currentTimer.remainingSeconds > 0
      ? currentTimer.remainingSeconds
      : currentTimer.durationMinutes * 60;

    const now = Date.now();
    const endsAt = now + remainingSec * 1000;

    const updatedTimer: RoomTimerState = {
      ...currentTimer,
      isRunning: true,
      endsAt,
      remainingSeconds: remainingSec,
      lastUpdatedAt: new Date().toISOString(),
    };

    roomStateManager.setRoomTimer(canonicalId, updatedTimer);
    io.to(targetRooms).emit("timer:sync", updatedTimer);
  });

  /**
   * Resets the room timer to its initial duration or a newly specified duration.
   */
  socket.on("timer:reset", (payload: ResetTimerPayload) => {
    const { roomId, durationMinutes, mode } = payload || {};
    if (!roomId) return;

    const { canonicalId, targetRooms } = roomStateManager.getRoomChannels(roomId, socket);
    const currentTimer = roomStateManager.getRoomTimer(canonicalId);

    const targetDuration = durationMinutes
      ? Math.min(Math.max(1, Math.round(durationMinutes)), 180)
      : (currentTimer?.durationMinutes || 25);

    const targetMode: TimerMode = mode
      ? (mode === "break" ? "break" : "focus")
      : (currentTimer?.mode || "focus");

    const updatedTimer: RoomTimerState = {
      roomId: canonicalId,
      mode: targetMode,
      durationMinutes: targetDuration,
      endsAt: null,
      remainingSeconds: targetDuration * 60,
      isRunning: false,
      lastUpdatedAt: new Date().toISOString(),
    };

    roomStateManager.setRoomTimer(canonicalId, updatedTimer);
    io.to(targetRooms).emit("timer:sync", updatedTimer);
  });

  /**
   * Fetches the current room timer state on demand (e.g., when client mounts).
   */
  socket.on("timer:get-state", (payload: { roomId: string }) => {
    const { roomId } = payload || {};
    if (!roomId) return;

    const { canonicalId } = roomStateManager.getRoomChannels(roomId, socket);
    const currentTimer = roomStateManager.getRoomTimer(canonicalId);

    if (currentTimer) {
      socket.emit("timer:sync", currentTimer);
    } else {
      // Default initial idle state
      socket.emit("timer:sync", {
        roomId: canonicalId,
        mode: "focus",
        durationMinutes: 25,
        endsAt: null,
        remainingSeconds: 25 * 60,
        isRunning: false,
        lastUpdatedAt: new Date().toISOString(),
      });
    }
  });
};

export default registerTimerHandlers;
