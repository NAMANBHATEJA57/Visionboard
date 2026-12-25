import type { WsClientMessage, WsServerMessage } from '@shared/types';

export type WsConnectionState = 'connecting' | 'open' | 'closed' | 'revoked';

export class BoardWsClient {
  private ws: WebSocket | null = null;
  private closedManually = false;
  private revoked = false;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private attempt = 0;
  private lastCursorSent = 0;
  private lastEphemeralSent = 0;

  constructor(
    private readonly boardId: string,
    private readonly onMessage: (msg: WsServerMessage) => void,
    private readonly onStateChange: (state: WsConnectionState) => void,
  ) {}

  public connect(): void {
    this.closedManually = false;
    this.revoked = false;
    this.openSocket();
  }

  private openSocket(): void {
    if (this.closedManually || this.revoked) return;
    this.onStateChange('connecting');

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws?boardId=${encodeURIComponent(this.boardId)}`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.attempt = 0;
      this.onStateChange('open');
      this.startPing();
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as WsServerMessage;
        if (msg.type === 'revoked') {
          this.revoked = true;
          this.stopTimers();
          this.onStateChange('revoked');
        }
        this.onMessage(msg);
      } catch {
        // ignore malformed frames
      }
    };

    ws.onclose = (event) => {
      this.stopPing();
      if (event.code === 4003 || event.code === 4004) {
        this.revoked = true;
        this.onStateChange('revoked');
        return;
      }
      if (this.closedManually || this.revoked) {
        this.onStateChange('closed');
        return;
      }
      this.onStateChange('closed');
      this.scheduleReconnect();
    };

    ws.onerror = () => {
      // onclose handles reconnect
    };
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
    const delay = Math.min(8000, 600 * 1.8 ** this.attempt);
    this.attempt++;
    this.reconnectTimer = window.setTimeout(() => this.openSocket(), delay);
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = window.setInterval(() => {
      this.send({ type: 'ping' });
    }, 25000);
  }

  private stopPing(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private stopTimers(): void {
    this.stopPing();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  public send(msg: WsClientMessage): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(msg));
    return true;
  }

  public sendCursor(x: number | null, y: number | null): void {
    const now = performance.now();
    if (x !== null && now - this.lastCursorSent < 36) return;
    this.lastCursorSent = now;
    this.send({ type: 'cursor', x, y });
  }

  public sendEphemeralTransform(payload: {
    itemId: string;
    x: number;
    y: number;
    width: number;
    height: number;
    rotation: number;
  }): void {
    const now = performance.now();
    if (now - this.lastEphemeralSent < 32) return;
    this.lastEphemeralSent = now;
    this.send({ type: 'ephemeral_transform', ...payload });
  }

  public close(): void {
    this.closedManually = true;
    this.stopTimers();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}
