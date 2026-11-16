import { roomStateManager } from "../../src/sockets/state/roomState.manager.ts";
import type { RoomTimerState } from "../../src/sockets/types/socket.types.ts";

function assert(condition: boolean, msg: string) {
  if (!condition) {
    console.error(`❌ Assertion failed: ${msg}`);
    process.exit(1);
  }
}

console.log("▶ Testing Room Pomodoro Timer state management & sync logic...");

const testRoomId = "test-timer-room-101";

// 1. Initial timer state should be undefined before being set
assert(
  roomStateManager.getRoomTimer(testRoomId) === undefined,
  "Timer must be undefined for a fresh room"
);
console.log("✔ Initial timer state verified (undefined)");

// 2. Set an active focus timer (25 min)
const now = Date.now();
const focusTimer: RoomTimerState = {
  roomId: testRoomId,
  mode: "focus",
  durationMinutes: 25,
  endsAt: now + 25 * 60 * 1000,
  remainingSeconds: 25 * 60,
  isRunning: true,
  startedBy: {
    userId: "user-host-1",
    name: "Host User",
  },
  lastUpdatedAt: new Date().toISOString(),
};

roomStateManager.setRoomTimer(testRoomId, focusTimer);

const retrievedTimer = roomStateManager.getRoomTimer(testRoomId);
assert(Boolean(retrievedTimer), "Retrieved timer must not be null/undefined");
assert(retrievedTimer?.mode === "focus", "Retrieved timer mode must be 'focus'");
assert(retrievedTimer?.isRunning === true, "Timer must be marked as running");
assert(retrievedTimer?.durationMinutes === 25, "Duration must be 25 minutes");
assert(
  typeof retrievedTimer?.endsAt === "number" && retrievedTimer.endsAt > now,
  "endsAt must be a valid future timestamp"
);
console.log("✔ Setting and retrieving active focus timer verified");

// 3. Test pausing the timer
const pauseRemaining = 1200; // 20 minutes left
const pausedTimer: RoomTimerState = {
  ...retrievedTimer!,
  isRunning: false,
  endsAt: null,
  remainingSeconds: pauseRemaining,
  lastUpdatedAt: new Date().toISOString(),
};

roomStateManager.setRoomTimer(testRoomId, pausedTimer);
const checkPaused = roomStateManager.getRoomTimer(testRoomId);
assert(checkPaused?.isRunning === false, "Timer must be marked as paused (isRunning: false)");
assert(checkPaused?.endsAt === null, "endsAt must be null when paused");
assert(checkPaused?.remainingSeconds === 1200, "remainingSeconds must match paused duration");
console.log("✔ Pausing timer and freezing remainingSeconds verified");

// 4. Test resuming the timer
const resumeNow = Date.now();
const resumedTimer: RoomTimerState = {
  ...checkPaused!,
  isRunning: true,
  endsAt: resumeNow + pauseRemaining * 1000,
  remainingSeconds: pauseRemaining,
  lastUpdatedAt: new Date().toISOString(),
};

roomStateManager.setRoomTimer(testRoomId, resumedTimer);
const checkResumed = roomStateManager.getRoomTimer(testRoomId);
assert(checkResumed?.isRunning === true, "Timer must be running again");
assert(
  typeof checkResumed?.endsAt === "number" && checkResumed.endsAt > resumeNow,
  "endsAt must be updated on resume"
);
console.log("✔ Resuming timer verified");

// 5. Test switching to Break mode
const breakTimer: RoomTimerState = {
  roomId: testRoomId,
  mode: "break",
  durationMinutes: 5,
  endsAt: Date.now() + 5 * 60 * 1000,
  remainingSeconds: 5 * 60,
  isRunning: true,
  lastUpdatedAt: new Date().toISOString(),
};

roomStateManager.setRoomTimer(testRoomId, breakTimer);
const checkBreak = roomStateManager.getRoomTimer(testRoomId);
assert(checkBreak?.mode === "break", "Timer mode must be 'break'");
assert(checkBreak?.durationMinutes === 5, "Break duration must be 5 minutes");
console.log("✔ Switching to break mode verified");

// 6. Test room cleanup on room end
roomStateManager.markRoomEnded(testRoomId);
assert(
  roomStateManager.getRoomTimer(testRoomId) === undefined,
  "Timer state must be deleted when room ends"
);
console.log("✔ Timer cleanup on room termination verified");

console.log("🎉 All Pomodoro Timer unit tests passed successfully!");
