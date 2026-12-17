import { useState, useEffect } from 'react';
import { computeRemainingTimerSeconds, formatClockSeconds } from '../utils/roomHelpers';

/**
 * Shared 500ms tick hook for live synchronized Pomodoro countdown display.
 */
export function useRoomCountdown(roomTimer, serverOffsetMs = 0) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!roomTimer?.isRunning || !roomTimer?.endsAt) return;
    const init = setTimeout(() => setNowMs(Date.now()), 0);
    const id = setInterval(() => setNowMs(Date.now()), 500);
    return () => {
      clearTimeout(init);
      clearInterval(id);
    };
  }, [roomTimer?.isRunning, roomTimer?.endsAt]);

  const remainingSec = computeRemainingTimerSeconds(roomTimer, nowMs, serverOffsetMs);
  return {
    nowMs,
    remainingSec,
    formattedTime: formatClockSeconds(remainingSec),
  };
}
