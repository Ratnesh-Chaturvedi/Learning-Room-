import React from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import ExcalidrawCanvas from '../components/canvas/ExcalidrawCanvas';
import RoomHeader from '../components/room/RoomHeader';
import VideoGalleryModal from '../components/room/VideoGalleryModal';
import ParticipantsModal from '../components/room/ParticipantsModal';
import SideChat from '../components/chat/SideChat';
import StudyToolsPanel from '../components/room/StudyToolsPanel';
import RoomPomodoro from '../components/room/RoomPomodoro';
import GoalCelebrationToasts from '../components/room/GoalCelebrationToasts';
import UserAvatar from '../components/common/UserAvatar';
import { useRoomCountdown } from '../hooks/useRoomCountdown';
import { RoomProvider, useRoom } from '../context/RoomContext';

function LiveTimerOverlayPill({ roomTimer, serverOffsetMs = 0, isHidden = false, onOpen, onHide }) {
  const { remainingSec, formattedTime } = useRoomCountdown(roomTimer, serverOffsetMs);
  const pillRef = React.useRef(null);
  const dragStateRef = React.useRef(null);
  const didDragRef = React.useRef(false);

  const [pos, setPos] = React.useState(() => {
    try {
      const saved = sessionStorage.getItem('learningroom_timer_pos');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
          return parsed;
        }
      }
    } catch {
      // Ignore storage errors
    }
    return null;
  });
  const [dragging, setDragging] = React.useState(false);

  React.useEffect(() => {
    if (!dragging) return;

    const handlePointerMove = (e) => {
      const drag = dragStateRef.current;
      const el = pillRef.current;
      if (!drag || !el) return;

      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (Math.hypot(dx, dy) > 4) {
        didDragRef.current = true;
      }

      const parentRect = el.offsetParent?.getBoundingClientRect();
      const maxX = Math.max(8, (parentRect?.width || window.innerWidth) - el.offsetWidth - 8);
      const maxY = Math.max(8, (parentRect?.height || window.innerHeight) - el.offsetHeight - 8);
      const nextX = Math.min(Math.max(8, drag.originX + dx), maxX);
      const nextY = Math.min(Math.max(8, drag.originY + dy), maxY);
      setPos({ x: nextX, y: nextY });
    };

    const handlePointerUp = () => {
      dragStateRef.current = null;
      setDragging(false);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [dragging]);

  React.useEffect(() => {
    if (!pos || dragging) return;
    try {
      sessionStorage.setItem('learningroom_timer_pos', JSON.stringify(pos));
    } catch {
      // Ignore storage errors
    }
  }, [pos, dragging]);

  const handlePointerDown = (e) => {
    const el = pillRef.current;
    if (!el) return;
    const parentRect = el.offsetParent?.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    didDragRef.current = false;
    dragStateRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: pos ? pos.x : rect.left - (parentRect?.left || 0),
      originY: pos ? pos.y : rect.top - (parentRect?.top || 0),
    };
    setDragging(true);
  };

  const fullDurationSec = (roomTimer?.durationMinutes || 25) * 60;
  const isPaused =
    !roomTimer?.isRunning &&
    roomTimer?.endsAt === null &&
    remainingSec > 0 &&
    (remainingSec < fullDurationSec || Boolean(roomTimer?.startedBy));
  if ((!roomTimer?.isRunning && !isPaused) || isHidden) return null;

  const isBreak = roomTimer.mode === 'break';
  return (
    <div
      ref={pillRef}
      role="group"
      aria-label="Floating Pomodoro Timer"
      data-tools-toggle="true"
      onPointerDown={handlePointerDown}
      style={
        pos
          ? { left: `${pos.x}px`, top: `${pos.y}px` }
          : undefined
      }
      className={`absolute z-30 flex items-center gap-1 sm:gap-1.5 pl-3 pr-1.5 py-1.5 rounded-full text-white text-xs font-bold shadow-lg backdrop-blur-md touch-none select-none ${
        pos ? '' : 'top-3 sm:top-4 left-1/2 -translate-x-1/2'
      } ${dragging ? 'cursor-grabbing scale-[1.03]' : 'cursor-grab transition-colors'} ${
        isPaused
          ? 'bg-amber-600/95 hover:bg-amber-700'
          : isBreak
          ? 'bg-emerald-600/95 hover:bg-emerald-700'
          : 'bg-[#543FE3]/95 hover:bg-[#4330C8]'
      }`}
      title="Drag to move anywhere • Click timer to open"
    >
      <button
        type="button"
        onClick={(e) => {
          if (didDragRef.current) {
            e.preventDefault();
            didDragRef.current = false;
            return;
          }
          onOpen?.();
        }}
        className="flex items-center gap-1.5 sm:gap-2 cursor-inherit"
      >
        <span className="opacity-70 text-[11px] font-mono leading-none" aria-hidden="true">
          ⠿
        </span>
        <span>{isPaused ? '⏸' : isBreak ? '☕' : '🔥'}</span>
        <span className="font-mono tabular-nums tracking-tight">{formattedTime}</span>
        <span className="text-[10px] uppercase tracking-wider opacity-85">
          {isPaused ? 'Paused' : isBreak ? 'Break' : 'Focus'}
        </span>
      </button>
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onHide?.();
        }}
        className="ml-0.5 w-5 h-5 rounded-full flex items-center justify-center text-[11px] leading-none bg-white/15 hover:bg-white/30 transition-colors cursor-pointer shrink-0"
        title="Hide timer from canvas"
        aria-label="Hide timer from canvas"
      >
        ✕
      </button>
    </div>
  );
}

function RoomStatusCard({ glowClass = 'bg-[#543FE3]/10', maxWidth = 'max-w-md', children }) {
  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center p-6 bg-[var(--color-background)] text-center relative overflow-hidden select-none">
      <div className={`absolute w-96 h-96 rounded-full ${glowClass} blur-3xl pointer-events-none`} />
      <div
        className={`relative z-10 ${maxWidth} w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl p-8 shadow-2xl space-y-6 animate-in zoom-in-95 duration-200`}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Inner RoomView component that consumes RoomContext cleanly.
 * Decouples state & signaling orchestration from UI presentation.
 */
class RoomErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[Room Error Boundary] Caught runtime error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }
      return (
        <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-[var(--color-background)] text-center select-none">
          <div className="max-w-md w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded-3xl p-8 shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto text-xl">
              ⚠️
            </div>
            <h3 className="font-heading font-extrabold text-lg text-[var(--color-text-primary)]">
              Room Session Error
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
              {this.state.error?.message || 'An unexpected rendering error occurred inside this room session.'}
            </p>
            <div className="pt-2 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-full border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-all cursor-pointer"
              >
                Reload Room
              </button>
              <button
                type="button"
                onClick={() => (window.location.href = '/dashboard')}
                className="px-4 py-2 rounded-full bg-[var(--color-brand)] text-white text-xs font-semibold shadow-xs hover:bg-[var(--color-brand-hover)] transition-all cursor-pointer"
              >
                Back to Dashboard
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function RemoteAudioTrack({ stream }) {
  const audioRef = React.useRef(null);

  React.useEffect(() => {
    const el = audioRef.current;
    if (!el || !stream) return;

    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    el.muted = false;
    el.volume = 1.0;

    const playAudio = () => {
      if (el) {
        el.muted = false;
        el.volume = 1.0;
        const playPromise = el.play();
        if (playPromise !== undefined) {
          playPromise.catch((err) => {
            // Autoplay blocked: will be unlocked on user interaction
            console.warn('[Audio] Autoplay waiting for user interaction:', err?.name);
          });
        }
      }
    };

    playAudio();

    // Browser Autoplay Policy unlocker: detach once playback starts cleanly
    const cleanupUnlockers = () => {
      window.removeEventListener('click', unlockAutoplay);
      window.removeEventListener('pointerdown', unlockAutoplay);
      window.removeEventListener('keydown', unlockAutoplay);
      window.removeEventListener('touchstart', unlockAutoplay);
    };

    const unlockAutoplay = () => {
      if (!el) return;
      if (!el.paused) {
        cleanupUnlockers();
        return;
      }
      el.play()
        .then(cleanupUnlockers)
        .catch(() => {});
    };

    window.addEventListener('click', unlockAutoplay, { passive: true });
    window.addEventListener('pointerdown', unlockAutoplay, { passive: true });
    window.addEventListener('keydown', unlockAutoplay, { passive: true });
    window.addEventListener('touchstart', unlockAutoplay, { passive: true });

    const handleTrackActive = () => playAudio();
    stream.addEventListener('addtrack', handleTrackActive);
    stream.getAudioTracks().forEach((track) => {
      track.addEventListener('unmute', handleTrackActive);
    });

    return () => {
      cleanupUnlockers();
      stream.removeEventListener('addtrack', handleTrackActive);
      stream.getAudioTracks().forEach((track) => {
        track.removeEventListener('unmute', handleTrackActive);
      });
    };
  }, [stream]);

  return <audio ref={audioRef} autoPlay playsInline />;
}

function ScheduledRoomHoldingScreen({
  scheduledInfo,
  isHost,
  onStartEarly,
  onCopyInvite,
  copiedLink,
  onLeave,
}) {
  const [timeLeft, setTimeLeft] = React.useState('');

  React.useEffect(() => {
    if (!scheduledInfo?.scheduledAt) return;
    const start = new Date(scheduledInfo.scheduledAt).getTime();

    const updateTimer = () => {
      const diff = start - Date.now();
      if (diff <= 0) {
        setTimeLeft('Starting now...');
        return;
      }
      const hours = Math.floor(diff / (1000 * 60 * 60));
      const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const secs = Math.floor((diff % (1000 * 60)) / 1000);
      setTimeLeft(
        `${hours.toString().padStart(2, '0')}h ${mins.toString().padStart(2, '0')}m ${secs.toString().padStart(2, '0')}s`
      );
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [scheduledInfo?.scheduledAt]);

  const formattedStart = scheduledInfo?.scheduledAt
    ? new Date(scheduledInfo.scheduledAt).toLocaleString([], {
        dateStyle: 'full',
        timeStyle: 'short',
      })
    : '';

  const formattedEnd = scheduledInfo?.scheduledEndTime
    ? new Date(scheduledInfo.scheduledEndTime).toLocaleTimeString([], {
        timeStyle: 'short',
      })
    : '';

  return (
    <RoomStatusCard maxWidth="max-w-lg">
        <div className="w-16 h-16 rounded-full bg-[#543FE3]/15 text-[#543FE3] flex items-center justify-center mx-auto shadow-inner">
          <svg className="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
            <line x1="16" x2="16" y1="2" y2="6" />
            <line x1="8" x2="8" y1="2" y2="6" />
            <line x1="3" x2="21" y1="10" y2="10" />
          </svg>
        </div>

        <div className="space-y-2">
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#543FE3]/15 text-[#543FE3] border border-[#543FE3]/30">
            Scheduled Meeting
          </span>
          <h2 className="font-heading font-extrabold text-2xl text-[var(--color-text-primary)] pt-1">
            {scheduledInfo?.title || 'Scheduled Room'}
          </h2>
          <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
            {isHost
              ? 'You scheduled this meeting. It will unlock for all participants at the scheduled start time, or you can start it now.'
              : 'This meeting is scheduled for a future time. It will open automatically when the host starts the meeting.'}
          </p>
        </div>

        {/* Schedule Timing Box */}
        <div className="bg-[var(--color-surface-secondary)] border border-[var(--color-border)] rounded-2xl p-4 text-left space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--color-text-secondary)]">Planned Start:</span>
            <span className="font-bold text-[var(--color-text-primary)]">{formattedStart}</span>
          </div>
          {formattedEnd && (
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--color-text-secondary)]">Auto-Ends At:</span>
              <span className="font-semibold text-[var(--color-text-primary)]">{formattedEnd}</span>
            </div>
          )}
          <div className="pt-2 border-t border-[var(--color-border)] flex items-center justify-between text-xs">
            <span className="text-[var(--color-text-secondary)]">Countdown:</span>
            <span className="font-mono font-extrabold text-[#543FE3] text-sm animate-pulse">
              {timeLeft || 'Calculating...'}
            </span>
          </div>
        </div>

        {/* Action Controls */}
        <div className="space-y-2.5 pt-1">
          {isHost && (
            <button
              type="button"
              onClick={onStartEarly}
              className="w-full py-3 px-4 rounded-xl bg-[#543FE3] hover:bg-[#4330C8] text-white text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>▶</span>
              <span>Start Meeting Now</span>
            </button>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCopyInvite}
              className="flex-1 py-2.5 px-4 rounded-xl border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-all cursor-pointer"
            >
              {copiedLink ? '✓ Copied Link' : 'Copy Invite Link'}
            </button>
            <button
              type="button"
              onClick={onLeave}
              className="flex-1 py-2.5 px-4 rounded-xl border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] transition-all cursor-pointer"
            >
              Dashboard
            </button>
          </div>
        </div>
    </RoomStatusCard>
  );
}

function RoomView() {
  const navigate = useNavigate();
  const {
    roomId,
    socket,
    currentUser,
    isHost,
    remoteStreams,
    isJoinedRoom,
    isKicked,
    kickedReason,
    handleRequestRejoin,
    isWaiting,
    waitingMessage,
    knockRequests,
    handleApproveKnock,
    handleDenyKnock,
    floatingReactions,
    roomTimer,
    timerServerOffsetMs,
    handRaiseToasts = [],
    isToolsOpen,
    activeToolsTab,
    openToolsTab,
    pendingDoubtCount,
    roomTheme,
    isRoomNotFound,
    notFoundMessage,
    isRoomFull,
    roomFullInfo,
    handleRetryJoin,
    isRoomTerminated,
    terminationInfo,
    isRoomScheduled,
    scheduledInfo,
    handleStartScheduledRoomEarly,
    handleCopyInvite,
    copiedLink,
  } = useRoom();

  const isDoubtBoardOpen = Boolean(isToolsOpen && activeToolsTab === 'doubts');
  const [hiddenTimerKey, setHiddenTimerKey] = React.useState(null);
  const timerOverlayKey = roomTimer?.endsAt
    ? `${roomTimer.mode}:${roomTimer.endsAt}`
    : roomTimer?.startedBy
    ? `${roomTimer.mode}:paused:${roomTimer.remainingSeconds ?? ''}`
    : null;
  const isTimerOverlayHidden = Boolean(timerOverlayKey && hiddenTimerKey === timerOverlayKey);

  // ROOM NOT FOUND OVERLAY (When room code does not exist)
  if (isRoomNotFound) {
    return (
      <RoomStatusCard glowClass="bg-amber-500/10">
          <div className="w-16 h-16 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto shadow-inner">
            <svg className="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
          </div>

          <div className="space-y-2">
            <h2 className="font-heading font-extrabold text-xl text-[var(--color-text-primary)]">
              Room Not Found
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
              {notFoundMessage || `The room '${roomId}' does not exist or has already been removed.`}
            </p>
            <p className="text-[11px] text-[var(--color-text-secondary)]/70">
              Please verify the room code or ask the host for an updated invite link.
            </p>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="w-full py-2.5 px-4 rounded-xl bg-[#543FE3] hover:bg-[#4330C8] text-white text-xs font-bold transition-all shadow-md cursor-pointer"
            >
              Return to Dashboard
            </button>
          </div>
      </RoomStatusCard>
    );
  }

  // ROOM FULL OVERLAY (Atomic capacity limit reached on public room)
  if (isRoomFull) {
    const cap = roomFullInfo?.maxParticipants ?? 10;
    const count = roomFullInfo?.currentCount ?? cap;
    return (
      <RoomStatusCard glowClass="bg-amber-500/10">
        <div className="w-16 h-16 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto shadow-inner">
          <svg className="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <line x1="17" y1="8" x2="22" y2="13" />
            <line x1="22" y1="8" x2="17" y2="13" />
          </svg>
        </div>

        <div className="space-y-2">
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
            Room Full • {count}/{cap}
          </span>
          <h2 className="font-heading font-extrabold text-xl text-[var(--color-text-primary)] pt-1">
            This Room Is at Capacity
          </h2>
          <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
            {roomFullInfo?.message || `This room has reached its limit of ${cap} participants.`}
          </p>
        </div>

        <div className="pt-2 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={handleRetryJoin}
            className="w-full py-2.5 px-4 rounded-xl bg-[#543FE3] hover:bg-[#4330C8] text-white text-xs font-bold transition-all shadow-md cursor-pointer"
          >
            Try Again
          </button>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="w-full py-2.5 px-4 rounded-xl border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] transition-all cursor-pointer"
          >
            Return to Dashboard
          </button>
        </div>
      </RoomStatusCard>
    );
  }

  // SCHEDULED HOLDING ROOM OVERLAY (When room is scheduled for a future time)
  if (isRoomScheduled) {
    return (
      <ScheduledRoomHoldingScreen
        scheduledInfo={scheduledInfo}
        isHost={isHost}
        onStartEarly={handleStartScheduledRoomEarly}
        onCopyInvite={handleCopyInvite}
        copiedLink={copiedLink}
        onLeave={() => navigate('/dashboard')}
      />
    );
  }

  // LIVE ROOM TERMINATION OVERLAY
  if (isRoomTerminated) {
    const joinedUsers = Array.isArray(terminationInfo?.joinedUsers)
      ? terminationInfo.joinedUsers
      : [];

    return (
      <RoomStatusCard glowClass="bg-rose-500/10">
          <div className="w-16 h-16 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto shadow-inner">
            <svg className="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
            </svg>
          </div>

          <div className="space-y-2">
            <h2 className="font-heading font-extrabold text-xl text-[var(--color-text-primary)]">
              Meeting Ended
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
              {terminationInfo?.reason || 'The host has ended this meeting for all participants.'}
            </p>
            <p className="text-[11px] text-[var(--color-text-secondary)]/70">
              All members have been disconnected from the live room.
            </p>
          </div>

          {/* Post-termination attendance summary visible to the host */}
          {isHost && joinedUsers.length > 0 && (
            <div className="text-left rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-secondary)]/60 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--color-text-primary)]">
                  Users Joined This Room
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#543FE3]/15 text-[#543FE3] dark:text-[#B6A8FF]">
                  {joinedUsers.length} {joinedUsers.length === 1 ? 'user' : 'users'}
                </span>
              </div>
              <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1 custom-scrollbar">
                {joinedUsers.map((attendee, idx) => (
                  <div
                    key={attendee.userId || idx}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)]/70"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <UserAvatar
                        src={attendee.avatar}
                        name={attendee.name || 'User'}
                        className="w-6 h-6 rounded-full"
                        fallbackBg="bg-[#543FE3] text-white"
                        textSize="text-[10px]"
                      />
                      <span className="text-xs font-semibold text-[var(--color-text-primary)] truncate">
                        {attendee.name || 'Collaborator'}
                      </span>
                    </div>
                    {attendee.isHost && (
                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
                        Host
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pt-2">
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="w-full py-2.5 px-4 rounded-xl bg-[#543FE3] hover:bg-[#4330C8] text-white text-xs font-bold transition-all shadow-md cursor-pointer"
            >
              Return to Dashboard
            </button>
          </div>
      </RoomStatusCard>
    );
  }

  // WAITING ROOM OVERLAY (When waiting for host admission)
  if (isWaiting) {
    return (
      <RoomStatusCard>
          <div className="w-16 h-16 rounded-full bg-[#F3EEFE] dark:bg-[#252238] text-[#543FE3] flex items-center justify-center mx-auto shadow-inner">
            <svg className="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
              <polyline points="10 17 15 12 10 7" />
              <line x1="15" x2="3" y1="12" y2="12" />
            </svg>
          </div>

          <div className="space-y-2">
            <h2 className="font-heading font-extrabold text-2xl text-[var(--color-text-primary)]">
              Asking to join...
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
              {waitingMessage}
            </p>
          </div>

          <div className="flex items-center justify-center gap-2 text-xs font-semibold text-[#543FE3]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#543FE3] animate-ping" />
            <span>The meeting host will let you in soon</span>
          </div>

          <div className="pt-2 border-t border-[var(--color-border)]">
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="px-5 py-2 rounded-full border border-[var(--color-border)] hover:bg-[var(--color-surface-hover)] text-xs font-semibold text-[var(--color-text-secondary)] transition-all cursor-pointer"
            >
              Cancel and Return to Dashboard
            </button>
          </div>
      </RoomStatusCard>
    );
  }

  // KICKED PARTICIPANT OVERLAY
  if (isKicked) {
    return (
      <RoomStatusCard glowClass="bg-rose-500/10">
          <div className="w-16 h-16 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto shadow-inner">
            <svg className="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="15" y1="9" x2="9" y2="15" />
              <line x1="9" y1="9" x2="15" y2="15" />
            </svg>
          </div>

          <div className="space-y-2">
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/40">
              Removed from Meeting
            </span>
            <h2 className="font-heading font-extrabold text-xl text-[var(--color-text-primary)] pt-1">
              You were removed
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
              {kickedReason || 'You were removed from this meeting by the host.'}
            </p>
            <p className="text-[11px] text-[var(--color-text-secondary)]/70">
              You can ask the host to allow you back in, or return to your dashboard.
            </p>
          </div>

          <div className="pt-2 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={handleRequestRejoin}
              className="w-full py-2.5 px-4 rounded-xl bg-[#543FE3] hover:bg-[#4330C8] text-white text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Ask Host to Rejoin</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="w-full py-2.5 px-4 rounded-xl border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] transition-all cursor-pointer"
            >
              Return to Dashboard
            </button>
          </div>
      </RoomStatusCard>
    );
  }

  // CONNECTING / PREPARING ROOM LOADER
  if (!isJoinedRoom) {
    return (
      <RoomStatusCard maxWidth="max-w-sm">
          <div className="relative w-16 h-16 mx-auto flex items-center justify-center">
            <div className="w-16 h-16 rounded-full border-3 border-[#543FE3]/20 border-t-[#543FE3] animate-spin" />
            <div className="w-3 h-3 rounded-full bg-[#543FE3] absolute" />
          </div>

          <div className="space-y-1.5">
            <h3 className="font-heading font-extrabold text-base text-[var(--color-text-primary)]">
              Joining Room #{roomId}
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Connecting to room and preparing workspace...
            </p>
          </div>

          <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#543FE3]">
            <span className="w-2 h-2 rounded-full bg-[#543FE3] animate-ping" />
            <span>Establishing live session</span>
          </div>
      </RoomStatusCard>
    );
  }

  return (
    <div
      data-theme={roomTheme}
      className="w-full max-w-full h-screen flex flex-col overflow-hidden bg-[var(--color-background)] select-none text-[var(--color-text-primary)]"
    >
      {/* HOST NOTIFICATION MODAL: Knock Requests Queue */}
      {knockRequests.length > 0 && (
        <div className="fixed top-16 left-3 right-3 sm:left-auto sm:right-6 sm:top-20 z-[100002] sm:max-w-sm w-auto bg-[var(--color-surface)] border-2 border-[#543FE3] rounded-2xl shadow-2xl p-4 animate-in slide-in-from-top duration-300">
          <div className="flex items-start justify-between gap-2 pb-2 border-b border-[var(--color-border)]">
            <div className="flex items-center gap-2">
              <svg className="w-4 h-4 text-[#543FE3]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              <h4 className="font-heading font-bold text-xs text-[var(--color-text-primary)]">
                Knock Request ({knockRequests.length})
              </h4>
            </div>
            <span className="text-[10px] text-[var(--color-text-secondary)]">Private Room</span>
          </div>

          <div className="divide-y divide-[var(--color-border)] max-h-48 overflow-y-auto custom-scrollbar my-2">
            {knockRequests.map((peer) => (
              <div key={peer.socketId} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={
                      peer.avatar ||
                      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=96&auto=format&fit=crop&q=80'
                    }
                    alt={peer.name}
                    className="w-8 h-8 rounded-full object-cover shrink-0"
                  />
                  <div className="truncate">
                    <p className="text-xs font-bold text-[var(--color-text-primary)] truncate">
                      {peer.name}
                    </p>
                    <p className="text-[10px] text-[var(--color-text-secondary)]">
                      {peer.isRejoin ? (
                        <span className="text-amber-600 dark:text-amber-400 font-bold">
                          Rejoin Request (Removed)
                        </span>
                      ) : (
                        'Asking to join call'
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDenyKnock(peer.socketId)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                  >
                    Deny
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApproveKnock(peer.socketId)}
                    className="px-3 py-1 rounded-lg bg-[#543FE3] hover:bg-[#4330C8] text-white text-[11px] font-semibold shadow-xs transition-colors cursor-pointer"
                  >
                    Admit
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Background audio */}
      <div className="fixed top-0 left-0 w-px h-px overflow-hidden pointer-events-none opacity-5" aria-hidden="true">
        {Object.entries(remoteStreams || {}).map(([peerSocketId, stream]) => (
          <RemoteAudioTrack key={peerSocketId} stream={stream} />
        ))}
      </div>

      {/* Room header */}
      <RoomHeader />

      {/* Video gallery modal */}
      <VideoGalleryModal />

      {/* Participants modal */}
      <ParticipantsModal />

      {/* Collaborative canvas */}
      <main className="flex-1 relative w-full h-[calc(100dvh-3.5rem)] sm:h-[calc(100dvh-4rem)] pb-18 sm:pb-0 overflow-hidden">
        <section className="w-full h-full relative overflow-hidden">
          <div className="absolute inset-0">
            <RoomErrorBoundary
              fallback={
                <div className="flex flex-col items-center justify-center h-full text-center p-4">
                  <p className="text-xs text-[var(--color-text-secondary)]">Canvas encountered an issue loading.</p>
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="mt-2 px-3 py-1 bg-[var(--color-brand)] text-white text-[11px] font-semibold rounded-lg"
                  >
                    Refresh
                  </button>
                </div>
              }
            >
              <ExcalidrawCanvas
                roomId={roomId}
                theme={roomTheme}
                user={currentUser}
                socket={socket}
                autoFocus
              />
            </RoomErrorBoundary>
          </div>

          {/* Always-visible (hideable) synchronized Pomodoro Timer Pill on room canvas */}
          <LiveTimerOverlayPill
            roomTimer={roomTimer}
            serverOffsetMs={timerServerOffsetMs}
            isHidden={isTimerOverlayHidden}
            onOpen={() => openToolsTab?.('timer')}
            onHide={() => timerOverlayKey && setHiddenTimerKey(timerOverlayKey)}
          />

          {/* Tool 2: Break-time Pending Doubts Callout Pill */}
          {roomTimer?.mode === 'break' &&
            roomTimer?.isRunning &&
            pendingDoubtCount > 0 &&
            !isDoubtBoardOpen && (
              <button
                type="button"
                data-tools-toggle="true"
                onClick={() => openToolsTab?.('doubts')}
                className="absolute top-14 sm:top-16 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-lg transition-all cursor-pointer animate-in fade-in"
              >
                <span>☕ Break Time</span>
                <span className="opacity-85">•</span>
                <span>
                  {pendingDoubtCount} open {pendingDoubtCount === 1 ? 'doubt' : 'doubts'}
                </span>
              </button>
            )}
        </section>
      </main>

      {/* Live chat sidebar */}
      <SideChat floating={true} />

      {/* Background Pomodoro Timer tick, chime & sprint check-in modal */}
      <RoomPomodoro monitorOnly />

      {/* Unified Single Study Tools Panel (Timer, Doubts, Status, Goals) */}
      <StudyToolsPanel />

      {/* Tool 4: Goal Celebration Toasts */}
      <GoalCelebrationToasts />

      {/* Hand Raise Notifications (visible over both Whiteboard & Google Meet stage, auto-dismisses after 5s) */}
      {handRaiseToasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-[100004] flex flex-col items-center gap-2 pointer-events-none"
        >
          {handRaiseToasts.map((toast) => (
            <div
              key={toast.id}
              className="px-4 py-2 rounded-full bg-amber-400 text-[#1F1F1F] text-xs font-extrabold shadow-2xl border border-amber-300 flex items-center gap-2 animate-in fade-in slide-in-from-top-2 duration-200"
            >
              <span className="text-sm">✋</span>
              <span>{toast.name} raised their hand</span>
            </div>
          ))}
        </div>
      )}

      {/* Tool 4 & Chat Floating Reactions Overlay (pointer-events-none) */}
      {floatingReactions.length > 0 && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[100003] pointer-events-none overflow-hidden"
        >
          {floatingReactions.map((reaction) => (
            <span
              key={reaction.id}
              style={{
                left: `${reaction.startX ?? 50}%`,
                bottom: '88px',
              }}
              className="absolute text-3xl select-none animate-reaction-float"
            >
              {reaction.emoji}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// Main room page wrapped in RoomProvider
export default function RoomPage() {
  const { roomId } = useParams();
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('token') || '';

  return (
    <RoomErrorBoundary>
      <RoomProvider roomId={roomId} inviteToken={inviteToken}>
        <RoomView />
      </RoomProvider>
    </RoomErrorBoundary>
  );
}
