import Peer, { type DataConnection } from 'peerjs';
import type { ClientToHostMessage, ConnectionStatus, HostToClientMessage } from '../types';
import { formatHostPeerId, generateRoomCode } from '../utils/validation';
import { parseClientMessage } from './protocol';

export interface PeerHostCallbacks {
  onStatusChange: (status: ConnectionStatus, detail?: string) => void;
  onRoomCodeChange: (code: string) => void;
  onMessage: (peerId: string, msg: ClientToHostMessage) => void;
  onConnectionClosed: (peerId: string) => void;
}

const MAX_ID_RETRIES = 6;

export class QuizPeerHost {
  private peer: Peer | null = null;
  private connections = new Map<string, DataConnection>();
  private roomCode: string;
  private callbacks: PeerHostCallbacks;
  private retries = 0;
  private codeWasOpen = false; // el código ya se ha mostrado como válido: no se cambia solo
  private destroyed = false;
  private reconnectTimer: number | null = null;

  constructor(initialCode: string, callbacks: PeerHostCallbacks) {
    this.roomCode = initialCode;
    this.callbacks = callbacks;
  }

  public getRoomCode(): string {
    return this.roomCode;
  }

  public start(): void {
    this.destroyed = false;
    this.retries = 0;
    this.createPeer(this.roomCode);
  }

  public changeRoomCode(newCode?: string): void {
    this.clearReconnectTimer();
    this.closeAllConnections();
    this.destroyPeerInstance();
    this.codeWasOpen = false;
    this.roomCode = newCode || generateRoomCode(6);
    this.retries = 0;
    this.callbacks.onRoomCodeChange(this.roomCode);
    this.createPeer(this.roomCode);
  }

  private createPeer(code: string): void {
    if (this.destroyed) return;
    this.destroyPeerInstance();
    this.callbacks.onStatusChange('connecting', 'Abriendo canal de sala...');

    const peerId = formatHostPeerId(code);
    const peer = new Peer(peerId, {
      host: '0.peerjs.com',
      port: 443,
      secure: true,
      path: '/',
      debug: 0,
    });
    this.peer = peer;

    peer.on('open', () => {
      if (this.destroyed || this.peer !== peer) return;
      this.retries = 0;
      this.codeWasOpen = true;
      this.callbacks.onRoomCodeChange(this.roomCode);
      this.callbacks.onStatusChange('online');
    });

    peer.on('connection', (conn) => {
      if (this.destroyed) {
        conn.close();
        return;
      }
      this.attachConnection(conn);
    });

    peer.on('disconnected', () => {
      if (this.destroyed || this.peer !== peer) return;
      this.callbacks.onStatusChange('reconnecting', 'Reconectando señalización...');
      this.scheduleReconnect();
    });

    peer.on('error', (err) => {
      if (this.destroyed || this.peer !== peer) return;
      const errType = (err as { type?: string }).type || '';
      if (errType === 'unavailable-id' && this.codeWasOpen) {
        // El servidor aún recuerda nuestra conexión anterior: se insiste con el mismo código
        this.callbacks.onStatusChange('reconnecting', 'Recuperando el código de la sala...');
        this.scheduleReconnect();
        return;
      }
      if (errType === 'unavailable-id' && this.retries < MAX_ID_RETRIES) {
        this.retries += 1;
        const fresh = generateRoomCode(6);
        this.roomCode = fresh;
        this.callbacks.onRoomCodeChange(fresh);
        this.callbacks.onStatusChange('connecting', 'Código ocupado, generando otro...');
        setTimeout(() => {
          if (!this.destroyed) this.createPeer(fresh);
        }, 250);
        return;
      }

      if (errType === 'network' || errType === 'server-error' || errType === 'socket-error') {
        this.callbacks.onStatusChange('reconnecting', 'Sin respuesta del servidor de señalización.');
        this.scheduleReconnect();
        return;
      }

      this.callbacks.onStatusChange('error', this.formatErrorMessage(errType, err.message));
    });
  }

  private formatErrorMessage(errType: string, fallback: string): string {
    if (errType === 'unavailable-id') return 'No se pudo reservar un código único. Pulsa "Cambiar código".';
    if (errType === 'browser-incompatible') return 'Tu navegador no soporta WebRTC.';
    if (errType === 'ssl-unavailable') return 'Se requiere HTTPS para conectar PeerJS.';
    if (errType === 'server-error' || errType === 'network') return 'Error de red con el servidor P2P público.';
    return fallback || 'Error al abrir la sala P2P.';
  }

  private attachConnection(conn: DataConnection): void {
    const remotePeerId = conn.peer;
    const prev = this.connections.get(remotePeerId);
    if (prev && prev !== conn) {
      try {
        prev.close();
      } catch {
        // ignore
      }
    }
    this.connections.set(remotePeerId, conn);

    conn.on('data', (raw) => {
      if (this.destroyed) return;
      const msg = parseClientMessage(raw);
      if (msg && this.connections.get(remotePeerId) === conn) this.callbacks.onMessage(remotePeerId, msg);
    });

    conn.on('close', () => {
      if (this.connections.get(remotePeerId) === conn) {
        this.connections.delete(remotePeerId);
        this.callbacks.onConnectionClosed(remotePeerId);
      }
    });

    conn.on('error', () => {
      if (this.connections.get(remotePeerId) === conn) {
        this.connections.delete(remotePeerId);
        this.callbacks.onConnectionClosed(remotePeerId);
      }
    });
  }

  public sendTo(peerId: string, msg: HostToClientMessage): void {
    const conn = this.connections.get(peerId);
    if (conn && conn.open) {
      try {
        conn.send(msg);
      } catch {
        // ignore transient send error
      }
    }
  }

  /** Solo a quienes ya han entrado en la sala, no a cualquiera que abra una conexión. */
  public broadcast(msg: HostToClientMessage, joinedPeers: { has(peerId: string): boolean }): void {
    this.connections.forEach((conn, peerId) => {
      if (conn.open && joinedPeers.has(peerId)) {
        try {
          conn.send(msg);
        } catch {
          // ignore transient send error
        }
      }
    });
  }

  public closePeerConnection(peerId: string): void {
    const conn = this.connections.get(peerId);
    if (conn) {
      this.connections.delete(peerId);
      // Margen para que salga el último mensaje (p. ej. el aviso de expulsión)
      window.setTimeout(() => {
        try {
          conn.close();
        } catch {
          // ignore
        }
      }, 500);
    }
  }

  public manualReconnect(): void {
    if (this.destroyed) return;
    this.clearReconnectTimer();
    if (this.peer && !this.peer.destroyed) {
      if (this.peer.disconnected) {
        this.callbacks.onStatusChange('reconnecting', 'Reconectando con PeerJS...');
        try {
          this.peer.reconnect();
          return;
        } catch {
          // fall through to recreate
        }
      } else if (this.peer.open) {
        this.callbacks.onStatusChange('online');
        return;
      }
    }
    this.createPeer(this.roomCode);
  }

  private scheduleReconnect(): void {
    this.clearReconnectTimer();
    this.reconnectTimer = window.setTimeout(() => {
      if (this.destroyed) return;
      if (!this.peer || this.peer.destroyed) {
        this.createPeer(this.roomCode);
        return;
      }
      if (this.peer.disconnected) {
        try {
          this.peer.reconnect();
        } catch {
          this.callbacks.onStatusChange('error', 'No se pudo reconectar automáticamente.');
        }
      }
    }, 2500);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private closeAllConnections(): void {
    this.connections.forEach((conn) => {
      try {
        conn.close();
      } catch {
        // ignore
      }
    });
    this.connections.clear();
  }

  private destroyPeerInstance(): void {
    if (this.peer) {
      try {
        this.peer.removeAllListeners();
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
  }

  public destroy(): void {
    this.destroyed = true;
    this.clearReconnectTimer();
    this.closeAllConnections();
    this.destroyPeerInstance();
  }
}
