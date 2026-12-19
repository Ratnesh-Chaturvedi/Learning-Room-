import { useState, useEffect, useRef, useCallback } from 'react';

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
    { urls: 'stun:stun.services.mozilla.com' },
  ],
};

const VIDEO_CAPTURE_CONSTRAINTS = {
  width: { ideal: 1280 },
  height: { ideal: 720 },
  frameRate: { ideal: 24, max: 30 },
};

function compareTransceiversByMid(a, b) {
  const am = a?.mid !== null && a?.mid !== undefined ? Number(a.mid) : Number.MAX_SAFE_INTEGER;
  const bm = b?.mid !== null && b?.mid !== undefined ? Number(b.mid) : Number.MAX_SAFE_INTEGER;
  if (Number.isFinite(am) && Number.isFinite(bm) && am !== bm) return am - bm;
  return String(a?.mid ?? '').localeCompare(String(b?.mid ?? ''));
}

function getAudioTransceiver(pc) {
  if (!pc?.getTransceivers) return null;
  const list = pc.getTransceivers();
  return (
    list.find(
      (t) =>
        t.mid === '0' ||
        t.sender?.track?.kind === 'audio' ||
        t.receiver?.track?.kind === 'audio'
    ) || list[0] || null
  );
}

function getVideoTransceivers(pc) {
  if (!pc?.getTransceivers) return [];
  return pc
    .getTransceivers()
    .filter(
      (t) =>
        t.mid === '1' ||
        t.mid === '2' ||
        t.sender?.track?.kind === 'video' ||
        t.receiver?.track?.kind === 'video'
    )
    .sort(compareTransceiversByMid);
}

function getCameraTransceiver(pc) {
  if (!pc?.getTransceivers) return null;
  const byMid = pc.getTransceivers().find((t) => t.mid === '1');
  if (byMid) return byMid;
  return getVideoTransceivers(pc)[0] || null;
}

function getScreenTransceiver(pc) {
  if (!pc?.getTransceivers) return null;
  const byMid = pc.getTransceivers().find((t) => t.mid === '2');
  if (byMid) return byMid;
  return getVideoTransceivers(pc)[1] || null;
}

async function attachTrackToTransceiver(transceiver, track, stream) {
  if (!transceiver) return;
  try {
    transceiver.direction = 'sendrecv';
  } catch {
    // Ignore read-only direction in older browsers
  }
  if (!transceiver.sender) return;
  await transceiver.sender.replaceTrack(track).catch(() => {});
  if (track && stream && transceiver.sender.setStreams) {
    try {
      transceiver.sender.setStreams(stream);
    } catch {
      // Ignore setStreams errors if unsupported
    }
  }
}

function upsertRemoteTrack(setter, targetSocketId, track, removeKind, initialStream) {
  setter((prev) => {
    const stream = prev[targetSocketId] || initialStream || new MediaStream();
    const existing = removeKind === 'audio' ? stream.getAudioTracks() : stream.getVideoTracks();
    existing.forEach((t) => {
      if (t.id !== track.id) stream.removeTrack(t);
    });
    if (!stream.getTracks().some((t) => t.id === track.id)) {
      stream.addTrack(track);
    }
    return { ...prev, [targetSocketId]: new MediaStream(stream.getTracks()) };
  });
}

function refreshRemoteStream(setter, targetSocketId) {
  setter((prev) => {
    const currentStream = prev[targetSocketId];
    return currentStream
      ? { ...prev, [targetSocketId]: new MediaStream(currentStream.getTracks()) }
      : prev;
  });
}

// WebRTC mesh hook managing multi-stream media, peer connections, and signaling
export function useWebRtc({ roomId, socket, peers = [], isMuted, isVideoOn, isEnabled = true }) {
  const [localStream, setLocalStream] = useState(null);
  const [remoteStreams, setRemoteStreams] = useState({}); // { [socketId]: MediaStream } (camera + audio)
  const [remoteScreenStreams, setRemoteScreenStreams] = useState({}); // { [socketId]: MediaStream } (screen share)
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [screenStream, setScreenStream] = useState(null);

  // Stable MediaStream instance guaranteed to exist from hook mount
  const localStreamRef = useRef(new MediaStream());
  const screenStreamRef = useRef(null);
  const peerConnectionsRef = useRef({}); // { [socketId]: RTCPeerConnection }
  const pendingCandidatesRef = useRef({}); // { [socketId]: RTCIceCandidate[] }
  const makingOfferRef = useRef({}); // { [socketId]: boolean }
  const pendingNegotiationRef = useRef({}); // { [socketId]: boolean }
  const remoteScreenMetaRef = useRef({}); // { [socketId]: { isScreenSharing, streamId, trackId, mid } }
  const localScreenMidRef = useRef(null);

  const isMutedRef = useRef(isMuted);
  const isVideoOnRef = useRef(isVideoOn);
  const isScreenSharingRef = useRef(isScreenSharing);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    isVideoOnRef.current = isVideoOn;
  }, [isVideoOn]);

  useEffect(() => {
    isScreenSharingRef.current = isScreenSharing;
  }, [isScreenSharing]);

  const getLocalScreenSignalMeta = useCallback(() => {
    if (!isScreenSharingRef.current) {
      return { screenStreamId: null, screenTrackId: null, screenMid: null };
    }
    const screenStreamInstance = screenStreamRef.current;
    const screenTrack = screenStreamInstance?.getVideoTracks().find((t) => t.readyState === 'live') || null;
    return {
      screenStreamId: screenStreamInstance?.id || null,
      screenTrackId: screenTrack?.id || null,
      screenMid: localScreenMidRef.current || '2',
    };
  }, []);

  const syncRemoteScreenFromReceivers = useCallback((targetSocketId) => {
    const pc = peerConnectionsRef.current[targetSocketId];
    if (!pc?.getTransceivers) return;
    const meta = remoteScreenMetaRef.current[targetSocketId];
    if (!meta?.isScreenSharing) return;

    const transceivers = pc.getTransceivers();
    const videoTransceivers = getVideoTransceivers(pc);
    let screenT =
      (meta.mid ? transceivers.find((t) => t.mid === String(meta.mid)) : null) ||
      (meta.trackId
        ? transceivers.find((t) => t.receiver?.track?.id === meta.trackId)
        : null) ||
      getScreenTransceiver(pc) ||
      videoTransceivers[1] ||
      null;

    const remoteTrack = screenT?.receiver?.track;
    if (remoteTrack && remoteTrack.kind === 'video' && remoteTrack.readyState === 'live') {
      upsertRemoteTrack(setRemoteScreenStreams, targetSocketId, remoteTrack, 'video');
    }
  }, []);

  // Helper: Safely sync all current local tracks (audio, camera, screen) to a PeerConnection before SDP exchange
  const syncLocalTracksToPeer = useCallback(async (pc) => {
    if (!pc || pc.signalingState === 'closed') return;
    const audioTrack =
      localStreamRef.current?.getAudioTracks().find((t) => t.readyState === 'live') || null;
    const cameraTrack = isVideoOnRef.current
      ? localStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live') || null
      : null;
    const screenTrack = isScreenSharingRef.current
      ? screenStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live') || null
      : null;

    const audioT = getAudioTransceiver(pc);
    const cameraT = getCameraTransceiver(pc);
    let screenT = getScreenTransceiver(pc);

    if (!screenT && screenTrack && pc.addTransceiver) {
      try {
        screenT = pc.addTransceiver('video', { direction: 'sendrecv' });
      } catch {}
    }

    if (audioT?.sender) {
      await audioT.sender.replaceTrack(audioTrack).catch(() => {});
    }
    await attachTrackToTransceiver(cameraT, cameraTrack, localStreamRef.current);
    await attachTrackToTransceiver(screenT, screenTrack, screenStreamRef.current);
    if (screenT?.mid) {
      localScreenMidRef.current = screenT.mid;
    }
  }, []);

  // Helper: Safely generate and send a renegotiation SDP offer (queued automatically if not stable)
  const renegotiate = useCallback(
    async (pc, targetSocketId) => {
      if (!pc || !socket || pc.signalingState === 'closed') return;
      if (pc.signalingState !== 'stable' || makingOfferRef.current[targetSocketId]) {
        pendingNegotiationRef.current[targetSocketId] = true;
        return;
      }

      makingOfferRef.current[targetSocketId] = true;
      pendingNegotiationRef.current[targetSocketId] = false;
      try {
        await syncLocalTracksToPeer(pc);
        if (pc.signalingState !== 'stable') {
          pendingNegotiationRef.current[targetSocketId] = true;
          return;
        }
        const offer = await pc.createOffer();
        if (pc.signalingState !== 'stable') {
          pendingNegotiationRef.current[targetSocketId] = true;
          return;
        }
        await pc.setLocalDescription(offer);
        const screenT = getScreenTransceiver(pc);
        if (screenT?.mid) {
          localScreenMidRef.current = screenT.mid;
        }
        socket.emit('webrtc:offer', {
          targetSocketId,
          sdp: pc.localDescription || offer,
          ...getLocalScreenSignalMeta(),
        });
      } catch (err) {
        console.warn('[WebRTC] Renegotiation offer error for peer:', targetSocketId, err);
      } finally {
        makingOfferRef.current[targetSocketId] = false;
      }
    },
    [socket, syncLocalTracksToPeer, getLocalScreenSignalMeta]
  );

  // Helper: Renegotiate with all currently connected peers
  const renegotiateAllPeers = useCallback(async () => {
    const entries = Object.entries(peerConnectionsRef.current);
    await Promise.all(entries.map(([targetSocketId, pc]) => renegotiate(pc, targetSocketId)));
  }, [renegotiate]);

  const renegotiateAllPeersRef = useRef(renegotiateAllPeers);
  useEffect(() => {
    renegotiateAllPeersRef.current = renegotiateAllPeers;
  }, [renegotiateAllPeers]);

  // Helper: Create and configure RTCPeerConnection for a remote peer.
  // Only pre-allocate the 3 Unified Plan transceivers on the initiator side so
  // answering peers pair 1-to-1 with the offer without creating orphaned transceivers.
  const createPeerConnection = useCallback(
    (targetSocketId, isInitiator = false) => {
      if (peerConnectionsRef.current[targetSocketId]) {
        const existingPc = peerConnectionsRef.current[targetSocketId];
        if (existingPc.connectionState !== 'closed' && existingPc.connectionState !== 'failed') {
          return existingPc;
        }
        try {
          existingPc.close();
        } catch {}
        delete peerConnectionsRef.current[targetSocketId];
      }

      const pc = new RTCPeerConnection(ICE_SERVERS);
      peerConnectionsRef.current[targetSocketId] = pc;

      if (isInitiator) {
        // Pre-allocate audio (0), camera (1), and screen (2) transceivers in fixed order
        try {
          const stream = localStreamRef.current;
          pc.addTransceiver('audio', { direction: 'sendrecv', streams: [stream] });
          pc.addTransceiver('video', { direction: 'sendrecv', streams: [stream] });
          pc.addTransceiver('video', { direction: 'sendrecv' });
        } catch (err) {
          console.warn('[WebRTC] addTransceiver fallback:', err);
        }
      }

      // Attach current live audio, camera, and screen tracks immediately
      const audioTrack = localStreamRef.current?.getAudioTracks().find((t) => t.readyState === 'live');
      const cameraTrack = isVideoOnRef.current
        ? localStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live') || null
        : null;
      const screenTrack = isScreenSharingRef.current
        ? screenStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live') || null
        : null;

      const audioT = getAudioTransceiver(pc);
      const cameraT = getCameraTransceiver(pc);
      const screenT = getScreenTransceiver(pc);

      if (audioT && audioTrack) {
        audioT.sender.replaceTrack(audioTrack).catch(() => {});
      }
      if (cameraT && cameraTrack) {
        cameraT.sender.replaceTrack(cameraTrack).catch(() => {});
      }
      if (screenT && screenTrack) {
        screenT.sender.replaceTrack(screenTrack).catch(() => {});
      }

      // Handle local ICE candidates
      pc.onicecandidate = (event) => {
        if (event.candidate && socket) {
          socket.emit('webrtc:ice-candidate', {
            targetSocketId,
            candidate: event.candidate,
          });
        }
      };

      // Handle incoming remote media tracks (audio, camera video, screen share)
      pc.ontrack = (event) => {
        const track = event.track;
        const transceiver = event.transceiver;
        const screenT = getScreenTransceiver(pc);
        const videoTransceivers = getVideoTransceivers(pc);
        const remoteScreenMeta = remoteScreenMetaRef.current[targetSocketId];
        const eventStreamId = event.streams?.[0]?.id || null;

        const isScreen =
          track.kind === 'video' &&
          Boolean(
            (remoteScreenMeta?.mid && transceiver?.mid === String(remoteScreenMeta.mid)) ||
              (remoteScreenMeta?.trackId && track.id === remoteScreenMeta.trackId) ||
              (remoteScreenMeta?.streamId && eventStreamId === remoteScreenMeta.streamId) ||
              transceiver?.mid === '2' ||
              (screenT !== null && transceiver === screenT) ||
              videoTransceivers[1] === transceiver
          );

        if (track.kind === 'audio') {
          upsertRemoteTrack(setRemoteStreams, targetSocketId, track, 'audio', event.streams?.[0]);
        } else if (isScreen) {
          upsertRemoteTrack(setRemoteScreenStreams, targetSocketId, track, 'video', event.streams?.[0]);
        } else {
          upsertRemoteTrack(setRemoteStreams, targetSocketId, track, 'video', event.streams?.[0]);
        }

        const triggerStreamRefresh = () => {
          refreshRemoteStream(isScreen ? setRemoteScreenStreams : setRemoteStreams, targetSocketId);
          if (remoteScreenMetaRef.current[targetSocketId]?.isScreenSharing) {
            syncRemoteScreenFromReceivers(targetSocketId);
          }
        };

        track.onunmute = triggerStreamRefresh;
        track.onmute = triggerStreamRefresh;
        track.onended = triggerStreamRefresh;
      };

      // Drain any queued renegotiation as soon as signaling returns to stable
      pc.onsignalingstatechange = () => {
        if (
          pc.signalingState === 'stable' &&
          pendingNegotiationRef.current[targetSocketId] &&
          !makingOfferRef.current[targetSocketId]
        ) {
          pendingNegotiationRef.current[targetSocketId] = false;
          renegotiate(pc, targetSocketId);
        }
      };

      // Handle connection state changes
      pc.onconnectionstatechange = () => {
        if (
          pc.connectionState === 'disconnected' ||
          pc.connectionState === 'failed' ||
          pc.connectionState === 'closed'
        ) {
          const drop = (prev) => {
            if (!(targetSocketId in prev)) return prev;
            const next = { ...prev };
            delete next[targetSocketId];
            return next;
          };
          setRemoteStreams(drop);
          setRemoteScreenStreams(drop);
        }
      };

    return pc;
  },
  [socket, renegotiate, syncRemoteScreenFromReceivers]
);

  // 1. Initialize Local Media Stream (Microphone always; camera if isVideoOn is initially true)
  useEffect(() => {
    if (!isEnabled) return;
    let isMounted = true;
    const localStreamInstance = localStreamRef.current;

    const startLocalMedia = async () => {
      try {
        let audioStream = null;
        try {
          audioStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
        } catch (audioErr) {
          console.warn('[WebRTC] Microphone unavailable, starting empty stream:', audioErr);
        }

        if (!isMounted) {
          audioStream?.getTracks().forEach((t) => t.stop());
          return;
        }

        if (audioStream) {
          const audioTrack = audioStream.getAudioTracks()[0];
          if (audioTrack) {
            audioTrack.enabled = !isMutedRef.current;
            localStreamInstance.addTrack(audioTrack);
          }
        }

        // If video was initially requested, acquire camera video
        if (isVideoOnRef.current) {
          try {
            const videoStream = await navigator.mediaDevices.getUserMedia({
              video: VIDEO_CAPTURE_CONSTRAINTS,
            });
            if (isMounted) {
              const videoTrack = videoStream.getVideoTracks()[0];
              if (videoTrack) {
                localStreamInstance.addTrack(videoTrack);
              }
            } else {
              videoStream.getTracks().forEach((t) => t.stop());
            }
          } catch (vidErr) {
            console.warn('[WebRTC] Camera unavailable on startup:', vidErr);
          }
        }

        if (isMounted) {
          setLocalStream(new MediaStream(localStreamInstance.getTracks()));
          renegotiateAllPeersRef.current?.();
        }
      } catch (err) {
        console.error('[WebRTC] Failed to capture microphone or camera:', err);
      }
    };

    startLocalMedia();

    return () => {
      isMounted = false;
      const screenStreamInstance = screenStreamRef.current;
      if (localStreamInstance) {
        localStreamInstance.getTracks().forEach((t) => t.stop());
      }
      if (screenStreamInstance) {
        screenStreamInstance.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
      }
      Object.values(peerConnectionsRef.current).forEach((pc) => {
        try {
          pc.close();
        } catch (_e) {}
      });
      peerConnectionsRef.current = {};
      pendingCandidatesRef.current = {};
      makingOfferRef.current = {};
      pendingNegotiationRef.current = {};
    };
  }, [isEnabled]);

  // 2. Synchronize Mute (Audio Track) state
  useEffect(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !isMuted;
      });
    }
  }, [isMuted]);

  // 3. Synchronize Video (Camera Track) state with true hardware release & LED turn-off, and renegotiate
  const isTogglingVideoRef = useRef(false);
  useEffect(() => {
    const handleVideoSync = async () => {
      if (!localStreamRef.current || isTogglingVideoRef.current) return;
      isTogglingVideoRef.current = true;
      try {
        const stream = localStreamRef.current;
        const currentVideoTracks = stream.getVideoTracks();

        if (!isVideoOn) {
          // Camera turned OFF: Stop all video tracks so webcam hardware LED immediately turns OFF!
          if (currentVideoTracks.length > 0) {
            currentVideoTracks.forEach((t) => {
              t.stop();
              stream.removeTrack(t);
            });

            // Replace camera video sender with null and renegotiate across all peers
            for (const pc of Object.values(peerConnectionsRef.current)) {
              const cameraT = getCameraTransceiver(pc);
              if (cameraT?.sender) {
                await cameraT.sender.replaceTrack(null).catch(() => {});
              }
            }
            await renegotiateAllPeers();
            setLocalStream(new MediaStream(stream.getTracks()));
          }
        } else {
          // Camera turned ON: If no active live video track, acquire fresh camera hardware
          const activeTrack = currentVideoTracks.find((t) => t.readyState === 'live');
          if (!activeTrack) {
            try {
              const freshMedia = await navigator.mediaDevices.getUserMedia({
                video: VIDEO_CAPTURE_CONSTRAINTS,
              });
              const newVideoTrack = freshMedia.getVideoTracks()[0];
              if (newVideoTrack) {
                stream.addTrack(newVideoTrack);

                // Replace camera video sender with new camera track and renegotiate
                for (const pc of Object.values(peerConnectionsRef.current)) {
                  await attachTrackToTransceiver(getCameraTransceiver(pc), newVideoTrack, stream);
                }
                await renegotiateAllPeers();
                setLocalStream(new MediaStream(stream.getTracks()));
              }
            } catch (err) {
              console.warn('[WebRTC] Unable to re-acquire camera video track:', err);
            }
          }
        }
      } finally {
        isTogglingVideoRef.current = false;
      }
    };

    handleVideoSync();
  }, [isVideoOn, renegotiateAllPeers]);

  // 4. Deterministic peer connection reconciliation using RoomContext's authoritative peers list
  // Ensures connections are never missed even if webrtc:room-peers arrived before isEnabled turned true.
  useEffect(() => {
    if (!isEnabled || !socket?.id || !Array.isArray(peers)) return;

    peers.forEach((peer) => {
      const targetSocketId = peer?.socketId;
      if (!targetSocketId || targetSocketId === socket.id) return;
      if (peerConnectionsRef.current[targetSocketId]) return;

      if (socket.id > targetSocketId) {
        const pc = createPeerConnection(targetSocketId, true);
        renegotiate(pc, targetSocketId);
      }
    });
  }, [isEnabled, socket, peers, createPeerConnection, renegotiate]);

  // 5. WebRTC Signaling Listeners (attached as soon as socket exists so early offers are never missed)
  useEffect(() => {
    if (!socket) return;

    const flushPendingCandidates = async (pc, targetId) => {
      const queued = pendingCandidatesRef.current[targetId];
      if (!queued) return;
      for (const cand of queued) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(cand));
        } catch {
          // Ignore stale ICE candidates
        }
      }
      delete pendingCandidatesRef.current[targetId];
    };

    // Seed screen share metadata from incoming peers list
    const recordPeerScreenMeta = (peer) => {
      if (!peer?.socketId) return;
      if (peer.isScreenSharing) {
        remoteScreenMetaRef.current[peer.socketId] = {
          isScreenSharing: true,
          streamId: peer.screenStreamId || null,
          trackId: peer.screenTrackId || null,
          mid: peer.screenMid || '2',
        };
      }
    };

    // A. Incoming peers list (backup initiator path)
    const handleRoomPeers = async ({ peers: incomingPeers }) => {
      if (!incomingPeers || !Array.isArray(incomingPeers)) return;

      for (const peer of incomingPeers) {
        recordPeerScreenMeta(peer);
        const targetSocketId = peer.socketId;
        if (!targetSocketId || targetSocketId === socket.id) continue;
        if (peerConnectionsRef.current[targetSocketId]) {
          syncRemoteScreenFromReceivers(targetSocketId);
          continue;
        }

        if (!socket.id || socket.id > targetSocketId) {
          try {
            const pc = createPeerConnection(targetSocketId, true);
            await renegotiate(pc, targetSocketId);
          } catch (err) {
            console.warn('[WebRTC] Error initiating offer to peer:', targetSocketId, err);
          }
        }
      }
    };

    // B. Handle incoming Offer from a peer (answerer creates pc without duplicate transceivers)
    const handleOffer = async ({ callerSocketId, sdp, screenStreamId, screenTrackId, screenMid }) => {
      if (!callerSocketId || !sdp) return;

      if (screenStreamId || screenTrackId || screenMid) {
        remoteScreenMetaRef.current[callerSocketId] = {
          isScreenSharing: true,
          streamId: screenStreamId || null,
          trackId: screenTrackId || null,
          mid: screenMid || '2',
        };
      }

      try {
        const pc = createPeerConnection(callerSocketId, false);

        // Handle offer collision with Perfect Negotiation polite/impolite rollback
        const offerCollision =
          makingOfferRef.current[callerSocketId] || pc.signalingState !== 'stable';
        if (offerCollision) {
          const isPolite = Boolean(socket.id && callerSocketId && socket.id > callerSocketId);
          if (!isPolite) {
            return;
          }
          try {
            await pc.setLocalDescription({ type: 'rollback' });
            pendingNegotiationRef.current[callerSocketId] = true;
          } catch {}
        }

        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        await syncLocalTracksToPeer(pc);
        await flushPendingCandidates(pc, callerSocketId);

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

        socket.emit('webrtc:answer', {
          targetSocketId: callerSocketId,
          sdp: pc.localDescription || answer,
          ...getLocalScreenSignalMeta(),
        });

        syncRemoteScreenFromReceivers(callerSocketId);
      } catch (err) {
        console.warn('[WebRTC] Error answering offer from peer:', callerSocketId, err);
      }
    };

    // C. Handle incoming Answer from a peer
    const handleAnswer = async ({ responderSocketId, sdp, screenStreamId, screenTrackId, screenMid }) => {
      if (!responderSocketId || !sdp) return;

      if (screenStreamId || screenTrackId || screenMid) {
        remoteScreenMetaRef.current[responderSocketId] = {
          isScreenSharing: true,
          streamId: screenStreamId || null,
          trackId: screenTrackId || null,
          mid: screenMid || '2',
        };
      }

      try {
        const pc = peerConnectionsRef.current[responderSocketId];
        if (pc && pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(sdp));
          await flushPendingCandidates(pc, responderSocketId);
          syncRemoteScreenFromReceivers(responderSocketId);
        }
      } catch (err) {
        console.warn('[WebRTC] Error setting remote answer from peer:', responderSocketId, err);
      }
    };

    // C2. Keep remote screen stream synced immediately when peer announces start/stop
    const handleScreenShareStatus = ({ socketId, isScreenSharing: sharing, streamId, trackId, screenMid }) => {
      if (!socketId || socketId === socket.id) return;
      if (sharing) {
        remoteScreenMetaRef.current[socketId] = {
          isScreenSharing: true,
          streamId: streamId || null,
          trackId: trackId || null,
          mid: screenMid || '2',
        };
        syncRemoteScreenFromReceivers(socketId);
      } else {
        delete remoteScreenMetaRef.current[socketId];
        setRemoteScreenStreams((prev) => {
          if (!(socketId in prev)) return prev;
          const next = { ...prev };
          delete next[socketId];
          return next;
        });
      }
    };

    // D. Handle incoming ICE Candidate
    const handleIceCandidate = async ({ senderSocketId, candidate }) => {
      if (!senderSocketId || !candidate) return;

      try {
        const pc = peerConnectionsRef.current[senderSocketId];
        if (pc && pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } else {
          if (!pendingCandidatesRef.current[senderSocketId]) {
            pendingCandidatesRef.current[senderSocketId] = [];
          }
          pendingCandidatesRef.current[senderSocketId].push(candidate);
        }
      } catch (err) {
        console.warn('[WebRTC] Error adding ICE candidate from peer:', senderSocketId, err);
      }
    };

    // E. Handle peer joined (initiator with higher socket.id starts offer)
    const handlePeerJoined = ({ socketId }) => {
      if (!socketId || socketId === socket.id) return;
      if (!peerConnectionsRef.current[socketId] && socket.id && socket.id > socketId) {
        const pc = createPeerConnection(socketId, true);
        renegotiate(pc, socketId);
      }
    };

    // F. Handle peer disconnecting
    const handlePeerLeft = ({ socketId }) => {
      if (socketId === 'all') {
        Object.values(peerConnectionsRef.current).forEach((pc) => {
          try {
            pc.close();
          } catch {}
        });
        peerConnectionsRef.current = {};
        pendingCandidatesRef.current = {};
        makingOfferRef.current = {};
        pendingNegotiationRef.current = {};
        setRemoteStreams({});
        setRemoteScreenStreams({});
        return;
      }
      if (peerConnectionsRef.current[socketId]) {
        try {
          peerConnectionsRef.current[socketId].close();
        } catch {}
        delete peerConnectionsRef.current[socketId];
      }
      delete pendingCandidatesRef.current[socketId];
      delete makingOfferRef.current[socketId];
      delete pendingNegotiationRef.current[socketId];
      setRemoteStreams((prev) => {
        const next = { ...prev };
        delete next[socketId];
        return next;
      });
      setRemoteScreenStreams((prev) => {
        const next = { ...prev };
        delete next[socketId];
        return next;
      });
    };

    socket.on('webrtc:room-peers', handleRoomPeers);
    socket.on('room:knock-approved', handleRoomPeers);
    socket.on('webrtc:peer-joined', handlePeerJoined);
    socket.on('webrtc:offer', handleOffer);
    socket.on('webrtc:answer', handleAnswer);
    socket.on('webrtc:ice-candidate', handleIceCandidate);
    socket.on('webrtc:peer-left', handlePeerLeft);
    socket.on('media:screenshare-status-changed', handleScreenShareStatus);

    return () => {
      socket.off('webrtc:room-peers', handleRoomPeers);
      socket.off('room:knock-approved', handleRoomPeers);
      socket.off('webrtc:peer-joined', handlePeerJoined);
      socket.off('webrtc:offer', handleOffer);
      socket.off('webrtc:answer', handleAnswer);
      socket.off('webrtc:ice-candidate', handleIceCandidate);
      socket.off('webrtc:peer-left', handlePeerLeft);
      socket.off('media:screenshare-status-changed', handleScreenShareStatus);
    };
  }, [
    socket,
    createPeerConnection,
    syncLocalTracksToPeer,
    renegotiate,
    getLocalScreenSignalMeta,
    syncRemoteScreenFromReceivers,
  ]);

  // Stop screen sharing (completely separated from camera)
  const stopScreenShare = useCallback(async () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((track) => track.stop());
      screenStreamRef.current = null;
    }
    localScreenMidRef.current = null;
    isScreenSharingRef.current = false;
    setScreenStream(null);
    setIsScreenSharing(false);

    // Stop screen track on screen transceiver across all peers (camera track remains untouched)
    for (const [targetSocketId, pc] of Object.entries(peerConnectionsRef.current)) {
      const screenT = getScreenTransceiver(pc);
      if (screenT?.sender) {
        await screenT.sender.replaceTrack(null).catch((err) => {
          console.warn('[WebRTC] Error removing screen track:', targetSocketId, err);
        });
      }
    }
    await renegotiateAllPeers();

    if (socket && roomId) {
      socket.emit('media:toggle-screenshare', {
        roomId,
        isScreenSharing: false,
        streamId: null,
        trackId: null,
        screenMid: null,
      });
    }
  }, [socket, roomId, renegotiateAllPeers]);

  // Start screen sharing (Google Meet style display capture; does not require camera)
  const startScreenShare = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        alert('Screen sharing is not supported by your current browser.');
        return false;
      }

      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { cursor: 'always' },
        audio: false,
      });

      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) return false;

      if ('contentHint' in screenTrack) {
        screenTrack.contentHint = 'detail';
      }

      // Stop any previous screen stream cleanly before starting the new one
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
      }

      screenStreamRef.current = displayStream;
      isScreenSharingRef.current = true;
      setScreenStream(displayStream);
      setIsScreenSharing(true);

      // Attach screen track to screen transceiver across all active peer connections
      for (const pc of Object.values(peerConnectionsRef.current)) {
        let screenT = getScreenTransceiver(pc);
        if (!screenT && pc.addTransceiver) {
          try {
            screenT = pc.addTransceiver('video', { direction: 'sendrecv' });
          } catch {}
        }
        await attachTrackToTransceiver(screenT, screenTrack, displayStream);
        if (screenT?.mid) {
          localScreenMidRef.current = screenT.mid;
        }
      }

      const emitScreenStart = () => {
        if (socket && roomId) {
          socket.emit('media:toggle-screenshare', {
            roomId,
            isScreenSharing: true,
            streamId: displayStream.id,
            trackId: screenTrack.id,
            screenMid: localScreenMidRef.current || '2',
          });
        }
      };

      emitScreenStart();
      await renegotiateAllPeers();
      emitScreenStart();

      // Handle user clicking native browser "Stop sharing" floating bar
      screenTrack.onended = () => {
        stopScreenShare();
      };

      return true;
    } catch (err) {
      console.warn('[WebRTC] Screen sharing cancelled or failed:', err);
      return false;
    }
  }, [socket, roomId, stopScreenShare, renegotiateAllPeers]);

  const toggleScreenShare = useCallback(async () => {
    if (isScreenSharing) {
      stopScreenShare();
      return false;
    } else {
      return await startScreenShare();
    }
  }, [isScreenSharing, startScreenShare, stopScreenShare]);

  return {
    localStream,
    remoteStreams,
    remoteScreenStreams,
    isScreenSharing,
    screenStream,
    toggleScreenShare,
  };
}

export default useWebRtc;
