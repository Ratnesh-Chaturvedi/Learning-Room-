import React, { useState, useMemo } from 'react';
import { useRoom } from '../../context/RoomContext';
import UserAvatar from '../common/UserAvatar';

function buildDoubtsMarkdown({ roomId, roomTitle, doubts }) {
  const safeTitle = roomTitle || `Room #${roomId || 'Session'}`;
  const dateStr = new Date().toLocaleString();
  const lines = [
    `# Doubt Board — ${safeTitle}`,
    `- **Room Code:** \`${roomId || 'N/A'}\``,
    `- **Exported:** ${dateStr}`,
    `- **Total Doubts:** ${doubts.length}`,
    '',
  ];

  const pending = doubts.filter((d) => d.status !== 'resolved');
  const resolved = doubts.filter((d) => d.status === 'resolved');

  if (pending.length > 0) {
    lines.push(`## Open / Pending (${pending.length})`, '');
    pending.forEach((d, i) => {
      const votes = d.upvoteCount ?? (Array.isArray(d.upvoterIds) ? d.upvoterIds.length : 0);
      lines.push(
        `### ${i + 1}. ${d.text}`,
        `- **Asked by:** ${d.author?.name || 'Member'} | **Me too:** ${votes}`,
        ''
      );
    });
  }

  if (resolved.length > 0) {
    lines.push(`## Resolved (${resolved.length})`, '');
    resolved.forEach((d, i) => {
      const votes = d.upvoteCount ?? (Array.isArray(d.upvoterIds) ? d.upvoterIds.length : 0);
      lines.push(
        `### ${i + 1}. ${d.text}`,
        `- **Asked by:** ${d.author?.name || 'Member'} | **Me too:** ${votes} | **Resolved by:** ${d.resolvedBy?.name || 'Member'}`,
        ...(d.solutionNote ? ['', `> **Solution:** ${d.solutionNote.replace(/\n/g, '\n> ')}`] : []),
        ''
      );
    });
  }

  return lines.join('\n');
}

/**
 * Tool 2: Doubt Board 2.0 with "Me too" upvotes, priority auto-sort,
 * optional solution notes on resolve, and 1-click Markdown export.
 */
export default function DoubtBoard() {
  const {
    roomId,
    roomTitle,
    doubts = [],
    handleAddDoubt,
    handleUpvoteDoubt,
    handleResolveDoubt,
    handleDeleteDoubt,
    currentUser,
    isHost,
    isSocketConnected = true,
    roomTimer,
  } = useRoom() || {};

  const [questionText, setQuestionText] = useState('');
  const [filter, setFilter] = useState('all'); // 'all' | 'pending' | 'resolved'
  const [resolvingId, setResolvingId] = useState(null);
  const [solutionDraft, setSolutionDraft] = useState('');

  const { pendingCount, resolvedCount, sortedDoubts } = useMemo(() => {
    let pending = 0;
    let resolved = 0;
    for (const d of doubts) {
      if (d.status === 'resolved') resolved += 1;
      else pending += 1;
    }

    const baseList =
      filter === 'pending'
        ? doubts.filter((d) => d.status === 'pending')
        : filter === 'resolved'
        ? doubts.filter((d) => d.status === 'resolved')
        : doubts;

    const getVotes = (d) =>
      typeof d.upvoteCount === 'number'
        ? d.upvoteCount
        : Array.isArray(d.upvoterIds)
        ? d.upvoterIds.length
        : 0;

    // Auto-sort: pending before resolved, highest "Me too" votes first, then oldest first for fairness
    const sorted = [...baseList].sort((a, b) => {
      const aResolved = a.status === 'resolved';
      const bResolved = b.status === 'resolved';
      if (aResolved !== bResolved) return aResolved ? 1 : -1;
      if (!aResolved) {
        const diff = getVotes(b) - getVotes(a);
        if (diff !== 0) return diff;
        return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
      }
      return (
        new Date(b.resolvedAt || b.createdAt || 0).getTime() -
        new Date(a.resolvedAt || a.createdAt || 0).getTime()
      );
    });

    return { pendingCount: pending, resolvedCount: resolved, sortedDoubts: sorted };
  }, [doubts, filter]);

  const isBreakActive = Boolean(roomTimer?.mode === 'break' && roomTimer?.isRunning);

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = questionText.trim();
    if (!trimmed) return;
    handleAddDoubt?.(trimmed);
    setQuestionText('');
  };

  const handleExportMarkdown = () => {
    if (doubts.length === 0) return;
    const markdown = buildDoubtsMarkdown({ roomId, roomTitle, doubts: sortedDoubts.length ? doubts : [] });
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const safeCode = (roomId || 'session').replace(/[^a-zA-Z0-9_-]/g, '');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeCode}-doubts.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleConfirmResolve = (doubtId) => {
    handleResolveDoubt?.(doubtId, solutionDraft.trim());
    setResolvingId(null);
    setSolutionDraft('');
  };

  return (
    <div className="flex flex-col h-full">
      {/* Break-time callout banner when Pomodoro is in Break Mode */}
      {isBreakActive && pendingCount > 0 && (
        <div className="px-4 py-2.5 bg-emerald-500/10 border-b border-emerald-500/25 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 shrink-0">
          <span className="text-sm">☕</span>
          <span className="font-semibold leading-snug">
            Break Time: {pendingCount} pending doubt{pendingCount === 1 ? '' : 's'} sorted by votes.
          </span>
        </div>
      )}

      {/* Filter Tabs + Markdown Export */}
      <div className="px-3.5 py-2 border-b border-[var(--color-border)] flex items-center justify-between gap-1.5 text-[11px] shrink-0">
        <div className="flex items-center gap-1">
          {[
            { key: 'all', label: `All (${doubts.length})` },
            { key: 'pending', label: `Open (${pendingCount})` },
            { key: 'resolved', label: `Done (${resolvedCount})` },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`px-2 py-1 rounded-full font-semibold transition-all cursor-pointer ${
                filter === tab.key
                  ? 'bg-[var(--color-brand)] text-white shadow-2xs'
                  : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleExportMarkdown}
          disabled={doubts.length === 0}
          title="Export all doubts & solutions as Markdown (.md)"
          className="px-2 py-1 rounded-lg border border-[var(--color-border)] text-[10px] font-bold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] disabled:opacity-40 transition-colors cursor-pointer shrink-0"
        >
          ↓ .md
        </button>
      </div>

      {/* Doubt Cards List */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 custom-scrollbar min-h-[180px] max-h-[340px]">
        {sortedDoubts.length === 0 ? (
          <div className="py-8 px-4 text-center space-y-2">
            <div className="w-11 h-11 rounded-full bg-[var(--color-surface-secondary)] flex items-center justify-center mx-auto text-lg">
              💡
            </div>
            <p className="text-xs font-semibold text-[var(--color-text-primary)]">
              {filter === 'pending'
                ? 'No open doubts right now!'
                : filter === 'resolved'
                ? 'No resolved doubts yet.'
                : 'No doubts posted yet'}
            </p>
            <p className="text-[11px] text-[var(--color-text-secondary)]">
              Post blockers here. Peers can click &quot;Me too&quot; to prioritize them.
            </p>
          </div>
        ) : (
          sortedDoubts.map((doubt) => {
            const isResolved = doubt.status === 'resolved';
            const isAuthor = Boolean(currentUser?.id && doubt.author?.id === currentUser.id);
            const canManage = isHost || isAuthor;
            const upvoterIds = Array.isArray(doubt.upvoterIds) ? doubt.upvoterIds : [];
            const voteCount =
              typeof doubt.upvoteCount === 'number' ? doubt.upvoteCount : upvoterIds.length;
            const hasUpvoted = Boolean(currentUser?.id && upvoterIds.includes(currentUser.id));
            const isResolvingThis = resolvingId === doubt.id;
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
                    ? 'bg-emerald-500/5 border-emerald-500/25 opacity-90'
                    : voteCount > 0
                    ? 'bg-[var(--color-surface-secondary)]/85 border-amber-500/45'
                    : 'bg-[var(--color-surface-secondary)]/70 border-[var(--color-border)] hover:border-amber-500/40'
                }`}
              >
                {/* Card Top: Author + Status Badge */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <UserAvatar
                      src={doubt.author?.avatar}
                      name={doubt.author?.name || 'Member'}
                      className="w-6 h-6 rounded-full"
                      textSize="text-[10px]"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--color-text-primary)] truncate">
                        {doubt.author?.name || 'Member'}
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
                    {isResolved ? 'Resolved' : 'Pending'}
                  </span>
                </div>

                {/* Question Text */}
                <p className="text-xs text-[var(--color-text-primary)] leading-relaxed whitespace-pre-wrap break-words select-text">
                  {doubt.text}
                </p>

                {/* Saved Solution Note */}
                {isResolved && doubt.solutionNote && (
                  <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-2.5 space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                      Solution{doubt.resolvedBy?.name ? ` • ${doubt.resolvedBy.name}` : ''}
                    </span>
                    <p className="text-[11px] text-[var(--color-text-primary)] whitespace-pre-wrap break-words select-text leading-relaxed">
                      {doubt.solutionNote}
                    </p>
                  </div>
                )}

                {/* Inline Solution Composer */}
                {isResolvingThis && !isResolved && (
                  <div className="pt-2 border-t border-[var(--color-border)]/70 space-y-2">
                    <textarea
                      rows={2}
                      maxLength={1000}
                      value={solutionDraft}
                      onChange={(e) => setSolutionDraft(e.target.value)}
                      placeholder="Optional solution note, explanation, or link..."
                      autoFocus
                      className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl px-2.5 py-2 text-[11px] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)] outline-none focus:border-emerald-500 resize-none"
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setResolvingId(null);
                          setSolutionDraft('');
                        }}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleConfirmResolve(doubt.id)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Confirm Resolved
                      </button>
                    </div>
                  </div>
                )}

                {/* Card Actions: Me too upvote + Manage buttons */}
                <div className="pt-1.5 border-t border-[var(--color-border)]/70 flex items-center justify-between gap-2">
                  {isAuthor ? (
                    <span
                      className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-secondary)] flex items-center gap-1 select-none"
                      title="You created this doubt"
                    >
                      <span>Me too</span>
                      <span className="font-mono font-bold">{voteCount}</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!isSocketConnected}
                      onClick={() => handleUpvoteDoubt?.(doubt.id)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 disabled:opacity-50 ${
                        hasUpvoted
                          ? 'bg-[var(--color-brand)] text-white shadow-2xs'
                          : 'bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-brand)]'
                      }`}
                      title="Click if you have the same doubt"
                    >
                      <span>+1 Me too</span>
                      <span className="font-mono">{voteCount}</span>
                    </button>
                  )}

                  {canManage && !isResolvingThis && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (isResolved) {
                            handleResolveDoubt?.(doubt.id, '');
                          } else {
                            setResolvingId(doubt.id);
                            setSolutionDraft('');
                          }
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                          isResolved
                            ? 'bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-2xs'
                        }`}
                      >
                        {isResolved ? 'Reopen' : 'Resolve'}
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
          disabled={!isSocketConnected}
          placeholder="Ask a doubt or share a blocker..."
          className="flex-1 bg-[var(--color-surface-secondary)] border border-[var(--color-border)] rounded-xl px-3 py-2 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)] outline-none focus:border-[var(--color-brand)] disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!questionText.trim() || !isSocketConnected}
          className="px-3.5 py-2 rounded-xl bg-[var(--color-brand)] hover:bg-[var(--color-brand-hover)] disabled:opacity-40 text-white font-bold text-xs transition-all cursor-pointer shrink-0"
        >
          Post
        </button>
      </form>
    </div>
  );
}
