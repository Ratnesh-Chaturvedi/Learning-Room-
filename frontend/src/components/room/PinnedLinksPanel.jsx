import React, { useState } from 'react';
import { useRoom } from '../../context/RoomContext';

const MAX_RESOURCES = 30;

function isValidHttpUrl(raw) {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Tool 3a: Shared Pinned Links / Session Resources panel.
 */
export default function PinnedLinksPanel() {
  const {
    resources = [],
    resourceError = '',
    handleAddResource,
    handleDeleteResource,
    currentUser,
    isHost,
    isSocketConnected = true,
  } = useRoom() || {};

  const [urlInput, setUrlInput] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [localError, setLocalError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleanUrl = urlInput.trim();
    if (!cleanUrl || !isValidHttpUrl(cleanUrl)) {
      setLocalError('Enter a valid http:// or https:// URL.');
      return;
    }
    if (resources.length >= MAX_RESOURCES) {
      setLocalError(`Limit of ${MAX_RESOURCES} pinned links reached.`);
      return;
    }
    setLocalError('');
    handleAddResource?.(cleanUrl, labelInput.trim());
    setUrlInput('');
    setLabelInput('');
  };

  const displayError = localError || resourceError;

  return (
    <div className="flex flex-col h-full">
      <div className="px-3.5 py-2 border-b border-[var(--color-border)] flex items-center justify-between text-[11px] shrink-0">
        <span className="font-bold text-[var(--color-text-secondary)] uppercase tracking-wider text-[10px]">
          Session Links
        </span>
        <span className="font-mono font-bold text-[var(--color-text-secondary)]">
          {resources.length} / {MAX_RESOURCES}
        </span>
      </div>

      {/* Resource List */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-2 custom-scrollbar min-h-[180px] max-h-[300px]">
        {resources.length === 0 ? (
          <div className="py-8 px-4 text-center space-y-1.5">
            <div className="w-10 h-10 rounded-full bg-[var(--color-surface-secondary)] flex items-center justify-center mx-auto text-base">
              📌
            </div>
            <p className="text-xs font-semibold text-[var(--color-text-primary)]">
              No pinned links yet
            </p>
            <p className="text-[11px] text-[var(--color-text-secondary)]">
              Pin problem links, docs, PRs, or slides once so nobody has to ask again.
            </p>
          </div>
        ) : (
          resources.map((item) => {
            const canDelete =
              isHost || (currentUser?.id && item.addedBy?.id === currentUser.id);
            let hostname = item.url;
            try {
              hostname = new URL(item.url).hostname;
            } catch {
              // Keep full URL fallback
            }

            return (
              <div
                key={item.id}
                className="p-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-secondary)]/70 hover:border-[var(--color-brand)]/50 transition-colors flex items-start justify-between gap-2"
              >
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-0 flex-1 space-y-0.5 group"
                >
                  <p className="text-xs font-bold text-[var(--color-text-primary)] group-hover:text-[var(--color-brand)] truncate">
                    {item.label || hostname}
                  </p>
                  <p className="text-[10px] text-[var(--color-brand)] truncate">{hostname}</p>
                  <p className="text-[10px] text-[var(--color-text-secondary)] truncate">
                    Added by {item.addedBy?.name || 'Member'}
                  </p>
                </a>

                {canDelete && (
                  <button
                    type="button"
                    onClick={() => handleDeleteResource?.(item.id)}
                    className="p-1 rounded-lg text-[11px] text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                    title="Remove link"
                    aria-label={`Remove ${item.label || hostname}`}
                  >
                    ✕
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Add Link Form */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-[var(--color-border)] bg-[var(--color-surface)] space-y-2 shrink-0"
      >
        <input
          type="text"
          value={labelInput}
          onChange={(e) => setLabelInput(e.target.value)}
          maxLength={80}
          disabled={!isSocketConnected}
          placeholder="Label (optional, e.g. LeetCode #200)"
          className="w-full bg-[var(--color-surface-secondary)] border border-[var(--color-border)] rounded-xl px-3 py-1.5 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)] outline-none focus:border-[var(--color-brand)] disabled:opacity-50"
        />
        <div className="flex items-center gap-2">
          <input
            type="url"
            value={urlInput}
            onChange={(e) => {
              setUrlInput(e.target.value);
              if (localError) setLocalError('');
            }}
            maxLength={500}
            disabled={!isSocketConnected}
            placeholder="https://..."
            className="flex-1 bg-[var(--color-surface-secondary)] border border-[var(--color-border)] rounded-xl px-3 py-2 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)] outline-none focus:border-[var(--color-brand)] disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!urlInput.trim() || !isSocketConnected || resources.length >= MAX_RESOURCES}
            className="px-3.5 py-2 rounded-xl bg-[var(--color-brand)] hover:bg-[var(--color-brand-hover)] disabled:opacity-40 text-white font-bold text-xs transition-all cursor-pointer shrink-0"
          >
            Pin
          </button>
        </div>
        {displayError && (
          <p className="text-[10px] font-semibold text-rose-500">{displayError}</p>
        )}
      </form>
    </div>
  );
}
