import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
} from "react";
import { useNavigate } from "react-router-dom";
import { io } from "socket.io-client";
import { useAuth } from "./AuthContext";
import { useTheme } from "./ThemeContext";
import { useWebRtc } from "../hooks/useWebRtc";
import { roomApi } from "../api/room.api";

import { copyRoomInviteLink } from "../utils/roomHelpers";

const RoomContext = createContext(null);

const HAND_RAISE_AUTO_LOWER_MS = 5000;

function pickDisplayName(...candidates) {
  for (const val of candidates) {
    const trimmed = typeof val === "string" ? val.trim() : "";
    if (trimmed && trimmed.toLowerCase() !== "collaborator") return trimmed;
  }
  return "Member";
}

function playHandRaiseChime() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    // Crisp pleasant "ting" bell harmonic
    const tones = [
      { freq: 1046.5, gain: 0.14, duration: 0.55 },
      { freq: 2093, gain: 0.05, duration: 0.38 },
    ];
    tones.forEach((tone, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(tone.freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(tone.gain, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + tone.duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + tone.duration + 0.02);
      if (idx === 0) {
        osc.onended = () => ctx.close().catch(() => {});
      }
    });
  } catch {
    // Ignore autoplay errors gracefully
  }
}

function formatChatMessage(msg, currentUserId) {
  return {
    id: msg.id,
    sender: pickDisplayName(msg.sender?.name, msg.senderName),
    avatar: msg.sender?.avatar || msg.avatar,
    time: new Date(msg.timestamp || Date.now()).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    }),
    text: msg.text,
    isMe: (msg.sender?.id || msg.userId) === currentUserId,
  };
}

function resolveToggleValue(prev, explicitValue) {
  if (typeof explicitValue === "boolean") return explicitValue;
  if (typeof explicitValue === "function") return explicitValue(prev);
  return !prev;
}

function getSocketUrl() {
  const envUrl = (
    import.meta.env.VITE_SOCKET_URL ||
    import.meta.env.VITE_API_URL?.replace(/\/api\/v1\/?$/, "") ||
    ""
  ).replace(/\/+$/, "");

  const isLocalHost =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1" ||
      window.location.hostname.startsWith("192.168."));

  if (isLocalHost) {
    return envUrl && !envUrl.includes("onrender.com")
      ? envUrl
      : `http://${window.location.hostname}:5000`;
  }
  return envUrl && !envUrl.includes("localhost")
    ? envUrl
    : "https://learning-room-backend.onrender.com";
}

// Room state provider for WebRTC media, sockets, and moderation
export function RoomProvider({
  roomId: rawRoomId,
  inviteToken = "",
  children,
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { theme: globalTheme } = useTheme();

  // Normalize room code to uppercase for guaranteed matching across participants
  const roomId = useMemo(
    () => (rawRoomId || "").trim().toUpperCase(),
    [rawRoomId],
  );

  // Socket instance created once per provider mount; connected inside useEffect so React StrictMode remounts reconnect cleanly
  const socket = useMemo(() => {
    return io(getSocketUrl(), {
      autoConnect: false,
      auth: (cb) => {
        const token =
          typeof localStorage !== "undefined"
            ? localStorage.getItem("learningroom_token") || ""
            : "";
        cb({ token });
      },
      transports: ["polling", "websocket"],
      reconnectionAttempts: 20,
      reconnectionDelay: 1000,
      timeout: 15000,
    });
  }, []);

  const [isSocketConnected, setIsSocketConnected] = useState(
    () => socket?.connected || false,
  );
  useEffect(() => {
    if (!socket) return;
    const onConnect = () => setIsSocketConnected(true);
    const onDisconnect = () => setIsSocketConnected(false);
    const onConnectError = (err) => {
      console.warn("[Room Socket] Connection error:", err.message);
      setIsSocketConnected(false);
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
    };
  }, [socket]);

  // Room metadata state
  const [roomTitle, setRoomTitle] = useState("Learning Room");
  const [roomDetails, setRoomDetails] = useState(null);
  const [roomMeta, setRoomMeta] = useState(null);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isMembersOpen, setIsMembersOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Live Room Admission Gate (True only when server confirms peer admission; prevents premature room glimpse)
  const [isJoinedRoom, setIsJoinedRoom] = useState(false);

  // Kicked by Host State
  const [isKicked, setIsKicked] = useState(false);
  const [kickedReason, setKickedReason] = useState("");

  // Non-existent Room State (e.g. user entered random LR-1002 that doesn't exist)
  const [isRoomNotFound, setIsRoomNotFound] = useState(false);
  const [notFoundMessage, setNotFoundMessage] = useState("");

  // Room Capacity Full State (atomic server rejection for public rooms)
  const [isRoomFull, setIsRoomFull] = useState(false);
  const [roomFullInfo, setRoomFullInfo] = useState(null);

  // Private Waiting Room & Knock states
  const [isWaiting, setIsWaiting] = useState(false);
  const [waitingMessage, setWaitingMessage] = useState(
    "Waiting for the host to let you in...",
  );
  const [knockRequests, setKnockRequests] = useState([]);

  // Connected WebRTC Peers
  const [peers, setPeers] = useState([]);

  // Real-time Chat
  const [chatMessages, setChatMessages] = useState([]);

  // Media states (Camera defaults to off to protect privacy and avoid unwanted webcam LED lighting)
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOn, setIsVideoOn] = useState(false);
  const [isVideoGalleryOpen, setIsVideoGalleryOpen] = useState(true);
  const [isHandRaised, setIsHandRaised] = useState(false);

  // Live Room Shared Pomodoro Timer State
  const [roomTimer, setRoomTimer] = useState({
    mode: "focus",
    durationMinutes: 25,
    endsAt: null,
    remainingSeconds: 25 * 60,
    isRunning: false,
    startedBy: null,
    lastUpdatedAt: null,
  });
  const [timerServerOffsetMs, setTimerServerOffsetMs] = useState(0);

  // Unified Study Tools Panel State ('timer' | 'doubts' | 'status' | 'goals')
  const [isToolsOpen, setIsToolsOpen] = useState(false);
  const [activeToolsTab, setActiveToolsTab] = useState("timer");

  const openToolsTab = useCallback((tab = "timer") => {
    setActiveToolsTab(tab);
    setIsToolsOpen(true);
  }, []);

  // Tool 2: Dedicated Doubt Board State
  const [doubts, setDoubts] = useState([]);

  // Tool 3: Pinned Links / Resources & Shared Code Scratchpad State
  const [resources, setResources] = useState([]);
  const [resourceError, setResourceError] = useState("");
  const [scratchpad, setScratchpad] = useState({
    language: "javascript",
    content: "",
    updatedBy: null,
    updatedAt: null,
  });

  // Tool 3: Desk Status & Activity Badge State
  const [deskStatus, setDeskStatus] = useState(() => {
    try {
      return sessionStorage.getItem("learningroom_desk_status") || "";
    } catch (_e) {
      return "";
    }
  });
  const deskStatusRef = useRef(deskStatus);
  useEffect(() => {
    deskStatusRef.current = deskStatus;
  }, [deskStatus]);

  // Hand Raise toasts & auto-lower timers (5 seconds)
  const [handRaiseToasts, setHandRaiseToasts] = useState([]);
  const localHandTimerRef = useRef(null);
  const remoteHandTimersRef = useRef(new Map());

  // Tool 4: Goal Celebrations & Live High-Five Toasts
  const [goalToasts, setGoalToasts] = useState([]);
  const goalToastTimersRef = useRef(new Map());

  // Room Termination State
  const [isRoomTerminated, setIsRoomTerminated] = useState(false);
  const [terminationInfo, setTerminationInfo] = useState(null);

  // Scheduled Room State (Holding room until scheduledAt arrives or host starts early)
  const [isRoomScheduled, setIsRoomScheduled] = useState(false);
  const [scheduledInfo, setScheduledInfo] = useState(null);

  // Keep refs for media states and metadata so socket effects never tear down connections on state updates
  const isMutedRef = useRef(isMuted);
  const isVideoOnRef = useRef(isVideoOn);
  const peersRef = useRef(peers);
  const roomTitleRef = useRef(roomTitle);
  const isRoomNotFoundRef = useRef(isRoomNotFound);
  const isRoomTerminatedRef = useRef(isRoomTerminated);
  useEffect(() => {
    isMutedRef.current = isMuted;
    isVideoOnRef.current = isVideoOn;
    peersRef.current = peers;
    roomTitleRef.current = roomTitle;
    isRoomNotFoundRef.current = isRoomNotFound;
    isRoomTerminatedRef.current = isRoomTerminated;
  }, [isMuted, isVideoOn, peers, roomTitle, isRoomNotFound, isRoomTerminated]);

  // Floating Reactions
  const [floatingReactions, setFloatingReactions] = useState([]);

  // Room-specific Theme state
  const [roomTheme, setRoomTheme] = useState(() => {
    try {
      const saved = localStorage.getItem(`room_theme_${roomId}`);
      if (saved === "dark" || saved === "light") return saved;
    } catch (_e) {
      // Ignore localStorage read errors
    }
    return globalTheme || "light";
  });

  const handleToggleRoomTheme = useCallback(() => {
    setRoomTheme((prev) => {
      const next = prev === "light" ? "dark" : "light";
      try {
        localStorage.setItem(`room_theme_${roomId}`, next);
      } catch (_e) {
        // Ignore localStorage write errors
      }
      return next;
    });
  }, [roomId]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", roomTheme);
    document.documentElement.classList.toggle("dark", roomTheme === "dark");
    return () => {
      const fallbackTheme =
        localStorage.getItem("learningroom_theme") || globalTheme || "light";
      document.documentElement.setAttribute("data-theme", fallbackTheme);
      document.documentElement.classList.toggle(
        "dark",
        fallbackTheme === "dark",
      );
    };
  }, [roomTheme, globalTheme]);

  // Load Room Details from Backend
  useEffect(() => {
    let isMounted = true;
    const fetchRoom = async () => {
      try {
        const res = await roomApi.getRoomDetails(roomId);
        const room = res.data?.room || res.data?.data || res.data;
        if (isMounted && room && (room.id || room.roomCode)) {
          setIsRoomNotFound(false);
          if (room.status === "ENDED") {
            setRoomDetails(room);
            setRoomTitle(room.title || "Learning Room");
            setIsRoomTerminated(true);
            setTerminationInfo({
              reason: "This room session has already been ended by the host.",
              endedAt: room.endedAt || new Date().toISOString(),
              joinedUsers: Array.isArray(room.participants)
                ? room.participants.map((p) => ({
                    userId: p.id,
                    name: p.name,
                    avatar: p.avatar,
                    isHost: p.id === room.creatorId,
                  }))
                : [],
            });
            return;
          }

          // Check if scheduled end time has already elapsed
          if (
            room.scheduledEndTime &&
            new Date(room.scheduledEndTime).getTime() <= Date.now()
          ) {
            setIsRoomTerminated(true);
            setTerminationInfo({
              reason: "This scheduled meeting duration has ended.",
              endedAt: room.scheduledEndTime,
            });
            return;
          }

          // Check if meeting has a planned start time in the future
          const isFutureScheduled =
            room.status === "SCHEDULED" &&
            room.scheduledAt &&
            new Date(room.scheduledAt).getTime() > Date.now();

          if (isFutureScheduled) {
            setIsRoomScheduled(true);
            setScheduledInfo({
              title: room.title || "Scheduled Meeting",
              scheduledAt: room.scheduledAt,
              scheduledEndTime: room.scheduledEndTime,
              creatorName: room.creator?.name || "The Host",
            });
          } else {
            setIsRoomScheduled(false);
          }

          setRoomDetails(room);
          setRoomTitle(room.title || "Learning Room");
        }
      } catch (err) {
        const msg = err?.message || "";
        console.warn("[Room Details] Error fetching room details:", msg);
        if (
          msg.includes("404") ||
          msg.includes("does not exist") ||
          msg.includes("not exist") ||
          msg.includes("not found")
        ) {
          if (isMounted) {
            setIsRoomNotFound(true);
            setNotFoundMessage(msg || `The room '${roomId}' does not exist.`);
          }
        }
      }
    };
    fetchRoom();
    return () => {
      isMounted = false;
    };
  }, [roomId]);

  const currentUser = useMemo(
    () => ({
      id: user?.id || "",
      name: pickDisplayName(user?.name, user?.email?.split("@")[0]),
      avatar: user?.avatar,
      color: "#635bdb",
    }),
    [user?.id, user?.name, user?.email, user?.avatar],
  );

  // Determine whether current user is the host / creator
  const isHost = Boolean(
    currentUser?.id &&
    ((roomDetails &&
      (roomDetails.creatorId === currentUser.id ||
        roomDetails.creator?.id === currentUser.id)) ||
      (roomMeta && roomMeta.creatorId === currentUser.id)),
  );

  const maxParticipants =
    roomDetails?.maxParticipants ?? roomMeta?.maxParticipants ?? 10;

  // WebRTC Mesh Hook for live camera, microphone streams & screen sharing
  const {
    localStream,
    remoteStreams,
    remoteScreenStreams,
    isScreenSharing,
    screenStream,
    toggleScreenShare,
  } = useWebRtc({
    roomId,
    socket,
    peers,
    isMuted,
    isVideoOn,
    isEnabled:
      isJoinedRoom &&
      !isRoomScheduled &&
      !isRoomTerminated &&
      !isRoomNotFound &&
      !isKicked &&
      Boolean(currentUser?.id),
  });

  const isKickedRef = useRef(false);
  const localStreamRef = useRef(localStream);
  const screenStreamRef = useRef(screenStream);
  const currentUserRef = useRef(currentUser);
  useEffect(() => {
    localStreamRef.current = localStream;
    screenStreamRef.current = screenStream;
    currentUserRef.current = currentUser;
  }, [localStream, screenStream, currentUser]);

  const stopMediaAndSocket = useCallback(
    (shouldDisconnect = false) => {
      try {
        localStreamRef.current?.getTracks().forEach((t) => t.stop());
        screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      } catch {
        // Ignore stream stop failure
      }
      if (shouldDisconnect) {
        try {
          socket?.disconnect();
        } catch {
          // Ignore disconnect failure
        }
      }
    },
    [socket],
  );

  const emitWebRtcJoinRoom = useCallback(() => {
    const cu = currentUserRef.current;
    if (!socket || !cu?.id) return;
    socket.emit("webrtc:join-room", {
      roomId,
      inviteToken,
      user: {
        id: cu.id,
        name: cu.name,
        avatar: cu.avatar,
      },
      initialMediaState: {
        isAudioMuted: isMutedRef.current,
        isVideoOff: !isVideoOnRef.current,
        deskStatus: deskStatusRef.current,
      },
    });
  }, [socket, roomId, inviteToken]);

  // Auto-terminate meeting when scheduledEndTime is reached
  useEffect(() => {
    if (!roomDetails?.scheduledEndTime) return;
    const endTime = new Date(roomDetails.scheduledEndTime).getTime();
    const remainingMs = endTime - Date.now();

    const timer = setTimeout(
      () => {
        setIsRoomTerminated(true);
        setTerminationInfo({
          reason: "This scheduled meeting duration has ended.",
          endedAt: roomDetails.scheduledEndTime,
        });
        stopMediaAndSocket(true);
      },
      Math.max(0, remainingMs),
    );

    return () => clearTimeout(timer);
  }, [roomDetails?.scheduledEndTime, stopMediaAndSocket]);

  // Auto-activate scheduled room when scheduled start time is reached
  useEffect(() => {
    if (!isRoomScheduled || !scheduledInfo?.scheduledAt) return;
    const startTime = new Date(scheduledInfo.scheduledAt).getTime();
    const remainingMs = startTime - Date.now();

    const triggerActivation = () => {
      setIsRoomScheduled(false);
      setRoomDetails((prev) => (prev ? { ...prev, status: "ACTIVE" } : prev));
      if (socket?.connected) {
        emitWebRtcJoinRoom();
      }
    };

    if (remainingMs <= 0) {
      triggerActivation();
      return;
    }

    const timer = setTimeout(triggerActivation, remainingMs);
    return () => clearTimeout(timer);
  }, [isRoomScheduled, scheduledInfo?.scheduledAt, socket, emitWebRtcJoinRoom]);

  // Host starts scheduled room early
  const handleStartScheduledRoomEarly = useCallback(async () => {
    try {
      const targetId = roomDetails?.id || roomDetails?.roomCode || roomId;
      await roomApi.startRoom(targetId);
      setIsRoomScheduled(false);
      setRoomDetails((prev) => (prev ? { ...prev, status: "ACTIVE" } : prev));
      if (socket?.connected) {
        emitWebRtcJoinRoom();
      }
    } catch (err) {
      console.warn("Failed to start scheduled room early:", err);
    }
  }, [roomDetails, roomId, socket, emitWebRtcJoinRoom]);

  // Floating reactions trigger
  const triggerReaction = useCallback(
    (emoji, broadcast = true) => {
      const id = Date.now() + Math.random();
      const startX = 40 + Math.random() * 20;
      setFloatingReactions((prev) => [...prev, { id, emoji, startX }]);
      setTimeout(() => {
        setFloatingReactions((prev) => prev.filter((r) => r.id !== id));
      }, 2400);

      if (broadcast && socket) {
        socket.emit("chat:reaction", { roomId, emoji });
      }
    },
    [roomId, socket],
  );

  // Socket.io initialization & WebRTC Signaling
  useEffect(() => {
    if (!socket) return;

    const emitJoinRoom = () => {
      if (
        isKickedRef.current ||
        isRoomNotFoundRef.current ||
        isRoomTerminatedRef.current ||
        !currentUserRef.current?.id
      ) {
        return;
      }
      emitWebRtcJoinRoom();
    };

    if (socket.connected) {
      emitJoinRoom();
    }

    const updatePeerBySocketId = (socketId, patch) => {
      setPeers((prev) =>
        prev.map((p) => (p.socketId === socketId ? { ...p, ...patch } : p)),
      );
    };

    const handleRoomNotFound = (data) => {
      setIsJoinedRoom(false);
      setIsRoomNotFound(true);
      setNotFoundMessage(
        data?.message || `The room '${roomId}' does not exist.`,
      );
    };

    const handleRoomMeta = (meta) => {
      if (meta) setRoomMeta(meta);
    };

    const handleKickSuccess = (data) => {
      if (data?.targetSocketId) {
        setPeers((prev) =>
          prev.filter((p) => p.socketId !== data.targetSocketId),
        );
      }
    };

    const handleWaiting = (data) => {
      setIsJoinedRoom(false);
      setIsWaiting(true);
      setWaitingMessage(
        data.message || "Waiting for the host to let you in...",
      );
    };

    const syncJoinedRoomPeers = (rawPeers) => {
      setIsWaiting(false);
      setIsKicked(false);
      setIsRoomFull(false);
      setRoomFullInfo(null);
      setIsJoinedRoom(true);
      const myId = currentUserRef.current?.id;
      const filtered = (rawPeers || []).filter(
        (p) => p.socketId !== socket.id && (!myId || p.userId !== myId),
      );
      setPeers(filtered);
      if (filtered.some((p) => p.isScreenSharing)) {
        setIsVideoGalleryOpen(true);
      }
      socket.emit("timer:get-state", { roomId });
      socket.emit("doubt:get-history", { roomId });
      socket.emit("resource:get-all", { roomId });
      socket.emit("scratchpad:get", { roomId });
      if (deskStatusRef.current) {
        socket.emit("user:status_update", {
          roomId,
          status: deskStatusRef.current,
        });
      }
    };

    const handleKnockApproved = (data) => syncJoinedRoomPeers(data?.peers);

    const handleKnockDenied = (data) => {
      setIsJoinedRoom(false);
      setTerminationInfo({
        reason:
          data.message ||
          "The host has denied your request to join this meeting.",
        endedAt: new Date().toISOString(),
      });
      setIsRoomTerminated(true);
      setTimeout(() => navigate("/dashboard"), 2500);
    };

    const handleKnockRequest = (knockPeer) => {
      setKnockRequests((prev) =>
        prev.some((p) => p.socketId === knockPeer.socketId)
          ? prev
          : [...prev, knockPeer],
      );
    };

    const handleRoomPeers = (data) => syncJoinedRoomPeers(data?.peers);

    const handlePeerJoined = (newPeer) => {
      if (!newPeer || newPeer.socketId === socket.id) return;
      const myId = currentUserRef.current?.id;
      if (myId && newPeer.userId === myId) return;
      setPeers((prev) =>
        prev.some(
          (p) =>
            p.socketId === newPeer.socketId ||
            (myId && p.userId === newPeer.userId),
        )
          ? prev
          : [...prev, newPeer],
      );
    };

    const handlePeerLeft = (data) => {
      if (data?.socketId === "all") {
        setPeers([]);
      } else {
        setPeers((prev) => prev.filter((p) => p.socketId !== data.socketId));
      }
    };

    const handleAudioStatus = ({ socketId, isAudioMuted }) =>
      updatePeerBySocketId(socketId, { isAudioMuted });

    const handleForceMute = (data) => {
      setIsMuted(true);
      try {
        localStreamRef.current?.getAudioTracks().forEach((track) => {
          track.enabled = false;
        });
      } catch {
        // Ignore track update failure
      }
      if (data?.reason) {
        console.log("[Media] Remotely muted by host:", data.reason);
      }
    };

    const handleVideoStatus = ({ socketId, isVideoOff }) =>
      updatePeerBySocketId(socketId, { isVideoOff });

    const remoteHandTimers = remoteHandTimersRef.current;

    const handleHandRaise = ({ socketId, userId, isHandRaised: raised }) => {
      const targetPeer = peersRef.current.find(
        (p) => p.socketId === socketId || (userId && p.userId === userId),
      );
      const isSelf = socketId === socket.id;

      if (isSelf) {
        setIsHandRaised(Boolean(raised));
        return;
      }

      updatePeerBySocketId(socketId, { isHandRaised: Boolean(raised) });

      const existingTimer = remoteHandTimers.get(socketId);
      if (existingTimer) {
        clearTimeout(existingTimer);
        remoteHandTimers.delete(socketId);
      }

      if (raised) {
        playHandRaiseChime();
        const toastId = `hand-${socketId}-${Date.now()}`;
        const raiserName = pickDisplayName(targetPeer?.name);
        setHandRaiseToasts((prev) => [
          ...prev.filter((t) => t.socketId !== socketId).slice(-2),
          { id: toastId, socketId, name: raiserName },
        ]);

        // Auto-lower remote badge and dismiss toast after 5 seconds
        const timerId = setTimeout(() => {
          setPeers((prev) =>
            prev.map((p) =>
              p.socketId === socketId ? { ...p, isHandRaised: false } : p,
            ),
          );
          setHandRaiseToasts((prev) => prev.filter((t) => t.id !== toastId));
          remoteHandTimers.delete(socketId);
        }, HAND_RAISE_AUTO_LOWER_MS);
        remoteHandTimers.set(socketId, timerId);
      } else {
        setHandRaiseToasts((prev) =>
          prev.filter((t) => t.socketId !== socketId),
        );
      }
    };

    const handleScreenShareStatus = ({
      socketId,
      isScreenSharing,
      streamId,
      trackId,
      screenMid,
    }) => {
      updatePeerBySocketId(socketId, {
        isScreenSharing: Boolean(isScreenSharing),
        screenStreamId: isScreenSharing ? streamId || null : null,
        screenTrackId: isScreenSharing ? trackId || null : null,
        screenMid: isScreenSharing ? screenMid || null : null,
      });
      if (isScreenSharing) {
        setIsVideoGalleryOpen(true);
      }
    };

    const handleKicked = (data) => {
      const myId = currentUserRef.current?.id;
      const isMySocket =
        !data?.targetSocketId || data.targetSocketId === socket?.id;
      const isMyUserId =
        data?.targetUserId && myId && data.targetUserId === myId;
      if (!isMySocket && !isMyUserId) return;

      isKickedRef.current = true;
      setIsJoinedRoom(false);
      setIsKicked(true);
      setKickedReason(
        data?.reason || "You were removed from this meeting by the host.",
      );
      setPeers([]);
      stopMediaAndSocket(true);
    };

    const handleChatHistory = (history) => {
      if (!Array.isArray(history)) return;
      const myId = currentUserRef.current?.id;
      setChatMessages(history.map((msg) => formatChatMessage(msg, myId)));
    };

    const handleNewMessage = (msg) => {
      const myId = currentUserRef.current?.id;
      setChatMessages((prev) => [...prev, formatChatMessage(msg, myId)]);
    };

    const handleEmojiReaction = (data) => {
      triggerReaction(data.emoji, false);
    };

    const handleRoomTerminated = (data) => {
      console.log("[Room] Meeting terminated by host:", data);
      roomApi.invalidateRoomLists();
      setIsJoinedRoom(false);
      setIsRoomTerminated(true);
      setTerminationInfo((prev) => ({
        reason: data?.reason || "The host has ended this meeting.",
        endedAt: data?.endedAt || new Date().toISOString(),
        joinedUsers:
          Array.isArray(data?.joinedUsers) && data.joinedUsers.length > 0
            ? data.joinedUsers
            : prev?.joinedUsers || [],
      }));
      setPeers([]);
      stopMediaAndSocket(true);
    };

    const handleRoomScheduled = (data) => {
      setIsJoinedRoom(false);
      setIsRoomScheduled(true);
      setScheduledInfo({
        title: data?.title || roomTitleRef.current,
        scheduledAt: data?.scheduledAt,
        scheduledEndTime: data?.scheduledEndTime,
        creatorName: "The Host",
      });
    };

    const handleRoomUpdated = (data) => {
      if (data?.status === "ACTIVE") {
        setIsRoomScheduled(false);
        setRoomDetails((prev) => (prev ? { ...prev, status: "ACTIVE" } : prev));
        emitWebRtcJoinRoom();
      }
    };

    // Room capacity full (public room atomic admission rejection)
    const handleRoomFull = (data) => {
      setIsJoinedRoom(false);
      setIsRoomFull(true);
      setRoomFullInfo({
        currentCount: data?.currentCount ?? 0,
        maxParticipants: data?.maxParticipants ?? 10,
        message:
          data?.message ||
          `This room has reached its limit of ${data?.maxParticipants ?? 10} participants.`,
      });
    };

    // Room error
    const handleRoomError = (data) => {
      if (data?.code === "AUTH_REQUIRED") {
        navigate("/login", {
          state: { from: { pathname: window.location.pathname } },
          replace: true,
        });
        return;
      }
      alert(data?.message || "Room error or session expired.");
      if (data?.code === "ROOM_FULL") {
        return;
      }
      navigate("/dashboard");
    };

    // Shared Pomodoro timer synchronization (with server clock-offset tracking)
    const handleTimerSync = (timerState) => {
      if (timerState && typeof timerState === "object") {
        const serverNow =
          typeof timerState.serverNow === "number"
            ? timerState.serverNow
            : timerState.lastUpdatedAt
              ? Date.parse(timerState.lastUpdatedAt)
              : NaN;
        if (Number.isFinite(serverNow)) {
          setTimerServerOffsetMs(serverNow - Date.now());
        }
        setRoomTimer(timerState);
      }
    };

    // Tool 2: Doubt Board synchronization
    const handleDoubtHistory = (data) => {
      const items = Array.isArray(data) ? data : data?.doubts;
      if (Array.isArray(items)) {
        setDoubts(items);
      }
    };

    const handleDoubtAdded = (doubt) => {
      if (!doubt?.id) return;
      setDoubts((prev) =>
        prev.some((item) => item.id === doubt.id) ? prev : [doubt, ...prev],
      );
    };

    const handleDoubtResolved = (updated) => {
      if (!updated?.id) return;
      setDoubts((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
    };

    const handleDoubtDeleted = (data) => {
      if (!data?.doubtId) return;
      setDoubts((prev) => prev.filter((item) => item.id !== data.doubtId));
    };

    // Tool 3: Pinned Links / Resources & Shared Code Scratchpad
    const handleResourceHistory = (items) => {
      if (Array.isArray(items)) setResources(items);
    };

    const handleResourceAdded = (item) => {
      if (!item?.id) return;
      setResourceError("");
      setResources((prev) =>
        prev.some((r) => r.id === item.id) ? prev : [item, ...prev],
      );
    };

    const handleResourceDeleted = (data) => {
      if (!data?.resourceId) return;
      setResources((prev) => prev.filter((r) => r.id !== data.resourceId));
    };

    const handleResourceError = (data) => {
      setResourceError(data?.message || "Unable to save link.");
    };

    const handleScratchpadSync = (nextState) => {
      if (nextState && typeof nextState === "object") {
        setScratchpad(nextState);
      }
    };

    // Tool 3: Peer Desk Status synchronization
    const handlePeerDeskStatus = (data) => {
      const rawStatus = data?.status ?? data?.deskStatus;
      const nextStatus = typeof rawStatus === "string" ? rawStatus : "";
      if (data?.socketId === socket.id) {
        setDeskStatus(nextStatus);
        return;
      }
      setPeers((prev) =>
        prev.map((p) =>
          p.socketId === data?.socketId ||
          (data?.userId && p.userId === data.userId)
            ? { ...p, deskStatus: nextStatus }
            : p,
        ),
      );
    };

    // Tool 4: Goal Celebrations & Live High-Fives
    const toastTimers = goalToastTimersRef.current;
    const handleGoalCelebration = (celebration) => {
      if (!celebration?.id) return;
      setGoalToasts((prev) => {
        if (prev.some((t) => t.id === celebration.id)) return prev;
        return [...prev.slice(-2), { ...celebration, highFiveCount: 0 }];
      });
      const timeoutId = setTimeout(() => {
        setGoalToasts((prev) => prev.filter((t) => t.id !== celebration.id));
        toastTimers.delete(celebration.id);
      }, 8000);
      toastTimers.set(celebration.id, timeoutId);
    };

    const handleGoalHighFive = (data) => {
      if (!data?.celebrationId) return;
      setGoalToasts((prev) =>
        prev.map((t) =>
          t.id === data.celebrationId
            ? { ...t, highFiveCount: (t.highFiveCount || 0) + 1 }
            : t,
        ),
      );
      triggerReaction(data.emoji || "🙌", false);
    };

    const socketBindings = [
      ["connect", emitJoinRoom],
      ["timer:sync", handleTimerSync],
      ["doubt:history", handleDoubtHistory],
      ["doubt:added", handleDoubtAdded],
      ["doubt:updated", handleDoubtResolved],
      ["doubt:resolved", handleDoubtResolved],
      ["doubt:deleted", handleDoubtDeleted],
      ["resource:history", handleResourceHistory],
      ["resource:added", handleResourceAdded],
      ["resource:deleted", handleResourceDeleted],
      ["resource:error", handleResourceError],
      ["scratchpad:sync", handleScratchpadSync],
      ["user:status_update", handlePeerDeskStatus],
      ["goal:celebration", handleGoalCelebration],
      ["goal:high_five", handleGoalHighFive],
      ["room:not-found", handleRoomNotFound],
      ["room:full", handleRoomFull],
      ["room:meta", handleRoomMeta],
      ["room:kick-success", handleKickSuccess],
      ["room:waiting", handleWaiting],
      ["room:knock-approved", handleKnockApproved],
      ["room:knock-denied", handleKnockDenied],
      ["room:knock-request", handleKnockRequest],
      ["room:scheduled", handleRoomScheduled],
      ["room:updated", handleRoomUpdated],
      ["webrtc:room-peers", handleRoomPeers],
      ["webrtc:peer-joined", handlePeerJoined],
      ["webrtc:peer-left", handlePeerLeft],
      ["media:audio-status-changed", handleAudioStatus],
      ["media:force-mute", handleForceMute],
      ["media:video-status-changed", handleVideoStatus],
      ["media:hand-raise-changed", handleHandRaise],
      ["media:screenshare-status-changed", handleScreenShareStatus],
      ["chat:history", handleChatHistory],
      ["chat:new-message", handleNewMessage],
      ["chat:emoji-reaction", handleEmojiReaction],
      ["chat:reaction", handleEmojiReaction],
      ["room:terminated", handleRoomTerminated],
      ["room:kicked", handleKicked],
      ["room:error", handleRoomError],
    ];

    socketBindings.forEach(([event, handler]) => socket.on(event, handler));

    return () => {
      socketBindings.forEach(([event, handler]) => socket.off(event, handler));
      toastTimers.forEach((timerId) => clearTimeout(timerId));
      toastTimers.clear();
      remoteHandTimers.forEach((timerId) => clearTimeout(timerId));
      remoteHandTimers.clear();
      if (localHandTimerRef.current) {
        clearTimeout(localHandTimerRef.current);
        localHandTimerRef.current = null;
      }
    };
  }, [
    socket,
    roomId,
    currentUser?.id,
    navigate,
    triggerReaction,
    emitWebRtcJoinRoom,
    stopMediaAndSocket,
  ]);

  // Connect socket after listeners are attached and disconnect on unmount (StrictMode-safe)
  useEffect(() => {
    if (!socket) return;
    if (!socket.connected) {
      socket.connect();
    }
    return () => {
      socket.disconnect();
    };
  }, [socket]);

  // Host Knock Decisions
  const handleKnockDecision = useCallback(
    (eventName, targetSocketId) => {
      socket?.emit(eventName, { roomId, targetSocketId });
      setKnockRequests((prev) =>
        prev.filter((p) => p.socketId !== targetSocketId),
      );
    },
    [socket, roomId],
  );

  const handleApproveKnock = useCallback(
    (targetSocketId) =>
      handleKnockDecision("room:approve-knock", targetSocketId),
    [handleKnockDecision],
  );

  const handleDenyKnock = useCallback(
    (targetSocketId) => handleKnockDecision("room:deny-knock", targetSocketId),
    [handleKnockDecision],
  );

  // Media Toggles
  const handleToggleMute = useCallback(
    (explicitValue) => {
      setIsMuted((prev) => {
        const nextMuted = resolveToggleValue(prev, explicitValue);
        socket?.emit("media:toggle-audio", { roomId, isMuted: nextMuted });
        return nextMuted;
      });
    },
    [socket, roomId],
  );

  const handleToggleVideo = useCallback(
    (explicitValue) => {
      setIsVideoOn((prev) => {
        const nextVideo = resolveToggleValue(prev, explicitValue);
        socket?.emit("media:toggle-video", { roomId, isVideoOff: !nextVideo });
        return nextVideo;
      });
    },
    [socket, roomId],
  );

  const handleToggleHand = useCallback(
    (explicitValue) => {
      setIsHandRaised((prev) => {
        const nextHand = resolveToggleValue(prev, explicitValue);
        if (localHandTimerRef.current) {
          clearTimeout(localHandTimerRef.current);
          localHandTimerRef.current = null;
        }
        socket?.emit("media:raise-hand", { roomId, isHandRaised: nextHand });
        if (nextHand) {
          playHandRaiseChime();
          localHandTimerRef.current = setTimeout(() => {
            setIsHandRaised(false);
            socket?.emit("media:raise-hand", { roomId, isHandRaised: false });
            localHandTimerRef.current = null;
          }, HAND_RAISE_AUTO_LOWER_MS);
        }
        return nextHand;
      });
    },
    [socket, roomId],
  );

  // Chat message sending
  const handleSendChatMessage = useCallback(
    (text) => {
      if (!text?.trim() || !socket) return;
      socket.emit("chat:send-message", { roomId, text: text.trim() });
    },
    [socket, roomId],
  );

  const handleCopyInvite = useCallback(() => {
    copyRoomInviteLink(roomId, roomDetails?.inviteToken);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  }, [roomDetails?.inviteToken, roomId]);

  const handleLeaveRoom = useCallback(() => {
    try {
      socket?.emit("webrtc:leave-room");
    } catch {
      // Ignore leave socket emit failure
    }
    navigate("/dashboard");
  }, [socket, navigate]);

  // Host kicks a participant from the room (reads peersRef so callback stays stable)
  const handleKickPeer = useCallback(
    (targetSocketId, peerName = "Participant") => {
      if (!isHost) return;
      const targetPeer = peersRef.current.find(
        (p) => p.socketId === targetSocketId,
      );
      socket?.emit("room:kick-peer", {
        roomId,
        targetSocketId,
        targetUserId: targetPeer?.userId,
        reason: `${peerName} was removed from the meeting by the host.`,
      });
      setPeers((prev) => prev.filter((p) => p.socketId !== targetSocketId));
    },
    [isHost, socket, roomId],
  );

  // Host remotely mutes a participant
  const handleMutePeer = useCallback(
    (targetSocketId) => {
      if (!isHost) return;
      socket?.emit("room:mute-peer", { roomId, targetSocketId });
      setPeers((prev) =>
        prev.map((p) =>
          p.socketId === targetSocketId ? { ...p, isAudioMuted: true } : p,
        ),
      );
    },
    [isHost, socket, roomId],
  );

  // Host remotely mutes all participants
  const handleMuteAll = useCallback(() => {
    if (!isHost) return;
    socket?.emit("room:mute-all", { roomId });
    setPeers((prev) => prev.map((p) => ({ ...p, isAudioMuted: true })));
  }, [isHost, socket, roomId]);

  // Request to rejoin room after kick
  const handleRequestRejoin = useCallback(() => {
    isKickedRef.current = false;
    setIsKicked(false);
    setIsWaiting(true);
    setWaitingMessage(
      "Requesting to rejoin the room. Waiting for host approval...",
    );
    if (!socket?.connected) {
      socket?.connect();
    }
    emitWebRtcJoinRoom();
  }, [socket, emitWebRtcJoinRoom]);

  // Host terminates room for all participants
  const handleEndRoomForAll = useCallback(async () => {
    // No blocking confirm — host button click is intentional
    const targetId = roomDetails?.roomCode || roomDetails?.id || roomId;

    // Build initial attendance roster immediately from DB participants + active peers + self
    const rosterById = new Map();
    if (Array.isArray(roomDetails?.participants)) {
      roomDetails.participants.forEach((p) => {
        if (p?.id) {
          rosterById.set(p.id, {
            userId: p.id,
            name: p.name || "Collaborator",
            avatar: p.avatar,
            isHost: p.id === roomDetails.creatorId,
          });
        }
      });
    }
    if (currentUser?.id) {
      rosterById.set(currentUser.id, {
        userId: currentUser.id,
        name: currentUser.name || "Host",
        avatar: currentUser.avatar,
        isHost: true,
      });
    }
    peersRef.current.forEach((p) => {
      const uid = p.userId || p.socketId;
      if (uid && !rosterById.has(uid)) {
        rosterById.set(uid, {
          userId: uid,
          name: p.name || "Collaborator",
          avatar: p.avatar,
          isHost: uid === roomDetails?.creatorId,
        });
      }
    });

    // 1. Immediately emit socket end-session for instant eviction across all clients
    socket?.emit("room:end-session", { roomId: targetId });
    // 2. Instantly update local state to terminated
    setIsRoomTerminated(true);
    setTerminationInfo({
      reason: "You ended this meeting for everyone.",
      endedAt: new Date().toISOString(),
      joinedUsers: Array.from(rosterById.values()),
    });
    setPeers([]);
    stopMediaAndSocket(false);
    // 3. Persist termination in database via REST endpoint and sync full participant roster
    roomApi
      .endRoom(targetId)
      .then((res) => {
        const ended = res?.data?.room;
        if (
          ended &&
          Array.isArray(ended.participants) &&
          ended.participants.length > 0
        ) {
          setTerminationInfo((prev) => ({
            ...prev,
            joinedUsers: ended.participants.map((p) => ({
              userId: p.id,
              name: p.name,
              avatar: p.avatar,
              isHost: p.id === ended.creatorId,
            })),
          }));
        }
      })
      .catch(() => {});
  }, [roomDetails, roomId, socket, currentUser, stopMediaAndSocket]);

  // Shared Room Pomodoro Timer Controls
  const handleStartTimer = useCallback(
    (durationMinutes = 25, mode = "focus") => {
      if (!socket || !roomId) return;
      socket.emit("timer:start", { roomId, durationMinutes, mode });
    },
    [socket, roomId],
  );

  const handlePauseTimer = useCallback(() => {
    if (!socket || !roomId) return;
    socket.emit("timer:pause", { roomId });
  }, [socket, roomId]);

  const handleResumeTimer = useCallback(() => {
    if (!socket || !roomId) return;
    socket.emit("timer:resume", { roomId });
  }, [socket, roomId]);

  const handleResetTimer = useCallback(
    (durationMinutes = 25, mode = "focus") => {
      if (!socket || !roomId) return;
      socket.emit("timer:reset", { roomId, durationMinutes, mode });
    },
    [socket, roomId],
  );

  // Tool 4: Listen for goal completions from GoalsWidget (same tab or dashboard tab)
  useEffect(() => {
    if (!socket || !roomId || !isJoinedRoom) return;

    const emitGoalCompleted = (detail) => {
      const rawTitle =
        typeof detail?.goalTitle === "string"
          ? detail.goalTitle
          : typeof detail?.title === "string"
            ? detail.title
            : "";
      const title = rawTitle.trim();
      if (!title) return;
      socket.emit("goal:completed", {
        roomId,
        goalId: detail.goalId,
        goalTitle: title,
      });
    };

    const handleWindowGoal = (event) => emitGoalCompleted(event?.detail);
    window.addEventListener("learningroom:goal-completed", handleWindowGoal);

    let channel = null;
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel("learningroom_goals");
      channel.onmessage = (event) => {
        const msgType = event?.data?.type;
        if (msgType === "goal-completed" || msgType === "GOAL_COMPLETED") {
          emitGoalCompleted(event.data);
        }
      };
    }

    return () => {
      window.removeEventListener(
        "learningroom:goal-completed",
        handleWindowGoal,
      );
      if (channel) channel.close();
    };
  }, [socket, roomId, isJoinedRoom]);

  // Retry joining room (e.g. after room was full)
  const handleRetryJoin = useCallback(() => {
    setIsRoomFull(false);
    setRoomFullInfo(null);
    if (!socket?.connected) {
      socket?.connect();
    }
    emitWebRtcJoinRoom();
  }, [socket, emitWebRtcJoinRoom]);

  // Tool 2: Doubt Board Actions
  const handleAddDoubt = useCallback(
    (text) => {
      const trimmed = typeof text === "string" ? text.trim() : "";
      if (!socket || !roomId || !trimmed) return;
      socket.emit("doubt:add", { roomId, text: trimmed });
    },
    [socket, roomId],
  );

  const handleUpvoteDoubt = useCallback(
    (doubtId) => {
      if (!socket || !roomId || !doubtId) return;
      socket.emit("doubt:upvote", { roomId, doubtId });
    },
    [socket, roomId],
  );

  const handleResolveDoubt = useCallback(
    (doubtId, solutionNote = "") => {
      if (!socket || !roomId || !doubtId) return;
      socket.emit("doubt:resolve", {
        roomId,
        doubtId,
        solutionNote: typeof solutionNote === "string" ? solutionNote : "",
      });
    },
    [socket, roomId],
  );

  const handleDeleteDoubt = useCallback(
    (doubtId) => {
      if (!socket || !roomId || !doubtId) return;
      socket.emit("doubt:delete", { roomId, doubtId });
    },
    [socket, roomId],
  );

  // Tool 3: Pinned Links & Shared Code Scratchpad Actions
  const handleAddResource = useCallback(
    (url, label = "") => {
      const cleanUrl = typeof url === "string" ? url.trim() : "";
      if (!socket || !roomId || !cleanUrl) return;
      setResourceError("");
      socket.emit("resource:add", { roomId, url: cleanUrl, label });
    },
    [socket, roomId],
  );

  const handleDeleteResource = useCallback(
    (resourceId) => {
      if (!socket || !roomId || !resourceId) return;
      socket.emit("resource:delete", { roomId, resourceId });
    },
    [socket, roomId],
  );

  const handleUpdateScratchpad = useCallback(
    (patch) => {
      if (!socket || !roomId || !patch || typeof patch !== "object") return;
      socket.emit("scratchpad:update", { roomId, ...patch });
    },
    [socket, roomId],
  );

  const pendingDoubtCount = useMemo(
    () => doubts.filter((d) => d.status === "pending").length,
    [doubts],
  );

  // Tool 3: Desk Status Action
  const handleUpdateDeskStatus = useCallback(
    (nextStatus) => {
      const clean =
        typeof nextStatus === "string" ? nextStatus.trim().slice(0, 60) : "";
      setDeskStatus(clean);
      deskStatusRef.current = clean;
      try {
        if (clean) {
          sessionStorage.setItem("learningroom_desk_status", clean);
        } else {
          sessionStorage.removeItem("learningroom_desk_status");
        }
      } catch (_e) {
        // Ignore sessionStorage errors
      }
      if (socket && roomId && isJoinedRoom) {
        socket.emit("user:status_update", { roomId, status: clean });
      }
    },
    [socket, roomId, isJoinedRoom],
  );

  // Tool 4: Goal High-Five & Toast Dismissal Actions
  const handleSendHighFive = useCallback(
    (celebrationId) => {
      if (!socket || !roomId || !celebrationId) return;
      socket.emit("goal:high_five", { roomId, celebrationId });
    },
    [socket, roomId],
  );

  const dismissGoalToast = useCallback((celebrationId) => {
    const existingTimer = goalToastTimersRef.current.get(celebrationId);
    if (existingTimer) {
      clearTimeout(existingTimer);
      goalToastTimersRef.current.delete(celebrationId);
    }
    setGoalToasts((prev) => prev.filter((t) => t.id !== celebrationId));
  }, []);

  const value = useMemo(
    () => ({
      roomId,
      socket,
      isSocketConnected,
      currentUser,
      // Metadata
      roomTitle,
      setRoomTitle,
      roomDetails,
      copiedLink,
      handleCopyInvite,
      isHost,
      maxParticipants,
      handleEndRoomForAll,
      // Room Termination, Existence & Capacity
      isRoomNotFound,
      notFoundMessage,
      isRoomFull,
      roomFullInfo,
      handleRetryJoin,
      isRoomTerminated,
      terminationInfo,
      // Scheduled Room State
      isRoomScheduled,
      scheduledInfo,
      handleStartScheduledRoomEarly,
      // Live Room Admission Gate
      isJoinedRoom,
      isKicked,
      kickedReason,
      handleRequestRejoin,
      // Knock / Waiting Room
      isWaiting,
      waitingMessage,
      knockRequests,
      handleApproveKnock,
      handleDenyKnock,
      // Members & Moderation
      isMembersOpen,
      setIsMembersOpen,
      handleKickPeer,
      handleMutePeer,
      handleMuteAll,
      // Peers & Media
      peers,
      localStream,
      remoteStreams,
      remoteScreenStreams,
      isMuted,
      handleToggleMute,
      isVideoOn,
      handleToggleVideo,
      isVideoGalleryOpen,
      setIsVideoGalleryOpen,
      isHandRaised,
      handleToggleHand,
      handRaiseToasts,
      isScreenSharing,
      screenStream,
      toggleScreenShare,
      // Chat & Reactions
      isChatOpen,
      setIsChatOpen,
      chatMessages,
      handleSendChatMessage,
      floatingReactions,
      triggerReaction,
      // Shared Pomodoro Timer
      roomTimer,
      timerServerOffsetMs,
      handleStartTimer,
      handlePauseTimer,
      handleResumeTimer,
      handleResetTimer,
      // Unified Study Tools Panel
      isToolsOpen,
      setIsToolsOpen,
      activeToolsTab,
      setActiveToolsTab,
      openToolsTab,
      // Tool 2: Doubt Board
      doubts,
      pendingDoubtCount,
      handleAddDoubt,
      handleUpvoteDoubt,
      handleResolveDoubt,
      handleDeleteDoubt,
      // Tool 3: Pinned Links & Shared Code Scratchpad
      resources,
      resourceError,
      setResourceError,
      handleAddResource,
      handleDeleteResource,
      scratchpad,
      handleUpdateScratchpad,
      // Tool 3: Desk Status
      deskStatus,
      handleUpdateDeskStatus,
      // Tool 4: Goal Celebrations & High-Fives
      goalToasts,
      dismissGoalToast,
      handleSendHighFive,
      // Theming & Navigation
      roomTheme,
      handleToggleRoomTheme,
      handleLeaveRoom,
    }),
    [
      roomId,
      socket,
      isSocketConnected,
      currentUser,
      roomTitle,
      roomDetails,
      copiedLink,
      handleCopyInvite,
      isHost,
      maxParticipants,
      handleEndRoomForAll,
      isRoomTerminated,
      terminationInfo,
      isRoomNotFound,
      notFoundMessage,
      isRoomFull,
      roomFullInfo,
      handleRetryJoin,
      isRoomScheduled,
      scheduledInfo,
      handleStartScheduledRoomEarly,
      isJoinedRoom,
      isKicked,
      kickedReason,
      handleRequestRejoin,
      isWaiting,
      waitingMessage,
      knockRequests,
      handleApproveKnock,
      handleDenyKnock,
      isMembersOpen,
      handleKickPeer,
      handleMutePeer,
      handleMuteAll,
      peers,
      localStream,
      remoteStreams,
      remoteScreenStreams,
      isMuted,
      handleToggleMute,
      isVideoOn,
      handleToggleVideo,
      isVideoGalleryOpen,
      isHandRaised,
      handleToggleHand,
      handRaiseToasts,
      isScreenSharing,
      screenStream,
      toggleScreenShare,
      isChatOpen,
      chatMessages,
      handleSendChatMessage,
      floatingReactions,
      triggerReaction,
      roomTimer,
      timerServerOffsetMs,
      handleStartTimer,
      handlePauseTimer,
      handleResumeTimer,
      handleResetTimer,
      isToolsOpen,
      activeToolsTab,
      openToolsTab,
      doubts,
      pendingDoubtCount,
      handleAddDoubt,
      handleUpvoteDoubt,
      handleResolveDoubt,
      handleDeleteDoubt,
      resources,
      resourceError,
      handleAddResource,
      handleDeleteResource,
      scratchpad,
      handleUpdateScratchpad,
      deskStatus,
      handleUpdateDeskStatus,
      goalToasts,
      dismissGoalToast,
      handleSendHighFive,
      roomTheme,
      handleToggleRoomTheme,
      handleLeaveRoom,
    ],
  );

  return <RoomContext.Provider value={value}>{children}</RoomContext.Provider>;
}

export function useRoom() {
  const context = useContext(RoomContext);
  return context;
}

export default RoomContext;
