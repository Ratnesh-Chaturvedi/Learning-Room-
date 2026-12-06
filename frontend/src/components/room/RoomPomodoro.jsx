import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useRoom } from '../../context/RoomContext';

const POPOVER_WIDTH = 264;
const VIEWPORT_MARGIN = 12;

/**
 * Synthesizes a soft, pleasant two-note bell chime using the browser's Web Audio API.
 * Requires 0 external audio files, $0 bandwidth, and closes its AudioContext after playback.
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

// Synchronized Room Pomodoro Timer Pill & Popover Menu
export default function RoomPomodoro({ embedded = false, monitorOnly = false }) {
  const room = useRoom() || {};
  const roomTimer = room.roomTimer || {
    mode: 'focus',
    durationMinutes: 25,
    endsAt: null,
    remainingSeconds: 25 * 60,
    isRunning: false,
    startedBy: null,
  };

  const handleStartTimer = room.handleStartTimer;
  const handlePauseTimer = room.handlePauseTimer;
  const handleResumeTimer = room.handleResumeTimer;
  const handleResetTimer = room.handleResetTimer;

  const [isOpen, setIsOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showCheckInModal, setShowCheckInModal] = useState(false);
  const [checkInMode, setCheckInMode] = useState('focus');
  const [popoverCoords, setPopoverCoords] = useState({ top: 64, left: 16 });

  const buttonRef = useRef(null);
  const popoverRef = useRef(null);
  const armedEndsAtRef = useRef(null);
  const triggeredEndsAtRef = useRef(null);

  const updatePopoverPosition = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn || typeof window === 'undefined') return;
    const rect = btn.getBoundingClientRect();
    const desiredLeft =
      window.innerWidth < 640
        ? rect.left + rect.width / 2 - POPOVER_WIDTH / 2
        : rect.left;
    const clampedLeft = Math.max(
      VIEWPORT_MARGIN,
      Math.min(desiredLeft, window.innerWidth - POPOVER_WIDTH - VIEWPORT_MARGIN)
    );
    setPopoverCoords({
      top: Math.round(rect.bottom + 8),
      left: Math.round(clampedLeft),
    });
  }, []);

  // Tick every 500ms only when timer is running; handle 00:00 chime & sprint check-in safely
  useEffect(() => {
    if (embedded && !monitorOnly) {
      // Lightweight display tick when embedded inside StudyToolsPanel; monitorOnly handles chime & modal
      if (!roomTimer.isRunning || !roomTimer.endsAt) return;
      const syncNow = setTimeout(() => setNowMs(Date.now()), 0);
      const id = setInterval(() => setNowMs(Date.now()), 500);
      return () => {
        clearTimeout(syncNow);
        clearInterval(id);
      };
    }

    if (!roomTimer.isRunning || !roomTimer.endsAt) {
      // If another participant resets the timer to idle, dismiss stale check-in modal
      if (roomTimer.endsAt === null && !roomTimer.startedBy) {
        const dismissId = setTimeout(() => setShowCheckInModal(false), 0);
        return () => clearTimeout(dismissId);
      }
      return;
    }

    const targetEndsAt = roomTimer.endsAt;
    const initialNow = Date.now();

    // Arm completion alert only if timer ends in the future (or within a 1.5s skew window)
    if (targetEndsAt > initialNow - 1500 && triggeredEndsAtRef.current !== targetEndsAt) {
      armedEndsAtRef.current = targetEndsAt;
    }

    const checkTick = () => {
      const currentNow = Date.now();
      setNowMs(currentNow);

      if (currentNow < targetEndsAt) {
        setShowCheckInModal(false);
      } else if (
        armedEndsAtRef.current === targetEndsAt &&
        triggeredEndsAtRef.current !== targetEndsAt
      ) {
        triggeredEndsAtRef.current = targetEndsAt;
        armedEndsAtRef.current = null;
        playChime(roomTimer.mode === 'break');
        setCheckInMode(roomTimer.mode === 'break' ? 'break' : 'focus');
        setShowCheckInModal(true);
      }
    };

    const initTimer = setTimeout(checkTick, 0);
    const interval = setInterval(checkTick, 500);
    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
    };
  }, [embedded, monitorOnly, roomTimer.isRunning, roomTimer.endsAt, roomTimer.mode, roomTimer.startedBy]);

  // Dismiss popover on outside click, Escape, or reposition on resize/scroll
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target) &&
        buttonRef.current &&
        !buttonRef.current.contains(e.target)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    window.addEventListener('resize', updatePopoverPosition);
    window.addEventListener('scroll', updatePopoverPosition, true);
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('resize', updatePopoverPosition);
      window.removeEventListener('scroll', updatePopoverPosition, true);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, updatePopoverPosition]);

  // Dismiss check-in modal on Escape key
  useEffect(() => {
    if (!showCheckInModal) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowCheckInModal(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [showCheckInModal]);

  const durationMinutes = roomTimer.durationMinutes || 25;
  const fullDurationSec = durationMinutes * 60;
  const maxRemaining = roomTimer.remainingSeconds ?? fullDurationSec;

  const remainingSec =
    roomTimer.isRunning && roomTimer.endsAt
      ? Math.min(maxRemaining, Math.max(0, Math.round((roomTimer.endsAt - nowMs) / 1000)))
      : maxRemaining;

  const isCompleted = Boolean(roomTimer.isRunning && roomTimer.endsAt !== null && remainingSec <= 0);
  const isActivelyCounting = Boolean(roomTimer.isRunning && remainingSec > 0);
  const isPaused =
    !roomTimer.isRunning &&
    roomTimer.endsAt === null &&
    remainingSec > 0 &&
    (remainingSec < fullDurationSec || Boolean(roomTimer.startedBy));

  const minutes = Math.floor(remainingSec / 60);
  const seconds = remainingSec % 60;
  const formattedTime = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;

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

  const togglePopover = () => {
    setIsOpen((prev) => {
      const next = !prev;
      if (next) {
        updatePopoverPosition();
      }
      return next;
    });
  };

  const portalTarget = typeof document !== 'undefined' ? document.body : null;

  const timerBodyContent = (
    <>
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
      <div className="flex items-center gap-2 pt-2">
        {isActivelyCounting ? (
          <button
            type="button"
            onClick={() => handlePauseTimer?.()}
            className="flex-1 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs transition-colors shadow-2xs flex items-center justify-center gap-1 cursor-pointer"
          >
            <span>⏸</span>
            <span>Pause</span>
          </button>
        ) : isPaused ? (
          <button
            type="button"
            onClick={() => handleResumeTimer?.()}
            className="flex-1 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-colors shadow-2xs flex items-center justify-center gap-1 cursor-pointer"
          >
            <span>▶</span>
            <span>Resume</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => handleStartTimer?.(durationMinutes, roomTimer.mode || 'focus')}
            className="flex-1 py-1.5 rounded-xl bg-[var(--color-brand)] hover:bg-[var(--color-brand-hover)] text-white font-bold text-xs transition-colors shadow-2xs flex items-center justify-center gap-1 cursor-pointer"
          >
            <span>▶</span>
            <span>{isCompleted ? 'Restart' : 'Start'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => handleResetTimer?.(durationMinutes, roomTimer.mode || 'focus')}
          className="px-2.5 py-1.5 rounded-xl border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-all cursor-pointer"
          title="Reset Timer"
          aria-label="Reset Timer"
        >
          🔄
        </button>
      </div>

      {/* Presets & Mode Switcher */}
      <div className="mt-3 pt-2.5 border-t border-[var(--color-border)]">
        <span className="text-[10px] uppercase font-bold text-[var(--color-text-secondary)] block mb-1.5">
          Quick Presets
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => handleStartTimer?.(25, 'focus')}
            className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
              isFocus && durationMinutes === 25
                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold border border-amber-500/30'
                : 'bg-[var(--color-surface-secondary)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            🔥 25m Focus
          </button>
          <button
            type="button"
            onClick={() => handleStartTimer?.(50, 'focus')}
            className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
              isFocus && durationMinutes === 50
                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold border border-amber-500/30'
                : 'bg-[var(--color-surface-secondary)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            🔥 50m Deep
          </button>
          <button
            type="button"
            onClick={() => handleStartTimer?.(5, 'break')}
            className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
              !isFocus && durationMinutes === 5
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/30'
                : 'bg-[var(--color-surface-secondary)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            ☕ 5m Break
          </button>
          <button
            type="button"
            onClick={() => handleStartTimer?.(15, 'break')}
            className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
              !isFocus && durationMinutes === 15
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/30'
                : 'bg-[var(--color-surface-secondary)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            ☕ 15m Break
          </button>
        </div>
      </div>
    </>
  );

  if (embedded && !monitorOnly) {
    return <div className="p-3.5 select-none">{timerBodyContent}</div>;
  }

  const checkInModalElement =
    showCheckInModal &&
    portalTarget &&
    createPortal(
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
            {checkInMode === 'break' ? (
              <button
                type="button"
                onClick={() => {
                  setShowCheckInModal(false);
                  handleStartTimer?.(25, 'focus');
                }}
                className="w-full py-2.5 rounded-xl bg-[var(--color-brand)] hover:bg-[var(--color-brand-hover)] text-white font-bold text-xs transition-all shadow-xs cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span>🔥</span>
                <span>Start 25m Focus with Room</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setShowCheckInModal(false);
                  handleStartTimer?.(5, 'break');
                }}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-all shadow-xs cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span>☕</span>
                <span>Start 5m Break with Room</span>
              </button>
            )}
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

  if (monitorOnly) {
    return checkInModalElement;
  }

  return (
    <div className="relative shrink-0">
      {/* 1. MINIMALIST TIMER PILL IN HEADER */}
      <button
        ref={buttonRef}
        type="button"
        onClick={togglePopover}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer shadow-2xs select-none ${
          isFocus
            ? isActivelyCounting
              ? 'bg-amber-500/10 border-amber-500/40 text-amber-600 dark:text-amber-400 hover:bg-amber-500/15'
              : 'bg-[var(--color-surface-secondary)] border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            : isActivelyCounting
            ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/15'
            : 'bg-[var(--color-surface-secondary)] border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
        }`}
        title={`Pomodoro Timer (${isFocus ? 'Focus Mode' : 'Break Mode'}). Click for controls.`}
      >
        <span className="text-xs sm:text-sm">{isFocus ? '🔥' : '☕'}</span>
        <span className="font-mono font-bold tracking-tight text-[11px] sm:text-xs">
          {formattedTime}
        </span>
        <span className="hidden md:inline text-[10px] uppercase font-bold opacity-75">
          {isFocus ? 'Focus' : 'Break'}
        </span>
        {isActivelyCounting && (
          <span
            className={`w-1.5 h-1.5 rounded-full animate-ping ${
              isFocus ? 'bg-amber-500' : 'bg-emerald-500'
            }`}
          />
        )}
      </button>

      {/* 2. COMPACT DROPDOWN POPOVER CONTROLS */}
      {isOpen &&
        portalTarget &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Room Pomodoro Timer Controls"
            style={{
              top: `${popoverCoords.top}px`,
              left: `${popoverCoords.left}px`,
              width: `${POPOVER_WIDTH}px`,
            }}
            className="fixed bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl shadow-xl p-3.5 z-[100004] animate-in fade-in zoom-in-95 duration-150 select-none"
          >
            {timerBodyContent}
          </div>,
          portalTarget
        )}

      {checkInModalElement}
    </div>
  );
}
