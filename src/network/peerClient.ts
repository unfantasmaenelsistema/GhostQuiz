import Peer, { type DataConnection } from 'peerjs';
import type { ClientToHostMessage, ConnectionStatus, HostToClientMessage } from '../types';
import { formatHostPeerId, generatePlayerId, normalizeRoomCode } from '../utils/validation';

const SESSION_KEY = 'pistaquiz_student_session_v1';

export interface SavedStudentSession {
  playerId: string;
  alias: string;
  roomCode: string;
  color?: string;
  avatarIndex?: number;
}

export function loadStudentSession(): SavedStudentSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedStudentSession>;
    if (parsed.playerId && parsed.alias && parsed.roomCode) {
      return {
        playerId: String(parsed.playerId),
        alias: String(parsed.alias),
        roomCode: normalizeRoomCode(String(parsed.roomCode)),
        color: typeof parsed.color === 'string' ? parsed.color : undefined,
        avatarIndex: typeof parsed.avatarIndex === 'number' ? parsed.avatarIndex : undefined,
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function saveStudentSession(session: SavedStudentSession): void {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore storage errors
  }
}

export function clearStudentSession(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore storage errors
  }
}

export interface PeerClientCallbacks {
  onStatusChange: (status: ConnectionStatus, detail?: string) => void;
  onMessage: (msg: HostToClientMessage) => void;
}

export class QuizPeerClient {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private callbacks: PeerClientCallbacks;
  private roomCode = '';
  private playerId = '';
  private alias = '';
  private color?: string;
  private avatarIndex = 0;
  private isReconnectFlow = false;
  private destroyed = false;
  private reconnectTimer: number | null = null;

  constructor(callbacks: PeerClientCallbacks) {
    this.callbacks = callbacks;
  }

  public getPlayerId(): string {
    return this.playerId;
  }

  public connect(params: {
    roomCode: string;
    alias: string;
    playerId?: string;
    color?: string;
    avatarIndex?: number;
    isReconnect?: boolean;
  }): void {
    this.destroyed = false;
    this.clearReconnectTimer();
    this.closeConnection();
    this.destroyPeerInstance();

    this.roomCode = normalizeRoomCode(params.roomCode);
    this.alias = params.alias.trim();
    this.playerId = params.playerId || generatePlayerId();
    this.color = params.color;
    this.avatarIndex = typeof params.avatarIndex === 'number' ? params.avatarIndex : 0;
    this.isReconnectFlow = Boolean(params.isReconnect);

    saveStudentSession({
      playerId: this.playerId,
      alias: this.alias,
      roomCode: this.roomCode,
      color: this.color,
      avatarIndex: this.avatarIndex,
    });

    this.openPeerAndDial();
  }

  private openPeerAndDial(): void {
    if (this.destroyed) return;
    this.callbacks.onStatusChange(
      this.isReconnectFlow ? 'reconnecting' : 'connecting',
      'Conectando con la sala...'
    );

    const peer = new Peer({
      host: '0.peerjs.com',
      port: 443,
      secure: true,
      path: '/',
      debug: 0,
    });
    this.peer = peer;

    peer.on('open', () => {
      if (this.destroyed || this.peer !== peer) return;
      this.dialHost(peer);
    });

    peer.on('disconnected', () => {
      if (this.destroyed || this.peer !== peer) return;
      this.callbacks.onStatusChange('reconnecting', 'Se perdió la señalización. Reconectando...');
      this.schedulePeerReconnect();
    });

    peer.on('error', (err) => {
      if (this.destroyed || this.peer !== peer) return;
      const errType = (err as { type?: string }).type || '';
      if (errType === 'peer-unavailable') {
        this.callbacks.onStatusChange(
          'error',
          `No se encontró la sala "${this.roomCode}". Revisa el código o espera al profesor.`
        );
        return;
      }
      if (errType === 'network' || errType === 'server-error' || errType === 'socket-error') {
        this.callbacks.onStatusChange('reconnecting', 'Problemas de red con el servidor P2P.');
        this.schedulePeerReconnect();
        return;
      }
      this.callbacks.onStatusChange('error', err.message || 'No se pudo establecer conexión P2P.');
    });
  }

  private dialHost(peer: Peer): void {
    const hostPeerId = formatHostPeerId(this.roomCode);
    const conn = peer.connect(hostPeerId, {
      serialization: 'json',
      reliable: true,
    });
    this.conn = conn;

    conn.on('open', () => {
      if (this.destroyed || this.conn !== conn) return;
      this.callbacks.onStatusChange('online');
      const joinMsg: ClientToHostMessage = this.isReconnectFlow
        ? { type: 'reconnect', playerId: this.playerId, alias: this.alias, avatarIndex: this.avatarIndex }
        : {
            type: 'join',
            playerId: this.playerId,
            alias: this.alias,
            color: this.color,
            avatarIndex: this.avatarIndex,
          };
      this.send(joinMsg);
    });

    conn.on('data', (raw) => {
      if (this.destroyed) return;
      if (raw && typeof raw === 'object' && 'type' in raw) {
        this.callbacks.onMessage(raw as HostToClientMessage);
      }
    });

    conn.on('close', () => {
      if (this.destroyed || this.conn !== conn) return;
      this.callbacks.onStatusChange('reconnecting', 'Conexión cerrada con el profesor.');
    });

    conn.on('error', () => {
      if (this.destroyed || this.conn !== conn) return;
      this.callbacks.onStatusChange('error', 'Error en el enlace directo con la sala.');
    });
  }

  public send(msg: ClientToHostMessage): boolean {
    if (this.conn && this.conn.open) {
      try {
        this.conn.send(msg);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  public manualReconnect(): void {
    if (this.destroyed || !this.roomCode || !this.alias) return;
    this.isReconnectFlow = true;
    this.clearReconnectTimer();
    if (this.peer && !this.peer.destroyed) {
      if (this.peer.disconnected) {
        this.callbacks.onStatusChange('reconnecting', 'Reconectando señalización...');
        try {
          this.peer.reconnect();
          window.setTimeout(() => {
            if (!this.destroyed && this.peer && this.peer.open && (!this.conn || !this.conn.open)) {
              this.dialHost(this.peer);
            }
          }, 800);
          return;
        } catch {
          // fall through to reopen
        }
      } else if (this.peer.open) {
        this.closeConnection();
        this.dialHost(this.peer);
        return;
      }
    }
    this.openPeerAndDial();
  }

  public leaveAndClear(): void {
    if (this.playerId) {
      this.send({ type: 'leave', playerId: this.playerId });
    }
    clearStudentSession();
    this.destroy();
  }

  private schedulePeerReconnect(): void {
    this.clearReconnectTimer();
    this.reconnectTimer = window.setTimeout(() => {
      if (this.destroyed || !this.peer || this.peer.destroyed) return;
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

  private closeConnection(): void {
    if (this.conn) {
      try {
        this.conn.removeAllListeners();
        this.conn.close();
      } catch {
        // ignore
      }
      this.conn = null;
    }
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
    this.closeConnection();
    this.destroyPeerInstance();
  }
}
