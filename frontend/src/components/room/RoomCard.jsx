import React from 'react';
import AvatarStack from '../common/AvatarStack';

const STATUS_BADGE = {
  live: {
    label: 'Live',
    className: 'bg-emerald-600/90 text-white',
    dot: true,
  },
  scheduled: {
    label: 'Scheduled',
    className: 'bg-blue-600/90 text-white',
    dot: false,
  },
  ended: {
    label: 'Ended',
    className: 'bg-gray-700/90 text-gray-100',
    dot: false,
  },
};

// Horizontal Room Card used on dashboard recent-room previews
export default function RoomCard({
  title,
  subtitle,
  thumbnail,
  status = 'live',
  members = '',
  avatarCount = '',
  avatars = [],
  onJoin,
  buttonText = 'Join Room →',
  className = '',
}) {
  const isEnded = status === 'ended';
  const badge = STATUS_BADGE[status] || STATUS_BADGE.live;

  return (
    <div
      className={`bg-white dark:bg-[#1D1F26] border border-[#EAE5DE] dark:border-[#2D303A] rounded-2xl p-3.5 flex flex-col sm:flex-row gap-3.5 items-start sm:items-center shadow-xs hover:shadow-md transition-shadow select-none ${className}`}
    >
      {thumbnail && (
        <div className="relative w-full sm:w-28 h-24 rounded-xl overflow-hidden shrink-0 bg-[#1C1E25]">
          <img src={thumbnail} alt={title} className={`w-full h-full object-cover ${isEnded ? 'opacity-70 grayscale-[35%]' : ''}`} />
          <span
            className={`absolute top-1.5 left-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold backdrop-blur-xs ${badge.className}`}
          >
            {badge.dot && <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />}
            {badge.label}
          </span>
        </div>
      )}

      <div className="flex-1 min-w-0 space-y-1 w-full">
        <div className="flex items-center justify-between gap-2">
          <h4 className="font-bold text-sm text-[#18191F] dark:text-[#F3F4F6] truncate">
            {title}
          </h4>
          {members && (
            <span className="text-[11px] text-gray-500 dark:text-gray-400 flex items-center gap-1 shrink-0">
              <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
              </svg>
              <span>{members}</span>
            </span>
          )}
        </div>
        {subtitle && (
          <p className="text-xs text-[#5D5F6B] dark:text-[#A0A2B0] truncate">{subtitle}</p>
        )}

        <div className="flex items-center justify-between pt-1">
          {avatars.length > 0 ? (
            <AvatarStack
              showLeadUser={false}
              size="sm"
              avatars={avatars}
              extraCount={avatarCount}
            />
          ) : (
            <span className="text-[11px] text-[var(--color-text-secondary)]">
              {isEnded ? 'Session completed' : 'Ready to join'}
            </span>
          )}

          {isEnded ? (
            <span className="px-3 py-1.5 rounded-full text-xs font-semibold bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400">
              Ended
            </span>
          ) : (
            <button
              type="button"
              onClick={onJoin}
              className="bg-[#543FE3] hover:bg-[#4330C8] active:scale-95 text-white font-medium text-xs px-3 py-1.5 rounded-full transition-all flex items-center gap-1 shadow-2xs cursor-pointer"
            >
              {buttonText}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
