import React, { useCallback, useState } from "react";
import { useRoom } from "../../context/RoomContext";
import { useTheme } from "../../context/ThemeContext";
import { useRoomCountdown } from "../../hooks/useRoomCountdown";
import { learningRoomLogo } from "../../assets";
import AvatarStack from "../common/AvatarStack";
import {
  CameraIcon,
  ChatBubbleIcon,
  ChevronIcon,
  CopyIcon,
  HandRaiseIcon,
  MembersIcon,
  MicIcon,
  ScreenShareIcon,
  ThemeIcon,
  ToolsGridIcon,
  VideoGridIcon,
} from "../common/Icons";

function HeaderTimerBadge({
  roomTimer,
  serverOffsetMs = 0,
  isToolsOpen = false,
}) {
  const { remainingSec, formattedTime } = useRoomCountdown(
    roomTimer,
    serverOffsetMs,
  );
  const fullDurationSec = (roomTimer?.durationMinutes || 25) * 60;
  const isPaused =
    !roomTimer?.isRunning &&
    roomTimer?.endsAt === null &&
    remainingSec > 0 &&
    (remainingSec < fullDurationSec || Boolean(roomTimer?.startedBy));
  if (!roomTimer?.isRunning && !isPaused) return null;

  return (
    <span
      className={`font-mono text-[11px] font-bold tabular-nums px-1.5 py-0.5 rounded-full ${
        isToolsOpen
          ? "bg-white/20 text-white"
          : isPaused
            ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
            : roomTimer.mode === "break"
              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
              : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
      }`}
    >
      {isPaused ? "⏸" : roomTimer.mode === "break" ? "☕" : "🔥"}{" "}
      {formattedTime}
    </span>
  );
}

// Room top header with meeting controls and navigation
export default function RoomHeader() {
  const {
    roomId,
    roomTitle,
    isSocketConnected = true,
    copiedLink,
    handleCopyInvite,
    isMuted,
    handleToggleMute,
    isVideoOn,
    handleToggleVideo,
    isHandRaised,
    handleToggleHand,
    isChatOpen,
    setIsChatOpen,
    chatMessages = [],
    isToolsOpen = false,
    setIsToolsOpen,
    pendingDoubtCount = 0,
    roomTimer,
    timerServerOffsetMs = 0,
    deskStatus = "",
    peers = [],
    currentUser,
    isVideoGalleryOpen,
    setIsVideoGalleryOpen,
    isScreenSharing = false,
    toggleScreenShare,
    isMembersOpen = false,
    setIsMembersOpen,
    roomTheme,
    handleToggleRoomTheme,
    handleLeaveRoom,
    isHost = false,
    handleEndRoomForAll,
  } = useRoom() || {};
  const themeContext = useTheme() || {};

  const unreadChatCount = chatMessages.length;
  const theme = roomTheme ?? themeContext.theme;
  const onToggleTheme = handleToggleRoomTheme ?? themeContext.toggleTheme;
  const toggleVideoGallery = useCallback(
    () => setIsVideoGalleryOpen?.((prev) => !prev),
    [setIsVideoGalleryOpen],
  );

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const totalConnected = peers.length + 1;

  return (
    <>
      {/* 1. TOP ROOM NAVIGATION HEADER */}
      <header className="h-14 sm:h-16 px-2.5 sm:px-4 md:px-5 border-b border-[var(--color-border)] bg-[var(--color-surface)]/90 backdrop-blur-md flex items-center justify-between gap-1.5 sm:gap-3 shrink-0 z-40 shadow-xs max-w-full overflow-visible">
        {/* Left: Back button + Brand logo + Room Name + Code pill */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink">
          {/* Back to Dashboard */}
          <button
            type="button"
            onClick={handleLeaveRoom}
            className="flex items-center gap-1 p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-all cursor-pointer shrink-0"
            title="Return to Dashboard"
          >
            <ChevronIcon direction="left" className="w-4 h-4" />
            <span className="hidden lg:inline">Dashboard</span>
          </button>

          <div className="h-4 w-px bg-[var(--color-border)] hidden sm:block shrink-0" />

          {/* Logo icon */}
          <img
            src={learningRoomLogo}
            alt="Learning Room"
            className="w-6 h-6 object-contain hidden md:block shrink-0 drop-shadow-2xs cursor-pointer"
            onClick={handleLeaveRoom}
          />

          {/* Room Title & Room ID Badge */}
          <div className="flex items-center gap-1.5 min-w-0">
            <h1
              className="font-heading font-extrabold text-xs sm:text-sm md:text-base text-[var(--color-text-primary)] truncate max-w-[70px] xs:max-w-[110px] sm:max-w-[180px] md:max-w-none select-none"
              title={roomTitle}
            >
              {roomTitle}
            </h1>

            {/* Room ID Badge with 1-click Copy */}
            <button
              type="button"
              onClick={handleCopyInvite}
              className="flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-mono font-bold bg-[var(--color-surface-secondary)] border border-[var(--color-border)] hover:border-[var(--color-brand)] text-[var(--color-brand)] transition-all shrink-0 cursor-pointer"
              title="Copy link to invite friends"
            >
              <span>#{roomId}</span>
              <CopyIcon className="w-2.5 h-2.5 sm:w-3 sm:h-3 opacity-70" />
              {copiedLink && (
                <span className="text-[9px] sm:text-[10px] text-emerald-600 dark:text-emerald-400 font-sans font-bold">
                  ✓
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Center: Live Indicator + Collaborator Avatars */}
        <div className="hidden lg:flex items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--color-surface-secondary)] border border-[var(--color-border)] text-xs font-semibold shadow-2xs">
            <span
              className={`w-2 h-2 rounded-full ${isSocketConnected ? "bg-emerald-500 animate-pulse" : "bg-amber-500"}`}
            />
            <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
              {isSocketConnected ? "Live" : "Connecting"}
            </span>
          </div>

          <AvatarStack
            showLeadUser
            leadAvatar={currentUser?.avatar}
            leadAlt={currentUser?.name || "You"}
            leadStatus={deskStatus}
            avatars={peers.slice(0, 3)}
            extraCount={peers.length > 3 ? `+${peers.length - 3}` : ""}
            size="md"
            onClick={() => setIsMembersOpen?.((prev) => !prev)}
            title={`Click to view all ${totalConnected} room members and statuses`}
          />
        </div>

        {/* Right Section: Mobile pills + Desktop full controls */}
        <div className="flex items-center gap-1 sm:gap-1.5 md:gap-2 shrink-0">
          {/* MOBILE ONLY: Live Status / Members Quick Pill */}
          <button
            type="button"
            onClick={() => setIsMembersOpen?.((prev) => !prev)}
            className="sm:hidden flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold bg-[var(--color-surface-secondary)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-all cursor-pointer"
            title="View members"
          >
            <span
              className={`w-2 h-2 rounded-full ${isSocketConnected ? "bg-emerald-500 animate-pulse" : "bg-amber-500"}`}
            />
            <span>{totalConnected}</span>
            <svg
              className="w-3 h-3 text-[var(--color-text-secondary)]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
            </svg>
          </button>

          {/* MOBILE ONLY: Header End / Leave button */}
          {isHost ? (
            <button
              type="button"
              onClick={handleEndRoomForAll}
              className="sm:hidden flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold transition-all shadow-xs cursor-pointer"
              title="End meeting for all participants"
            >
              <span>End</span>
              <svg className="w-3 h-3" viewBox="0 0 24 24" fill="currentColor">
                <rect width="14" height="14" x="5" y="5" rx="2" />
              </svg>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleLeaveRoom}
              className="sm:hidden flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold transition-all shadow-xs cursor-pointer"
              title="Leave room"
            >
              <span>Leave</span>
              <svg
                className="w-3 h-3"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>
          )}

          {/* DESKTOP & TABLET CONTROLS */}
          <button
            type="button"
            onClick={() => handleToggleMute()}
            className={`hidden sm:flex p-1.5 sm:p-2 rounded-full transition-all cursor-pointer ${
              isMuted
                ? "bg-rose-100 text-rose-600 dark:bg-rose-950/80 dark:text-rose-400"
                : "bg-[var(--color-surface-secondary)] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]"
            }`}
            title={isMuted ? "Unmute Microphone" : "Mute Microphone"}
          >
            <MicIcon muted={isMuted} className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              handleToggleVideo();
              if (!isVideoGalleryOpen) toggleVideoGallery();
            }}
            className={`hidden sm:flex p-1.5 sm:p-2 rounded-full transition-all cursor-pointer ${
              !isVideoOn
                ? "bg-rose-100 text-rose-600 dark:bg-rose-950/80 dark:text-rose-400"
                : "bg-[var(--color-surface-secondary)] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]"
            }`}
            title={isVideoOn ? "Turn Camera Off" : "Turn Camera On"}
          >
            <CameraIcon
              off={!isVideoOn}
              className="w-3.5 h-3.5 sm:w-4 sm:h-4"
            />
          </button>

          {toggleScreenShare && (
            <button
              type="button"
              onClick={toggleScreenShare}
              className={`hidden sm:flex p-1.5 sm:p-2 rounded-full transition-all cursor-pointer ${
                isScreenSharing
                  ? "bg-[#543FE3] text-white shadow-md shadow-indigo-500/30 ring-2 ring-[#543FE3]/50 animate-pulse"
                  : "bg-[var(--color-surface-secondary)] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]"
              }`}
              title={
                isScreenSharing
                  ? "Stop Screen Sharing"
                  : "Share Screen (Google Meet style)"
              }
            >
              <ScreenShareIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={toggleVideoGallery}
            className={`hidden sm:flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              isVideoGalleryOpen
                ? "bg-emerald-600 text-white shadow-xs"
                : "bg-[var(--color-surface-secondary)] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]"
            }`}
            title={
              isVideoGalleryOpen
                ? "Hide Video Popup"
                : "Show Video Popup (Faces & Webcams)"
            }
          >
            <VideoGridIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span className="hidden xl:inline">Video Grid</span>
          </button>

          {/* Members Roster Toggle (Tablet & Desktop: inline) */}
          <button
            type="button"
            onClick={() => setIsMembersOpen?.((prev) => !prev)}
            className={`hidden sm:flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              isMembersOpen
                ? "bg-[#543FE3] text-white shadow-xs"
                : "bg-[var(--color-surface-secondary)] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]"
            }`}
            title="View all room members and moderation controls"
          >
            <MembersIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span className="hidden lg:inline">Members</span>
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                isMembersOpen
                  ? "bg-white/20 text-white"
                  : "bg-[#543FE3]/15 text-[#543FE3]"
              }`}
            >
              {totalConnected}
            </span>
          </button>

          {/* Hand Raise (Desktop & Tablet) */}
          <button
            type="button"
            onClick={handleToggleHand}
            className={`hidden sm:flex p-1.5 sm:p-2 rounded-full transition-all cursor-pointer ${
              isHandRaised
                ? "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300 ring-2 ring-amber-400"
                : "bg-[var(--color-surface-secondary)] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]"
            }`}
            title={isHandRaised ? "Lower Hand" : "Raise Hand"}
            aria-label={isHandRaised ? "Lower Hand" : "Raise Hand"}
          >
            <HandRaiseIcon className="w-4 h-4" />
          </button>

          {/* Unified Single Study Tools Tab Button (Timer, Doubts, Status, Goals) */}
          <button
            type="button"
            data-tools-toggle="true"
            onClick={() => setIsToolsOpen?.((prev) => !prev)}
            aria-expanded={isToolsOpen}
            className={`hidden sm:flex items-center gap-1.5 p-1.5 sm:px-3 sm:py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              isToolsOpen
                ? "bg-[var(--color-brand)] text-white shadow-xs"
                : "bg-[var(--color-surface-secondary)] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]"
            }`}
            title="Study Tools (Timer, Doubts, Status, Goals)"
          >
            <ToolsGridIcon className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Tools</span>
            <HeaderTimerBadge
              roomTimer={roomTimer}
              serverOffsetMs={timerServerOffsetMs}
              isToolsOpen={isToolsOpen}
            />
            {pendingDoubtCount > 0 && (
              <span
                className={`min-w-4 h-4 px-1 rounded-full text-[10px] font-bold flex items-center justify-center ${
                  isToolsOpen
                    ? "bg-white text-[var(--color-brand)]"
                    : "bg-amber-500 text-white"
                }`}
              >
                {pendingDoubtCount}
              </span>
            )}
          </button>

          {/* Side Chat Toggle Button (Desktop & Tablet) */}
          <button
            type="button"
            onClick={() => setIsChatOpen((prev) => !prev)}
            className={`hidden sm:flex items-center gap-1 p-1.5 sm:px-3 sm:py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              isChatOpen
                ? "bg-[var(--color-brand)] text-white shadow-xs"
                : "bg-[var(--color-surface-secondary)] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]"
            }`}
            title="Toggle Live Chat"
          >
            <ChatBubbleIcon className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Chat</span>
            {unreadChatCount > 0 && (
              <span
                className={`w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center ${isChatOpen ? "bg-white text-[var(--color-brand)]" : "bg-[var(--color-brand)] text-white"}`}
              >
                {unreadChatCount}
              </span>
            )}
          </button>

          {/* Theme Toggle (Desktop & Tablet) */}
          <button
            type="button"
            onClick={onToggleTheme}
            className="hidden sm:flex p-2 rounded-full bg-[var(--color-surface-secondary)] hover:bg-[var(--color-surface-hover)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
            title="Switch Theme"
          >
            <ThemeIcon
              theme={theme}
              className={`w-4 h-4 ${theme === "dark" ? "text-amber-400" : "text-gray-700"}`}
            />
          </button>

          {/* Action Button (Desktop): End Meeting (Host) or Leave (Participant) */}
          {isHost ? (
            <button
              type="button"
              onClick={handleEndRoomForAll}
              className="hidden sm:flex items-center gap-1.5 p-1.5 sm:px-3 sm:py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer shrink-0"
              title="End meeting for all participants"
            >
              <span className="hidden lg:inline">End Meeting</span>
              <svg
                className="w-3.5 h-3.5"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <rect width="14" height="14" x="5" y="5" rx="2" />
              </svg>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleLeaveRoom}
              className="hidden sm:flex items-center gap-1 p-1.5 sm:px-3 sm:py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer shrink-0"
              title="Leave room"
            >
              <span className="hidden lg:inline">Leave</span>
              <svg
                className="w-3.5 h-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>
          )}
        </div>
      </header>

      {/* 2. DEDICATED MOBILE BOTTOM MEETING CONTROLS DOCK (< 640px) */}
      <nav
        aria-label="Mobile Meeting Controls"
        className="sm:hidden fixed bottom-3 inset-x-3 z-40 bg-[var(--color-surface)]/95 backdrop-blur-xl rounded-2xl border border-[var(--color-border)] shadow-2xl p-1.5 flex items-center justify-around gap-1 max-w-md mx-auto"
      >
        {/* 1. Mic Mute / Unmute */}
        <button
          type="button"
          onClick={() => handleToggleMute()}
          className={`flex-1 py-2 px-1 rounded-xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer min-h-[46px] ${
            isMuted
              ? "bg-rose-100 text-rose-600 dark:bg-rose-950/80 dark:text-rose-400"
              : "text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]"
          }`}
          title={isMuted ? "Unmute Mic" : "Mute Mic"}
        >
          <MicIcon muted={isMuted} className="w-4 h-4" />
          <span className="text-[10px] font-semibold leading-tight">
            {isMuted ? "Muted" : "Mic On"}
          </span>
        </button>

        {/* 2. Camera On / Off */}
        <button
          type="button"
          onClick={() => {
            handleToggleVideo();
            if (!isVideoGalleryOpen) toggleVideoGallery();
          }}
          className={`flex-1 py-2 px-1 rounded-xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer min-h-[46px] ${
            !isVideoOn
              ? "bg-rose-100 text-rose-600 dark:bg-rose-950/80 dark:text-rose-400"
              : "text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]"
          }`}
          title={isVideoOn ? "Turn Camera Off" : "Turn Camera On"}
        >
          <CameraIcon off={!isVideoOn} className="w-4 h-4" />
          <span className="text-[10px] font-semibold leading-tight">
            {isVideoOn ? "Camera" : "Cam Off"}
          </span>
        </button>

        {/* 3. Video Grid Toggle (Faces & Screens) */}
        <button
          type="button"
          onClick={toggleVideoGallery}
          className={`flex-1 py-2 px-1 rounded-xl flex flex-col items-center justify-center gap-1 relative transition-all cursor-pointer min-h-[46px] ${
            isVideoGalleryOpen
              ? "bg-emerald-600 text-white shadow-xs"
              : "text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]"
          }`}
          title="Toggle Video Grid"
        >
          <VideoGridIcon className="w-4 h-4" />
          <span className="text-[10px] font-semibold leading-tight">Video</span>
          {totalConnected > 0 && (
            <span
              className={`absolute top-1 right-1.5 px-1 py-0.2 rounded-full text-[9px] font-bold ${isVideoGalleryOpen ? "bg-white text-emerald-700" : "bg-emerald-600 text-white"}`}
            >
              {totalConnected}
            </span>
          )}
        </button>

        {/* 4. Live Chat Toggle */}
        <button
          type="button"
          onClick={() => setIsChatOpen((prev) => !prev)}
          className={`flex-1 py-2 px-1 rounded-xl flex flex-col items-center justify-center gap-1 relative transition-all cursor-pointer min-h-[46px] ${
            isChatOpen
              ? "bg-[var(--color-brand)] text-white shadow-xs"
              : "text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]"
          }`}
          title="Toggle Live Chat"
        >
          <ChatBubbleIcon className="w-4 h-4" />
          <span className="text-[10px] font-semibold leading-tight">Chat</span>
          {unreadChatCount > 0 && (
            <span
              className={`absolute top-1 right-1.5 px-1 py-0.2 rounded-full text-[9px] font-bold ${isChatOpen ? "bg-white text-[var(--color-brand)]" : "bg-[var(--color-brand)] text-white"}`}
            >
              {unreadChatCount}
            </span>
          )}
        </button>

        {/* 5. More Options (...) */}
        <button
          type="button"
          onClick={() => setIsMobileMenuOpen(true)}
          className={`flex-1 py-2 px-1 rounded-xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer min-h-[46px] ${
            isMobileMenuOpen
              ? "bg-[var(--color-surface-hover)] text-[var(--color-text-primary)]"
              : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-primary)]"
          }`}
          title="More Options"
        >
          <svg
            className="w-4 h-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="1.5" />
            <circle cx="6" cy="12" r="1.5" />
            <circle cx="18" cy="12" r="1.5" />
          </svg>
          <span className="text-[10px] font-semibold leading-tight">More</span>
        </button>
      </nav>

      {/* 3. MOBILE MORE OPTIONS BOTTOM SHEET DRAWER */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-[100003] flex items-end justify-center pointer-events-auto sm:hidden animate-in fade-in duration-200">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setIsMobileMenuOpen(false)}
            aria-hidden="true"
          />

          {/* Bottom Sheet Card */}
          <div className="relative w-full max-w-md bg-[var(--color-surface)] border-t border-[var(--color-border)] rounded-t-3xl shadow-2xl p-4 z-10 animate-in slide-in-from-bottom duration-300 pb-6 flex flex-col gap-2">
            <div className="w-12 h-1.5 bg-gray-300 dark:bg-gray-600 rounded-full mx-auto mb-2 shrink-0" />

            <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
              <div className="flex items-center gap-2">
                <span
                  className={`w-2 h-2 rounded-full ${isSocketConnected ? "bg-emerald-500 animate-pulse" : "bg-amber-500"}`}
                />
                <span className="font-heading font-extrabold text-sm text-[var(--color-text-primary)]">
                  Meeting Options
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(false)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-xs text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
              >
                ✕
              </button>
            </div>

            {/* Hand Raise */}
            <button
              type="button"
              onClick={() => {
                handleToggleHand();
                setIsMobileMenuOpen(false);
              }}
              className="flex items-center justify-between w-full p-3 rounded-xl hover:bg-[var(--color-surface-hover)] text-xs font-semibold text-[var(--color-text-primary)] cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <HandRaiseIcon className="w-5 h-5 text-amber-500" />
                <span>{isHandRaised ? "Lower Hand" : "Raise Hand"}</span>
              </span>
              {isHandRaised && (
                <span className="text-[11px] text-amber-600 font-bold">
                  Raised
                </span>
              )}
            </button>

            {toggleScreenShare && (
              <button
                type="button"
                onClick={() => {
                  toggleScreenShare();
                  setIsMobileMenuOpen(false);
                }}
                className="flex items-center justify-between w-full p-3 rounded-xl hover:bg-[var(--color-surface-hover)] text-xs font-semibold text-[var(--color-text-primary)] cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <ScreenShareIcon className="w-5 h-5 text-[var(--color-brand)]" />
                  <span>
                    {isScreenSharing ? "Stop Screen Sharing" : "Share Screen"}
                  </span>
                </span>
                {isScreenSharing && (
                  <span className="text-[11px] text-blue-600 font-bold">
                    Sharing
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              data-tools-toggle="true"
              onClick={() => {
                setIsToolsOpen?.((prev) => !prev);
                setIsMobileMenuOpen(false);
              }}
              className="flex items-center justify-between w-full p-3 rounded-xl hover:bg-[var(--color-surface-hover)] text-xs font-semibold text-[var(--color-text-primary)] cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <ToolsGridIcon className="w-5 h-5 text-[var(--color-brand)]" />
                <span>Study Tools</span>
              </span>
              {roomTimer?.isRunning || pendingDoubtCount > 0 ? (
                <span className="flex items-center gap-1.5">
                  <HeaderTimerBadge
                    roomTimer={roomTimer}
                    serverOffsetMs={timerServerOffsetMs}
                  />
                  {pendingDoubtCount > 0 && (
                    <span className="text-xs px-2 py-0.5 rounded-full font-bold bg-amber-500/15 text-amber-600 dark:text-amber-300">
                      {pendingDoubtCount} doubts
                    </span>
                  )}
                </span>
              ) : (
                <span className="text-[10px] font-semibold text-[var(--color-text-secondary)]">
                  Timer, Doubts, Status, Goals
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setIsMembersOpen?.((prev) => !prev);
                setIsMobileMenuOpen(false);
              }}
              className="flex items-center justify-between w-full p-3 rounded-xl hover:bg-[var(--color-surface-hover)] text-xs font-semibold text-[var(--color-text-primary)] cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <MembersIcon className="w-5 h-5 text-[var(--color-brand)]" />
                <span>Room Members</span>
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full font-bold bg-[#543FE3]/15 text-[#543FE3]">
                {totalConnected}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onToggleTheme();
                setIsMobileMenuOpen(false);
              }}
              className="flex items-center justify-between w-full p-3 rounded-xl hover:bg-[var(--color-surface-hover)] text-xs font-semibold text-[var(--color-text-primary)] cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <ThemeIcon
                  theme={theme}
                  className={`w-5 h-5 ${theme === "dark" ? "text-amber-400" : "text-slate-700"}`}
                />
                <span>
                  Switch to {theme === "dark" ? "Light Mode" : "Dark Mode"}
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                handleCopyInvite();
                setIsMobileMenuOpen(false);
              }}
              className="flex items-center justify-between w-full p-3 rounded-xl hover:bg-[var(--color-surface-hover)] text-xs font-semibold text-[var(--color-text-primary)] cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <CopyIcon className="w-5 h-5 text-emerald-500" />
                <span>Copy Invite Link</span>
              </span>
              {copiedLink && (
                <span className="text-xs text-emerald-600 font-bold">
                  Copied!
                </span>
              )}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
