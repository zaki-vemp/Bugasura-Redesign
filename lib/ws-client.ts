'use client';

import {
  buildChannelKey,
  buildWsUrl,
  getReconnectDelayMs,
  parseWsServerMessage,
  type WsActionName,
  type WsChannel,
} from './ws-protocol';

export type WsConnectionState = 'closed' | 'connecting' | 'open';

type PendingRpc = {
  resolve: (value: unknown) => void;
  reject: (err: Error & { status?: number; wsFallback?: boolean }) => void;
  timer: number;
};

type SyncListener = (channel: WsChannel, data: unknown) => void;
type StatusListener = (state: WsConnectionState) => void;

class BugasuraWsClient {
  private socket: WebSocket | null = null;
  private status: WsConnectionState = 'closed';
  private shouldConnect = false;
  private reconnectAttempt = 0;
  private reconnectTimer: number | null = null;
  private rpcSeq = 0;
  private pending = new Map<string, PendingRpc>();
  private subscriptions = new Map<string, { channel: WsChannel; count: number }>();
  private syncListeners = new Set<SyncListener>();
  private statusListeners = new Set<StatusListener>();

  getStatus(): WsConnectionState {
    return this.status;
  }

  isOpen(): boolean {
    return this.socket !== null && this.socket.readyState === WebSocket.OPEN;
  }

  private setStatus(next: WsConnectionState) {
    if (this.status === next) return;
    this.status = next;
    for (const listener of this.statusListeners) {
      listener(next);
    }
  }

  onStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this.status);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  onSync(listener: SyncListener): () => void {
    this.syncListeners.add(listener);
    return () => {
      this.syncListeners.delete(listener);
    };
  }

  connect(): void {
    if (typeof window === 'undefined') return;
    this.shouldConnect = true;
    if (
      this.socket &&
      (this.socket.readyState === WebSocket.OPEN ||
        this.socket.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    this.clearReconnectTimer();
    this.setStatus('connecting');

    let ws: WebSocket;
    try {
      ws = new WebSocket(buildWsUrl(window.location));
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.socket = ws;

    ws.onopen = () => {
      if (this.socket !== ws) return;
      this.reconnectAttempt = 0;
      this.setStatus('open');
      // Re-subscribe all active rooms immediately after connect/reconnect
      for (const entry of this.subscriptions.values()) {
        ws.send(JSON.stringify({ type: 'subscribe', channel: entry.channel }));
      }
    };

    ws.onmessage = (event) => {
      if (typeof event.data !== 'string') return;
      const msg = parseWsServerMessage(event.data);
      if (!msg) return;

      if (msg.type === 'rpc_result') {
        const entry = this.pending.get(msg.id);
        if (!entry) return;
        this.pending.delete(msg.id);
        window.clearTimeout(entry.timer);
        if (msg.ok) {
          entry.resolve(msg.data);
        } else {
          const err = new Error(msg.error || 'WebSocket request failed.') as Error & {
            status?: number;
          };
          err.status = msg.status;
          entry.reject(err);
        }
        return;
      }

      if (msg.type === 'sync') {
        for (const listener of this.syncListeners) {
          listener(msg.channel, msg.data);
        }
      }
    };

    ws.onclose = () => {
      if (this.socket !== ws) return;
      this.socket = null;
      this.rejectAllPending('WebSocket connection closed.');
      this.setStatus('closed');
      if (this.shouldConnect) {
        this.scheduleReconnect();
      }
    };

    ws.onerror = () => {
      // onclose handles cleanup and reconnect
    };
  }

  disconnect(): void {
    this.shouldConnect = false;
    this.clearReconnectTimer();
    this.subscriptions.clear();
    this.rejectAllPending('Disconnected.');
    if (this.socket) {
      const ws = this.socket;
      this.socket = null;
      ws.close();
    }
    this.setStatus('closed');
  }

  subscribe(channel: WsChannel): () => void {
    const key = buildChannelKey(channel);
    const existing = this.subscriptions.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      this.subscriptions.set(key, { channel, count: 1 });
      if (this.isOpen()) {
        this.socket!.send(JSON.stringify({ type: 'subscribe', channel }));
      }
    }

    return () => {
      const entry = this.subscriptions.get(key);
      if (!entry) return;
      entry.count -= 1;
      if (entry.count <= 0) {
        this.subscriptions.delete(key);
        if (this.isOpen()) {
          this.socket!.send(JSON.stringify({ type: 'unsubscribe', channel }));
        }
      }
    };
  }

  request<T>(action: WsActionName, params?: Record<string, unknown>, timeoutMs = 20_000): Promise<T> {
    if (!this.isOpen()) {
      const err = new Error('WebSocket unavailable.') as Error & { wsFallback?: boolean };
      err.wsFallback = true;
      return Promise.reject(err);
    }

    const id = `rpc-${++this.rpcSeq}-${Date.now()}`;
    return new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        const err = new Error('WebSocket request timed out.') as Error & { wsFallback?: boolean };
        err.wsFallback = true;
        reject(err);
      }, timeoutMs);

      this.pending.set(id, {
        resolve: (value) => resolve(value as T),
        reject,
        timer,
      });

      try {
        this.socket!.send(JSON.stringify({ type: 'rpc', id, action, params }));
      } catch {
        this.pending.delete(id);
        window.clearTimeout(timer);
        const err = new Error('Failed to send WebSocket message.') as Error & {
          wsFallback?: boolean;
        };
        err.wsFallback = true;
        reject(err);
      }
    });
  }

  private rejectAllPending(reason: string) {
    for (const [id, entry] of this.pending.entries()) {
      window.clearTimeout(entry.timer);
      const err = new Error(reason) as Error & { wsFallback?: boolean };
      err.wsFallback = true;
      entry.reject(err);
      this.pending.delete(id);
    }
  }

  private clearReconnectTimer() {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private scheduleReconnect() {
    if (!this.shouldConnect || this.reconnectTimer !== null) return;
    const delay = getReconnectDelayMs(this.reconnectAttempt++);
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.shouldConnect) {
        this.connect();
      }
    }, delay);
  }
}

export const wsClient = new BugasuraWsClient();
