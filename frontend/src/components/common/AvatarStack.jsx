import React from 'react';
import { ratneshAvatar } from '../../assets';

// User avatar cluster with initials, count badge, and Tool 3 Desk Status hover tooltips
export default function AvatarStack({
  showLeadUser = true,
  leadAvatar = ratneshAvatar,
  leadAlt = 'user',
  leadStatus = '',
  avatars = [
    { label: 'A', bg: 'bg-purple-200 text-purple-700' },
    { label: 'R', bg: 'bg-amber-200 text-amber-700' },
    { label: 'S', bg: 'bg-emerald-200 text-emerald-700' },
  ],
  extraCount = '',
  size = 'md', // 'sm' | 'md'
  onClick,
  title,
}) {
  const sizeClasses = size === 'sm' ? 'w-5 h-5 text-[9px]' : 'w-6 h-6 text-[10px]';

  const defaultAvatars = [
    { label: 'A', bg: 'bg-purple-200 text-purple-700' },
    { label: 'R', bg: 'bg-amber-200 text-amber-700' },
    { label: 'S', bg: 'bg-emerald-200 text-emerald-700' },
  ];

  const items = Array.isArray(avatars) ? avatars : defaultAvatars;

  const renderBadgeDot = (status) => {
    if (!status) return null;
    return (
      <span
        className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-400 ring-1 ring-[var(--color-surface)]"
        aria-hidden="true"
      />
    );
  };

  return (
    <div
      onClick={onClick}
      title={title}
      className={`flex items-center -space-x-1.5 shrink-0 select-none ${
        onClick ? 'cursor-pointer hover:opacity-90 transition-opacity' : ''
      }`}
    >
      {showLeadUser && (
        <div
          className="relative group"
          title={leadStatus ? `${leadAlt} • ${leadStatus}` : leadAlt}
        >
          {leadAvatar ? (
            <img
              src={leadAvatar}
              alt={leadAlt}
              className={`${sizeClasses} rounded-full ring-2 ring-[var(--color-surface)] object-cover shadow-xs`}
            />
          ) : (
            <div
              className={`${sizeClasses} rounded-full bg-[#543FE3] text-white ring-2 ring-[var(--color-surface)] flex items-center justify-center font-bold shadow-xs`}
            >
              {(leadAlt || 'Y').charAt(0).toUpperCase()}
            </div>
          )}
          {renderBadgeDot(leadStatus)}
        </div>
      )}

      {items.map((av, idx) => {
        const displayName = av.name || av.label || 'Collaborator';
        const statusText = av.deskStatus || av.status || '';
        const tooltip = statusText
          ? `${displayName} • ${statusText}`
          : av.tooltip || displayName;

        return (
          <div key={av.id || av.socketId || idx} className="relative group" title={tooltip}>
            {av.avatar ? (
              <img
                src={av.avatar}
                alt={displayName}
                className={`${sizeClasses} rounded-full ring-2 ring-[var(--color-surface)] object-cover shadow-xs`}
              />
            ) : (
              <div
                className={`${sizeClasses} rounded-full ring-2 ring-[var(--color-surface)] flex items-center justify-center font-bold shadow-xs ${
                  av.bg || 'bg-[#3B82F6] text-white'
                }`}
              >
                {av.label || displayName.charAt(0).toUpperCase()}
              </div>
            )}
            {renderBadgeDot(statusText)}
          </div>
        );
      })}

      {extraCount && (
        <div
          className={`${sizeClasses} rounded-full bg-[var(--color-brand)] text-white ring-2 ring-[var(--color-surface)] flex items-center justify-center font-bold`}
        >
          {extraCount}
        </div>
      )}
    </div>
  );
}
