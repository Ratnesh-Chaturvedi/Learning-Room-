import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { useTheme } from './ThemeContext';
import { useWebRtc } from '../hooks/useWebRtc';
import { roomApi } from '../api/room.api';

const RoomContext = createContext(null);

function getSocketUrl() {
  const envUrl = (
    import.meta.env.VITE_SOCKET_URL ||
    import.meta.env.VITE_API_URL?.replace(/\/api\/v1\/?$/, '') ||
    ''
  ).replace(/\/+$/, '');

  const isLocalHost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname.startsWith('192.168.'));

  if (isLocalHost) {
    return envUrl && !envUrl.includes('onrender.com')
      ? envUrl
      : `http://${window.location.hostname}:5000`;
  }
  return envUrl && !envUrl.includes('localhost')
    ? envUrl
    : 'https://learning-room-backend.onrender.com';
}

// Room state provider for WebRTC media, sockets, and moderation
export function RoomProvider({ roomId: rawRoomId, inviteToken = '', children }) {
  const navigate = useNavigate();
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const { theme: globalTheme } = useTheme();

  // Authentication Guard: Disallow unauthenticated guests from joining live rooms
  useEffect(() => {
    if (!isAuthLoading && !isAuthenticated) {
      navigate('/login', {
        state: { from: { pathname: window.location.pathname } },
        replace: true,
      });
    }
  }, [isAuthLoading, isAuthenticated, navigate]);

  // Normalize room code to uppercase for guaranteed matching across participants
  const roomId = useMemo(() => (rawRoomId || '').trim().toUpperCase(), [rawRoomId]);

  // Socket instance created once per provider mount; connected inside useEffect so React StrictMode remounts reconnect cleanly
  const socket = useMemo(() => {
    return io(getSocketUrl(), {
      autoConnect: false,
      auth: (cb) => {
        const token =
          typeof localStorage !== 'undefined' ? localStorage.getItem('learningroom_token') || '' : '';
        cb({ token });
      },
      transports: ['polling', 'websocket'],
      reconnectionAttempts: 20,
      reconnectionDelay: 1000,
      timeout: 15000,
    });
  }, []);

  const [isSocketConnected, setIsSocketConnected] = useState(() => socket?.connected || false);
  useEffect(() => {
    if (!socket) return;
    const onConnect = () => setIsSocketConnected(true);
    const onDisconnect = () => setIsSocketConnected(false);
    const onConnectError = (err) => {
      console.warn('[Room Socket] Connection error:', err.message);
      setIsSocketConnected(false);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
    };
  }, [socket]);

  // Room metadata state
  const [roomTitle, setRoomTitle] = useState('Learning Room');
  const [roomDetails, setRoomDetails] = useState(null);
  const [roomMeta, setRoomMeta] = useState(null);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(true);
  const [isMembersOpen, setIsMembersOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Live Room Admission Gate (True only when server confirms peer admission; prevents premature room glimpse)
  const [isJoinedRoom, setIsJoinedRoom] = useState(false);

  // Kicked by Host State
  const [isKicked, setIsKicked] = useState(false);
  const [kickedReason, setKickedReason] = useState('');

  // Non-existent Room State (e.g. user entered random LR-1002 that doesn't exist)
  const [isRoomNotFound, setIsRoomNotFound] = useState(false);
  const [notFoundMessage, setNotFoundMessage] = useState('');

  // Private Waiting Room & Knock states
  const [isWaiting, setIsWaiting] = useState(false);
  const [waitingMessage, setWaitingMessage] = useState(
    'Waiting for the host to let you in...'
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
  const [activeCallTime] = useState(0);

  // Live Room Shared Pomodoro Timer State
  const [roomTimer, setRoomTimer] = useState({
    mode: 'focus',
    durationMinutes: 25,
    endsAt: null,
    remainingSeconds: 25 * 60,
    isRunning: false,
    startedBy: null,
    lastUpdatedAt: null,
  });

  // Unified Study Tools Panel State ('timer' | 'doubts' | 'status' | 'goals')
  const [isToolsOpen, setIsToolsOpen] = useState(false);
  const [activeToolsTab, setActiveToolsTab] = useState('timer');

  const openToolsTab = useCallback((tab = 'timer') => {
    setActiveToolsTab(tab);
    setIsToolsOpen(true);
  }, []);

  // Tool 2: Dedicated Doubt Board State
  const [doubts, setDoubts] = useState([]);
  const isDoubtBoardOpen = isToolsOpen && activeToolsTab === 'doubts';
  const setIsDoubtBoardOpen = useCallback((nextOrUpdater) => {
    setIsToolsOpen((prevOpen) => {
      const currentlyDoubtsOpen = prevOpen && activeToolsTab === 'doubts';
      const next =
        typeof nextOrUpdater === 'function'
          ? nextOrUpdater(currentlyDoubtsOpen)
          : Boolean(nextOrUpdater);
      if (next) setActiveToolsTab('doubts');
      return next;
    });
  }, [activeToolsTab]);

  // Tool 3: Desk Status & Activity Badge State
  const [deskStatus, setDeskStatus] = useState(() => {
    try {
      return sessionStorage.getItem('learningroom_desk_status') || '';
    } catch (_e) {
      return '';
    }
  });
  const deskStatusRef = useRef(deskStatus);
  useEffect(() => {
    deskStatusRef.current = deskStatus;
  }, [deskStatus]);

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
  const roomTitleRef = useRef(roomTitle);
  const isRoomNotFoundRef = useRef(isRoomNotFound);
  const isRoomTerminatedRef = useRef(isRoomTerminated);
  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);
  useEffect(() => {
    isVideoOnRef.current = isVideoOn;
  }, [isVideoOn]);
  useEffect(() => {
    roomTitleRef.current = roomTitle;
  }, [roomTitle]);
  useEffect(() => {
    isRoomNotFoundRef.current = isRoomNotFound;
  }, [isRoomNotFound]);
  useEffect(() => {
    isRoomTerminatedRef.current = isRoomTerminated;
  }, [isRoomTerminated]);

  // Floating Reactions
  const [floatingReactions, setFloatingReactions] = useState([]);

  // Room-specific Theme state
  const [roomTheme, setRoomTheme] = useState(() => {
    try {
      const saved = localStorage.getItem(`room_theme_${roomId}`);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch (_e) {
      // Ignore localStorage read errors
    }
    return globalTheme || 'light';
  });

  const handleToggleRoomTheme = useCallback(() => {
    setRoomTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      try {
        localStorage.setItem(`room_theme_${roomId}`, next);
      } catch (_e) {
        // Ignore localStorage write errors
      }
      return next;
    });
  }, [roomId]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', roomTheme);
    document.documentElement.classList.toggle('dark', roomTheme === 'dark');
    return () => {
      const fallbackTheme =
        localStorage.getItem('learningroom_theme') || globalTheme || 'light';
      document.documentElement.setAttribute('data-theme', fallbackTheme);
      document.documentElement.classList.toggle('dark', fallbackTheme === 'dark');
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
          if (room.status === 'ENDED') {
            setRoomDetails(room);
            setRoomTitle(room.title || 'Learning Room');
            setIsRoomTerminated(true);
            setTerminationInfo({
              reason: 'This room session has already been ended by the host.',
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
          if (room.scheduledEndTime && new Date(room.scheduledEndTime).getTime() <= Date.now()) {
            setIsRoomTerminated(true);
            setTerminationInfo({
              reason: 'This scheduled meeting duration has ended.',
              endedAt: room.scheduledEndTime,
            });
            return;
          }

          // Check if meeting has a planned start time in the future
          const isFutureScheduled =
            room.status === 'SCHEDULED' &&
            room.scheduledAt &&
            new Date(room.scheduledAt).getTime() > Date.now();

          if (isFutureScheduled) {
            setIsRoomScheduled(true);
            setScheduledInfo({
              title: room.title || 'Scheduled Meeting',
              scheduledAt: room.scheduledAt,
              scheduledEndTime: room.scheduledEndTime,
              creatorName: room.creator?.name || 'The Host',
            });
          } else {
            setIsRoomScheduled(false);
          }

          setRoomDetails(room);
          setRoomTitle(room.title || 'Learning Room');
        }
      } catch (err) {
        const msg = err?.message || '';
        console.warn('[Room Details] Error fetching room details:', msg);
        if (
          msg.includes('404') ||
          msg.includes('does not exist') ||
          msg.includes('not exist') ||
          msg.includes('not found')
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
  }, [roomId, navigate]);

  const currentUser = useMemo(
    () => ({
      id: user?.id || '',
      name: user?.name || 'Collaborator',
      avatar: user?.avatar,
      color: '#635bdb',
    }),
    [user?.id, user?.name, user?.avatar]
  );

  // Determine whether current user is the host / creator
  const isHost = Boolean(
    currentUser?.id &&
    (
      (roomDetails && (roomDetails.creatorId === currentUser.id || roomDetails.creator?.id === currentUser.id)) ||
      (roomMeta && roomMeta.creatorId === currentUser.id)
    )
  );

  // WebRTC Mesh Hook for live camera, microphone streams & screen sharing
  const {
    localStream,
    remoteStreams,
    remoteScreenStreams,
    isScreenSharing,
    screenStream,
    toggleScreenShare,
    startScreenShare,
    stopScreenShare,
  } = useWebRtc({
    roomId,
    socket,
    user: currentUser,
    peers,
    isMuted,
    isVideoOn,
    isEnabled: isJoinedRoom && !isRoomScheduled && !isRoomTerminated && !isRoomNotFound && !isKicked && Boolean(currentUser?.id),
  });

  const isKickedRef = useRef(false);

  // Keep refs to latest stream values so socket event handlers
  // can stop tracks on room termination without stale closure bugs.
  const localStreamRef = useRef(localStream);
  const screenStreamRef = useRef(screenStream);
  useEffect(() => {
    localStreamRef.current = localStream;
  }, [localStream]);
  useEffect(() => {
    screenStreamRef.current = screenStream;
  }, [screenStream]);

  // Auto-terminate meeting when scheduledEndTime is reached
  useEffect(() => {
    if (!roomDetails?.scheduledEndTime) return;
    const endTime = new Date(roomDetails.scheduledEndTime).getTime();
    const remainingMs = endTime - Date.now();

    const timer = setTimeout(() => {
      setIsRoomTerminated(true);
      setTerminationInfo({
        reason: 'This scheduled meeting duration has ended.',
        endedAt: roomDetails.scheduledEndTime,
      });
      try {
        localStreamRef.current?.getTracks().forEach((t) => t.stop());
        screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      } catch (_e) {
        // Ignore stream stop failure
      }
      try {
        socket?.disconnect();
      } catch (_e) {
        // Ignore disconnect failure
      }
    }, Math.max(0, remainingMs));

    return () => clearTimeout(timer);
  }, [roomDetails?.scheduledEndTime, socket]);

  // Auto-activate scheduled room when scheduled start time is reached
  useEffect(() => {
    if (!isRoomScheduled || !scheduledInfo?.scheduledAt) return;
    const startTime = new Date(scheduledInfo.scheduledAt).getTime();
    const remainingMs = startTime - Date.now();

    const triggerActivation = () => {
      setIsRoomScheduled(false);
      setRoomDetails((prev) => (prev ? { ...prev, status: 'ACTIVE' } : prev));
      if (socket?.connected) {
        socket.emit('webrtc:join-room', {
          roomId,
          inviteToken,
          user: {
            id: currentUser.id,
            name: currentUser.name,
            avatar: currentUser.avatar,
          },
          initialMediaState: {
            isAudioMuted: isMutedRef.current,
            isVideoOff: !isVideoOnRef.current,
          },
        });
      }
    };

    if (remainingMs <= 0) {
      triggerActivation();
      return;
    }

    const timer = setTimeout(triggerActivation, remainingMs);
    return () => clearTimeout(timer);
  }, [isRoomScheduled, scheduledInfo?.scheduledAt, socket, roomId, inviteToken, currentUser]);

  // Host starts scheduled room early
  const handleStartScheduledRoomEarly = useCallback(async () => {
    try {
      const targetId = roomDetails?.id || roomDetails?.roomCode || roomId;
      await roomApi.startRoom(targetId);
      setIsRoomScheduled(false);
      setRoomDetails((prev) => (prev ? { ...prev, status: 'ACTIVE' } : prev));
      if (socket?.connected) {
        socket.emit('webrtc:join-room', {
          roomId,
          inviteToken,
          user: {
            id: currentUser.id,
            name: currentUser.name,
            avatar: currentUser.avatar,
          },
          initialMediaState: {
            isAudioMuted: isMutedRef.current,
            isVideoOff: !isVideoOnRef.current,
          },
        });
      }
    } catch (err) {
      console.warn('Failed to start scheduled room early:', err);
    }
  }, [roomDetails, roomId, socket, inviteToken, currentUser]);

  const formatCallTime = useCallback((secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }, []);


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
        socket.emit('chat:reaction', { roomId, emoji });
      }
    },
    [roomId, socket]
  );

  // Socket.io initialization & WebRTC Signaling
  useEffect(() => {
    if (!socket) return;

    const emitJoinRoom = () => {
      if (isKickedRef.current || isRoomNotFoundRef.current || isRoomTerminatedRef.current || !currentUser?.id) return;
      socket.emit('webrtc:join-room', {
        roomId,
        inviteToken,
        user: {
          id: currentUser.id,
          name: currentUser.name,
          avatar: currentUser.avatar,
        },
        initialMediaState: {
          isAudioMuted: isMutedRef.current,
          isVideoOff: !isVideoOnRef.current,
          deskStatus: deskStatusRef.current,
        },
      });
    };

    // If socket is already connected, emit immediately; otherwise wait for connect event
    if (socket.connected) {
      emitJoinRoom();
    }
    socket.on('connect', emitJoinRoom);

    // Room not found
    const handleRoomNotFound = (data) => {
      setIsJoinedRoom(false);
      setIsRoomNotFound(true);
      setNotFoundMessage(data?.message || `The room '${roomId}' does not exist.`);
    };

    // Room metadata
    const handleRoomMeta = (meta) => {
      if (meta) {
        setRoomMeta(meta);
      }
    };

    // Kick confirmed
    const handleKickSuccess = (data) => {
      if (data?.targetSocketId) {
        setPeers((prev) => prev.filter((p) => p.socketId !== data.targetSocketId));
      }
    };

    // Private waiting room
    const handleWaiting = (data) => {
      setIsJoinedRoom(false);
      setIsWaiting(true);
      setWaitingMessage(data.message || 'Waiting for the host to let you in...');
    };

    // Knock approved
    const handleKnockApproved = (data) => {
      setIsWaiting(false);
      setIsKicked(false);
      setIsJoinedRoom(true);
      setPeers(data.peers || []);
      if ((data.peers || []).some((p) => p.isScreenSharing)) {
        setIsVideoGalleryOpen(true);
      }
      socket.emit('timer:get-state', { roomId });
      socket.emit('doubt:get-history', { roomId });
    };

    // Knock denied
    const handleKnockDenied = (data) => {
      setIsJoinedRoom(false);
      setTerminationInfo({
        reason: data.message || 'The host has denied your request to join this meeting.',
        endedAt: new Date().toISOString(),
      });
      setIsRoomTerminated(true);
      setTimeout(() => navigate('/dashboard'), 2500);
    };

    // Knock request
    const handleKnockRequest = (knockPeer) => {
      setKnockRequests((prev) => {
        if (prev.some((p) => p.socketId === knockPeer.socketId)) return prev;
        return [...prev, knockPeer];
      });
    };

    // Peer discovery
    const handleRoomPeers = (data) => {
      setIsWaiting(false);
      setIsKicked(false);
      setIsJoinedRoom(true);
      const myId = currentUser?.id;
      const filtered = (data?.peers || []).filter(
        (p) => p.socketId !== socket.id && (!myId || p.userId !== myId)
      );
      setPeers(filtered);
      if (filtered.some((p) => p.isScreenSharing)) {
        setIsVideoGalleryOpen(true);
      }
      socket.emit('timer:get-state', { roomId });
      socket.emit('doubt:get-history', { roomId });
    };

    const handlePeerJoined = (newPeer) => {
      if (!newPeer || newPeer.socketId === socket.id) return;
      const myId = currentUser?.id;
      if (myId && newPeer.userId === myId) return;
      setPeers((prev) => {
        if (prev.some((p) => p.socketId === newPeer.socketId || (myId && p.userId === newPeer.userId))) return prev;
        return [...prev, newPeer];
      });
    };

    const handlePeerLeft = (data) => {
      if (data?.socketId === 'all') {
        setPeers([]);
      } else {
        setPeers((prev) => prev.filter((p) => p.socketId !== data.socketId));
      }
    };

    // Audio status changed
    const handleAudioStatus = ({ socketId, isAudioMuted }) => {
      setPeers((prev) =>
        prev.map((p) => (p.socketId === socketId ? { ...p, isAudioMuted } : p))
      );
    };

    // Remotely muted by host
    const handleForceMute = (data) => {
      setIsMuted(true);
      try {
        localStreamRef.current?.getAudioTracks().forEach((track) => {
          track.enabled = false;
        });
      } catch (_e) {
        // Ignore track update failure
      }
      if (data?.reason) {
        console.log('[Media] Remotely muted by host:', data.reason);
      }
    };

    const handleVideoStatus = ({ socketId, isVideoOff }) => {
      setPeers((prev) =>
        prev.map((p) => (p.socketId === socketId ? { ...p, isVideoOff } : p))
      );
    };

    const handleHandRaise = ({ socketId, isHandRaised }) => {
      setPeers((prev) =>
        prev.map((p) => (p.socketId === socketId ? { ...p, isHandRaised } : p))
      );
    };

    // Screen share status changed
    const handleScreenShareStatus = ({ socketId, isScreenSharing }) => {
      setPeers((prev) =>
        prev.map((p) => (p.socketId === socketId ? { ...p, isScreenSharing } : p))
      );
      if (isScreenSharing) {
        setIsVideoGalleryOpen(true);
      }
    };

    // Evicted by host
    const handleKicked = (data) => {
      // Check if this kick event targets this specific socket or user
      const isMySocket = !data?.targetSocketId || data.targetSocketId === socket?.id;
      const isMyUserId = data?.targetUserId && currentUser?.id && data.targetUserId === currentUser.id;
      if (!isMySocket && !isMyUserId) {
        return;
      }

      isKickedRef.current = true;
      setIsJoinedRoom(false);
      setIsKicked(true);
      setKickedReason(data?.reason || 'You were removed from this meeting by the host.');
      setPeers([]);
      try {
        localStreamRef.current?.getTracks().forEach((t) => t.stop());
        screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      } catch (_e) {
        // Ignore stream stop failure
      }
      try {
        socket?.disconnect();
      } catch (_e) {
        // Ignore disconnect error
      }
    };

    // Chat history
    const handleChatHistory = (history) => {
      if (!Array.isArray(history)) return;
      const formatted = history.map((msg) => ({
        id: msg.id,
        sender: msg.sender?.name || msg.senderName || 'Collaborator',
        avatar: msg.sender?.avatar || msg.avatar,
        time: new Date(msg.timestamp || Date.now()).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
        text: msg.text,
        isMe: (msg.sender?.id || msg.userId) === currentUser.id,
      }));
      setChatMessages(formatted);
    };

    const handleNewMessage = (msg) => {
      setChatMessages((prev) => [
        ...prev,
        {
          id: msg.id,
          sender: msg.sender?.name || msg.senderName || 'Collaborator',
          avatar: msg.sender?.avatar || msg.avatar,
          time: new Date(msg.timestamp || Date.now()).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
          text: msg.text,
          isMe: (msg.sender?.id || msg.userId) === currentUser.id,
        },
      ]);
    };

    // Emoji reaction
    const handleEmojiReaction = (data) => {
      triggerReaction(data.emoji, false);
    };

    // Room terminated
    const handleRoomTerminated = (data) => {
      console.log('[Room] Meeting terminated by host:', data);
      setIsJoinedRoom(false);
      setIsRoomTerminated(true);
      setTerminationInfo((prev) => ({
        reason: data?.reason || 'The host has ended this meeting.',
        endedAt: data?.endedAt || new Date().toISOString(),
        joinedUsers:
          Array.isArray(data?.joinedUsers) && data.joinedUsers.length > 0
            ? data.joinedUsers
            : prev?.joinedUsers || [],
      }));
      setPeers([]);
      try {
        localStreamRef.current?.getTracks().forEach((t) => t.stop());
        screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      } catch (_e) {
        // Ignore stream stop failure
      }
      try {
        socket?.disconnect();
      } catch (_e) {
        // Ignore disconnect error
      }
    };

    // Scheduled room
    const handleRoomScheduled = (data) => {
      setIsJoinedRoom(false);
      setIsRoomScheduled(true);
      setScheduledInfo({
        title: data?.title || roomTitleRef.current,
        scheduledAt: data?.scheduledAt,
        scheduledEndTime: data?.scheduledEndTime,
        creatorName: 'The Host',
      });
    };

    // Room updated
    const handleRoomUpdated = (data) => {
      if (data?.status === 'ACTIVE') {
        setIsRoomScheduled(false);
        setRoomDetails((prev) => (prev ? { ...prev, status: 'ACTIVE' } : prev));
        socket.emit('webrtc:join-room', {
          roomId,
          inviteToken,
          user: {
            id: currentUser.id,
            name: currentUser.name,
            avatar: currentUser.avatar,
          },
          initialMediaState: {
            isAudioMuted: isMutedRef.current,
            isVideoOff: !isVideoOnRef.current,
          },
        });
      }
    };

    // Room error
    const handleRoomError = (data) => {
      if (data?.code === 'AUTH_REQUIRED') {
        navigate('/login', {
          state: { from: { pathname: window.location.pathname } },
          replace: true,
        });
        return;
      }
      alert(data?.message || 'Room error or session expired.');
      navigate('/dashboard');
    };

    // Shared Pomodoro timer synchronization
    const handleTimerSync = (timerState) => {
      if (timerState && typeof timerState === 'object') {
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
        prev.some((item) => item.id === doubt.id) ? prev : [...prev, doubt]
      );
    };

    const handleDoubtResolved = (updated) => {
      if (!updated?.id) return;
      setDoubts((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
    };

    const handleDoubtDeleted = (data) => {
      if (!data?.doubtId) return;
      setDoubts((prev) => prev.filter((item) => item.id !== data.doubtId));
    };

    // Tool 3: Peer Desk Status synchronization
    const handlePeerDeskStatus = (data) => {
      const rawStatus = data?.status ?? data?.deskStatus;
      const nextStatus = typeof rawStatus === 'string' ? rawStatus : '';
      if (data?.socketId === socket.id) {
        setDeskStatus(nextStatus);
        return;
      }
      setPeers((prev) =>
        prev.map((p) =>
          p.socketId === data?.socketId || (data?.userId && p.userId === data.userId)
            ? { ...p, deskStatus: nextStatus }
            : p
        )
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
            : t
        )
      );
      triggerReaction(data.emoji || '🙌', false);
    };

    socket.on('timer:sync', handleTimerSync);
    socket.on('doubt:history', handleDoubtHistory);
    socket.on('doubt:added', handleDoubtAdded);
    socket.on('doubt:resolved', handleDoubtResolved);
    socket.on('doubt:deleted', handleDoubtDeleted);
    socket.on('user:status_update', handlePeerDeskStatus);
    socket.on('goal:celebration', handleGoalCelebration);
    socket.on('goal:high_five', handleGoalHighFive);
    socket.on('room:not-found', handleRoomNotFound);
    socket.on('room:meta', handleRoomMeta);
    socket.on('room:kick-success', handleKickSuccess);
    socket.on('room:waiting', handleWaiting);
    socket.on('room:knock-approved', handleKnockApproved);
    socket.on('room:knock-denied', handleKnockDenied);
    socket.on('room:knock-request', handleKnockRequest);
    socket.on('room:scheduled', handleRoomScheduled);
    socket.on('room:updated', handleRoomUpdated);
    socket.on('webrtc:room-peers', handleRoomPeers);
    socket.on('webrtc:peer-joined', handlePeerJoined);
    socket.on('webrtc:peer-left', handlePeerLeft);
    socket.on('media:audio-status-changed', handleAudioStatus);
    socket.on('media:force-mute', handleForceMute);
    socket.on('media:video-status-changed', handleVideoStatus);
    socket.on('media:hand-raise-changed', handleHandRaise);
    socket.on('media:screenshare-status-changed', handleScreenShareStatus);
    socket.on('chat:history', handleChatHistory);
    socket.on('chat:new-message', handleNewMessage);
    socket.on('chat:emoji-reaction', handleEmojiReaction);
    socket.on('chat:reaction', handleEmojiReaction);
    socket.on('room:terminated', handleRoomTerminated);
    socket.on('room:kicked', handleKicked);
    socket.on('room:error', handleRoomError);

    return () => {
      socket.off('connect', emitJoinRoom);
      socket.off('room:not-found', handleRoomNotFound);
      socket.off('room:meta', handleRoomMeta);
      socket.off('room:kick-success', handleKickSuccess);
      socket.off('room:waiting', handleWaiting);
      socket.off('room:knock-approved', handleKnockApproved);
      socket.off('room:knock-denied', handleKnockDenied);
      socket.off('room:knock-request', handleKnockRequest);
      socket.off('room:scheduled', handleRoomScheduled);
      socket.off('room:updated', handleRoomUpdated);
      socket.off('webrtc:room-peers', handleRoomPeers);
      socket.off('webrtc:peer-joined', handlePeerJoined);
      socket.off('webrtc:peer-left', handlePeerLeft);
      socket.off('media:audio-status-changed', handleAudioStatus);
      socket.off('media:force-mute', handleForceMute);
      socket.off('media:video-status-changed', handleVideoStatus);
      socket.off('media:hand-raise-changed', handleHandRaise);
      socket.off('media:screenshare-status-changed', handleScreenShareStatus);
      socket.off('chat:history', handleChatHistory);
      socket.off('chat:new-message', handleNewMessage);
      socket.off('chat:emoji-reaction', handleEmojiReaction);
      socket.off('chat:reaction', handleEmojiReaction);
      socket.off('timer:sync', handleTimerSync);
      socket.off('doubt:history', handleDoubtHistory);
      socket.off('doubt:added', handleDoubtAdded);
      socket.off('doubt:resolved', handleDoubtResolved);
      socket.off('doubt:deleted', handleDoubtDeleted);
      socket.off('user:status_update', handlePeerDeskStatus);
      socket.off('goal:celebration', handleGoalCelebration);
      socket.off('goal:high_five', handleGoalHighFive);
      toastTimers.forEach((timerId) => clearTimeout(timerId));
      toastTimers.clear();
      socket.off('room:terminated', handleRoomTerminated);
      socket.off('room:kicked', handleKicked);
      socket.off('room:error', handleRoomError);
    };
  }, [
    socket,
    roomId,
    inviteToken,
    currentUser.id,
    currentUser.name,
    currentUser.avatar,
    navigate,
    triggerReaction,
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
  const handleApproveKnock = useCallback(
    (targetSocketId) => {
      socket?.emit('room:approve-knock', {
        roomId,
        targetSocketId,
      });
      setKnockRequests((prev) => prev.filter((p) => p.socketId !== targetSocketId));
    },
    [socket, roomId]
  );

  const handleDenyKnock = useCallback(
    (targetSocketId) => {
      socket?.emit('room:deny-knock', {
        roomId,
        targetSocketId,
      });
      setKnockRequests((prev) => prev.filter((p) => p.socketId !== targetSocketId));
    },
    [socket, roomId]
  );

  // Media Toggles
  const handleToggleMute = useCallback((explicitValue) => {
    setIsMuted((prev) => {
      const nextMuted =
        typeof explicitValue === 'boolean'
          ? explicitValue
          : typeof explicitValue === 'function'
          ? explicitValue(prev)
          : !prev;
      socket?.emit('media:toggle-audio', {
        roomId,
        isMuted: nextMuted,
      });
      return nextMuted;
    });
  }, [socket, roomId]);

  const handleToggleVideo = useCallback((explicitValue) => {
    setIsVideoOn((prev) => {
      const nextVideo =
        typeof explicitValue === 'boolean'
          ? explicitValue
          : typeof explicitValue === 'function'
          ? explicitValue(prev)
          : !prev;
      socket?.emit('media:toggle-video', {
        roomId,
        isVideoOff: !nextVideo,
      });
      return nextVideo;
    });
  }, [socket, roomId]);

  const handleToggleHand = useCallback((explicitValue) => {
    setIsHandRaised((prev) => {
      const nextHand =
        typeof explicitValue === 'boolean'
          ? explicitValue
          : typeof explicitValue === 'function'
          ? explicitValue(prev)
          : !prev;
      socket?.emit('media:raise-hand', {
        roomId,
        isHandRaised: nextHand,
      });
      return nextHand;
    });
  }, [socket, roomId]);

  // Chat message sending
  const handleSendChatMessage = useCallback(
    (text) => {
      if (!text?.trim() || !socket) return;
      socket.emit('chat:send-message', {
        roomId,
        text: text.trim(),
      });
    },
    [socket, roomId]
  );

  const handleCopyInvite = useCallback(() => {
    const origin = window.location.origin;
    const tokenQuery = roomDetails?.inviteToken
      ? `?token=${roomDetails.inviteToken}`
      : '';
    const inviteUrl = `${origin}/room/${roomId}${tokenQuery}`;
    navigator.clipboard?.writeText(inviteUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  }, [roomDetails, roomId]);

  const handleLeaveRoom = useCallback(() => {
    try {
      socket?.emit('webrtc:leave-room');
    } catch (_e) {
      // Ignore leave socket emit failure
    }
    navigate('/dashboard');
  }, [socket, navigate]);

  // Host kicks a participant from the room
  const handleKickPeer = useCallback(
    (targetSocketId, peerName = 'Participant') => {
      if (!isHost) return;
      const targetPeer = peers.find((p) => p.socketId === targetSocketId);
      // Emit kick immediately
      socket?.emit('room:kick-peer', {
        roomId,
        targetSocketId,
        targetUserId: targetPeer?.userId,
        reason: `${peerName} was removed from the meeting by the host.`,
      });
      // Optimistically remove peer from local state immediately for instant host UI feedback
      setPeers((prev) => prev.filter((p) => p.socketId !== targetSocketId));
    },
    [isHost, socket, roomId, peers]
  );

  // Host remotely mutes a participant
  const handleMutePeer = useCallback(
    (targetSocketId) => {
      if (!isHost) return;
      socket?.emit('room:mute-peer', {
        roomId,
        targetSocketId,
      });
      setPeers((prev) =>
        prev.map((p) => (p.socketId === targetSocketId ? { ...p, isAudioMuted: true } : p))
      );
    },
    [isHost, socket, roomId]
  );

  // Host remotely mutes all participants
  const handleMuteAll = useCallback(() => {
    if (!isHost) return;
    socket?.emit('room:mute-all', { roomId });
    setPeers((prev) => prev.map((p) => ({ ...p, isAudioMuted: true })));
  }, [isHost, socket, roomId]);

  // Request to rejoin room after kick
  const handleRequestRejoin = useCallback(() => {
    isKickedRef.current = false;
    setIsKicked(false);
    setIsWaiting(true);
    setWaitingMessage('Requesting to rejoin the room. Waiting for host approval...');
    if (!socket?.connected) {
      socket?.connect();
    }
    socket?.emit('webrtc:join-room', {
      roomId,
      inviteToken,
      user: {
        id: currentUser.id,
        name: currentUser.name,
        avatar: currentUser.avatar,
      },
      initialMediaState: {
        isAudioMuted: isMutedRef.current,
        isVideoOff: !isVideoOnRef.current,
      },
    });
  }, [socket, roomId, inviteToken, currentUser]);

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
            name: p.name || 'Collaborator',
            avatar: p.avatar,
            isHost: p.id === roomDetails.creatorId,
          });
        }
      });
    }
    if (currentUser?.id) {
      rosterById.set(currentUser.id, {
        userId: currentUser.id,
        name: currentUser.name || 'Host',
        avatar: currentUser.avatar,
        isHost: true,
      });
    }
    peers.forEach((p) => {
      const uid = p.userId || p.socketId;
      if (uid && !rosterById.has(uid)) {
        rosterById.set(uid, {
          userId: uid,
          name: p.name || 'Collaborator',
          avatar: p.avatar,
          isHost: uid === roomDetails?.creatorId,
        });
      }
    });

    // 1. Immediately emit socket end-session for instant eviction across all clients
    socket?.emit('room:end-session', { roomId: targetId });
    // 2. Instantly update local state to terminated
    setIsRoomTerminated(true);
    setTerminationInfo({
      reason: 'You ended this meeting for everyone.',
      endedAt: new Date().toISOString(),
      joinedUsers: Array.from(rosterById.values()),
    });
    setPeers([]);
    try {
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    } catch (_e) {
      // Ignore stream stop failure
    }
    // 3. Persist termination in database via REST endpoint and sync full participant roster
    roomApi
      .endRoom(targetId)
      .then((res) => {
        const ended = res?.data?.room;
        if (ended && Array.isArray(ended.participants) && ended.participants.length > 0) {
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
  }, [roomDetails, roomId, socket, currentUser, peers]);

  // Shared Room Pomodoro Timer Controls
  const handleStartTimer = useCallback(
    (durationMinutes = 25, mode = 'focus') => {
      if (!socket || !roomId) return;
      socket.emit('timer:start', { roomId, durationMinutes, mode });
    },
    [socket, roomId]
  );

  const handlePauseTimer = useCallback(() => {
    if (!socket || !roomId) return;
    socket.emit('timer:pause', { roomId });
  }, [socket, roomId]);

  const handleResumeTimer = useCallback(() => {
    if (!socket || !roomId) return;
    socket.emit('timer:resume', { roomId });
  }, [socket, roomId]);

  const handleResetTimer = useCallback(
    (durationMinutes = 25, mode = 'focus') => {
      if (!socket || !roomId) return;
      socket.emit('timer:reset', { roomId, durationMinutes, mode });
    },
    [socket, roomId]
  );

  // Tool 4: Listen for goal completions from GoalsWidget (same tab or dashboard tab)
  useEffect(() => {
    if (!socket || !roomId || !isJoinedRoom) return;

    const emitGoalCompleted = (detail) => {
      const title = typeof detail?.title === 'string' ? detail.title.trim() : '';
      if (!title) return;
      socket.emit('goal:completed', {
        roomId,
        goalId: detail.goalId,
        goalTitle: title,
      });
    };

    const handleWindowGoal = (event) => emitGoalCompleted(event?.detail);
    window.addEventListener('learningroom:goal-completed', handleWindowGoal);

    let channel = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel('learningroom_goals');
      channel.onmessage = (event) => {
        if (event?.data?.type === 'GOAL_COMPLETED') {
          emitGoalCompleted(event.data);
        }
      };
    }

    return () => {
      window.removeEventListener('learningroom:goal-completed', handleWindowGoal);
      if (channel) channel.close();
    };
  }, [socket, roomId, isJoinedRoom]);

  // Tool 2: Doubt Board Actions
  const handleAddDoubt = useCallback(
    (text) => {
      const trimmed = typeof text === 'string' ? text.trim() : '';
      if (!socket || !roomId || !trimmed) return;
      socket.emit('doubt:add', { roomId, text: trimmed });
    },
    [socket, roomId]
  );

  const handleResolveDoubt = useCallback(
    (doubtId) => {
      if (!socket || !roomId || !doubtId) return;
      socket.emit('doubt:resolve', { roomId, doubtId });
    },
    [socket, roomId]
  );

  const handleDeleteDoubt = useCallback(
    (doubtId) => {
      if (!socket || !roomId || !doubtId) return;
      socket.emit('doubt:delete', { roomId, doubtId });
    },
    [socket, roomId]
  );

  const pendingDoubtCount = useMemo(
    () => doubts.filter((d) => d.status === 'pending').length,
    [doubts]
  );

  // Tool 3: Desk Status Action
  const handleUpdateDeskStatus = useCallback(
    (nextStatus) => {
      const clean = typeof nextStatus === 'string' ? nextStatus.trim().slice(0, 60) : '';
      setDeskStatus(clean);
      deskStatusRef.current = clean;
      try {
        if (clean) {
          sessionStorage.setItem('learningroom_desk_status', clean);
        } else {
          sessionStorage.removeItem('learningroom_desk_status');
        }
      } catch (_e) {
        // Ignore sessionStorage errors
      }
      if (socket && roomId && isJoinedRoom) {
        socket.emit('user:status_update', { roomId, status: clean });
      }
    },
    [socket, roomId, isJoinedRoom]
  );

  // Tool 4: Goal High-Five & Toast Dismissal Actions
  const handleSendHighFive = useCallback(
    (celebrationId) => {
      if (!socket || !roomId || !celebrationId) return;
      socket.emit('goal:high_five', { roomId, celebrationId });
    },
    [socket, roomId]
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
      isEditingTitle,
      setIsEditingTitle,
      copiedLink,
      handleCopyInvite,
      isHost,
      handleEndRoomForAll,
      // Room Termination & Existence
      isRoomNotFound,
      notFoundMessage,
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
      setIsMuted,
      handleToggleMute,
      isVideoOn,
      setIsVideoOn,
      handleToggleVideo,
      isVideoGalleryOpen,
      setIsVideoGalleryOpen,
      isHandRaised,
      setIsHandRaised,
      handleToggleHand,
      isScreenSharing,
      screenStream,
      toggleScreenShare,
      startScreenShare,
      stopScreenShare,
      // Call timer
      activeCallTime,
      formatCallTime,
      // Chat & Reactions
      isChatOpen,
      setIsChatOpen,
      chatMessages,
      handleSendChatMessage,
      floatingReactions,
      triggerReaction,
      // Shared Pomodoro Timer
      roomTimer,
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
      isDoubtBoardOpen,
      setIsDoubtBoardOpen,
      handleAddDoubt,
      handleResolveDoubt,
      handleDeleteDoubt,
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
      isEditingTitle,
      copiedLink,
      handleCopyInvite,
      isHost,
      handleEndRoomForAll,
      isRoomTerminated,
      terminationInfo,
      isRoomNotFound,
      notFoundMessage,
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
      isScreenSharing,
      screenStream,
      toggleScreenShare,
      startScreenShare,
      stopScreenShare,
      activeCallTime,
      formatCallTime,
      isChatOpen,
      chatMessages,
      handleSendChatMessage,
      floatingReactions,
      triggerReaction,
      roomTimer,
      handleStartTimer,
      handlePauseTimer,
      handleResumeTimer,
      handleResetTimer,
      isToolsOpen,
      activeToolsTab,
      openToolsTab,
      doubts,
      pendingDoubtCount,
      isDoubtBoardOpen,
      setIsDoubtBoardOpen,
      handleAddDoubt,
      handleResolveDoubt,
      handleDeleteDoubt,
      deskStatus,
      handleUpdateDeskStatus,
      goalToasts,
      dismissGoalToast,
      handleSendHighFive,
      roomTheme,
      handleToggleRoomTheme,
      handleLeaveRoom,
    ]
  );

  return <RoomContext.Provider value={value}>{children}</RoomContext.Provider>;
}

export function useRoom() {
  const context = useContext(RoomContext);
  return context;
}

export default RoomContext;
