import type {
  PeerUser,
  WaitingPeer,
  ChatMessage,
  RoomMeta,
  RoomTimerState,
  DoubtItem,
  RoomAttendee,
  PinnedResource,
  ScratchpadState,
} from "../types/socket.types.ts";

// In-memory state manager for live room peer connections, media, knock queue, and chat
class RoomStateManager {
  // Map of canonicalRoomId -> Map of socketId -> PeerUser (admitted active peers)
  private rooms: Map<string, Map<string, PeerUser>> = new Map();

  // Map of canonicalRoomId -> Map of socketId -> WaitingPeer (waiting room knock queue)
  private waitingRooms: Map<string, Map<string, WaitingPeer>> = new Map();

  // Reverse index: socketId -> canonicalRoomId for O(1) disconnect cleanup
  private socketToRoom: Map<string, string> = new Map();

  // Ephemeral room chat history: canonicalRoomId -> ChatMessage[] (kept up to 100 per room)
  private chatHistories: Map<string, ChatMessage[]> = new Map();

  // In-memory shared Pomodoro timers: canonicalRoomId -> RoomTimerState
  private roomTimers: Map<string, RoomTimerState> = new Map();

  // In-memory room Doubt Board items: canonicalRoomId -> DoubtItem[]
  private roomDoubts: Map<string, DoubtItem[]> = new Map();

  // In-memory pinned links / resources per room: canonicalRoomId -> PinnedResource[]
  private roomResources: Map<string, PinnedResource[]> = new Map();

  // In-memory shared code scratchpad per room: canonicalRoomId -> ScratchpadState
  private roomScratchpads: Map<string, ScratchpadState> = new Map();

  // Persistent session attendance log: canonicalRoomId -> Map<userId, RoomAttendee>
  private roomAttendance: Map<string, Map<string, RoomAttendee>> = new Map();

  // In-memory real-time canvas state per room: canonicalRoomId -> elements array
  private canvasScenes: Map<string, unknown[]> = new Map();

  // In-memory real-time canvas binary files per room (photos/images): canonicalRoomId -> Record<fileId, BinaryFileData>
  private canvasFiles: Map<string, Record<string, unknown>> = new Map();

  // Cache of room access & privacy metadata for fast in-memory routing
  private roomMetaCache: Map<string, RoomMeta> = new Map();

  // Set of permanently ended room IDs and codes
  private endedRooms: Set<string> = new Set();

  // Map of canonicalRoomId -> Set of kicked/banned user identifiers (userId or socketId)
  private bannedUsers: Map<string, Set<string>> = new Map();

  // Cache room metadata across canonical UUID (any casing) and roomCode aliases
  public setRoomMeta(key: string, meta: RoomMeta): void {
    if (!key) return;
    const cleanKey = key.trim();
    const registerAlias = (alias?: string) => {
      if (!alias) return;
      const cleanAlias = alias.trim();
      if (!cleanAlias) return;
      this.roomMetaCache.set(cleanAlias, meta);
      this.roomMetaCache.set(cleanAlias.toUpperCase(), meta);
      this.roomMetaCache.set(cleanAlias.toLowerCase(), meta);
    };

    registerAlias(cleanKey);
    registerAlias(meta.id);
    registerAlias(meta.roomCode);

    if (meta.roomCode) {
      // Merge and bridge states if room was joined using roomCode before meta was resolved
      const codeKey = meta.roomCode.toUpperCase();
      if (meta.id && meta.id !== codeKey) {
        // Bridge active peers
        const codePeers = this.rooms.get(codeKey);
        if (codePeers) {
          const idPeers = this.rooms.get(meta.id) || new Map();
          codePeers.forEach((p, sId) => {
            idPeers.set(sId, p);
            this.socketToRoom.set(sId, meta.id);
          });
          this.rooms.set(meta.id, idPeers);
          this.rooms.set(codeKey, idPeers);
        }

        // Bridge waiting peers
        const codeWaiting = this.waitingRooms.get(codeKey);
        if (codeWaiting) {
          const idWaiting = this.waitingRooms.get(meta.id) || new Map();
          codeWaiting.forEach((wp, sId) => idWaiting.set(sId, wp));
          this.waitingRooms.set(meta.id, idWaiting);
          this.waitingRooms.set(codeKey, idWaiting);
        }

        // Bridge chat history
        const codeChat = this.chatHistories.get(codeKey);
        if (codeChat) {
          const idChat = this.chatHistories.get(meta.id) || [];
          this.chatHistories.set(meta.id, [...idChat, ...codeChat]);
          this.chatHistories.set(codeKey, this.chatHistories.get(meta.id)!);
        }

        // Bridge canvas scene
        const codeCanvas = this.canvasScenes.get(codeKey);
        if (codeCanvas && !this.canvasScenes.has(meta.id)) {
          this.canvasScenes.set(meta.id, codeCanvas);
          this.canvasScenes.set(codeKey, codeCanvas);
        }

        // Bridge canvas binary files
        const codeFiles = this.canvasFiles.get(codeKey);
        if (codeFiles) {
          const idFiles = this.canvasFiles.get(meta.id) || {};
          const mergedFiles = { ...idFiles, ...codeFiles };
          this.canvasFiles.set(meta.id, mergedFiles);
          this.canvasFiles.set(codeKey, mergedFiles);
        }

        // Bridge shared Pomodoro timer
        const codeTimer = this.roomTimers.get(codeKey);
        if (codeTimer && !this.roomTimers.has(meta.id)) {
          this.roomTimers.set(meta.id, codeTimer);
          this.roomTimers.set(codeKey, codeTimer);
        }

        // Bridge room doubts
        const codeDoubts = this.roomDoubts.get(codeKey);
        if (codeDoubts && !this.roomDoubts.has(meta.id)) {
          this.roomDoubts.set(meta.id, codeDoubts);
          this.roomDoubts.set(codeKey, codeDoubts);
        }

        // Bridge pinned resources
        const codeResources = this.roomResources.get(codeKey);
        if (codeResources && !this.roomResources.has(meta.id)) {
          this.roomResources.set(meta.id, codeResources);
          this.roomResources.set(codeKey, codeResources);
        }

        // Bridge shared code scratchpad
        const codeScratchpad = this.roomScratchpads.get(codeKey);
        if (codeScratchpad && !this.roomScratchpads.has(meta.id)) {
          this.roomScratchpads.set(meta.id, codeScratchpad);
          this.roomScratchpads.set(codeKey, codeScratchpad);
        }

        // Bridge session attendance
        const codeAttendance = this.roomAttendance.get(codeKey);
        if (codeAttendance) {
          const idAttendance = this.roomAttendance.get(meta.id) || new Map<string, RoomAttendee>();
          codeAttendance.forEach((att, uId) => {
            if (!idAttendance.has(uId)) {
              idAttendance.set(uId, att);
            }
          });
          this.roomAttendance.set(meta.id, idAttendance);
          this.roomAttendance.set(codeKey, idAttendance);
        }
      }
    }
  }

  // Get cached room metadata (case-insensitive across UUID and roomCode)
  public getRoomMeta(roomIdOrCode: string): RoomMeta | undefined {
    if (!roomIdOrCode) return undefined;
    const clean = roomIdOrCode.trim();
    return (
      this.roomMetaCache.get(clean) ||
      this.roomMetaCache.get(clean.toUpperCase()) ||
      this.roomMetaCache.get(clean.toLowerCase())
    );
  }

  // Resolve room UUID or code to canonical room ID
  public getCanonicalKey(roomIdOrCode: string): string {
    if (!roomIdOrCode) return roomIdOrCode;
    const clean = roomIdOrCode.trim();
    const meta = this.getRoomMeta(clean);
    return meta?.id || clean.toUpperCase();
  }

  // Mark room as ended and clean up active peers and waiting queues
  public markRoomEnded(roomIdOrCode: string): void {
    if (!roomIdOrCode) return;
    const cleanKey = roomIdOrCode.trim();
    this.endedRooms.add(cleanKey);
    this.endedRooms.add(cleanKey.toUpperCase());

    const meta = this.getRoomMeta(roomIdOrCode);
    if (meta) {
      meta.status = "ENDED";
      this.setRoomMeta(meta.id, meta);
      if (meta.roomCode) this.setRoomMeta(meta.roomCode, meta);
      if (meta.id) {
        this.endedRooms.add(meta.id);
        this.endedRooms.add(meta.id.toUpperCase());
      }
    } else {
      this.roomMetaCache.set(cleanKey, {
        id: cleanKey,
        roomCode: cleanKey.toUpperCase(),
        isPrivate: false,
        status: "ENDED",
      });
      this.roomMetaCache.set(cleanKey.toUpperCase(), {
        id: cleanKey,
        roomCode: cleanKey.toUpperCase(),
        isPrivate: false,
        status: "ENDED",
      });
    }

    const canonicalKey = meta?.id || cleanKey;

    this.rooms.delete(cleanKey);
    this.waitingRooms.delete(cleanKey);
    this.rooms.delete(cleanKey.toUpperCase());
    this.waitingRooms.delete(cleanKey.toUpperCase());
    this.rooms.delete(canonicalKey);
    this.waitingRooms.delete(canonicalKey);
    this.roomTimers.delete(canonicalKey);
    this.roomTimers.delete(cleanKey);
    this.roomTimers.delete(cleanKey.toUpperCase());
    this.roomDoubts.delete(canonicalKey);
    this.roomDoubts.delete(cleanKey);
    this.roomDoubts.delete(cleanKey.toUpperCase());
    this.roomResources.delete(canonicalKey);
    this.roomResources.delete(cleanKey);
    this.roomResources.delete(cleanKey.toUpperCase());
    this.roomScratchpads.delete(canonicalKey);
    this.roomScratchpads.delete(cleanKey);
    this.roomScratchpads.delete(cleanKey.toUpperCase());

    if (meta?.roomCode) {
      this.rooms.delete(meta.roomCode);
      this.rooms.delete(meta.roomCode.toUpperCase());
      this.waitingRooms.delete(meta.roomCode);
      this.waitingRooms.delete(meta.roomCode.toUpperCase());
      this.roomTimers.delete(meta.roomCode.toUpperCase());
      this.roomDoubts.delete(meta.roomCode.toUpperCase());
      this.roomResources.delete(meta.roomCode.toUpperCase());
      this.roomScratchpads.delete(meta.roomCode.toUpperCase());
    }
  }

  // Check whether a room has ended
  public isRoomEnded(roomIdOrCode: string): boolean {
    if (!roomIdOrCode) return false;
    const cleanKey = roomIdOrCode.trim();
    if (
      this.endedRooms.has(cleanKey) ||
      this.endedRooms.has(cleanKey.toUpperCase()) ||
      this.endedRooms.has(cleanKey.toLowerCase())
    ) {
      return true;
    }
    const meta = this.getRoomMeta(cleanKey);
    return meta?.status === "ENDED";
  }

  // Add or update active peer inside room
  public addPeer(roomId: string, peer: PeerUser): PeerUser[] {
    const key = this.getCanonicalKey(roomId);
    const meta = this.getRoomMeta(roomId);
    const altKey = meta?.roomCode ? meta.roomCode.toUpperCase() : undefined;

    // If peer was in waiting room, remove from waiting
    this.removeWaitingPeer(key, peer.socketId);
    if (altKey && altKey !== key) {
      this.removeWaitingPeer(altKey, peer.socketId);
    }

    if (!this.rooms.has(key)) {
      this.rooms.set(key, new Map());
    }

    const roomPeers = this.rooms.get(key)!;

    // Clean up any stale/ghost sockets for the same registered user ID (e.g. from page refresh or reconnect)
    if (peer.userId && !peer.userId.startsWith('guest-') && !peer.userId.startsWith('user-')) {
      for (const [existingSocketId, existingPeer] of roomPeers.entries()) {
        if (existingPeer.userId === peer.userId && existingSocketId !== peer.socketId) {
          roomPeers.delete(existingSocketId);
          this.socketToRoom.delete(existingSocketId);
        }
      }
    }

    roomPeers.set(peer.socketId, peer);
    this.socketToRoom.set(peer.socketId, key);

    // Keep alternative room alias maps in sync as identical reference
    if (altKey && altKey !== key) {
      this.rooms.set(altKey, roomPeers);
    }
    if (meta?.id && meta.id !== key) {
      this.rooms.set(meta.id, roomPeers);
    }

    return Array.from(roomPeers.values());
  }

  // Synchronous atomic check-and-admit guard for room capacity (safe under concurrent joins in Node's single-threaded event loop)
  public tryAdmitPeerAtomically(
    roomId: string,
    peer: PeerUser,
    maxParticipants: number = 10,
    isHost: boolean = false
  ):
    | {
        admitted: true;
        existingPeers: PeerUser[];
        currentCount: number;
        maxParticipants: number;
      }
    | {
        admitted: false;
        currentCount: number;
        maxParticipants: number;
      } {
    const safeMax = Math.min(50, Math.max(2, Math.round(maxParticipants || 10)));
    const key = this.getCanonicalKey(roomId);
    const meta = this.getRoomMeta(roomId);
    const altKey = meta?.roomCode ? meta.roomCode.toUpperCase() : undefined;

    if (!this.rooms.has(key)) {
      this.rooms.set(key, new Map());
    }

    const roomPeers = this.rooms.get(key)!;
    const uniqueUserIds = new Set<string>();
    for (const existingPeer of roomPeers.values()) {
      uniqueUserIds.add(existingPeer.userId || existingPeer.socketId);
    }

    const incomingUserKey = peer.userId || peer.socketId;
    const isAlreadyInRoom =
      Boolean(peer.userId) &&
      !peer.userId.startsWith("guest-") &&
      !peer.userId.startsWith("user-") &&
      uniqueUserIds.has(peer.userId);

    // Enforce limit strictly for new non-host entrants without removing them from waiting queue
    if (!isHost && !isAlreadyInRoom && uniqueUserIds.size >= safeMax) {
      return {
        admitted: false,
        currentCount: uniqueUserIds.size,
        maxParticipants: safeMax,
      };
    }

    const existingPeers = Array.from(roomPeers.values());

    // Atomically remove from waiting queue only once admitted
    this.removeWaitingPeer(key, peer.socketId);
    if (altKey && altKey !== key) {
      this.removeWaitingPeer(altKey, peer.socketId);
    }

    // Clean up any stale/ghost sockets for the same registered user ID
    if (peer.userId && !peer.userId.startsWith("guest-") && !peer.userId.startsWith("user-")) {
      for (const [existingSocketId, existingPeer] of roomPeers.entries()) {
        if (existingPeer.userId === peer.userId && existingSocketId !== peer.socketId) {
          roomPeers.delete(existingSocketId);
          this.socketToRoom.delete(existingSocketId);
        }
      }
    }

    roomPeers.set(peer.socketId, peer);
    this.socketToRoom.set(peer.socketId, key);

    if (altKey && altKey !== key) {
      this.rooms.set(altKey, roomPeers);
    }
    if (meta?.id && meta.id !== key) {
      this.rooms.set(meta.id, roomPeers);
    }

    uniqueUserIds.add(incomingUserKey);

    return {
      admitted: true,
      existingPeers,
      currentCount: uniqueUserIds.size,
      maxParticipants: safeMax,
    };
  }

  // Helper to resolve values stored across canonical ID or roomCode aliases
  private getByRoomAliases<T>(map: Map<string, T>, roomId: string): T | undefined {
    if (!roomId) return undefined;
    const clean = roomId.trim();
    const key = this.getCanonicalKey(clean);
    const meta = this.getRoomMeta(clean);
    return (
      map.get(key) ??
      (meta?.id ? map.get(meta.id) : undefined) ??
      (meta?.roomCode ? map.get(meta.roomCode.toUpperCase()) : undefined) ??
      map.get(clean) ??
      map.get(clean.toLowerCase()) ??
      map.get(clean.toUpperCase())
    );
  }

  // Helper to keep canonical ID and roomCode alias entries pointing to the same value
  private setByRoomAliases<T>(map: Map<string, T>, roomId: string, value: T): void {
    const key = this.getCanonicalKey(roomId);
    map.set(key, value);
    const meta = this.getRoomMeta(roomId);
    if (meta?.id && meta.id !== key) {
      map.set(meta.id, value);
    }
    if (meta?.roomCode) {
      map.set(meta.roomCode.toUpperCase(), value);
    }
  }

  // Helper to retrieve active peers map for canonical room ID or alias
  private getPeersMap(roomId: string): Map<string, PeerUser> | undefined {
    return this.getByRoomAliases(this.rooms, roomId);
  }

  // Resolve canonical keys and channel aliases for multi-room event broadcasts
  public getRoomChannels(roomId?: string, socket?: { id: string; data?: { canonicalId?: string; canonicalCode?: string } }): {
    canonicalId: string;
    canonicalCode?: string;
    targetRooms: string[];
  } {
    const raw = roomId || (socket ? this.socketToRoom.get(socket.id) : undefined) || "";
    const canonicalId = (socket?.data?.canonicalId as string) || this.getCanonicalKey(raw);
    const meta = this.getRoomMeta(canonicalId);
    const canonicalCode = (socket?.data?.canonicalCode as string) || meta?.roomCode;
    const targetRooms = Array.from(
      new Set(
        [
          canonicalId,
          canonicalCode,
          canonicalCode?.toUpperCase(),
          raw,
          raw.trim().toUpperCase(),
          socket?.data?.canonicalId,
          socket?.data?.canonicalCode,
        ].filter(Boolean) as string[]
      )
    );
    return { canonicalId, canonicalCode, targetRooms };
  }

  // Get specific active peer in a room
  public getPeer(roomId: string, socketId: string): PeerUser | undefined {
    let peer = this.getPeersMap(roomId)?.get(socketId);
    if (!peer) {
      const fallbackRoom = this.socketToRoom.get(socketId);
      if (fallbackRoom) peer = this.rooms.get(fallbackRoom)?.get(socketId);
    }
    return peer;
  }

  // Get all active peers in a room
  public getRoomPeers(roomId: string): PeerUser[] {
    const peers = this.getPeersMap(roomId);
    return peers ? Array.from(peers.values()) : [];
  }

  // Update media flags (audio, video, hand-raise, screen share metadata) of an active peer
  public updatePeerMedia(
    roomId: string,
    socketId: string,
    updates: Partial<
      Pick<
        PeerUser,
        | "isAudioMuted"
        | "isVideoOff"
        | "isHandRaised"
        | "isScreenSharing"
        | "screenStreamId"
        | "screenTrackId"
        | "screenMid"
      >
    >
  ): PeerUser | null {
    const peer = this.getPeer(roomId, socketId);
    if (!peer) return null;
    Object.assign(peer, updates);
    return peer;
  }

  // Add user to private room waiting queue (knock queue)
  public addWaitingPeer(roomId: string, peer: WaitingPeer): void {
    const key = this.getCanonicalKey(roomId);
    if (!this.waitingRooms.has(key)) {
      this.waitingRooms.set(key, new Map());
    }
    this.waitingRooms.get(key)!.set(peer.socketId, peer);
    this.socketToRoom.set(peer.socketId, key);
  }

  // Remove user from waiting queue
  public removeWaitingPeer(roomId: string, socketId: string): WaitingPeer | null {
    const key = this.getCanonicalKey(roomId);
    const waiting = this.waitingRooms.get(key);
    if (!waiting) return null;

    const peer = waiting.get(socketId) || null;
    waiting.delete(socketId);

    if (waiting.size === 0) {
      this.waitingRooms.delete(key);
    }

    return peer;
  }

  // Get all users waiting in knock queue
  public getWaitingPeers(roomId: string): WaitingPeer[] {
    const key = this.getCanonicalKey(roomId);
    const waiting = this.waitingRooms.get(key);
    if (!waiting) return [];
    return Array.from(waiting.values());
  }

  // Check if socket is in waiting queue
  public isWaiting(roomId: string, socketId: string): boolean {
    if (this.getByRoomAliases(this.waitingRooms, roomId)?.has(socketId)) return true;
    const mappedRoom = this.socketToRoom.get(socketId);
    return Boolean(mappedRoom && this.waitingRooms.get(mappedRoom)?.has(socketId));
  }

  // Remove peer on disconnect or leave (cleans active and waiting queues)
  public removePeer(socketId: string): {
    roomId: string | null;
    removedPeer: PeerUser | null;
    wasWaiting: boolean;
    remainingPeers: PeerUser[];
  } {
    const roomId = this.socketToRoom.get(socketId);
    if (!roomId) {
      return { roomId: null, removedPeer: null, wasWaiting: false, remainingPeers: [] };
    }

    this.socketToRoom.delete(socketId);

    // Clean up from waiting queue if present
    const waitingRemoved = this.removeWaitingPeer(roomId, socketId);
    if (waitingRemoved) {
      return { roomId, removedPeer: null, wasWaiting: true, remainingPeers: this.getRoomPeers(roomId) };
    }

    // Clean up from active room
    const roomPeers = this.rooms.get(roomId);
    if (!roomPeers) {
      return { roomId, removedPeer: null, wasWaiting: false, remainingPeers: [] };
    }

    const removedPeer = roomPeers.get(socketId) || null;
    roomPeers.delete(socketId);

    if (roomPeers.size === 0) {
      this.rooms.delete(roomId);
    }

    const remainingPeers = Array.from(roomPeers.values());
    return { roomId, removedPeer, wasWaiting: false, remainingPeers };
  }

  // Return roomId associated with socket
  public getRoomIdBySocketId(socketId: string): string | undefined {
    return this.socketToRoom.get(socketId);
  }

  // Store chat message in room memory
  public addChatMessage(roomId: string, message: ChatMessage): void {
    const key = this.getCanonicalKey(roomId);
    if (!this.chatHistories.has(key)) {
      this.chatHistories.set(key, []);
    }

    const history = this.chatHistories.get(key)!;
    history.push(message);

    if (history.length > 100) {
      history.shift();
    }
  }

  // Return recent room chat messages
  public getChatHistory(roomId: string): ChatMessage[] {
    const key = this.getCanonicalKey(roomId);
    return this.chatHistories.get(key) || [];
  }

  // Store latest Excalidraw scene elements and optional binary files
  public setCanvasScene(roomId: string, elements: unknown[], files?: Record<string, unknown>): void {
    const key = this.getCanonicalKey(roomId);
    this.canvasScenes.set(key, elements);
    if (files && typeof files === "object" && Object.keys(files).length > 0) {
      const existing = this.canvasFiles.get(key) || {};
      this.canvasFiles.set(key, { ...existing, ...files });
    }
  }

  // Retrieve current Excalidraw canvas scene elements
  public getCanvasScene(roomId: string): unknown[] {
    const key = this.getCanonicalKey(roomId);
    return this.canvasScenes.get(key) || [];
  }

  // Retrieve current Excalidraw canvas binary files
  public getCanvasFiles(roomId: string): Record<string, unknown> {
    const key = this.getCanonicalKey(roomId);
    return this.canvasFiles.get(key) || {};
  }

  // Record kicked/banned user to prevent rejoining
  public banUser(roomId: string, userIdentifier: string): void {
    if (!roomId || !userIdentifier) return;
    const canonicalKey = this.getCanonicalKey(roomId);
    if (!this.bannedUsers.has(canonicalKey)) {
      this.bannedUsers.set(canonicalKey, new Set());
    }
    this.bannedUsers.get(canonicalKey)!.add(userIdentifier);
    const meta = this.getRoomMeta(roomId);
    if (meta?.roomCode) {
      const codeKey = meta.roomCode.toUpperCase();
      if (!this.bannedUsers.has(codeKey)) {
        this.bannedUsers.set(codeKey, new Set());
      }
      this.bannedUsers.get(codeKey)!.add(userIdentifier);
    }
  }

  // Clear kick record for user when host re-approves
  public unbanUser(roomId: string, ...userIdentifiers: (string | undefined)[]): void {
    if (!roomId) return;
    const canonicalKey = this.getCanonicalKey(roomId);
    const meta = this.getRoomMeta(roomId);
    const codeKey = meta?.roomCode ? meta.roomCode.toUpperCase() : undefined;

    const validIdentifiers = userIdentifiers.filter(Boolean) as string[];

    const banned = this.bannedUsers.get(canonicalKey);
    if (banned) {
      validIdentifiers.forEach((id) => banned.delete(id));
    }

    if (codeKey) {
      const codeBanned = this.bannedUsers.get(codeKey);
      if (codeBanned) {
        validIdentifiers.forEach((id) => codeBanned.delete(id));
      }
    }
  }

  // Check whether user has been kicked from room
  public isUserBanned(roomId: string, userId?: string, socketId?: string): boolean {
    if (!roomId) return false;
    const canonicalKey = this.getCanonicalKey(roomId);
    const banned = this.bannedUsers.get(canonicalKey);
    if (banned) {
      if (userId && banned.has(userId)) return true;
      if (socketId && banned.has(socketId)) return true;
    }
    const meta = this.getRoomMeta(roomId);
    if (meta?.roomCode) {
      const codeBanned = this.bannedUsers.get(meta.roomCode.toUpperCase());
      if (codeBanned) {
        if (userId && codeBanned.has(userId)) return true;
        if (socketId && codeBanned.has(socketId)) return true;
      }
    }
    return false;
  }

  // Get room shared Pomodoro timer state
  public getRoomTimer(roomId: string): RoomTimerState | undefined {
    return this.getByRoomAliases(this.roomTimers, roomId);
  }

  // Set or update room shared Pomodoro timer state
  public setRoomTimer(roomId: string, timer: RoomTimerState): void {
    if (!roomId) return;
    this.setByRoomAliases(this.roomTimers, roomId, timer);
  }

  // Update peer desk status
  public updatePeerDeskStatus(roomId: string, socketId: string, deskStatus: string): PeerUser | null {
    const peer = this.getPeer(roomId, socketId);
    if (!peer) return null;
    peer.deskStatus = deskStatus;
    return peer;
  }

  // Add a doubt to the room's Doubt Board (capped at 200 items)
  public addDoubt(roomId: string, doubt: DoubtItem): void {
    const list = this.getDoubtsList(roomId) || [];
    this.setByRoomAliases(this.roomDoubts, roomId, list);
    list.unshift(doubt);
    if (list.length > 200) {
      list.pop();
    }
  }

  private getDoubtsList(roomId: string): DoubtItem[] | undefined {
    return this.getByRoomAliases(this.roomDoubts, roomId);
  }

  // Retrieve room Doubt Board items
  public getDoubts(roomId: string): DoubtItem[] {
    const doubts = this.getDoubtsList(roomId);
    return doubts ? [...doubts] : [];
  }

  // Toggle "Me too" upvote for a doubt item (deduplicated by userId)
  public toggleUpvoteDoubt(roomId: string, doubtId: string, userId: string): DoubtItem | null {
    const list = this.getDoubtsList(roomId);
    if (!list || !userId) return null;

    const item = list.find((d) => d.id === doubtId);
    if (!item) return null;

    // Doubt creator cannot upvote ("Me too") their own doubt
    if (item.author.id === userId) return null;

    const upvoterIds = Array.isArray(item.upvoterIds) ? item.upvoterIds : [];
    const idx = upvoterIds.indexOf(userId);
    if (idx >= 0) {
      upvoterIds.splice(idx, 1);
    } else if (upvoterIds.length < 200) {
      upvoterIds.push(userId);
    }
    item.upvoterIds = upvoterIds;
    item.upvoteCount = upvoterIds.length;
    return item;
  }

  // Toggle doubt resolution status (author or host) with optional solution note
  public toggleResolveDoubt(
    roomId: string,
    doubtId: string,
    actor: { id: string; name: string },
    isHost: boolean,
    solutionNote?: string
  ): DoubtItem | null {
    const list = this.getDoubtsList(roomId);
    if (!list) return null;

    const item = list.find((d) => d.id === doubtId);
    if (!item) return null;

    if (!isHost && item.author.id !== actor.id) {
      return null;
    }

    if (item.status === "resolved") {
      item.status = "pending";
      item.resolvedAt = null;
      item.resolvedBy = null;
      item.solutionNote = null;
    } else {
      const cleanNote = typeof solutionNote === "string" ? solutionNote.trim().slice(0, 1000) : "";
      item.status = "resolved";
      item.resolvedAt = new Date().toISOString();
      item.resolvedBy = { id: actor.id, name: actor.name };
      item.solutionNote = cleanNote || null;
    }

    return item;
  }

  // Add a pinned resource link (capped at 30 per room)
  public addResource(roomId: string, resource: PinnedResource): PinnedResource | null {
    const list = this.getByRoomAliases(this.roomResources, roomId) || [];
    if (list.length >= 30) return null;
    this.setByRoomAliases(this.roomResources, roomId, list);
    list.unshift(resource);
    return resource;
  }

  public getResources(roomId: string): PinnedResource[] {
    const list = this.getByRoomAliases(this.roomResources, roomId);
    return list ? [...list] : [];
  }

  public deleteResource(
    roomId: string,
    resourceId: string,
    actorId: string,
    isHost: boolean
  ): boolean {
    const list = this.getByRoomAliases(this.roomResources, roomId);
    if (!list) return false;
    const idx = list.findIndex((r) => r.id === resourceId);
    if (idx === -1) return false;
    const item = list[idx]!;
    if (!isHost && item.addedBy.id !== actorId) return false;
    list.splice(idx, 1);
    return true;
  }

  public getScratchpad(roomId: string): ScratchpadState | undefined {
    return this.getByRoomAliases(this.roomScratchpads, roomId);
  }

  public setScratchpad(roomId: string, state: ScratchpadState): void {
    if (!roomId) return;
    this.setByRoomAliases(this.roomScratchpads, roomId, state);
  }

  // Delete a doubt item (author or host)
  public deleteDoubt(roomId: string, doubtId: string, actorId: string, isHost: boolean): boolean {
    const list = this.getDoubtsList(roomId);
    if (!list) return false;

    const idx = list.findIndex((d) => d.id === doubtId);
    if (idx === -1) return false;

    const item = list[idx]!;
    if (!isHost && item.author.id !== actorId) {
      return false;
    }

    list.splice(idx, 1);
    return true;
  }

  // Record a unique user attending a room (persists after peers leave or room ends)
  public recordAttendance(roomId: string, attendee: RoomAttendee): void {
    if (!roomId || !attendee?.userId) return;
    const key = this.getCanonicalKey(roomId);
    if (!this.roomAttendance.has(key)) {
      this.roomAttendance.set(key, new Map());
    }
    const map = this.roomAttendance.get(key)!;
    const existing = map.get(attendee.userId);
    map.set(attendee.userId, {
      userId: attendee.userId,
      name: attendee.name || existing?.name || "Collaborator",
      avatar: attendee.avatar || existing?.avatar,
      joinedAt: existing?.joinedAt || attendee.joinedAt || new Date().toISOString(),
      isHost: Boolean(existing?.isHost || attendee.isHost),
    });

    const meta = this.getRoomMeta(roomId);
    if (meta?.roomCode) {
      this.roomAttendance.set(meta.roomCode.toUpperCase(), map);
    }
  }

  // Retrieve unique attendees who joined a room (host first, then join order)
  public getAttendance(roomId: string): RoomAttendee[] {
    const map = this.getByRoomAliases(this.roomAttendance, roomId);
    if (!map) return [];
    return Array.from(map.values()).sort((a, b) => {
      if (Boolean(a.isHost) !== Boolean(b.isHost)) return a.isHost ? -1 : 1;
      return new Date(a.joinedAt).getTime() - new Date(b.joinedAt).getTime();
    });
  }
}

export const roomStateManager = new RoomStateManager();
export default roomStateManager;
