import type { Server, Socket } from "socket.io";
import { roomStateManager } from "../state/roomState.manager.ts";
import { getAuthorizedRoomContext } from "../utils/roomAuth.ts";
import type {
  StartTimerPayload,
  PauseTimerPayload,
  ResumeTimerPayload,
  ResetTimerPayload,
  RoomTimerState,
  TimerMode,
} from "../types/socket.types.ts";

const MIN_DURATION_MINUTES = 1;
const MAX_DURATION_MINUTES = 180;
const DEFAULT_DURATION_MINUTES = 25;

/**
 * Sanitizes incoming timer duration in minutes, rejecting NaN/Infinity/empty values.
 */
function sanitizeDurationMinutes(raw: unknown, fallback: number = DEFAULT_DURATION_MINUTES): number {
  if (typeof raw !== "number" && typeof raw !== "string") return fallback;
  if (typeof raw === "string" && raw.trim() === "") return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(MIN_DURATION_MINUTES, Math.round(parsed)), MAX_DURATION_MINUTES);
}

/**
 * Modular Socket.io handlers for the Synchronized Room Pomodoro Timer.
 * Provides target-timestamp-based synchronization with zero server CPU overhead.
 */
export const registerTimerHandlers = (io: Server, socket: Socket): void => {
  /**
   * Starts a shared Pomodoro focus or break timer for the entire room.
   */
  socket.on("timer:start", (payload: StartTimerPayload) => {
    const { roomId, durationMinutes = DEFAULT_DURATION_MINUTES, mode = "focus" } = payload || {};
    const ctx = getAuthorizedRoomContext(roomId, socket);
    if (!ctx) return;

    const validDuration = sanitizeDurationMinutes(durationMinutes, DEFAULT_DURATION_MINUTES);
    const validMode: TimerMode = mode === "break" ? "break" : "focus";
    const now = Date.now();
    const endsAt = now + validDuration * 60 * 1000;

    const timerState: RoomTimerState = {
      roomId: ctx.canonicalId,
      mode: validMode,
      durationMinutes: validDuration,
      endsAt,
      remainingSeconds: validDuration * 60,
      isRunning: true,
      startedBy: {
        userId: ctx.userId || socket.id,
        name: ctx.userName,
      },
      lastUpdatedAt: new Date(now).toISOString(),
    };

    roomStateManager.setRoomTimer(ctx.canonicalId, timerState);
    io.to(ctx.targetRooms).emit("timer:sync", timerState);
  });

  /**
   * Pauses the active room timer, freezing remaining seconds.
   */
  socket.on("timer:pause", (payload: PauseTimerPayload) => {
    const { roomId } = payload || {};
    const ctx = getAuthorizedRoomContext(roomId, socket);
    if (!ctx) return;

    const currentTimer = roomStateManager.getRoomTimer(ctx.canonicalId);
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
      lastUpdatedAt: new Date(now).toISOString(),
    };

    roomStateManager.setRoomTimer(ctx.canonicalId, updatedTimer);
    io.to(ctx.targetRooms).emit("timer:sync", updatedTimer);
  });

  /**
   * Resumes a paused room timer from its frozen remaining seconds.
   */
  socket.on("timer:resume", (payload: ResumeTimerPayload) => {
    const { roomId } = payload || {};
    const ctx = getAuthorizedRoomContext(roomId, socket);
    if (!ctx) return;

    const currentTimer = roomStateManager.getRoomTimer(ctx.canonicalId);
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
      lastUpdatedAt: new Date(now).toISOString(),
    };

    roomStateManager.setRoomTimer(ctx.canonicalId, updatedTimer);
    io.to(ctx.targetRooms).emit("timer:sync", updatedTimer);
  });

  /**
   * Resets the room timer to its initial duration or a newly specified duration.
   */
  socket.on("timer:reset", (payload: ResetTimerPayload) => {
    const { roomId, durationMinutes, mode } = payload || {};
    const ctx = getAuthorizedRoomContext(roomId, socket);
    if (!ctx) return;

    const currentTimer = roomStateManager.getRoomTimer(ctx.canonicalId);
    const fallbackDuration = currentTimer?.durationMinutes || DEFAULT_DURATION_MINUTES;
    const targetDuration = durationMinutes !== undefined
      ? sanitizeDurationMinutes(durationMinutes, fallbackDuration)
      : fallbackDuration;

    const targetMode: TimerMode =
      mode === "break" ? "break" : mode === "focus" ? "focus" : (currentTimer?.mode || "focus");

    const updatedTimer: RoomTimerState = {
      roomId: ctx.canonicalId,
      mode: targetMode,
      durationMinutes: targetDuration,
      endsAt: null,
      remainingSeconds: targetDuration * 60,
      isRunning: false,
      lastUpdatedAt: new Date().toISOString(),
    };

    roomStateManager.setRoomTimer(ctx.canonicalId, updatedTimer);
    io.to(ctx.targetRooms).emit("timer:sync", updatedTimer);
  });

  /**
   * Fetches the current room timer state on demand for admitted peers.
   */
  socket.on("timer:get-state", (payload: { roomId: string }) => {
    const { roomId } = payload || {};
    const ctx = getAuthorizedRoomContext(roomId, socket);
    if (!ctx) return;

    const currentTimer = roomStateManager.getRoomTimer(ctx.canonicalId);
    if (currentTimer) {
      socket.emit("timer:sync", currentTimer);
    } else {
      socket.emit("timer:sync", {
        roomId: ctx.canonicalId,
        mode: "focus",
        durationMinutes: DEFAULT_DURATION_MINUTES,
        endsAt: null,
        remainingSeconds: DEFAULT_DURATION_MINUTES * 60,
        isRunning: false,
        lastUpdatedAt: new Date().toISOString(),
      });
    }
  });
};

export default registerTimerHandlers;
