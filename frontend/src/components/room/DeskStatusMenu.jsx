import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useRoom } from '../../context/RoomContext';
import { DESK_STATUS_PRESETS, getDeskStatusMeta } from '../../utils/deskStatus';

const MENU_WIDTH = 224;
const VIEWPORT_MARGIN = 12;

/**
 * Tool 3: Quick Desk Status & Activity Selector popover (portaled to avoid header clipping).
 */
export default function DeskStatusMenu({ compact = false, embedded = false }) {
  const { deskStatus = '', handleUpdateDeskStatus } = useRoom() || {};
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 64, left: 16 });
  const buttonRef = useRef(null);
  const menuRef = useRef(null);

  const updatePos = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn || typeof window === 'undefined') return;
    const rect = btn.getBoundingClientRect();
    const clampedLeft = Math.max(
      VIEWPORT_MARGIN,
      Math.min(rect.left, window.innerWidth - MENU_WIDTH - VIEWPORT_MARGIN)
    );
    setCoords({
      top: Math.round(rect.bottom + 8),
      left: Math.round(clampedLeft),
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onOutside = (e) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target) &&
        buttonRef.current &&
        !buttonRef.current.contains(e.target)
      ) {
        setIsOpen(false);
      }
    };
    const onEsc = (e) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('resize', updatePos);
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('resize', updatePos);
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [isOpen, updatePos]);

  const portalTarget = typeof document !== 'undefined' ? document.body : null;
  const activeEmoji = deskStatus ? deskStatus.split(' ')[0] : '✨';

  const statusListContent = (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between px-1 pb-1">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
          Desk Activity Status
        </span>
        {deskStatus && (
          <span className="text-[10px] font-semibold text-[var(--color-brand)] truncate max-w-[140px]">
            {deskStatus}
          </span>
        )}
      </div>

      {DESK_STATUS_PRESETS.map((preset) => {
        const isSelected = deskStatus === preset.label;
        return (
          <button
            key={preset.id}
            type="button"
            onClick={() => {
              handleUpdateDeskStatus?.(isSelected ? '' : preset.label);
              if (!embedded) setIsOpen(false);
            }}
            className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
              isSelected
                ? 'bg-[var(--color-brand)] text-white'
                : 'bg-[var(--color-surface-secondary)]/70 text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${isSelected ? 'bg-white' : preset.dotClass}`} />
              <span className="truncate">{preset.label}</span>
            </span>
            {isSelected && <span className="text-[10px]">✓</span>}
          </button>
        );
      })}

      {deskStatus && (
        <button
          type="button"
          onClick={() => {
            handleUpdateDeskStatus?.('');
            if (!embedded) setIsOpen(false);
          }}
          className="w-full text-left px-3 py-1.5 mt-1 border-t border-[var(--color-border)] text-[11px] font-semibold text-[var(--color-text-secondary)] hover:text-rose-500 transition-colors cursor-pointer"
        >
          Clear status
        </button>
      )}

      {embedded && (
        <p className="text-[11px] text-[var(--color-text-secondary)] px-1 pt-2 leading-relaxed">
          Peers see your color-coded status sign on screen and your full status inside the Members panel.
        </p>
      )}
    </div>
  );

  if (embedded) {
    return <div className="p-3.5">{statusListContent}</div>;
  }

  const activeMeta = getDeskStatusMeta(deskStatus);

  return (
    <div className="relative shrink-0">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          setIsOpen((prev) => {
            const next = !prev;
            if (next) updatePos();
            return next;
          });
        }}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className={`flex items-center gap-1 rounded-full border text-[11px] font-semibold transition-all cursor-pointer select-none ${
          activeMeta
            ? `${activeMeta.pillClass} px-2 py-1`
            : 'bg-[var(--color-surface-secondary)] border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] px-2 py-1'
        }`}
        title={deskStatus ? `Desk Status: ${deskStatus} (Click to change)` : 'Set your Desk Status'}
      >
        {activeMeta ? (
          <span className={`w-2 h-2 rounded-full ${activeMeta.dotClass}`} />
        ) : null}
        <span>{activeEmoji}</span>
        {!compact && (
          <span className="hidden xl:inline max-w-[115px] truncate">
            {activeMeta ? activeMeta.shortLabel : 'Status'}
          </span>
        )}
      </button>

      {isOpen && portalTarget &&
        createPortal(
          <div
            ref={menuRef}
            role="dialog"
            aria-label="Desk Status Selector"
            style={{
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              width: `${MENU_WIDTH}px`,
            }}
            className="fixed z-[100004] bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl shadow-xl p-2.5 animate-in fade-in zoom-in-95 duration-150 select-none"
          >
            {statusListContent}
          </div>,
          portalTarget
        )}
    </div>
  );
}
