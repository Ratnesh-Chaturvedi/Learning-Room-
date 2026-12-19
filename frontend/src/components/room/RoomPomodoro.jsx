import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useRoom } from '../../context/RoomContext';
import { useRoomCountdown } from '../../hooks/useRoomCountdown';

const DEFAULT_ROOM_TIMER = {
  mode: 'focus',
  durationMinutes: 25,
  endsAt: null,
  remainingSeconds: 25 * 60,
  isRunning: false,
  startedBy: null,
};

const TIMER_PRESETS = [
  { duration: 25, mode: 'focus', label: '🔥 25m Focus' },
  { duration: 50, mode: 'focus', label: '🔥 50m Deep' },
  { duration: 5, mode: 'break', label: '☕ 5m Break' },
  { duration: 15, mode: 'break', label: '☕ 15m Break' },
];

/**
 * Synthesizes a soft, pleasant two-note bell chime using the browser's Web Audio API.
 */
function playChime(isBreak = false) {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const notes = isBreak ? [523.25, 659.25] : [659.25, 880]; // C5->E5 for break end, E5->A5 for focus end

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.14;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.75);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      osc.stop(start + 0.78);

      if (idx === notes.length - 1) {
        osc.onended = () => {
          ctx.close().catch(() => {});
        };
      }
    });
  } catch {
    // Ignore audio autoplay restrictions gracefully
  }
}

// Synchronized Room Pomodoro Timer (embedded inside StudyToolsPanel or background monitorOnly chime/modal)
export default function RoomPomodoro({ embedded = false, monitorOnly = false }) {
  const room = useRoom() || {};
  const roomTimer = room.roomTimer || DEFAULT_ROOM_TIMER;
  const serverOffsetMs = room.timerServerOffsetMs || 0;
  const isSocketConnected = room.isSocketConnected ?? true;
  const { handleStartTimer, handlePauseTimer, handleResumeTimer, handleResetTimer } = room;

  const { nowMs, remainingSec, formattedTime } = useRoomCountdown(roomTimer, serverOffsetMs);
  const [showCheckInModal, setShowCheckInModal] = useState(false);
  const [checkInMode, setCheckInMode] = useState('focus');
  const [customMinutes, setCustomMinutes] = useState('');
  const [customError, setCustomError] = useState('');

  const armedEndsAtRef = useRef(null);
  const triggeredEndsAtRef = useRef(null);

  // Arm chime & completion check-in modal only in monitorOnly (single global instance)
  useEffect(() => {
    if (!monitorOnly) return;

    if (!roomTimer.isRunning || !roomTimer.endsAt) {
      if (roomTimer.endsAt === null && !roomTimer.startedBy) {
        const dismissId = setTimeout(() => setShowCheckInModal(false), 0);
        return () => clearTimeout(dismissId);
      }
      return;
    }

    const targetEndsAt = roomTimer.endsAt;
    const effectiveNow = nowMs + serverOffsetMs;

    if (targetEndsAt > effectiveNow - 1500 && triggeredEndsAtRef.current !== targetEndsAt) {
      armedEndsAtRef.current = targetEndsAt;
    }

    if (effectiveNow < targetEndsAt) {
      const resetId = setTimeout(() => setShowCheckInModal(false), 0);
      return () => clearTimeout(resetId);
    }

    if (armedEndsAtRef.current === targetEndsAt && triggeredEndsAtRef.current !== targetEndsAt) {
      triggeredEndsAtRef.current = targetEndsAt;
      armedEndsAtRef.current = null;
      playChime(roomTimer.mode === 'break');
      const openId = setTimeout(() => {
        setCheckInMode(roomTimer.mode === 'break' ? 'break' : 'focus');
        setShowCheckInModal(true);
      }, 0);
      return () => clearTimeout(openId);
    }
  }, [
    monitorOnly,
    nowMs,
    serverOffsetMs,
    roomTimer.isRunning,
    roomTimer.endsAt,
    roomTimer.mode,
    roomTimer.startedBy,
  ]);

  // Dismiss check-in modal on Escape key
  useEffect(() => {
    if (!showCheckInModal) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setShowCheckInModal(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [showCheckInModal]);

  const durationMinutes = roomTimer.durationMinutes || 25;
  const fullDurationSec = durationMinutes * 60;
  const isCompleted = Boolean(roomTimer.isRunning && roomTimer.endsAt !== null && remainingSec <= 0);
  const isActivelyCounting = Boolean(roomTimer.isRunning && remainingSec > 0);
  const isPaused =
    !roomTimer.isRunning &&
    roomTimer.endsAt === null &&
    remainingSec > 0 &&
    (remainingSec < fullDurationSec || Boolean(roomTimer.startedBy));

  const isFocus = roomTimer.mode !== 'break';

  const statusLabel = isCompleted
    ? 'Done'
    : isActivelyCounting
    ? 'Running'
    : isPaused
    ? 'Paused'
    : 'Ready';

  const statusBadgeClass = isCompleted
    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
    : isActivelyCounting
    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
    : 'bg-gray-500/15 text-[var(--color-text-secondary)]';

  if (monitorOnly) {
    const portalTarget = typeof document !== 'undefined' ? document.body : null;
    if (!showCheckInModal || !portalTarget) return null;

    return createPortal(
      <div
        role="dialog"
        aria-modal="true"
        aria-label={checkInMode === 'break' ? 'Break Complete' : 'Focus Sprint Completed'}
        onClick={() => setShowCheckInModal(false)}
        className="fixed inset-0 z-[100005] flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="max-w-sm w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl p-6 shadow-2xl space-y-4 text-center animate-in zoom-in-95 duration-200"
        >
          <div
            className={`w-14 h-14 rounded-full flex items-center justify-center mx-auto text-2xl shadow-inner ${
              checkInMode === 'break'
                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                : 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
            }`}
          >
            {checkInMode === 'break' ? '☕' : '🎉'}
          </div>
          <div className="space-y-1">
            <h3 className="font-heading font-extrabold text-base text-[var(--color-text-primary)]">
              {checkInMode === 'break' ? 'Break Complete!' : 'Focus Sprint Completed!'}
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
              {checkInMode === 'break'
                ? 'Refreshed and ready? Start the next 25-minute focus sprint with the room.'
                : 'Sprint complete! Ready for a 5m break with the room?'}
            </p>
          </div>
          <div className="pt-2 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                setShowCheckInModal(false);
                handleStartTimer?.(checkInMode === 'break' ? 25 : 5, checkInMode === 'break' ? 'focus' : 'break');
              }}
              className={`w-full py-2.5 rounded-xl text-white font-bold text-xs transition-all shadow-xs cursor-pointer flex items-center justify-center gap-1.5 ${
                checkInMode === 'break'
                  ? 'bg-[var(--color-brand)] hover:bg-[var(--color-brand-hover)]'
                  : 'bg-emerald-600 hover:bg-emerald-500'
              }`}
            >
              <span>{checkInMode === 'break' ? '🔥' : '☕'}</span>
              <span>
                {checkInMode === 'break' ? 'Start 25m Focus with Room' : 'Start 5m Break with Room'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowCheckInModal(false)}
              className="w-full py-2 rounded-xl border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] transition-all cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      </div>,
      portalTarget
    );
  }

  if (!embedded) return null;

  return (
    <div className="p-3.5 select-none">
      {/* Header & Mode Status */}
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-[var(--color-border)]">
        <div className="flex items-center gap-1.5">
          <span className="text-sm">{isFocus ? '🔥' : '☕'}</span>
          <span className="font-heading font-bold text-xs text-[var(--color-text-primary)]">
            {isFocus ? 'Focus Sprint' : 'Break Time'}
          </span>
        </div>
        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${statusBadgeClass}`}>
          {statusLabel}
        </span>
      </div>

      {/* Time Display */}
      <div className="text-center py-2">
        <span className="font-mono text-3xl font-extrabold tracking-tight text-[var(--color-text-primary)]">
          {formattedTime}
        </span>
        <p className="text-[10px] text-[var(--color-text-secondary)] mt-0.5 truncate px-1">
          {roomTimer.startedBy?.name
            ? `Synced • Started by ${roomTimer.startedBy.name}`
            : 'Synced across all room participants'}
        </p>
      </div>

      {/* Main Action Buttons */}
      {!isSocketConnected && (
        <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 text-center py-1">
          Reconnecting to live room sync...
        </p>
      )}
      <div className="flex items-center gap-2 pt-2">
        {isActivelyCounting ? (
          <button
            type="button"
            disabled={!isSocketConnected}
            onClick={() => handlePauseTimer?.()}
            className="flex-1 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white font-bold text-xs transition-colors shadow-2xs flex items-center justify-center gap-1 cursor-pointer"
          >
            <span>⏸</span>
            <span>Pause</span>
          </button>
        ) : isPaused ? (
          <button
            type="button"
            disabled={!isSocketConnected}
            onClick={() => handleResumeTimer?.()}
            className="flex-1 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs transition-colors shadow-2xs flex items-center justify-center gap-1 cursor-pointer"
          >
            <span>▶</span>
            <span>Resume</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={!isSocketConnected}
            onClick={() => handleStartTimer?.(durationMinutes, roomTimer.mode || 'focus')}
            className="flex-1 py-1.5 rounded-xl bg-[var(--color-brand)] hover:bg-[var(--color-brand-hover)] disabled:opacity-50 text-white font-bold text-xs transition-colors shadow-2xs flex items-center justify-center gap-1 cursor-pointer"
          >
            <span>▶</span>
            <span>{isCompleted ? 'Restart' : 'Start'}</span>
          </button>
        )}

        <button
          type="button"
          disabled={!isSocketConnected}
          onClick={() => handleResetTimer?.(durationMinutes, roomTimer.mode || 'focus')}
          className="px-2.5 py-1.5 rounded-xl border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] disabled:opacity-50 transition-all cursor-pointer"
          title="Reset Timer"
          aria-label="Reset Timer"
        >
          🔄
        </button>
      </div>

      {/* Presets & Mode Switcher */}
      <div className="mt-3 pt-2.5 border-t border-[var(--color-border)] space-y-2.5">
        <div>
          <span className="text-[10px] uppercase font-bold text-[var(--color-text-secondary)] block mb-1.5">
            Quick Presets
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {TIMER_PRESETS.map((preset) => {
              const isSelected =
                (preset.mode === 'focus' ? isFocus : !isFocus) &&
                durationMinutes === preset.duration;
              const activeColors =
                preset.mode === 'focus'
                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold border border-amber-500/30'
                  : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/30';
              return (
                <button
                  key={`${preset.mode}-${preset.duration}`}
                  type="button"
                  disabled={!isSocketConnected}
                  onClick={() => {
                    setCustomError('');
                    handleStartTimer?.(preset.duration, preset.mode);
                  }}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer disabled:opacity-50 ${
                    isSelected
                      ? activeColors
                      : 'bg-[var(--color-surface-secondary)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Time Input (1–180 min) */}
        <div className="pt-2 border-t border-dashed border-[var(--color-border)]">
          <span className="text-[10px] uppercase font-bold text-[var(--color-text-secondary)] block mb-1.5">
            Custom Time (minutes)
          </span>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const mins = Number(customMinutes);
              if (!customMinutes.trim() || !Number.isFinite(mins) || mins < 1 || mins > 180) {
                setCustomError('Enter 1 to 180 minutes.');
                return;
              }
              setCustomError('');
              handleStartTimer?.(Math.round(mins), 'focus');
              setCustomMinutes('');
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="number"
              min="1"
              max="180"
              step="1"
              value={customMinutes}
              onChange={(e) => {
                setCustomMinutes(e.target.value);
                if (customError) setCustomError('');
              }}
              disabled={!isSocketConnected}
              placeholder="e.g. 45"
              className="w-20 min-w-0 flex-1 bg-[var(--color-surface-secondary)] border border-[var(--color-border)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--color-text-primary)] outline-none focus:border-[var(--color-brand)] disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!isSocketConnected}
              className="px-2.5 py-1.5 rounded-lg bg-[var(--color-brand)] hover:bg-[var(--color-brand-hover)] disabled:opacity-50 text-white text-[11px] font-bold transition-colors cursor-pointer shrink-0"
              title="Start custom Focus timer"
            >
              🔥 Focus
            </button>
            <button
              type="button"
              disabled={!isSocketConnected}
              onClick={() => {
                const mins = Number(customMinutes);
                if (!customMinutes.trim() || !Number.isFinite(mins) || mins < 1 || mins > 180) {
                  setCustomError('Enter 1 to 180 minutes.');
                  return;
                }
                setCustomError('');
                handleStartTimer?.(Math.round(mins), 'break');
                setCustomMinutes('');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-bold transition-colors cursor-pointer shrink-0"
              title="Start custom Break timer"
            >
              ☕ Break
            </button>
          </form>
          {customError && (
            <p className="text-[10px] text-rose-500 font-semibold mt-1">{customError}</p>
          )}
        </div>
      </div>
    </div>
  );
}
