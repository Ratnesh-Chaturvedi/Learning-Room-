import React, { useState, useEffect, useRef } from 'react';
import { useRoom } from '../../context/RoomContext';

/**
 * Synthesizes a soft, pleasant notification chime using the browser's Web Audio API.
 * Requires 0 external audio files, $0 bandwidth, and works offline.
 */
function playChime(isBreak = false) {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    // Higher melody for focus completion, warmer chord for break completion
    osc.frequency.setValueAtTime(isBreak ? 523.25 : 659.25, now); // C5 or E5
    osc.frequency.exponentialRampToValueAtTime(isBreak ? 659.25 : 880, now + 0.15); // E5 or A5

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.75);
  } catch (_e) {
    // Ignore audio autoplay restrictions gracefully
  }
}

// Synchronized Room Pomodoro Timer Pill & Popover Menu
export default function RoomPomodoro({ isHost = false }) {
  const room = useRoom() || {};
  const roomTimer = room.roomTimer || {
    mode: 'focus',
    durationMinutes: 25,
    endsAt: null,
    remainingSeconds: 25 * 60,
    isRunning: false,
  };

  const handleStartTimer = room.handleStartTimer;
  const handlePauseTimer = room.handlePauseTimer;
  const handleResumeTimer = room.handleResumeTimer;
  const handleResetTimer = room.handleResetTimer;

  const [isOpen, setIsOpen] = useState(false);
  const [remainingSec, setRemainingSec] = useState(() => {
    if (roomTimer.isRunning && roomTimer.endsAt) {
      return Math.max(0, Math.round((roomTimer.endsAt - Date.now()) / 1000));
    }
    return roomTimer.remainingSeconds || roomTimer.durationMinutes * 60;
  });

  const [showCheckInModal, setShowCheckInModal] = useState(false);
  const popoverRef = useRef(null);
  const prevEndsAtRef = useRef(roomTimer.endsAt);

  // Sync remaining seconds with high accuracy target-timestamp countdown
  useEffect(() => {
    if (!roomTimer.isRunning || !roomTimer.endsAt) {
      setRemainingSec(roomTimer.remainingSeconds ?? roomTimer.durationMinutes * 60);
      return;
    }

    const updateRemaining = () => {
      const now = Date.now();
      const diffSec = Math.max(0, Math.round((roomTimer.endsAt - now) / 1000));
      setRemainingSec(diffSec);

      // Trigger sprint completion alert when reaching 00:00
      if (diffSec <= 0 && prevEndsAtRef.current === roomTimer.endsAt) {
        prevEndsAtRef.current = null;
        playChime(roomTimer.mode === 'break');
        if (roomTimer.mode === 'focus') {
          setShowCheckInModal(true);
        }
      }
    };

    updateRemaining();
    const interval = setInterval(updateRemaining, 1000);
    return () => clearInterval(interval);
  }, [roomTimer.isRunning, roomTimer.endsAt, roomTimer.remainingSeconds, roomTimer.durationMinutes, roomTimer.mode]);

  useEffect(() => {
    prevEndsAtRef.current = roomTimer.endsAt;
  }, [roomTimer.endsAt]);

  // Click outside listener to dismiss popover menu
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  // Format seconds to mm:ss
  const minutes = Math.floor(remainingSec / 60);
  const seconds = remainingSec % 60;
  const formattedTime = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;

  const isFocus = roomTimer.mode === 'focus';

  return (
    <div className="relative shrink-0" ref={popoverRef}>
      {/* 1. MINIMALIST TIMER PILL IN HEADER */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer shadow-2xs select-none ${
          isFocus
            ? roomTimer.isRunning
              ? 'bg-amber-500/10 border-amber-500/40 text-amber-600 dark:text-amber-400 hover:bg-amber-500/15'
              : 'bg-[var(--color-surface-secondary)] border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            : roomTimer.isRunning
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
        {roomTimer.isRunning && (
          <span
            className={`w-1.5 h-1.5 rounded-full animate-ping ${
              isFocus ? 'bg-amber-500' : 'bg-emerald-500'
            }`}
          />
        )}
      </button>

      {/* 2. COMPACT DROPDOWN POPOVER CONTROLS */}
      {isOpen && (
        <div className="absolute top-10 sm:top-12 left-1/2 -translate-x-1/2 sm:left-0 sm:translate-x-0 w-64 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl shadow-xl p-3.5 z-50 animate-in fade-in zoom-in-95 duration-150 select-none">
          {/* Header & Mode Status */}
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-[var(--color-border)]">
            <div className="flex items-center gap-1.5">
              <span className="text-sm">{isFocus ? '🔥' : '☕'}</span>
              <span className="font-heading font-bold text-xs text-[var(--color-text-primary)]">
                {isFocus ? 'Focus Sprint' : 'Break Time'}
              </span>
            </div>
            <span
              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                roomTimer.isRunning
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-gray-500/15 text-gray-500'
              }`}
            >
              {roomTimer.isRunning ? 'Running' : 'Paused'}
            </span>
          </div>

          {/* Time Display */}
          <div className="text-center py-2">
            <span className="font-mono text-3xl font-extrabold tracking-tight text-[var(--color-text-primary)]">
              {formattedTime}
            </span>
            <p className="text-[10px] text-[var(--color-text-secondary)] mt-0.5">
              Synced across all room participants
            </p>
          </div>

          {/* Main Action Buttons */}
          <div className="flex items-center gap-2 pt-2">
            {roomTimer.isRunning ? (
              <button
                type="button"
                onClick={() => handlePauseTimer?.()}
                className="flex-1 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs transition-colors shadow-2xs flex items-center justify-center gap-1 cursor-pointer"
              >
                <span>⏸</span>
                <span>Pause</span>
              </button>
            ) : roomTimer.endsAt === null && remainingSec < roomTimer.durationMinutes * 60 ? (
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
                onClick={() => handleStartTimer?.(roomTimer.durationMinutes || 25, roomTimer.mode || 'focus')}
                className="flex-1 py-1.5 rounded-xl bg-[var(--color-brand)] hover:bg-[var(--color-brand-hover)] text-white font-bold text-xs transition-colors shadow-2xs flex items-center justify-center gap-1 cursor-pointer"
              >
                <span>▶</span>
                <span>Start</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleResetTimer?.(roomTimer.durationMinutes || 25, roomTimer.mode || 'focus')}
              className="px-2.5 py-1.5 rounded-xl border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-all cursor-pointer"
              title="Reset Timer"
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
                className={`py-1 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                  isFocus && roomTimer.durationMinutes === 25
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold border border-amber-500/30'
                    : 'bg-[var(--color-surface-secondary)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                🔥 25m Focus
              </button>
              <button
                type="button"
                onClick={() => handleStartTimer?.(50, 'focus')}
                className={`py-1 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                  isFocus && roomTimer.durationMinutes === 50
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold border border-amber-500/30'
                    : 'bg-[var(--color-surface-secondary)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                🔥 50m Deep
              </button>
              <button
                type="button"
                onClick={() => handleStartTimer?.(5, 'break')}
                className={`py-1 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                  !isFocus && roomTimer.durationMinutes === 5
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/30'
                    : 'bg-[var(--color-surface-secondary)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                ☕ 5m Break
              </button>
              <button
                type="button"
                onClick={() => handleStartTimer?.(15, 'break')}
                className={`py-1 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                  !isFocus && roomTimer.durationMinutes === 15
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/30'
                    : 'bg-[var(--color-surface-secondary)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                ☕ 15m Break
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. SPRINT CHECK-IN CELEBRATION MODAL */}
      {showCheckInModal && (
        <div className="fixed inset-0 z-[100005] flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="max-w-sm w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl p-6 shadow-2xl space-y-4 text-center animate-in zoom-in-95 duration-200">
            <div className="w-14 h-14 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto text-2xl shadow-inner">
              🎉
            </div>
            <div className="space-y-1">
              <h3 className="font-heading font-extrabold text-base text-[var(--color-text-primary)]">
                Focus Sprint Completed!
              </h3>
              <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
                Great job staying in the zone. Would you like to start a 5-minute breather with the room?
              </p>
            </div>
            <div className="pt-2 flex flex-col gap-2">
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
              <button
                type="button"
                onClick={() => setShowCheckInModal(false)}
                className="w-full py-2 rounded-xl border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] transition-all cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
