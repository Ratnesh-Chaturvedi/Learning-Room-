export const DESK_STATUS_PRESETS = [
  {
    id: 'coding',
    label: '💻 Coding in IDE',
    emoji: '💻',
    shortLabel: 'Coding',
    dotClass: 'bg-blue-500',
    signClass: 'bg-blue-500/95 text-white border-blue-300/60',
    pillClass:
      'bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30',
  },
  {
    id: 'reading',
    label: '📖 Reading Docs',
    emoji: '📖',
    shortLabel: 'Reading',
    dotClass: 'bg-emerald-500',
    signClass: 'bg-emerald-500/95 text-white border-emerald-300/60',
    pillClass:
      'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30',
  },
  {
    id: 'solving',
    label: '🧩 Solving Problems',
    emoji: '🧩',
    shortLabel: 'Solving',
    dotClass: 'bg-amber-500',
    signClass: 'bg-amber-500/95 text-white border-amber-300/60',
    pillClass:
      'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30',
  },
  {
    id: 'focus',
    label: '🎧 Deep Focus - Muted',
    emoji: '🎧',
    shortLabel: 'Focus',
    dotClass: 'bg-violet-500',
    signClass: 'bg-violet-500/95 text-white border-violet-300/60',
    pillClass:
      'bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/30',
  },
];

const FALLBACK_STATUS_META = {
  id: 'custom',
  label: '',
  emoji: '✨',
  shortLabel: 'Active',
  dotClass: 'bg-slate-500',
  signClass: 'bg-slate-600/95 text-white border-slate-400/50',
  pillClass:
    'bg-slate-500/15 text-slate-700 dark:text-slate-300 border border-slate-500/30',
};

export function getDeskStatusMeta(status) {
  if (!status || typeof status !== 'string') return null;
  const clean = status.trim();
  if (!clean) return null;

  const exact = DESK_STATUS_PRESETS.find((p) => p.label === clean);
  if (exact) return exact;

  const lower = clean.toLowerCase();
  if (lower.includes('cod')) return DESK_STATUS_PRESETS[0];
  if (lower.includes('read') || lower.includes('doc')) return DESK_STATUS_PRESETS[1];
  if (lower.includes('solv') || lower.includes('prob')) return DESK_STATUS_PRESETS[2];
  if (lower.includes('focus') || lower.includes('mut')) return DESK_STATUS_PRESETS[3];

  const firstToken = clean.split(' ')[0];
  return {
    ...FALLBACK_STATUS_META,
    label: clean,
    emoji: firstToken && firstToken.length <= 3 ? firstToken : '✨',
  };
}
