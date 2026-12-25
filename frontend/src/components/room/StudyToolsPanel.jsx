import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRoom } from '../../context/RoomContext';
import RoomPomodoro from './RoomPomodoro';
import DoubtBoard from '../doubt/DoubtBoard';
import DeskStatusMenu from './DeskStatusMenu';
import GoalsWidget from '../dashboard/GoalsWidget';
import PinnedLinksPanel from './PinnedLinksPanel';
import CodeScratchpad from './CodeScratchpad';

const TABS = [
  { id: 'timer', label: 'Timer', icon: '⏱️' },
  { id: 'doubts', label: 'Doubts', icon: '❓' },
  { id: 'links', label: 'Links', icon: '📌' },
  { id: 'code', label: 'Code', icon: '💻' },
  { id: 'status', label: 'Status', icon: '✨' },
  { id: 'goals', label: 'Goals', icon: '🎯' },
];

const PANEL_WIDTH = 420;

/**
 * Unified single Study Tools floating panel (draggable like SideChat on desktop, bottom sheet on mobile).
 */
export default function StudyToolsPanel() {
  const {
    isToolsOpen,
    setIsToolsOpen,
    activeToolsTab = 'timer',
    setActiveToolsTab,
    pendingDoubtCount = 0,
    resources = [],
    deskStatus = '',
    roomTimer,
  } = useRoom() || {};

  const panelRef = useRef(null);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [pos, setPos] = useState(() => ({
    x: typeof window !== 'undefined' ? Math.max(10, window.innerWidth - PANEL_WIDTH - 16) : 760,
    y: 76,
  }));
  const [isDragging, setIsDragging] = useState(false);
  const isDraggingRef = useRef(false);
  const dragOffsetRef = useRef({ x: 0, y: 0 });
  const rafIdRef = useRef(null);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 640;
      setIsMobile(mobile);
      if (!mobile) {
        setPos((prev) => {
          const maxX = Math.max(10, window.innerWidth - PANEL_WIDTH - 10);
          const maxY = Math.max(60, window.innerHeight - 80);
          return {
            x: Math.min(Math.max(10, prev.x), maxX),
            y: Math.min(Math.max(60, prev.y), maxY),
          };
        });
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (isMobile || !isDragging) return;

    const onPointerMove = (e) => {
      if (!isDraggingRef.current) return;
      const clientX = e.clientX;
      const clientY = e.clientY;
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = requestAnimationFrame(() => {
        const panelWidth = panelRef.current?.offsetWidth || PANEL_WIDTH;
        const maxX = Math.max(10, (window.innerWidth || 1200) - panelWidth - 10);
        const maxY = Math.max(60, (window.innerHeight || 800) - 80);
        setPos({
          x: Math.max(10, Math.min(maxX, clientX - dragOffsetRef.current.x)),
          y: Math.max(60, Math.min(maxY, clientY - dragOffsetRef.current.y)),
        });
      });
    };

    const onPointerUp = () => {
      isDraggingRef.current = false;
      setIsDragging(false);
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
    };
  }, [isDragging, isMobile]);

  useEffect(() => {
    if (!isToolsOpen) return;

    const handleEsc = (e) => {
      if (e.key === 'Escape') setIsToolsOpen?.(false);
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [isToolsOpen, setIsToolsOpen]);

  const handleHeaderPointerDown = (e) => {
    if (isMobile) return;
    if (e.target.closest('button') || e.target.closest('input') || e.target.closest('select')) return;
    e.preventDefault();
    isDraggingRef.current = true;
    setIsDragging(true);
    dragOffsetRef.current = {
      x: e.clientX - pos.x,
      y: e.clientY - pos.y,
    };
  };

  const portalTarget = typeof document !== 'undefined' ? document.body : null;
  if (!isToolsOpen || !portalTarget) return null;

  const tabsNav = (
    <div className="px-3 py-2 border-b border-[var(--color-border)] bg-[var(--color-surface)] grid grid-cols-3 gap-1.5 shrink-0">
      {TABS.map((tab) => {
        const isActive = activeToolsTab === tab.id;
        const showTimerDot = tab.id === 'timer' && roomTimer?.isRunning;
        const showDoubtsBadge = tab.id === 'doubts' && pendingDoubtCount > 0;
        const showLinksBadge = tab.id === 'links' && resources.length > 0;
        const showStatusDot = tab.id === 'status' && Boolean(deskStatus);

        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveToolsTab?.(tab.id)}
            className={`relative flex items-center justify-center gap-1 py-1.5 px-2 rounded-xl text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
              isActive
                ? 'bg-[var(--color-brand)] text-white shadow-xs'
                : 'bg-[var(--color-surface-secondary)]/60 text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            <span className="text-[11px] shrink-0">{tab.icon}</span>
            <span>{tab.label}</span>
            {showTimerDot && (
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  isActive ? 'bg-white' : 'bg-emerald-500 animate-pulse'
                }`}
              />
            )}
            {showDoubtsBadge && (
              <span
                className={`px-1 min-w-4 h-4 rounded-full text-[9px] font-extrabold flex items-center justify-center shrink-0 ${
                  isActive ? 'bg-white text-[var(--color-brand)]' : 'bg-amber-500 text-white'
                }`}
              >
                {pendingDoubtCount}
              </span>
            )}
            {showLinksBadge && (
              <span
                className={`px-1 min-w-4 h-4 rounded-full text-[9px] font-extrabold flex items-center justify-center shrink-0 ${
                  isActive
                    ? 'bg-white text-[var(--color-brand)]'
                    : 'bg-[var(--color-brand)]/15 text-[var(--color-brand)]'
                }`}
              >
                {resources.length}
              </span>
            )}
            {showStatusDot && (
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  isActive ? 'bg-white' : 'bg-[var(--color-brand)]'
                }`}
              />
            )}
          </button>
        );
      })}
    </div>
  );

  const panelBody = (
    <div className="flex-1 overflow-y-auto custom-scrollbar">
      {activeToolsTab === 'timer' && <RoomPomodoro embedded />}
      {activeToolsTab === 'doubts' && <DoubtBoard embedded />}
      {activeToolsTab === 'links' && <PinnedLinksPanel />}
      {activeToolsTab === 'code' && <CodeScratchpad />}
      {activeToolsTab === 'status' && <DeskStatusMenu embedded />}
      {activeToolsTab === 'goals' && (
        <div className="p-2">
          <GoalsWidget variant="todo" />
        </div>
      )}
    </div>
  );

  // Mobile bottom sheet (< 640px)
  if (isMobile) {
    return createPortal(
      <div
        role="dialog"
        aria-label="Study Tools"
        className="fixed inset-0 z-[100001] flex flex-col justify-end pointer-events-none animate-in fade-in duration-150"
      >
        <div
          onClick={() => setIsToolsOpen?.(false)}
          className="fixed inset-0 bg-black/45 backdrop-blur-xs pointer-events-auto"
          aria-hidden="true"
        />
        <div
          ref={panelRef}
          className="relative w-full max-h-[85dvh] bg-[var(--color-surface)]/95 backdrop-blur-xl border-t border-[var(--color-border)] rounded-t-3xl shadow-2xl flex flex-col overflow-hidden pointer-events-auto"
        >
          <div className="w-12 h-1.5 bg-gray-300 dark:bg-gray-600 rounded-full mx-auto my-2 shrink-0" />
          <div className="px-4 py-2.5 border-b border-[var(--color-border)] bg-[var(--color-surface-secondary)]/80 flex items-center justify-between gap-2 shrink-0">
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
          {tabsNav}
          {panelBody}
        </div>
      </div>,
      portalTarget
    );
  }

  // Desktop draggable floating window
  return createPortal(
    <>
      {isDragging && <div className="fixed inset-0 z-[100000] cursor-grabbing select-none" />}
      <div
        ref={panelRef}
        role="dialog"
        aria-label="Study Tools"
        style={{
          left: `${pos.x}px`,
          top: `${pos.y}px`,
          width: `${PANEL_WIDTH}px`,
        }}
        className="fixed z-[100001] max-w-[calc(100vw-20px)] max-h-[calc(100vh-88px)] bg-[var(--color-surface)]/95 backdrop-blur-xl border border-[var(--color-border)] rounded-2xl shadow-2xl flex flex-col overflow-hidden pointer-events-auto"
      >
        {/* Draggable Header */}
        <div
          onPointerDown={handleHeaderPointerDown}
          title="Drag to move Study Tools panel"
          className={`px-4 py-3 border-b border-[var(--color-border)] bg-[var(--color-surface-secondary)]/85 flex items-center justify-between gap-2 shrink-0 select-none ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="opacity-50 text-xs font-mono leading-none" aria-hidden="true">
              ⠿
            </span>
            <span className="text-base">🧰</span>
            <h3 className="font-heading font-extrabold text-sm text-[var(--color-text-primary)] truncate">
              Study Tools
            </h3>
          </div>

          <button
            type="button"
            onClick={() => setIsToolsOpen?.(false)}
            className="w-7 h-7 rounded-full flex items-center justify-center text-xs text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer shrink-0"
            title="Close Study Tools"
            aria-label="Close Study Tools"
          >
            ✕
          </button>
        </div>

        {tabsNav}
        {panelBody}
      </div>
    </>,
    portalTarget
  );
}
