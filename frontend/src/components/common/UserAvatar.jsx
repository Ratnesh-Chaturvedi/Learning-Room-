import React from 'react';

export default function UserAvatar({
  src,
  name = 'Collaborator',
  alt,
  className = 'w-8 h-8 rounded-full',
  fallbackBg = 'bg-[var(--color-brand)] text-white',
  textSize = 'text-xs',
  title,
}) {
  const initial = (name || 'C').charAt(0).toUpperCase();
  if (src) {
    return (
      <img
        src={src}
        alt={alt ?? name}
        title={title}
        className={`${className} object-cover shrink-0`}
      />
    );
  }
  return (
    <div
      title={title}
      className={`${className} ${fallbackBg} ${textSize} font-bold flex items-center justify-center shrink-0`}
    >
      {initial}
    </div>
  );
}
