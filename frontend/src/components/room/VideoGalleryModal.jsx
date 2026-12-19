import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { useRoom } from '../../context/RoomContext';
import { useRoomCountdown } from '../../hooks/useRoomCountdown';
import { getDeskStatusMeta } from '../../utils/deskStatus';
import UserAvatar from '../common/UserAvatar';
import {
  CameraIcon,
  ChatBubbleIcon,
  HandRaiseIcon,
  MembersIcon,
  MicIcon,
  ScreenShareIcon,
  ToolsGridIcon,
  VideoGridIcon,
} from '../common/Icons';

// Google Meet-style participant / presentation video tile
// Uses `object-contain` for BOTH camera and screen share so the full captured frame is visible without cropping.
function PeerVideoTile({
  peer,
  stream,
  isLocal = false,
  isAudioMuted = false,
  isVideoOff = false,
  isScreenSharing = false,
  isHandRaised = false,
  deskStatus = '',
  compact = false,
  className = '',
}) {
  const videoRef = useRef(null);
  const [trackVersion, setTrackVersion] = useState(0);
  const [hasFrames, setHasFrames] = useState(false);

  // Re-render when stream tracks change (add, remove, mute, unmute, ended)
  useEffect(() => {
    if (!stream) return;
    const update = () => setTrackVersion((v) => v + 1);

    stream.addEventListener('addtrack', update);
    stream.addEventListener('removetrack', update);
    const tracks = stream.getTracks();
    tracks.forEach((t) => {
      t.addEventListener('mute', update);
      t.addEventListener('unmute', update);
      t.addEventListener('ended', update);
    });

    return () => {
      stream.removeEventListener('addtrack', update);
      stream.removeEventListener('removetrack', update);
      tracks.forEach((t) => {
        t.removeEventListener('mute', update);
        t.removeEventListener('unmute', update);
        t.removeEventListener('ended', update);
      });
    };
  }, [stream]);

  // Attach MediaStream, force playback, and detect actual decoded video frames reliably
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;

    if (!stream) {
      videoEl.srcObject = null;
      const t = setTimeout(() => setHasFrames(false), 0);
      return () => clearTimeout(t);
    }

    if (videoEl.srcObject !== stream) {
      videoEl.srcObject = stream;
    }

    let rVfcId = null;
    const syncFrameState = () => {
      if (videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
        setHasFrames(true);
      }
    };

    const tryPlay = () => {
      syncFrameState();
      const playPromise = videoEl.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          // Browser autoplay will retry on metadata / interaction
        });
      }
    };

    const handleEmptied = () => setHasFrames(false);
    videoEl.addEventListener('playing', syncFrameState);
    videoEl.addEventListener('loadedmetadata', tryPlay);
    videoEl.addEventListener('loadeddata', tryPlay);
    videoEl.addEventListener('resize', syncFrameState);
    videoEl.addEventListener('timeupdate', syncFrameState);
    videoEl.addEventListener('emptied', handleEmptied);

    tryPlay();

    if (typeof videoEl.requestVideoFrameCallback === 'function') {
      rVfcId = videoEl.requestVideoFrameCallback(() => {
        setHasFrames(true);
      });
    }

    return () => {
      if (rVfcId !== null && typeof videoEl.cancelVideoFrameCallback === 'function') {
        try {
          videoEl.cancelVideoFrameCallback(rVfcId);
        } catch {
          // Ignore cancel errors on unmount
        }
      }
      videoEl.removeEventListener('playing', syncFrameState);
      videoEl.removeEventListener('loadedmetadata', tryPlay);
      videoEl.removeEventListener('loadeddata', tryPlay);
      videoEl.removeEventListener('resize', syncFrameState);
      videoEl.removeEventListener('timeupdate', syncFrameState);
      videoEl.removeEventListener('emptied', handleEmptied);
    };
  }, [stream, isVideoOff, isScreenSharing, trackVersion]);

  const videoTracks = stream?.getVideoTracks() || [];
  const hasLiveVideoTrack = videoTracks.some((t) => t.enabled && t.readyState === 'live');
  const showVideo = isScreenSharing ? hasLiveVideoTrack : !isVideoOff && hasLiveVideoTrack;
  const showScreenConnectingOverlay =
    isScreenSharing && (!hasLiveVideoTrack || (!isLocal && !hasFrames));

  const displayName = isLocal
    ? isScreenSharing
      ? 'You (Presenting)'
      : 'You'
    : isScreenSharing
    ? `${peer?.name || 'Collaborator'} (Presenting)`
    : peer?.name || 'Collaborator';

  const statusText = deskStatus || peer?.deskStatus || '';
  const statusMeta = getDeskStatusMeta(statusText);

  return (
    <div
      className={`relative rounded-2xl bg-[#292A2D] border overflow-hidden flex items-center justify-center w-full h-full shadow-lg transition-all ${
        isHandRaised
          ? 'border-amber-400 ring-2 ring-amber-400/50'
          : !isAudioMuted && !isScreenSharing
          ? 'border-[#8AB4F8]/50'
          : 'border-[#3C4043]'
      } ${className}`}
    >
      {/* Full-frame video element (object-contain avoids cropping camera or shared screen) */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={true} // Remote audio is played via RemoteAudioTrack in RoomPage to prevent echo
        className={`w-full h-full object-contain bg-[#18191D] transition-opacity duration-200 ${
          isLocal && !isScreenSharing ? 'scale-x-[-1]' : ''
        } ${showVideo ? 'opacity-100' : 'opacity-0 absolute pointer-events-none'}`}
      />

      {/* Top-Left: Presenting / Hand Raise / Desk Status Badges */}
      <div className="absolute top-2.5 left-2.5 right-10 z-10 flex items-center gap-1.5 flex-wrap pointer-events-none">
        {isScreenSharing && (
          <span className="px-2.5 py-1 rounded-full bg-[#8AB4F8] text-[#17191D] text-[10px] sm:text-[11px] font-bold flex items-center gap-1.5 shadow-md">
            <VideoGridIcon className="w-3 h-3" />
            <span>Presenting</span>
          </span>
        )}
        {isHandRaised && !isScreenSharing && (
          <span className="px-2 py-0.5 rounded-full bg-amber-400 text-[#1F1F1F] text-[10px] font-bold flex items-center gap-1 shadow-md">
            <HandRaiseIcon className="w-3 h-3" />
            <span>Hand raised</span>
          </span>
        )}
        {statusMeta && !isScreenSharing && (
          <span
            title={statusText}
            aria-label={statusText}
            className={`w-6 h-6 rounded-full border shadow-md flex items-center justify-center text-[11px] pointer-events-auto ${statusMeta.signClass}`}
          >
            {statusMeta.emoji}
          </span>
        )}
      </div>

      {/* Top-Right: Mic Status Circle (Google Meet style) */}
      {!isScreenSharing && (
        <div
          className={`absolute top-2.5 right-2.5 z-10 w-7 h-7 rounded-full flex items-center justify-center shadow-md pointer-events-none ${
            isAudioMuted ? 'bg-[#3C4043]/90 text-red-400' : 'bg-[#8AB4F8]/90 text-[#17191D]'
          }`}
          title={isAudioMuted ? 'Muted' : 'Microphone on'}
        >
          <MicIcon muted={isAudioMuted} className="w-3.5 h-3.5" />
        </div>
      )}

      {/* Fallback when camera is off or screen share is still negotiating frames */}
      {(!showVideo || showScreenConnectingOverlay) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center select-none bg-[#292A2D] pointer-events-none">
          {isScreenSharing ? (
            <>
              <div className="w-10 h-10 rounded-full border-2 border-[#8AB4F8] border-t-transparent animate-spin mb-3" />
              <span className="text-xs sm:text-sm font-semibold text-gray-200">
                Connecting shared screen...
              </span>
              <span className="text-[11px] text-gray-400 mt-1">
                Waiting for presenter video frames
              </span>
            </>
          ) : (
            <>
              <div
                className={`rounded-full overflow-hidden ring-2 ring-[#543FE3]/50 bg-[#3C4043] flex items-center justify-center shadow-xl ${
                  compact
                    ? 'w-11 h-11 sm:w-12 sm:h-12'
                    : 'w-16 h-16 sm:w-20 sm:h-20 md:w-24 md:h-24'
                }`}
              >
                <UserAvatar
                  src={peer?.avatar}
                  name={peer?.name || 'U'}
                  className="w-full h-full rounded-full"
                  fallbackBg="bg-[#543FE3] text-white font-heading font-extrabold"
                  textSize={compact ? 'text-sm sm:text-base' : 'text-xl sm:text-2xl md:text-3xl'}
                />
              </div>
            </>
          )}
        </div>
      )}

      {/* Bottom-Left: Participant Name Label */}
      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none z-10">
        <span className="px-2.5 py-1 rounded-lg bg-black/55 backdrop-blur-md text-white text-[11px] sm:text-xs font-medium truncate max-w-[85%]">
          {displayName}
        </span>
      </div>
    </div>
  );
}

// Compute responsive Google Meet grid columns based on participant count
function getMeetGridClasses(count) {
  if (count <= 1) return 'grid-cols-1 max-w-5xl mx-auto';
  if (count === 2) return 'grid-cols-1 md:grid-cols-2 max-w-[1440px] mx-auto';
  if (count <= 4) return 'grid-cols-1 sm:grid-cols-2 max-w-[1440px] mx-auto';
  if (count <= 6) return 'grid-cols-2 lg:grid-cols-3 max-w-[1600px] mx-auto';
  if (count <= 9) return 'grid-cols-2 md:grid-cols-3 max-w-[1600px] mx-auto';
  return 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 max-w-[1720px] mx-auto';
}

// Responsive Google Meet-style Video Gallery (Full-Stage Meet Grid by default + optional Floating PiP)
export default function VideoGalleryModal() {
  const {
    isVideoGalleryOpen: isOpen,
    setIsVideoGalleryOpen,
    roomTitle,
    currentUser,
    peers = [],
    localStream,
    remoteStreams = {},
    remoteScreenStreams = {},
    isMuted,
    handleToggleMute: onToggleMute,
    isVideoOn,
    handleToggleVideo: onToggleVideo,
    isHandRaised,
    handleToggleHand,
    isScreenSharing = false,
    screenStream = null,
    toggleScreenShare: onToggleScreenShare,
    isChatOpen,
    setIsChatOpen,
    setIsMembersOpen,
    isToolsOpen,
    setIsToolsOpen,
    openToolsTab,
    roomTimer,
    timerServerOffsetMs = 0,
    deskStatus = '',
  } = useRoom() || {};

  const { formattedTime: timerFormatted } = useRoomCountdown(roomTimer, timerServerOffsetMs);

  const onClose = useCallback(() => setIsVideoGalleryOpen?.(false), [setIsVideoGalleryOpen]);
  const localPeerInfo = useMemo(
    () => ({ name: currentUser?.name || 'You', avatar: currentUser?.avatar, deskStatus }),
    [currentUser?.name, currentUser?.avatar, deskStatus]
  );

  // `isPip` toggles between full Google Meet grid stage (default) and compact floating PiP over whiteboard
  const [isPip, setIsPip] = useState(false);
  const [position, setPosition] = useState({ x: 16, y: 76 });
  const [dragging, setDragging] = useState(false);
  const dragOffset = useRef({ x: 0, y: 0 });
  const containerRef = useRef(null);

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // ESC returns from full Meet view to whiteboard
  useEffect(() => {
    if (!isOpen || isPip) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsPip(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isPip]);

  // Drag handlers for compact PiP floating mode only
  const handleMouseDown = (e) => {
    if (!isPip || isMobile || e.target.closest('button')) return;
    dragOffset.current = { x: e.clientX - position.x, y: e.clientY - position.y };
    setDragging(true);
  };

  useEffect(() => {
    if (!dragging) return;
    const handleMouseMove = (e) => {
      const maxX = Math.max(10, window.innerWidth - 360);
      const maxY = Math.max(56, window.innerHeight - 280);
      setPosition({
        x: Math.min(Math.max(10, e.clientX - dragOffset.current.x), maxX),
        y: Math.min(Math.max(56, e.clientY - dragOffset.current.y), maxY),
      });
    };
    const handleMouseUp = () => setDragging(false);

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [dragging]);

  if (!isOpen) return null;

  const totalParticipants = peers.length + 1;

  // Detect active screen share (local or remote)
  const remoteScreenSharer = peers.find((p) => p.isScreenSharing);
  const activeScreenSharer = isScreenSharing
    ? { isLocal: true, peer: localPeerInfo, stream: screenStream }
    : remoteScreenSharer
    ? {
        isLocal: false,
        peer: remoteScreenSharer,
        stream: remoteScreenStreams[remoteScreenSharer.socketId] || null,
      }
    : null;

  // Compact Floating PiP Mode (lets users watch video/screen while drawing on whiteboard)
  if (isPip) {
    return (
      <div
        ref={containerRef}
        style={
          isMobile
            ? undefined
            : { transform: `translate3d(${position.x}px, ${position.y}px, 0)` }
        }
        className={`fixed z-[100000] select-none shadow-2xl rounded-2xl overflow-hidden bg-[#202124]/95 backdrop-blur-xl border border-[#3C4043] flex flex-col text-white ${
          isMobile
            ? 'bottom-20 right-3 left-3 max-w-sm mx-auto'
            : 'w-[340px] max-w-[calc(100vw-2rem)]'
        }`}
      >
        <div
          onMouseDown={handleMouseDown}
          className={`px-3 py-2 bg-[#17191D] border-b border-[#3C4043] flex items-center justify-between gap-2 ${
            isMobile ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <span className="text-xs font-bold truncate">
              {activeScreenSharer ? 'Screen Share' : 'Meet View'} ({totalParticipants})
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setIsPip(false)}
              className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-semibold transition-colors cursor-pointer"
              title="Expand to Google Meet Grid"
            >
              Expand
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 cursor-pointer"
              title="Hide Video View"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="p-2 grid grid-cols-1 gap-2 max-h-60 overflow-y-auto custom-scrollbar">
          {activeScreenSharer ? (
            <div className="aspect-video w-full">
              <PeerVideoTile
                isLocal={activeScreenSharer.isLocal}
                peer={activeScreenSharer.peer}
                stream={activeScreenSharer.stream}
                isScreenSharing={true}
                compact
              />
            </div>
          ) : (
            <div className={`grid gap-2 ${totalParticipants > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <div className="aspect-video w-full">
                <PeerVideoTile
                  isLocal
                  peer={localPeerInfo}
                  stream={localStream}
                  isAudioMuted={isMuted}
                  isVideoOff={!isVideoOn}
                  isHandRaised={isHandRaised}
                  deskStatus={deskStatus}
                  compact
                />
              </div>
              {peers.slice(0, 3).map((peer) => (
                <div key={peer.socketId} className="aspect-video w-full">
                  <PeerVideoTile
                    peer={peer}
                    stream={remoteStreams[peer.socketId]}
                    isAudioMuted={peer.isAudioMuted}
                    isVideoOff={peer.isVideoOff}
                    isHandRaised={peer.isHandRaised}
                    deskStatus={peer.deskStatus}
                    compact
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Full Google Meet-style Responsive Stage
  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-label="Google Meet style video call grid"
      className="fixed inset-0 z-[99999] bg-[#202124] text-white flex flex-col select-none animate-in fade-in duration-150"
    >
      {/* Subtle Top Bar */}
      <div className="h-12 sm:h-14 px-3 sm:px-5 flex items-center justify-between gap-3 shrink-0 bg-[#202124]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
          <h2 className="font-heading font-bold text-sm sm:text-base truncate">
            {roomTitle || 'Learning Room'}
          </h2>
          <span className="px-2 py-0.5 rounded-full bg-[#3C4043] text-[11px] font-semibold text-gray-200 shrink-0">
            {totalParticipants} {totalParticipants === 1 ? 'person' : 'people'}
          </span>
          {roomTimer?.isRunning && (
            <button
              type="button"
              data-tools-toggle="true"
              onClick={() => openToolsTab?.('timer')}
              className={`hidden xs:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold tabular-nums cursor-pointer transition-colors ${
                roomTimer.mode === 'break'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                  : 'bg-[#8AB4F8]/20 text-[#8AB4F8] border border-[#8AB4F8]/30'
              }`}
              title="Open Pomodoro Timer"
            >
              <span>{roomTimer.mode === 'break' ? '☕' : '🔥'}</span>
              <span>{timerFormatted}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsPip(true)}
            className="px-3 py-1.5 rounded-full bg-[#3C4043] hover:bg-[#4E5256] text-xs font-semibold transition-colors cursor-pointer"
            title="Minimize to corner PiP and open Whiteboard"
          >
            Whiteboard + PiP
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-[#3C4043] hover:bg-[#4E5256] text-gray-200 transition-colors cursor-pointer"
            title="Close Video Grid"
            aria-label="Close Video Grid"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      </div>

      {/* Main Responsive Stage */}
      <div className="flex-1 min-h-0 px-2.5 sm:px-5 pb-2.5 overflow-hidden flex items-stretch justify-center">
        {activeScreenSharer ? (
          /* Google Meet Presentation Stage + Side / Bottom Filmstrip */
          <div className="w-full h-full flex flex-col lg:flex-row gap-3 min-h-0">
            <div className="flex-1 min-h-[45vh] min-w-0 h-full">
              <PeerVideoTile
                isLocal={activeScreenSharer.isLocal}
                peer={activeScreenSharer.peer}
                stream={activeScreenSharer.stream}
                isScreenSharing={true}
              />
            </div>

            {/* Cameras Filmstrip */}
            <div className="lg:w-64 xl:w-72 shrink-0 flex lg:flex-col gap-2.5 overflow-x-auto lg:overflow-y-auto custom-scrollbar pb-1 lg:pb-0">
              <div className="w-40 xs:w-44 sm:w-52 lg:w-full aspect-video shrink-0">
                <PeerVideoTile
                  isLocal
                  peer={localPeerInfo}
                  stream={localStream}
                  isAudioMuted={isMuted}
                  isVideoOff={!isVideoOn}
                  isHandRaised={isHandRaised}
                  deskStatus={deskStatus}
                  compact
                />
              </div>
              {peers.map((peer) => (
                <div key={peer.socketId} className="w-40 xs:w-44 sm:w-52 lg:w-full aspect-video shrink-0">
                  <PeerVideoTile
                    peer={peer}
                    stream={remoteStreams[peer.socketId]}
                    isAudioMuted={peer.isAudioMuted}
                    isVideoOff={peer.isVideoOff}
                    isHandRaised={peer.isHandRaised}
                    deskStatus={peer.deskStatus}
                    compact
                  />
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* Responsive Google Meet Tile Grid (full container height, natural camera frame via object-contain) */
          <div
            className={`w-full h-full grid gap-3 sm:gap-4 auto-rows-fr items-stretch ${getMeetGridClasses(
              totalParticipants
            )} overflow-y-auto custom-scrollbar`}
          >
            <div className="min-h-[200px] sm:min-h-[240px] w-full h-full">
              <PeerVideoTile
                isLocal
                peer={localPeerInfo}
                stream={localStream}
                isAudioMuted={isMuted}
                isVideoOff={!isVideoOn}
                isHandRaised={isHandRaised}
                deskStatus={deskStatus}
              />
            </div>
            {peers.map((peer) => (
              <div key={peer.socketId} className="min-h-[200px] sm:min-h-[240px] w-full h-full">
                <PeerVideoTile
                  peer={peer}
                  stream={remoteStreams[peer.socketId]}
                  isAudioMuted={peer.isAudioMuted}
                  isVideoOff={peer.isVideoOff}
                  isHandRaised={peer.isHandRaised}
                  deskStatus={peer.deskStatus}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Google Meet-style Circular Bottom Control Dock */}
      <div className="px-3 sm:px-6 py-3 sm:py-4 bg-[#202124] flex items-center justify-center gap-2.5 sm:gap-3 flex-wrap shrink-0">
        <button
          type="button"
          onClick={onToggleMute}
          className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-md ${
            isMuted
              ? 'bg-[#EA4335] hover:bg-[#D93025] text-white'
              : 'bg-[#3C4043] hover:bg-[#4E5256] text-white'
          }`}
          title={isMuted ? 'Unmute microphone' : 'Mute microphone'}
        >
          <MicIcon muted={isMuted} className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={onToggleVideo}
          className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-md ${
            !isVideoOn
              ? 'bg-[#EA4335] hover:bg-[#D93025] text-white'
              : 'bg-[#3C4043] hover:bg-[#4E5256] text-white'
          }`}
          title={isVideoOn ? 'Turn off camera' : 'Turn on camera'}
        >
          <CameraIcon off={!isVideoOn} className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={onToggleScreenShare}
          className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-md ${
            isScreenSharing
              ? 'bg-[#8AB4F8] hover:bg-[#AECBFA] text-[#17191D]'
              : 'bg-[#3C4043] hover:bg-[#4E5256] text-white'
          }`}
          title={isScreenSharing ? 'Stop presenting' : 'Present now (Share screen)'}
        >
          <ScreenShareIcon className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => handleToggleHand?.()}
          className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-md ${
            isHandRaised
              ? 'bg-amber-400 hover:bg-amber-300 text-[#1F1F1F]'
              : 'bg-[#3C4043] hover:bg-[#4E5256] text-white'
          }`}
          title={isHandRaised ? 'Lower hand' : 'Raise hand'}
        >
          <HandRaiseIcon className="w-5 h-5" />
        </button>

        <button
          type="button"
          data-tools-toggle="true"
          onClick={() => setIsToolsOpen?.((prev) => !prev)}
          className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-md ${
            isToolsOpen
              ? 'bg-[#8AB4F8] text-[#17191D]'
              : 'bg-[#3C4043] hover:bg-[#4E5256] text-white'
          }`}
          title="Study Tools (Timer, Doubts, Status, Goals)"
        >
          <ToolsGridIcon className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => setIsMembersOpen?.((prev) => !prev)}
          className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#3C4043] hover:bg-[#4E5256] text-white flex items-center justify-center transition-all cursor-pointer shadow-md"
          title="Show everyone"
        >
          <MembersIcon className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => setIsChatOpen?.((prev) => !prev)}
          className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-md ${
            isChatOpen
              ? 'bg-[#8AB4F8] text-[#17191D]'
              : 'bg-[#3C4043] hover:bg-[#4E5256] text-white'
          }`}
          title="Chat with everyone"
        >
          <ChatBubbleIcon className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
