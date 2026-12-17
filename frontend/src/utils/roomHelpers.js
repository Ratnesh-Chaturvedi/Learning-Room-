export function formatClockSeconds(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function computeRemainingTimerSeconds(roomTimer, nowMs, serverOffsetMs = 0) {
  const durationMinutes = roomTimer?.durationMinutes || 25;
  const maxRemaining = roomTimer?.remainingSeconds ?? durationMinutes * 60;
  if (roomTimer?.isRunning && roomTimer?.endsAt) {
    return Math.min(
      maxRemaining,
      Math.max(0, Math.round((roomTimer.endsAt - (nowMs + serverOffsetMs)) / 1000))
    );
  }
  return maxRemaining;
}

export function copyRoomInviteLink(roomCodeOrId, inviteToken) {
  if (typeof window === 'undefined' || !roomCodeOrId) return '';
  const query = inviteToken ? `?token=${encodeURIComponent(inviteToken)}` : '';
  const url = `${window.location.origin}/room/${roomCodeOrId}${query}`;
  navigator.clipboard?.writeText(url);
  return url;
}
