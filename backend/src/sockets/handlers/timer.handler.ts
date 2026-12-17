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
 * Persists updated Pomodoro timer state and broadcasts synchronized `timer:sync` payload.
 */
function saveAndBroadcastTimer(
  io: Server,
  canonicalId: string,
  targetRooms: string[],
  timerState: RoomTimerState
): void {
  roomStateManager.setRoomTimer(canonicalId, timerState);
  io.to(targetRooms).emit("timer:sync", timerState);
}

/**
 * Modular Socket.io handlers for the Synchronized Room Pomodoro Timer.
 * Provides target-timestamp-based synchronization with zero server CPU overhead.
 */
export const registerTimerHandlers = (io: Server, socket: Socket): void => {
  socket.on("timer:start", (payload: StartTimerPayload) => {
    const { roomId, durationMinutes = DEFAULT_DURATION_MINUTES, mode = "focus" } = payload || {};
    const ctx = getAuthorizedRoomContext(roomId, socket);
    if (!ctx) return;

    const validDuration = sanitizeDurationMinutes(durationMinutes, DEFAULT_DURATION_MINUTES);
    const validMode: TimerMode = mode === "break" ? "break" : "focus";
    const now = Date.now();

    saveAndBroadcastTimer(io, ctx.canonicalId, ctx.targetRooms, {
      roomId: ctx.canonicalId,
      mode: validMode,
      durationMinutes: validDuration,
      endsAt: now + validDuration * 60 * 1000,
      remainingSeconds: validDuration * 60,
      isRunning: true,
      serverNow: now,
      startedBy: {
        userId: ctx.userId || socket.id,
        name: ctx.userName,
      },
      lastUpdatedAt: new Date(now).toISOString(),
    });
  });

  socket.on("timer:pause", (payload: PauseTimerPayload) => {
    const ctx = getAuthorizedRoomContext(payload?.roomId, socket);
    if (!ctx) return;

    const currentTimer = roomStateManager.getRoomTimer(ctx.canonicalId);
    if (!currentTimer || !currentTimer.isRunning) return;

    const now = Date.now();
    const remainingSeconds = currentTimer.endsAt
      ? Math.max(0, Math.round((currentTimer.endsAt - now) / 1000))
      : currentTimer.remainingSeconds;

    saveAndBroadcastTimer(io, ctx.canonicalId, ctx.targetRooms, {
      ...currentTimer,
      isRunning: false,
      endsAt: null,
      remainingSeconds,
      serverNow: now,
      lastUpdatedAt: new Date(now).toISOString(),
    });
  });

  socket.on("timer:resume", (payload: ResumeTimerPayload) => {
    const ctx = getAuthorizedRoomContext(payload?.roomId, socket);
    if (!ctx) return;

    const currentTimer = roomStateManager.getRoomTimer(ctx.canonicalId);
    if (!currentTimer || currentTimer.isRunning) return;

    const remainingSec =
      currentTimer.remainingSeconds > 0
        ? currentTimer.remainingSeconds
        : currentTimer.durationMinutes * 60;
    const now = Date.now();

    saveAndBroadcastTimer(io, ctx.canonicalId, ctx.targetRooms, {
      ...currentTimer,
      isRunning: true,
      endsAt: now + remainingSec * 1000,
      remainingSeconds: remainingSec,
      serverNow: now,
      lastUpdatedAt: new Date(now).toISOString(),
    });
  });

  socket.on("timer:reset", (payload: ResetTimerPayload) => {
    const { roomId, durationMinutes, mode } = payload || {};
    const ctx = getAuthorizedRoomContext(roomId, socket);
    if (!ctx) return;

    const currentTimer = roomStateManager.getRoomTimer(ctx.canonicalId);
    const fallbackDuration = currentTimer?.durationMinutes || DEFAULT_DURATION_MINUTES;
    const targetDuration =
      durationMinutes !== undefined
        ? sanitizeDurationMinutes(durationMinutes, fallbackDuration)
        : fallbackDuration;
    const targetMode: TimerMode =
      mode === "break" ? "break" : mode === "focus" ? "focus" : currentTimer?.mode || "focus";
    const now = Date.now();

    saveAndBroadcastTimer(io, ctx.canonicalId, ctx.targetRooms, {
      roomId: ctx.canonicalId,
      mode: targetMode,
      durationMinutes: targetDuration,
      endsAt: null,
      remainingSeconds: targetDuration * 60,
      isRunning: false,
      serverNow: now,
      lastUpdatedAt: new Date(now).toISOString(),
    });
  });

  socket.on("timer:get-state", (payload: { roomId: string }) => {
    const ctx = getAuthorizedRoomContext(payload?.roomId, socket);
    if (!ctx) return;

    const now = Date.now();
    const currentTimer = roomStateManager.getRoomTimer(ctx.canonicalId);
    socket.emit(
      "timer:sync",
      currentTimer
        ? { ...currentTimer, serverNow: now }
        : {
            roomId: ctx.canonicalId,
            mode: "focus",
            durationMinutes: DEFAULT_DURATION_MINUTES,
            endsAt: null,
            remainingSeconds: DEFAULT_DURATION_MINUTES * 60,
            isRunning: false,
            serverNow: now,
            lastUpdatedAt: new Date(now).toISOString(),
          }
    );
  });
};

export default registerTimerHandlers;
