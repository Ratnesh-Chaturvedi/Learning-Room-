import React from 'react';
import { useRoom } from '../../context/RoomContext';

/**
 * Tool 4: Goal Celebrations & Interactive High-Five Toasts.
 * Uses pointer-events-none wrapper so it never blocks Excalidraw canvas interaction.
 */
export default function GoalCelebrationToasts() {
  const { goalToasts = [], dismissGoalToast, handleSendHighFive } = useRoom() || {};

  if (!goalToasts.length) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 sm:bottom-6 right-4 z-[100002] flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)] sm:w-80 pointer-events-none"
    >
      {goalToasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto bg-[var(--color-surface)]/95 backdrop-blur-xl border border-amber-400/50 dark:border-amber-500/40 rounded-2xl shadow-2xl p-3.5 flex flex-col gap-2.5 animate-in slide-in-from-right-4 duration-200"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center text-base shrink-0">
                🎉
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--color-text-primary)] leading-snug break-words">
                  {toast.user?.name || 'Collaborator'} completed:{' '}
                  <span className="text-[var(--color-brand)]">“{toast.goalTitle}”</span>!
                </p>
                <p className="text-[10px] text-[var(--color-text-secondary)] mt-0.5">
                  Send a live high-five to celebrate
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => dismissGoalToast?.(toast.id)}
              className="text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] px-1 cursor-pointer shrink-0"
              aria-label="Dismiss celebration"
            >
              ✕
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => handleSendHighFive?.(toast.id)}
              className="flex-1 py-1.5 px-3 rounded-xl bg-[var(--color-brand)] hover:bg-[var(--color-brand-hover)] active:scale-95 text-white font-bold text-xs transition-all shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>🙌</span>
              <span>High Five</span>
              {toast.highFiveCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-white/20 text-[10px] font-extrabold">
                  {toast.highFiveCount}
                </span>
              )}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
