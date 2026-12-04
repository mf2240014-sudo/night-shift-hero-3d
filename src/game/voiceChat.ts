import Peer, { type MediaConnection } from 'peerjs';
import type { NetPlayerInfo } from './multiplayerTypes';

export type VoiceStatus = 'off' | 'connecting' | 'ready' | 'error';

export interface VoiceChatCallbacks {
  onStatus: (status: VoiceStatus, errorMsg?: string) => void;
  onPeerReady: (peerId: string | null) => void;
  onLocalSpeaking: (speaking: boolean) => void;
  onRemoteSpeaking: (playerId: string, speaking: boolean) => void;
}

interface RemotePeerEntry {
  playerId: string;
  peerId: string;
  call: MediaConnection;
  audioEl: HTMLAudioElement;
  analyser?: AnalyserNode;
  source?: MediaStreamAudioSourceNode;
  speaking: boolean;
}

/**
 * PeerJS WebRTC peer-to-peer multiplayer voice chat manager.
 * - Captures microphone audio via navigator.mediaDevices.getUserMedia({ audio: true })
 * - Connects live audio calls to other teammates in the same room via PeerJS
 * - Runs lightweight AnalyserNode RMS voice-activity detection to drive glowing green speaking rings!
 */
export class MultiplayerVoiceChat {
  private callbacks: VoiceChatCallbacks;
  private peer: Peer | null = null;
  private localStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private localSource: MediaStreamAudioSourceNode | null = null;
  private micEnabled = false;
  private myPlayerId: string | null = null;
  private myPeerId: string | null = null;
  private localSpeaking = false;
  private remotes = new Map<string, RemotePeerEntry>(); // keyed by remote peerId
  private peerIdToPlayerId = new Map<string, string>();
  private vadTimer: number | null = null;
  private dataBuf = new Uint8Array(128);
  private destroyed = false;

  constructor(callbacks: VoiceChatCallbacks) {
    this.callbacks = callbacks;
  }

  public isMicEnabled(): boolean {
    return this.micEnabled;
  }

  private ensureAudioCtx(): AudioContext | null {
    if (!this.audioCtx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.audioCtx = new AC();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  private createSilentStream(): MediaStream {
    const ctx = this.ensureAudioCtx();
    if (ctx) {
      const dst = ctx.createMediaStreamDestination();
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      g.gain.value = 0;
      osc.connect(g);
      g.connect(dst);
      osc.start();
      return dst.stream;
    }
    return new MediaStream();
  }

  /** Enable or mute microphone; initializes PeerJS & getUserMedia on first enable */
  public async setMicEnabled(
    enabled: boolean,
    roomCode: string,
    myPlayerId: string,
    players: NetPlayerInfo[],
  ): Promise<boolean> {
    this.myPlayerId = myPlayerId;
    if (!enabled) {
      this.micEnabled = false;
      if (this.localStream) {
        this.localStream.getAudioTracks().forEach((t) => {
          t.enabled = false;
        });
      }
      if (this.localSpeaking) {
        this.localSpeaking = false;
        this.callbacks.onLocalSpeaking(false);
      }
      this.callbacks.onStatus(this.peer ? 'ready' : 'off');
      return false;
    }

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      this.callbacks.onStatus(
        'error',
        'এই ব্রাউজারে মাইক্রোফোন সাপোর্ট নেই (HTTPS প্রয়োজন)।',
      );
      return false;
    }

    this.callbacks.onStatus('connecting');
    try {
      if (!this.localStream) {
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
        this.attachLocalVad(this.localStream);
      } else {
        this.localStream.getAudioTracks().forEach((t) => {
          t.enabled = true;
        });
      }
      this.micEnabled = true;
      this.ensurePeer(roomCode, myPlayerId);
      this.syncRoomPeers(players, myPlayerId);
      this.startVadLoop();
      this.callbacks.onStatus('ready');
      return true;
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      const msg =
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? 'মাইক্রোফোন অনুমতি দেওয়া হয়নি। ব্রাউজার সেটিংস থেকে অনুমতি দিন।'
          : 'মাইক্রোফোন চালু করা যায়নি। হেডসেট/মাইক চেক করুন।';
      this.micEnabled = false;
      this.callbacks.onStatus('error', msg);
      return false;
    }
  }

  private attachLocalVad(stream: MediaStream): void {
    const ctx = this.ensureAudioCtx();
    if (!ctx) return;
    try {
      this.localSource?.disconnect();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.45;
      src.connect(analyser);
      this.localSource = src;
      this.localAnalyser = analyser;
    } catch {
      // Non-fatal if browser blocks analyser
    }
  }

  private ensurePeer(roomCode: string, myPlayerId: string): void {
    if (this.peer && !this.peer.destroyed) return;
    const shortId = myPlayerId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10);
    const nonce = Math.random().toString(36).slice(2, 6);
    const id = `mbz_${roomCode}_${shortId}_${nonce}`;

    const peer = new Peer(id, {
      debug: 0,
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
        ],
      },
    });
    this.peer = peer;

    peer.on('open', (assignedId) => {
      if (this.destroyed) return;
      this.myPeerId = assignedId;
      this.callbacks.onPeerReady(assignedId);
      this.callbacks.onStatus('ready');
    });

    peer.on('call', (incoming) => {
      if (this.destroyed) {
        incoming.close();
        return;
      }
      const answerStream = this.localStream ?? this.createSilentStream();
      incoming.answer(answerStream);
      const remotePlayerId = this.peerIdToPlayerId.get(incoming.peer) ?? incoming.peer;
      this.bindMediaCall(incoming, remotePlayerId);
    });

    peer.on('error', () => {
      if (this.destroyed) return;
      // Keep local mic indicator responsive even if cloud PeerServer is transiently unavailable
      if (this.micEnabled) {
        this.callbacks.onStatus('ready');
      }
    });
  }

  /** Connect to newly joined teammates who have published their PeerJS IDs */
  public syncRoomPeers(players: NetPlayerInfo[], myPlayerId: string): void {
    this.myPlayerId = myPlayerId;
    const activePeerIds = new Set<string>();

    for (const p of players) {
      if (p.peerId) {
        this.peerIdToPlayerId.set(p.peerId, p.id);
        activePeerIds.add(p.peerId);
      }
    }

    // Close calls for disconnected players
    for (const [remotePeerId, entry] of this.remotes.entries()) {
      if (!activePeerIds.has(remotePeerId)) {
        this.cleanupRemote(remotePeerId, entry);
      }
    }

    if (!this.peer || !this.myPeerId || this.peer.destroyed || !this.peer.open) {
      return;
    }

    const outgoingStream = this.localStream ?? this.createSilentStream();
    for (const p of players) {
      if (p.id === myPlayerId || !p.peerId) continue;
      if (this.remotes.has(p.peerId)) continue;
      // Deterministic lexicographical tie-breaker so only one side dials the call
      if (this.myPeerId < p.peerId) {
        try {
          const call = this.peer.call(p.peerId, outgoingStream);
          if (call) this.bindMediaCall(call, p.id);
        } catch {
          // ignore transient dial errors
        }
      }
    }
  }

  private bindMediaCall(call: MediaConnection, playerId: string): void {
    const remotePeerId = call.peer;
    const existing = this.remotes.get(remotePeerId);
    if (existing) this.cleanupRemote(remotePeerId, existing);

    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.setAttribute('playsinline', 'true');

    const entry: RemotePeerEntry = {
      playerId,
      peerId: remotePeerId,
      call,
      audioEl,
      speaking: false,
    };
    this.remotes.set(remotePeerId, entry);

    call.on('stream', (remoteStream) => {
      audioEl.srcObject = remoteStream;
      audioEl.play().catch(() => {});
      const ctx = this.ensureAudioCtx();
      if (ctx) {
        try {
          const src = ctx.createMediaStreamSource(remoteStream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.45;
          src.connect(analyser);
          entry.source = src;
          entry.analyser = analyser;
          this.startVadLoop();
        } catch {
          // ignore
        }
      }
    });

    call.on('close', () => {
      this.cleanupRemote(remotePeerId, entry);
    });
    call.on('error', () => {
      this.cleanupRemote(remotePeerId, entry);
    });
  }

  private cleanupRemote(remotePeerId: string, entry: RemotePeerEntry): void {
    try {
      entry.source?.disconnect();
    } catch {
      // ignore
    }
    try {
      entry.audioEl.pause();
      entry.audioEl.srcObject = null;
    } catch {
      // ignore
    }
    try {
      entry.call.close();
    } catch {
      // ignore
    }
    if (entry.speaking) {
      entry.speaking = false;
      this.callbacks.onRemoteSpeaking(entry.playerId, false);
    }
    this.remotes.delete(remotePeerId);
  }

  private measureLevel(analyser: AnalyserNode): number {
    analyser.getByteTimeDomainData(this.dataBuf);
    let sum = 0;
    for (let i = 0; i < this.dataBuf.length; i++) {
      const v = (this.dataBuf[i] - 128) / 128;
      sum += v * v;
    }
    return Math.sqrt(sum / this.dataBuf.length);
  }

  private startVadLoop(): void {
    if (this.vadTimer !== null) return;
    this.vadTimer = window.setInterval(() => {
      if (this.destroyed) return;
      if (this.localAnalyser && this.micEnabled) {
        const rms = this.measureLevel(this.localAnalyser);
        const nowSpeaking = rms > 0.032;
        if (nowSpeaking !== this.localSpeaking) {
          this.localSpeaking = nowSpeaking;
          this.callbacks.onLocalSpeaking(nowSpeaking);
        }
      } else if (this.localSpeaking) {
        this.localSpeaking = false;
        this.callbacks.onLocalSpeaking(false);
      }

      for (const entry of this.remotes.values()) {
        if (!entry.analyser) continue;
        const pid = this.peerIdToPlayerId.get(entry.peerId) ?? entry.playerId;
        const nowSpeaking = this.measureLevel(entry.analyser) > 0.028;
        if (nowSpeaking !== entry.speaking) {
          entry.speaking = nowSpeaking;
          this.callbacks.onRemoteSpeaking(pid, nowSpeaking);
        }
      }
    }, 110);
  }

  public disconnect(): void {
    this.micEnabled = false;
    if (this.localSpeaking) {
      this.localSpeaking = false;
      this.callbacks.onLocalSpeaking(false);
    }
    if (this.vadTimer !== null) {
      window.clearInterval(this.vadTimer);
      this.vadTimer = null;
    }
    for (const [key, entry] of this.remotes.entries()) {
      this.cleanupRemote(key, entry);
    }
    this.remotes.clear();
    this.peerIdToPlayerId.clear();

    if (this.localSource) {
      try {
        this.localSource.disconnect();
      } catch {
        // ignore
      }
      this.localSource = null;
      this.localAnalyser = null;
    }
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    if (this.myPeerId) {
      this.myPeerId = null;
      this.callbacks.onPeerReady(null);
    }
    this.callbacks.onStatus('off');
  }

  public dispose(): void {
    this.destroyed = true;
    this.disconnect();
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}
