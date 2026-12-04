import type {
  ClientMessage,
  NetFxEvent,
  NetRoomSnapshot,
  ServerMessage,
} from './multiplayerTypes';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export interface MultiplayerHandlers {
  onStatus: (status: ConnectionStatus) => void;
  onJoined: (playerId: string, snapshot: NetRoomSnapshot) => void;
  onState: (snapshot: NetRoomSnapshot) => void;
  onFx: (fx: NetFxEvent) => void;
  onError: (message: string) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private handlers: MultiplayerHandlers;
  private pendingQueue: ClientMessage[] = [];
  private seenFxIds = new Set<number>();
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private intentionallyClosed = false;
  private lastJoinAttempt: { code: string; name: string; preferredCoworkerId?: number } | null = null;

  constructor(handlers: MultiplayerHandlers) {
    this.handlers = handlers;
  }

  private getWsUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  private ensureSocket(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.intentionallyClosed = false;
    this.handlers.onStatus(this.lastJoinAttempt ? 'reconnecting' : 'connecting');

    const socket = new WebSocket(this.getWsUrl());
    this.ws = socket;

    socket.onopen = () => {
      this.handlers.onStatus('connected');
      // If reconnecting to an existing room, re-join cleanly
      if (this.lastJoinAttempt && this.pendingQueue.length === 0) {
        socket.send(
          JSON.stringify({
            type: 'room:join',
            code: this.lastJoinAttempt.code,
            name: this.lastJoinAttempt.name,
            preferredCoworkerId: this.lastJoinAttempt.preferredCoworkerId,
          } satisfies ClientMessage),
        );
      }
      while (this.pendingQueue.length > 0 && socket.readyState === WebSocket.OPEN) {
        const msg = this.pendingQueue.shift()!;
        socket.send(JSON.stringify(msg));
      }
      this.clearPing();
      this.pingTimer = window.setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: 'ping' }));
        }
      }, 20000);
    };

    socket.onmessage = (ev) => {
      let data: ServerMessage;
      try {
        data = JSON.parse(String(ev.data)) as ServerMessage;
      } catch {
        return;
      }
      if (data.type === 'room:joined') {
        this.seenFxIds.clear();
        const me = data.snapshot.players.find((p) => p.id === data.playerId);
        this.lastJoinAttempt = {
          code: data.snapshot.code,
          name: me?.name ?? 'ঢাকা হিরো',
          preferredCoworkerId: me?.coworkerId,
        };
        this.handlers.onJoined(data.playerId, data.snapshot);
      } else if (data.type === 'room:state') {
        this.handlers.onState(data.snapshot);
      } else if (data.type === 'room:fx') {
        // Idempotent FX deduplication guard
        if (this.seenFxIds.has(data.fx.eventId)) return;
        this.seenFxIds.add(data.fx.eventId);
        if (this.seenFxIds.size > 200) {
          const oldest = this.seenFxIds.values().next().value;
          if (typeof oldest === 'number') this.seenFxIds.delete(oldest);
        }
        this.handlers.onFx(data.fx);
      } else if (data.type === 'room:error') {
        this.handlers.onError(data.message);
      }
    };

    socket.onclose = () => {
      this.clearPing();
      this.ws = null;
      if (this.intentionallyClosed) {
        this.handlers.onStatus('disconnected');
        return;
      }
      if (this.lastJoinAttempt) {
        this.handlers.onStatus('reconnecting');
        this.reconnectTimer = window.setTimeout(() => {
          this.ensureSocket();
        }, 1800);
      } else {
        this.handlers.onStatus('disconnected');
        this.handlers.onError('মাল্টিপ্লেয়ার সার্ভারে সংযোগ করা যায়নি। আবার চেষ্টা করুন।');
      }
    };

    socket.onerror = () => {
      // onclose handles retry / error notification cleanly
    };
  }

  private clearPing(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  public send(msg: ClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    } else if (msg.type !== 'action:move') {
      this.pendingQueue.push(msg);
      this.ensureSocket();
    }
  }

  public createRoom(name: string, preferredCoworkerId?: number): void {
    this.lastJoinAttempt = null;
    this.pendingQueue = [{ type: 'room:create', name, preferredCoworkerId }];
    this.ensureSocket();
  }

  public joinRoom(code: string, name: string, preferredCoworkerId?: number): void {
    this.lastJoinAttempt = { code, name, preferredCoworkerId };
    this.pendingQueue = [{ type: 'room:join', code, name, preferredCoworkerId }];
    this.ensureSocket();
  }

  public leaveRoom(): void {
    this.intentionallyClosed = true;
    this.lastJoinAttempt = null;
    this.pendingQueue = [];
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.clearPing();
    if (this.ws) {
      if (this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'room:leave' } satisfies ClientMessage));
      }
      this.ws.close();
      this.ws = null;
    }
    this.handlers.onStatus('disconnected');
  }
}
