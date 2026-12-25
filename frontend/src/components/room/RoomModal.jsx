import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { roomApi } from '../../api/room.api';
import { studySunset } from '../../assets';

const MAX_THUMBNAIL_BYTES = 5 * 1024 * 1024;

const CATEGORIES = [
  { value: 'MEETING', label: 'General Meeting' },
  { value: 'STUDY', label: 'Study & Homework' },
  { value: 'CODING', label: 'Coding & Development' },
  { value: 'DESIGN', label: 'UI/UX & Design' },
  { value: 'SCIENCE', label: 'Science & Math' },
  { value: 'LANGUAGES', label: 'Language Practice' },
  { value: 'CUSTOM', label: 'Custom Topic' },
];

// Modal for creating instant/scheduled rooms and joining rooms
export default function RoomModal({ isOpen, onClose, mode = 'create', initialCode = '' }) {
  const navigate = useNavigate();

  // Create Mode state
  const [generatedCode] = useState(() => `LR-${Math.floor(1000 + Math.random() * 9000)}`);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('STUDY');
  const [customCategory, setCustomCategory] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [maxParticipants, setMaxParticipants] = useState(10);
  const [isScheduled, setIsScheduled] = useState(false);
  const [scheduledAt, setScheduledAt] = useState('');
  const [scheduledEndTime, setScheduledEndTime] = useState('');
  const [thumbnailData, setThumbnailData] = useState('');
  const [thumbnailName, setThumbnailName] = useState('');
  const thumbnailInputRef = useRef(null);

  // Join Mode state
  const [roomCodeInput, setRoomCodeInput] = useState(initialCode || '');

  // UI state
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [scheduledSuccess, setScheduledSuccess] = useState(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  if (!isOpen) return null;

  const handleThumbnailChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMessage('Please select a valid image file (JPG, PNG, WEBP, GIF).');
      return;
    }
    if (file.size > MAX_THUMBNAIL_BYTES) {
      setErrorMessage('Thumbnail image must be smaller than 5MB.');
      return;
    }
    setErrorMessage('');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setThumbnailData(reader.result);
        setThumbnailName(file.name);
      }
    };
    reader.onerror = () => setErrorMessage('Failed to read the selected thumbnail image.');
    reader.readAsDataURL(file);
  };

  const handleClearThumbnail = () => {
    setThumbnailData('');
    setThumbnailName('');
    if (thumbnailInputRef.current) {
      thumbnailInputRef.current.value = '';
    }
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMessage('Please enter a room title.');
      return;
    }

    if (category === 'CUSTOM' && !customCategory.trim()) {
      setErrorMessage('Please specify your custom category name.');
      return;
    }

    setIsLoading(true);
    setErrorMessage('');

    try {
      const parsedMax = Number(maxParticipants);
      if (!Number.isInteger(parsedMax) || parsedMax < 2 || parsedMax > 50) {
        setErrorMessage('Room capacity must be a whole number between 2 and 50.');
        setIsLoading(false);
        return;
      }

      const payload = {
        roomCode: generatedCode,
        title: title.trim(),
        description: description.trim() || undefined,
        thumbnail: thumbnailData || undefined,
        category,
        customCategory: category === 'CUSTOM' ? customCategory.trim() : undefined,
        isPrivate,
        maxParticipants: parsedMax,
      };

      let response;
      if (isScheduled) {
        if (!scheduledAt || !scheduledEndTime) {
          setErrorMessage('Please select both start and end times for scheduled rooms.');
          setIsLoading(false);
          return;
        }
        payload.scheduledAt = new Date(scheduledAt).toISOString();
        payload.scheduledEndTime = new Date(scheduledEndTime).toISOString();
        response = await roomApi.scheduleRoom(payload);
      } else {
        response = await roomApi.createInstantRoom(payload);
      }

      const created = response.data?.room || response.data?.data || response.data;
      const inviteToken = response.data?.inviteToken || created?.inviteToken;
      const targetCode = created?.roomCode || generatedCode || created?.id;

      // If scheduled, show confirmation rather than jumping directly into the room
      if (isScheduled) {
        setScheduledSuccess({
          roomCode: targetCode,
          title: payload.title,
          scheduledAt: payload.scheduledAt,
          scheduledEndTime: payload.scheduledEndTime,
          inviteToken,
        });
        return;
      }

      onClose();
      const tokenQuery = inviteToken ? `?token=${encodeURIComponent(inviteToken)}` : '';
      navigate(`/room/${targetCode}${tokenQuery}`);
    } catch (err) {
      setErrorMessage(err.message || 'Failed to create room. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleJoinSubmit = (e) => {
    e.preventDefault();
    if (!roomCodeInput.trim()) {
      setErrorMessage('Please enter a room code or invite link.');
      return;
    }

    let code = roomCodeInput.trim();
    let token = '';

    // If a full URL is pasted (e.g. http://localhost:5173/room/LR-1234?token=abc)
    if (code.includes('/room/')) {
      try {
        const url = new URL(code);
        const pathSegments = url.pathname.split('/');
        code = pathSegments[pathSegments.length - 1];
        token = url.searchParams.get('token') || '';
      } catch {
        const match = code.match(/\/room\/([a-zA-Z0-9_-]+)/);
        if (match) code = match[1];
      }
    }

    onClose();
    const tokenQuery = token ? `?token=${encodeURIComponent(token)}` : '';
    navigate(`/room/${code}${tokenQuery}`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      data-lenis-prevent
    >
      <div
        className="relative w-full max-w-lg rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-2xl p-6 sm:p-7 overflow-hidden transition-all duration-200 max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
        data-lenis-prevent
      >
        {/* Header */}
        <div className="flex items-start justify-between pb-4 border-b border-[var(--color-border)] shrink-0">
          <div>
            <h2 className="font-heading text-xl font-bold text-[var(--color-text-primary)]">
              {mode === 'create' ? 'Create a Learning Room' : 'Join a Learning Room'}
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)] mt-1">
              {mode === 'create'
                ? 'Launch your collaborative whiteboard room with live video, audio, and chat.'
                : 'Enter your room code or invite link to join your study group.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Error message */}
        {errorMessage && (
          <div className="mt-3 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-300 text-xs font-medium shrink-0">
            {errorMessage}
          </div>
        )}

        {/* Form Body */}
        <div className="flex-1 overflow-y-auto pr-1 py-4 space-y-4 custom-scrollbar">
          {scheduledSuccess ? (
            <div className="py-2 px-1 text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto shadow-inner">
                <svg className="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
                  <line x1="16" x2="16" y1="2" y2="6" />
                  <line x1="8" x2="8" y1="2" y2="6" />
                  <line x1="3" x2="21" y1="10" y2="10" />
                </svg>
              </div>
              <div>
                <h3 className="font-heading font-extrabold text-lg text-[var(--color-text-primary)]">
                  Meeting Scheduled!
                </h3>
                <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                  Your meeting has been scheduled and will open at the planned time.
                </p>
              </div>

              <div className="bg-[var(--color-surface-secondary)] border border-[var(--color-border)] rounded-2xl p-4 text-left space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[var(--color-text-secondary)]">Room Code:</span>
                  <span className="font-mono text-xs font-bold text-[var(--color-brand)]">#{scheduledSuccess.roomCode}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[var(--color-text-secondary)]">Starts:</span>
                  <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                    {new Date(scheduledSuccess.scheduledAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[var(--color-text-secondary)]">Ends:</span>
                  <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                    {new Date(scheduledSuccess.scheduledEndTime).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const tokenQuery = scheduledSuccess.inviteToken ? `?token=${encodeURIComponent(scheduledSuccess.inviteToken)}` : '';
                    const url = `${window.location.origin}/room/${scheduledSuccess.roomCode}${tokenQuery}`;
                    navigator.clipboard.writeText(url);
                    setCopiedInvite(true);
                    setTimeout(() => setCopiedInvite(false), 2000);
                  }}
                  className="flex-1 py-2.5 px-4 rounded-full border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-all cursor-pointer"
                >
                  {copiedInvite ? '✓ Link Copied!' : 'Copy Invite Link'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const tokenQuery = scheduledSuccess.inviteToken ? `?token=${encodeURIComponent(scheduledSuccess.inviteToken)}` : '';
                    onClose();
                    navigate(`/room/${scheduledSuccess.roomCode}${tokenQuery}`);
                  }}
                  className="flex-1 py-2.5 px-4 rounded-full bg-[#543FE3] hover:bg-[#4532CD] text-white text-xs font-bold transition-all shadow-md cursor-pointer"
                >
                  View Holding Room →
                </button>
              </div>
            </div>
          ) : mode === 'create' ? (
            <form id="room-form" onSubmit={handleCreateSubmit} className="space-y-4">
              {/* Generated Room Code Badge */}
              <div className="flex items-center justify-between p-3 rounded-2xl bg-[var(--color-surface-secondary)] border border-[var(--color-border)]">
                <div>
                  <span className="text-[10px] uppercase font-bold text-[var(--color-text-secondary)] tracking-wider">
                    Room Code
                  </span>
                  <p className="font-mono font-extrabold text-sm text-[var(--color-brand)]">
                    #{generatedCode}
                  </p>
                </div>
                <span className="text-[10px] font-semibold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 rounded-full border border-emerald-200 dark:border-emerald-800">
                  ⚡ Auto-Generated
                </span>
              </div>

              {/* Room Title */}
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                  Room Title <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Distributed Systems & Algorithms"
                  required
                  className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-secondary)] px-3.5 py-2.5 text-base sm:text-sm text-[var(--color-text-primary)] outline-none focus:border-[var(--color-brand)] focus:ring-2 focus:ring-[var(--color-brand)]/20 transition-all"
                />
              </div>

              {/* Room Thumbnail Upload (YouTube-style 16:9 cover, defaults to built-in cover) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-[var(--color-text-secondary)]">
                    Room Thumbnail <span className="text-[10px] text-gray-400 font-normal">(Optional • 16:9)</span>
                  </label>
                  {thumbnailData && (
                    <button
                      type="button"
                      onClick={handleClearThumbnail}
                      className="text-[11px] font-semibold text-rose-500 hover:underline cursor-pointer"
                    >
                      Use Default
                    </button>
                  )}
                </div>

                <div className="relative aspect-video w-full rounded-2xl overflow-hidden border border-[var(--color-border)] bg-[var(--color-surface-secondary)] group">
                  <img
                    src={thumbnailData || studySunset}
                    alt="Room thumbnail preview"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-black/35 group-hover:bg-black/45 transition-colors flex flex-col items-center justify-center gap-1.5 p-3 text-center">
                    <button
                      type="button"
                      onClick={() => thumbnailInputRef.current?.click()}
                      className="px-3.5 py-1.5 rounded-full bg-white/95 hover:bg-white text-[#18191F] text-xs font-bold shadow-md transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                        <polyline points="17 8 12 3 7 8" />
                        <line x1="12" y1="3" x2="12" y2="15" />
                      </svg>
                      <span>{thumbnailData ? 'Change Thumbnail' : 'Upload Thumbnail'}</span>
                    </button>
                    <span className="text-[10px] font-medium text-white/90 drop-shadow-xs truncate max-w-[90%]">
                      {thumbnailName || 'Default thumbnail will be used if not uploaded (max 5MB)'}
                    </span>
                  </div>
                  <input
                    ref={thumbnailInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={handleThumbnailChange}
                    className="hidden"
                  />
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                  Description <span className="text-[10px] text-gray-400 font-normal">(Optional)</span>
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What is this session about?"
                  className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-secondary)] px-3.5 py-2 text-sm text-[var(--color-text-primary)] outline-none focus:border-[var(--color-brand)] focus:ring-2 focus:ring-[var(--color-brand)]/20 transition-all resize-none"
                />
              </div>

              {/* Category Dropdown */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-secondary)] px-3.5 py-2.5 text-sm text-[var(--color-text-primary)] outline-none focus:border-[var(--color-brand)] cursor-pointer"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat.value} value={cat.value}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>

                {category === 'CUSTOM' && (
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                      Custom Category <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value)}
                      placeholder="e.g. Robotics"
                      required
                      className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-secondary)] px-3.5 py-2.5 text-sm text-[var(--color-text-primary)] outline-none focus:border-[var(--color-brand)]"
                    />
                  </div>
                )}
              </div>

              {/* Room Size / Capacity Limit (Range 2–50, default 10) */}
              <div className="rounded-2xl border border-[var(--color-border)] p-3.5 bg-[var(--color-surface-secondary)] space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <label
                      htmlFor="room-max-participants"
                      className="text-xs font-bold text-[var(--color-text-primary)] block"
                    >
                      Max Participants (Room Size)
                    </label>
                    <p className="text-[11px] text-[var(--color-text-secondary)]">
                      {isPrivate
                        ? 'Requests still reach you; you control who gets admitted.'
                        : 'Public room enforces this cap strictly so calls stay smooth.'}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-xl bg-[#543FE3]/15 text-[#543FE3] dark:text-[#B6A8FF] font-mono font-extrabold text-sm tabular-nums shrink-0">
                    {maxParticipants}
                  </span>
                </div>

                <div className="space-y-1">
                  <input
                    id="room-max-participants"
                    type="range"
                    min={2}
                    max={50}
                    step={1}
                    value={maxParticipants}
                    onChange={(e) => {
                      const next = Math.min(50, Math.max(2, Number(e.target.value) || 10));
                      setMaxParticipants(next);
                    }}
                    className="w-full h-2 rounded-lg appearance-none cursor-pointer accent-[#543FE3] bg-gray-200 dark:bg-gray-700"
                  />
                  <div className="flex items-center justify-between text-[10px] font-mono text-[var(--color-text-secondary)]">
                    <span>Min: 2</span>
                    <span>Default: 10</span>
                    <span>Max: 50</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {[2, 4, 8, 10, 25, 50].map((preset) => {
                    const active = Number(maxParticipants) === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setMaxParticipants(preset)}
                        className={`flex-1 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#543FE3] text-white'
                            : 'bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Privacy Toggle (Public vs Private with Host Knock Approval) */}
              <div className="rounded-2xl border border-[var(--color-border)] p-3.5 bg-[var(--color-surface-secondary)] space-y-2">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-[var(--color-text-primary)] flex items-center gap-1.5">
                      <span>{isPrivate ? 'Private Room' : 'Public Room'}</span>
                    </div>
                    <p className="text-[11px] text-[var(--color-text-secondary)]">
                      {isPrivate
                        ? 'Requires your host approval ("Knock") or a secret invite link.'
                        : 'Anyone with the room code can join directly.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsPrivate(!isPrivate)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                      isPrivate ? 'bg-[#543FE3]' : 'bg-gray-300 dark:bg-gray-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        isPrivate ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Instant vs Scheduled Toggle */}
              <div className="rounded-2xl border border-[var(--color-border)] p-3.5 bg-[var(--color-surface-secondary)] space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-[var(--color-text-primary)]">
                      {isScheduled ? 'Scheduled Meeting' : 'Instant Meeting'}
                    </div>
                    <p className="text-[11px] text-[var(--color-text-secondary)]">
                      {isScheduled
                        ? 'Set start time and auto-expiration deadline.'
                        : 'Starts immediately and stays active while you collaborate.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsScheduled(!isScheduled)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                      isScheduled ? 'bg-[#543FE3]' : 'bg-gray-300 dark:bg-gray-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        isScheduled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {isScheduled && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-[var(--color-border)]/60">
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] mb-1">
                        Starts At
                      </label>
                      <input
                        type="datetime-local"
                        value={scheduledAt}
                        onChange={(e) => setScheduledAt(e.target.value)}
                        className="w-full text-xs rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-2 text-[var(--color-text-primary)] outline-none focus:border-[var(--color-brand)]"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] mb-1">
                        Ends At (Auto-Termination)
                      </label>
                      <input
                        type="datetime-local"
                        value={scheduledEndTime}
                        onChange={(e) => setScheduledEndTime(e.target.value)}
                        className="w-full text-xs rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-2 text-[var(--color-text-primary)] outline-none focus:border-[var(--color-brand)]"
                        required
                      />
                    </div>
                  </div>
                )}
              </div>
            </form>
          ) : (
            <form id="room-form" onSubmit={handleJoinSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1.5">
                  Room Code or Invite Link
                </label>
                <input
                  type="text"
                  value={roomCodeInput}
                  onChange={(e) => setRoomCodeInput(e.target.value)}
                  placeholder="e.g. LR-3921 or paste invite link"
                  autoFocus
                  required
                  className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-secondary)] px-3.5 py-3 text-base sm:text-sm font-mono text-[var(--color-text-primary)] outline-none focus:border-[var(--color-brand)] focus:ring-2 focus:ring-[var(--color-brand)]/20 transition-all"
                />
                <p className="text-[11px] text-[var(--color-text-secondary)] mt-1.5">
                  Tip: You can paste the full URL (including invite tokens) to join private rooms directly.
                </p>
              </div>
            </form>
          )}
        </div>

        {/* Modal Action Footer */}
        {!scheduledSuccess && (
          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-[var(--color-border)] shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-4 py-2 text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="room-form"
              disabled={isLoading}
              className="rounded-full bg-[#543FE3] hover:bg-[#4532CD] text-white px-6 py-2.5 text-xs font-semibold shadow-md hover:shadow-lg disabled:opacity-50 transition-all flex items-center gap-2 cursor-pointer"
            >
              {isLoading ? (
                <>
                  <span className="w-3.5 h-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                  <span>Processing...</span>
                </>
              ) : mode === 'create' ? (
                isScheduled ? 'Schedule Meeting' : 'Launch Room →'
              ) : (
                'Join Room →'
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
