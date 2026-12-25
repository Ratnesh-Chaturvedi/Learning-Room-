import React, { useState, useEffect, useRef } from 'react';
import { useRoom } from '../../context/RoomContext';

const MAX_CHARS = 50_000;

/**
 * Tool 3b: Lightweight live-synced Shared Code Scratchpad (language-agnostic code area).
 */
export default function CodeScratchpad() {
  const {
    roomId,
    scratchpad,
    handleUpdateScratchpad,
    currentUser,
    isSocketConnected = true,
  } = useRoom() || {};

  // Local draft overrides synced scratchpad only while user is actively editing
  const [draft, setDraft] = useState(null);
  const [copied, setCopied] = useState(false);

  const emitTimeoutRef = useRef(null);
  const draftSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      if (emitTimeoutRef.current) clearTimeout(emitTimeoutRef.current);
    };
  }, []);

  const displayContent = draft ? draft.content : scratchpad?.content || '';

  const hasRemoteConflict = Boolean(
    draft &&
      scratchpad?.updatedAt &&
      scratchpad.updatedAt !== draft.baseUpdatedAt &&
      scratchpad.updatedBy?.id !== currentUser?.id &&
      scratchpad.content !== draft.content
  );

  const scheduleEmit = (nextContent, seq) => {
    if (emitTimeoutRef.current) clearTimeout(emitTimeoutRef.current);
    emitTimeoutRef.current = setTimeout(() => {
      handleUpdateScratchpad?.({ content: nextContent });
      // Release local override only if user has not typed again since this emit
      if (draftSeqRef.current === seq) {
        setDraft((prev) => (prev && prev.content === nextContent ? null : prev));
      }
    }, 350);
  };

  const applyLocalEdit = (nextContent) => {
    const seq = ++draftSeqRef.current;
    const baseUpdatedAt = draft ? draft.baseUpdatedAt : scratchpad?.updatedAt || '';
    setDraft({ content: nextContent, baseUpdatedAt });
    scheduleEmit(nextContent, seq);
  };

  const handleContentChange = (e) => {
    const next = e.target.value.slice(0, MAX_CHARS);
    applyLocalEdit(next);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = `${displayContent.slice(0, start)}  ${displayContent.slice(end)}`.slice(0, MAX_CHARS);
      applyLocalEdit(next);
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + 2;
      });
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(displayContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownload = () => {
    if (!displayContent) return;
    const safeCode = (roomId || 'session').replace(/[^a-zA-Z0-9_-]/g, '');
    const blob = new Blob([displayContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeCode}-code.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col h-full p-3 space-y-2">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
          Shared Code
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopy}
            disabled={!displayContent}
            className="px-2 py-1 rounded-lg border border-[var(--color-border)] text-[10px] font-bold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] disabled:opacity-40 cursor-pointer"
          >
            {copied ? '✓ Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={!displayContent}
            className="px-2 py-1 rounded-lg border border-[var(--color-border)] text-[10px] font-bold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] disabled:opacity-40 cursor-pointer"
          >
            ↓ Save
          </button>
        </div>
      </div>

      {hasRemoteConflict && (
        <div className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-between gap-2 text-[10px] text-amber-700 dark:text-amber-300">
          <span className="truncate font-semibold">
            Updated by {scratchpad.updatedBy?.name || 'a peer'}
          </span>
          <button
            type="button"
            onClick={() => {
              if (emitTimeoutRef.current) clearTimeout(emitTimeoutRef.current);
              setDraft(null);
            }}
            className="font-bold underline cursor-pointer shrink-0"
          >
            Load
          </button>
        </div>
      )}

      {/* Editor */}
      <textarea
        value={displayContent}
        onChange={handleContentChange}
        onKeyDown={handleKeyDown}
        spellCheck={false}
        disabled={!isSocketConnected}
        placeholder="// Paste or write code, queries, or notes here..."
        className="w-full min-h-[260px] flex-1 bg-[#14161D] text-[#E6E8EE] border border-[var(--color-border)] rounded-xl p-3 font-mono text-xs leading-relaxed outline-none focus:border-[var(--color-brand)] resize-y disabled:opacity-60 select-text"
      />

      {/* Status Footer */}
      <div className="flex items-center justify-between text-[10px] text-[var(--color-text-secondary)] shrink-0">
        <span className="truncate">
          {scratchpad?.updatedBy?.name
            ? `Last edited by ${scratchpad.updatedBy.name}`
            : 'Live-synced with everyone in the room'}
        </span>
        <span className="font-mono shrink-0">
          {displayContent.length.toLocaleString()} / {MAX_CHARS.toLocaleString()}
        </span>
      </div>
    </div>
  );
}
