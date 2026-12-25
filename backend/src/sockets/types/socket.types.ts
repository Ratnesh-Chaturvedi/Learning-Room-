/**
 * WebRTC Session Description and ICE Candidate data interfaces (Node.js backend compatible)
 */
export type RTCSessionDescriptionData = unknown;
export type RTCIceCandidateData = unknown;

/**
 * Room privacy and access metadata cached in memory
 */
export interface RoomMeta {
  id: string;
  roomCode?: string;
  isPrivate: boolean;
  maxParticipants?: number;
  creatorId?: string | null;
  inviteToken?: string | null;
  status?: "ACTIVE" | "SCHEDULED" | "ENDED";
  scheduledAt?: Date | string | null;
  scheduledEndTime?: Date | string | null;
  title?: string | null;
}

/**
 * Information regarding a connected peer in a live collaborative room.
 */
export interface PeerUser {
  socketId: string;
  userId: string;
  name: string;
  avatar?: string;
  isAudioMuted: boolean;
  isVideoOff: boolean;
  isHandRaised: boolean;
  isScreenSharing?: boolean;
  screenStreamId?: string | null;
  screenTrackId?: string | null;
  screenMid?: string | null;
  deskStatus?: string;
  joinedAt: string;
}

/**
 * A user waiting in the knock/admission queue for host approval.
 */
export interface WaitingPeer {
  socketId: string;
  userId: string;
  name: string;
  avatar?: string;
  deskStatus?: string;
  requestedAt: string;
  isRejoin?: boolean;
}

/**
 * WebRTC Signaling Data Payloads
 */
export interface JoinRoomPayload {
  roomId: string;
  inviteToken?: string;
  user?: {
    id?: string;
    name?: string;
    avatar?: string;
  };
  initialMediaState?: {
    isAudioMuted?: boolean;
    isVideoOff?: boolean;
    deskStatus?: string;
  };
}

export interface KnockDecisionPayload {
  roomId: string;
  targetSocketId: string;
}

export interface WebRtcOfferPayload {
  targetSocketId: string;
  sdp: RTCSessionDescriptionData;
  screenStreamId?: string | null;
  screenTrackId?: string | null;
  screenMid?: string | null;
}

export interface WebRtcAnswerPayload {
  targetSocketId: string;
  sdp: RTCSessionDescriptionData;
  screenStreamId?: string | null;
  screenTrackId?: string | null;
  screenMid?: string | null;
}

export interface WebRtcIceCandidatePayload {
  targetSocketId: string;
  candidate: RTCIceCandidateData;
}

/**
 * Live Room Media Controls
 */
export interface ToggleMediaPayload {
  roomId: string;
  isMuted?: boolean;
  isVideoOff?: boolean;
  isHandRaised?: boolean;
  isScreenSharing?: boolean;
  streamId?: string | null;
  trackId?: string | null;
  screenMid?: string | null;
}

/**
 * Live Room Chat
 */
export interface SendChatMessagePayload {
  roomId: string;
  text: string;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  sender: {
    id: string;
    name: string;
    avatar?: string;
  };
  text: string;
  timestamp: string;
}

export interface EmojiReactionPayload {
  roomId: string;
  emoji: string;
  startX?: number;
}

export interface KickPeerPayload {
  roomId: string;
  targetSocketId: string;
  targetUserId?: string;
  reason?: string;
}

export interface MutePeerPayload {
  roomId: string;
  targetSocketId: string;
}

export interface MuteAllPayload {
  roomId: string;
}

/**
 * Live Room Shared Pomodoro Timer State
 */
export type TimerMode = "focus" | "break";

export interface RoomTimerState {
  roomId: string;
  mode: TimerMode;
  durationMinutes: number;
  endsAt: number | null; // Millisecond timestamp when running, or null when paused/stopped
  remainingSeconds: number; // Remaining time in seconds when paused or stopped
  isRunning: boolean;
  serverNow?: number; // Server clock epoch ms at emission time for client clock-skew compensation
  startedBy?: {
    userId: string;
    name: string;
  };
  lastUpdatedAt: string;
}

export interface StartTimerPayload {
  roomId: string;
  durationMinutes?: number;
  mode?: TimerMode;
}

export interface PauseTimerPayload {
  roomId: string;
}

export interface ResumeTimerPayload {
  roomId: string;
}

export interface ResetTimerPayload {
  roomId: string;
  durationMinutes?: number;
  mode?: TimerMode;
}

/**
 * Tool 2: Dedicated Doubt Board
 */
export type DoubtStatus = "pending" | "resolved";

export interface DoubtItem {
  id: string;
  roomId: string;
  text: string;
  status: DoubtStatus;
  author: {
    id: string;
    name: string;
    avatar?: string;
  };
  createdAt: string;
  upvoterIds: string[];
  upvoteCount: number;
  solutionNote?: string | null;
  resolvedAt?: string | null;
  resolvedBy?: {
    id: string;
    name: string;
  } | null;
}

export interface AddDoubtPayload {
  roomId: string;
  text: string;
}

export interface UpvoteDoubtPayload {
  roomId: string;
  doubtId: string;
}

export interface ResolveDoubtPayload {
  roomId: string;
  doubtId: string;
  solutionNote?: string;
}

export interface DeleteDoubtPayload {
  roomId: string;
  doubtId: string;
}

/**
 * Tool 3: Pinned Links / Session Resources & Shared Code Scratchpad
 */
export interface PinnedResource {
  id: string;
  roomId: string;
  url: string;
  label: string;
  addedBy: {
    id: string;
    name: string;
  };
  createdAt: string;
}

export interface AddResourcePayload {
  roomId: string;
  url: string;
  label?: string;
}

export interface DeleteResourcePayload {
  roomId: string;
  resourceId: string;
}

export interface ScratchpadState {
  roomId: string;
  language: string;
  content: string;
  updatedBy?: {
    id: string;
    name: string;
  } | null;
  updatedAt: string;
}

export interface UpdateScratchpadPayload {
  roomId: string;
  language?: string;
  content?: string;
}

/**
 * Tool 3: Desk Status & Activity Badges
 */
export interface DeskStatusUpdatePayload {
  roomId: string;
  status: string;
}

/**
 * Tool 4: Goal Celebrations & Live High-Fives
 */
export interface GoalCompletedPayload {
  roomId: string;
  goalId?: string;
  goalTitle: string;
}

export interface GoalHighFivePayload {
  roomId: string;
  celebrationId: string;
}

/**
 * Room session attendance record (preserved after room termination)
 */
export interface RoomAttendee {
  userId: string;
  name: string;
  avatar?: string;
  joinedAt: string;
  isHost?: boolean;
}


