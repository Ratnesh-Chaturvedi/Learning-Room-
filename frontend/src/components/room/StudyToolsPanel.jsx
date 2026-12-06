import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useRoom } from '../../context/RoomContext';
import RoomPomodoro from './RoomPomodoro';
import DoubtBoard from '../doubt/DoubtBoard';
import DeskStatusMenu from './DeskStatusMenu';
import GoalsWidget from '../dashboard/GoalsWidget';

const TABS = [
  { id: 'timer', label: 'Timer', icon: '⏱️' },
  { id: 'doubts', label: 'Doubts', icon: '❓' },
  { id: 'status', label: 'Status', icon: '✨' },
  { id: 'goals', label: 'Goals', icon: '🎯' },
];

/**
 * Unified single Study Tools drawer/popover housing Tools 1–4
 * (Pomodoro Timer, Doubt Board, Desk Status, and Study Goals)
 * so the room header remains clean and uncluttered.
 */
export default function StudyToolsPanel() {
  const {
    isToolsOpen,
    setIsToolsOpen,
    activeToolsTab = 'timer',
    setActiveToolsTab,
    pendingDoubtCount = 0,
    deskStatus = '',
    roomTimer,
  } = useRoom() || {};

  const panelRef = useRef(null);

  useEffect(() => {
    if (!isToolsOpen) return;

    const handleOutside = (e) => {
      if (e.target?.closest?.('[data-tools-toggle="true"]')) {
        return;
      }
      if (panelRef.current && !panelRef.current.contains(e.target)) {
        setIsToolsOpen?.(false);
      }
    };

    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setIsToolsOpen?.(false);
      }
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isToolsOpen, setIsToolsOpen]);

  const portalTarget = typeof document !== 'undefined' ? document.body : null;
  if (!isToolsOpen || !portalTarget) return null;

  return createPortal(
    <div
      role="dialog"
      aria-label="Study Tools"
      className="fixed inset-0 sm:inset-auto sm:top-20 sm:right-4 z-[100001] flex items-end sm:items-start justify-center sm:justify-end pointer-events-none animate-in fade-in duration-150"
    >
      {/* Mobile backdrop */}
      <div
        onClick={() => setIsToolsOpen?.(false)}
        className="fixed inset-0 bg-black/45 backdrop-blur-xs sm:hidden pointer-events-auto"
        aria-hidden="true"
      />

      <div
        ref={panelRef}
        className="relative w-full sm:w-[390px] max-w-full sm:max-w-[calc(100vw-2rem)] max-h-[85dvh] sm:max-h-[78vh] bg-[var(--color-surface)]/95 backdrop-blur-xl border-t sm:border border-[var(--color-border)] rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden pointer-events-auto"
      >
        {/* Mobile grab handle */}
        <div className="w-12 h-1.5 bg-gray-300 dark:bg-gray-600 rounded-full mx-auto my-2 sm:hidden shrink-0" />

        {/* Unified Header */}
        <div className="px-4 py-3 border-b border-[var(--color-border)] bg-[var(--color-surface-secondary)]/80 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-base">🧰</span>
            <h3 className="font-heading font-extrabold text-sm text-[var(--color-text-primary)]">
              Study Tools
            </h3>
          </div>

          <button
            type="button"
            onClick={() => setIsToolsOpen?.(false)}
            className="w-7 h-7 rounded-full flex items-center justify-center text-xs text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
            title="Close Study Tools"
            aria-label="Close Study Tools"
          >
            ✕
          </button>
        </div>

        {/* Single Segmented Tab Switcher */}
        <div className="px-3 py-2 border-b border-[var(--color-border)] bg-[var(--color-surface)] grid grid-cols-4 gap-1 shrink-0">
          {TABS.map((tab) => {
            const isActive = activeToolsTab === tab.id;
            const showTimerDot = tab.id === 'timer' && roomTimer?.isRunning;
            const showDoubtsBadge = tab.id === 'doubts' && pendingDoubtCount > 0;
            const showStatusDot = tab.id === 'status' && Boolean(deskStatus);

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveToolsTab?.(tab.id)}
                className={`relative flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[var(--color-brand)] text-white shadow-xs'
                    : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
                {showTimerDot && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isActive ? 'bg-white' : 'bg-emerald-500 animate-pulse'
                    }`}
                  />
                )}
                {showDoubtsBadge && (
                  <span
                    className={`px-1 min-w-4 h-4 rounded-full text-[9px] font-extrabold flex items-center justify-center ${
                      isActive ? 'bg-white text-[var(--color-brand)]' : 'bg-amber-500 text-white'
                    }`}
                  >
                    {pendingDoubtCount}
                  </span>
                )}
                {showStatusDot && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isActive ? 'bg-white' : 'bg-[var(--color-brand)]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Active Tool Content */}
        <div className="flex-1 overflow-y-auto custom-scrollbar">
          {activeToolsTab === 'timer' && <RoomPomodoro embedded />}
          {activeToolsTab === 'doubts' && <DoubtBoard embedded />}
          {activeToolsTab === 'status' && <DeskStatusMenu embedded />}
          {activeToolsTab === 'goals' && (
            <div className="p-2">
              <GoalsWidget variant="todo" />
            </div>
          )}
        </div>
      </div>
    </div>,
    portalTarget
  );
}
