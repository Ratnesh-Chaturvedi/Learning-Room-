import React, { useState, useMemo } from 'react';
import { useRoom } from '../../context/RoomContext';

/**
 * Tool 2: Dedicated Doubt Board (isolated from SideChat.jsx).
 * Keeps academic questions and blockers structured and visible,
 * and surfaces open doubts automatically when Pomodoro enters Break Mode.
 */
export default function DoubtBoard({ embedded = false }) {
  const {
    isDoubtBoardOpen,
    setIsDoubtBoardOpen,
    doubts = [],
    handleAddDoubt,
    handleResolveDoubt,
    handleDeleteDoubt,
    currentUser,
    isHost,
    roomTimer,
  } = useRoom() || {};

  const [questionText, setQuestionText] = useState('');
  const [filter, setFilter] = useState('all'); // 'all' | 'pending' | 'resolved'

  const pendingCount = useMemo(
    () => doubts.filter((d) => d.status === 'pending').length,
    [doubts]
  );
  const resolvedCount = useMemo(
    () => doubts.filter((d) => d.status === 'resolved').length,
    [doubts]
  );

  const filteredDoubts = useMemo(() => {
    if (filter === 'pending') return doubts.filter((d) => d.status === 'pending');
    if (filter === 'resolved') return doubts.filter((d) => d.status === 'resolved');
    return doubts;
  }, [doubts, filter]);

  const isBreakActive = Boolean(roomTimer?.mode === 'break' && roomTimer?.isRunning);

  if (!embedded && !isDoubtBoardOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = questionText.trim();
    if (!trimmed) return;
    handleAddDoubt?.(trimmed);
    setQuestionText('');
  };

  const innerContent = (
    <>
      {/* Break-time callout banner when Pomodoro is in Break Mode */}
      {isBreakActive && pendingCount > 0 && (
        <div className="px-4 py-2.5 bg-emerald-500/10 border-b border-emerald-500/25 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 shrink-0">
          <span className="text-sm">☕</span>
          <span className="font-semibold leading-snug">
            Break Time Discussion: {pendingCount} pending doubt{pendingCount === 1 ? '' : 's'} surfaced for review.
          </span>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="px-3.5 py-2 border-b border-[var(--color-border)] flex items-center gap-1.5 text-[11px] shrink-0">
        {[
          { key: 'all', label: `All (${doubts.length})` },
          { key: 'pending', label: `Pending (${pendingCount})` },
          { key: 'resolved', label: `Resolved (${resolvedCount})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`px-2.5 py-1 rounded-full font-semibold transition-all cursor-pointer ${
              filter === tab.key
                ? 'bg-[var(--color-brand)] text-white shadow-2xs'
                : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Doubt Cards List */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 custom-scrollbar min-h-[180px] max-h-[340px]">
        {filteredDoubts.length === 0 ? (
          <div className="py-8 px-4 text-center space-y-2">
            <div className="w-11 h-11 rounded-full bg-[var(--color-surface-secondary)] flex items-center justify-center mx-auto text-lg">
              💡
            </div>
            <p className="text-xs font-semibold text-[var(--color-text-primary)]">
              {filter === 'pending'
                ? 'No pending doubts right now!'
                : filter === 'resolved'
                ? 'No resolved doubts yet.'
                : 'No doubts posted yet'}
            </p>
            <p className="text-[11px] text-[var(--color-text-secondary)]">
              Post blockers or questions here so they never get buried in chat.
            </p>
          </div>
        ) : (
          filteredDoubts.map((doubt) => {
            const isResolved = doubt.status === 'resolved';
            const canManage = isHost || (currentUser?.id && doubt.author?.id === currentUser.id);
            const timeStr = doubt.createdAt
              ? new Date(doubt.createdAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : '';

            return (
              <div
                key={doubt.id}
                className={`rounded-2xl border p-3 space-y-2 transition-all ${
                  isResolved
                    ? 'bg-emerald-500/5 border-emerald-500/25 opacity-80'
                    : 'bg-[var(--color-surface-secondary)]/70 border-[var(--color-border)] hover:border-amber-500/40'
                }`}
              >
                {/* Card Top: Author + Status Badge */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {doubt.author?.avatar ? (
                      <img
                        src={doubt.author.avatar}
                        alt={doubt.author.name}
                        className="w-6 h-6 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-6 h-6 rounded-full bg-[var(--color-brand)] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                        {(doubt.author?.name || 'C').charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--color-text-primary)] truncate">
                        {doubt.author?.name || 'Collaborator'}
                      </p>
                      {timeStr && (
                        <p className="text-[10px] text-[var(--color-text-secondary)]">{timeStr}</p>
                      )}
                    </div>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                      isResolved
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {isResolved ? 'Resolved ✅' : 'Pending'}
                  </span>
                </div>

                {/* Question Text */}
                <p className="text-xs text-[var(--color-text-primary)] leading-relaxed whitespace-pre-wrap break-words select-text">
                  {doubt.text}
                </p>

                {/* Card Actions */}
                {canManage && (
                  <div className="pt-1.5 border-t border-[var(--color-border)]/70 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleResolveDoubt?.(doubt.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                        isResolved
                          ? 'bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-2xs'
                      }`}
                    >
                      {isResolved ? 'Reopen' : 'Mark Resolved ✅'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteDoubt?.(doubt.id)}
                      className="px-2 py-1 rounded-lg text-[11px] font-semibold text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      title="Delete doubt"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Post New Doubt Form */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-[var(--color-border)] bg-[var(--color-surface)] flex items-center gap-2 shrink-0"
      >
        <input
          type="text"
          value={questionText}
          onChange={(e) => setQuestionText(e.target.value)}
          maxLength={500}
          placeholder="Ask a doubt or share a blocker..."
          className="flex-1 bg-[var(--color-surface-secondary)] border border-[var(--color-border)] rounded-xl px-3 py-2 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)] outline-none focus:border-[var(--color-brand)]"
        />
        <button
          type="submit"
          disabled={!questionText.trim()}
          className="px-3.5 py-2 rounded-xl bg-[var(--color-brand)] hover:bg-[var(--color-brand-hover)] disabled:opacity-40 text-white font-bold text-xs transition-all cursor-pointer shrink-0"
        >
          Post
        </button>
      </form>
    </>
  );

  if (embedded) {
    return <div className="flex flex-col h-full">{innerContent}</div>;
  }

  return (
    <div
      role="dialog"
      aria-label="Doubt Board"
      className="fixed inset-0 sm:inset-auto sm:top-20 sm:left-4 z-[100001] flex items-end sm:items-start justify-center sm:justify-start pointer-events-none animate-in fade-in duration-150"
    >
      {/* Mobile backdrop */}
      <div
        onClick={() => setIsDoubtBoardOpen?.(false)}
        className="fixed inset-0 bg-black/45 backdrop-blur-xs sm:hidden pointer-events-auto"
        aria-hidden="true"
      />

      <div className="relative w-full sm:w-[370px] max-w-full sm:max-w-[calc(100vw-2rem)] max-h-[85dvh] sm:max-h-[75vh] bg-[var(--color-surface)]/95 backdrop-blur-xl border-t sm:border border-[var(--color-border)] rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden pointer-events-auto">
        {/* Mobile handle */}
        <div className="w-12 h-1.5 bg-gray-300 dark:bg-gray-600 rounded-full mx-auto my-2 sm:hidden shrink-0" />

        {/* Header */}
        <div className="px-4 py-3 border-b border-[var(--color-border)] bg-[var(--color-surface-secondary)]/80 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-base">❓</span>
            <h3 className="font-heading font-extrabold text-sm text-[var(--color-text-primary)] truncate">
              Doubt Board
            </h3>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                pendingCount > 0
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {pendingCount} open
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsDoubtBoardOpen?.(false)}
            className="w-7 h-7 rounded-full flex items-center justify-center text-xs text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
            title="Close Doubt Board"
            aria-label="Close Doubt Board"
          >
            ✕
          </button>
        </div>

        {innerContent}
      </div>
    </div>
  );
}
