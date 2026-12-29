import Peer, { type DataConnection } from 'peerjs';
import type { ClientToHostMessage, ConnectionStatus, HostToClientMessage } from '../types';
import { formatHostPeerId, generateSessionKey, normalizeRoomCode } from '../utils/validation';

const RETRY_MS = 3000;
const MAX_RETRIES = 40; // unos dos minutos
const DIAL_TIMEOUT_MS = 12000;
const SESSION_KEY = 'ghostquiz_student_session_v2';

export interface SavedStudentSession {
  sessionKey: string;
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
    if (parsed.sessionKey && parsed.alias && parsed.roomCode) {
      return {
        sessionKey: String(parsed.sessionKey),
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
  private sessionKey = '';
  private alias = '';
  private color?: string;
  private avatarIndex = 0;
  private isReconnectFlow = false;
  private destroyed = false;
  private reconnectTimer: number | null = null;
  private dialTimer: number | null = null;
  private attempts = 0;
  private everOnline = false;

  constructor(callbacks: PeerClientCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(params: {
    roomCode: string;
    alias: string;
    sessionKey?: string;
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
    this.sessionKey = params.sessionKey || generateSessionKey();
    this.color = params.color;
    this.avatarIndex = typeof params.avatarIndex === 'number' ? params.avatarIndex : 0;
    this.isReconnectFlow = Boolean(params.isReconnect);
    this.attempts = 0;
    this.everOnline = false;

    saveStudentSession({
      sessionKey: this.sessionKey,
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
      if (this.conn?.open) return; // solo se había caído la señalización
      this.dialHost(peer);
    });

    peer.on('disconnected', () => {
      if (this.destroyed || this.peer !== peer) return;
      // Con el enlace directo abierto se puede seguir jugando sin señalización
      if (!this.conn?.open) {
        this.callbacks.onStatusChange('reconnecting', 'Se perdió la señalización. Reconectando...');
      }
      this.scheduleRetry();
    });

    peer.on('error', (err) => {
      if (this.destroyed || this.peer !== peer) return;
      const errType = (err as { type?: string }).type || '';
      if (errType === 'peer-unavailable') {
        this.retryOrFail(`No se encontró la sala "${this.roomCode}". Revisa el código o espera al profesor.`);
        return;
      }
      if (errType === 'network' || errType === 'server-error' || errType === 'socket-error') {
        if (!this.conn?.open) {
          this.callbacks.onStatusChange('reconnecting', 'Problemas de red con el servidor P2P.');
        }
        this.scheduleRetry();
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
    this.clearDialTimer();
    this.dialTimer = window.setTimeout(() => {
      if (this.destroyed || this.conn !== conn || conn.open) return;
      this.closeConnection();
      this.retryOrFail('No se pudo abrir el enlace directo con el profesor. Puede que esta red bloquee WebRTC.');
    }, DIAL_TIMEOUT_MS);

    conn.on('open', () => {
      if (this.destroyed || this.conn !== conn) return;
      this.clearDialTimer();
      this.attempts = 0;
      this.everOnline = true;
      this.callbacks.onStatusChange('online');
      this.send({
        type: this.isReconnectFlow ? 'reconnect' : 'join',
        sessionKey: this.sessionKey,
        alias: this.alias,
        color: this.color,
        avatarIndex: this.avatarIndex,
      });
      this.isReconnectFlow = true;
    });

    conn.on('data', (raw) => {
      if (this.destroyed) return;
      if (raw && typeof raw === 'object' && 'type' in raw) {
        this.callbacks.onMessage(raw as HostToClientMessage);
      }
    });

    const onLost = () => {
      if (this.destroyed || this.conn !== conn) return;
      this.closeConnection();
      this.retryOrFail('Se perdió el enlace con el profesor.');
    };
    conn.on('close', onLost);
    conn.on('error', onLost);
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
    this.attempts = 0;
    this.callbacks.onStatusChange('reconnecting', 'Reconectando con la sala...');
    this.closeConnection();
    this.retry();
  }

  public leaveAndClear(): void {
    clearStudentSession();
    this.send({ type: 'leave' });
    // Margen para que el aviso llegue al profesor antes de cerrar
    const { peer } = this;
    this.destroyed = true;
    this.peer = null;
    this.conn = null;
    this.clearReconnectTimer();
    this.clearDialTimer();
    window.setTimeout(() => peer?.destroy(), 500);
  }

  private retry(): void {
    this.clearReconnectTimer();
    if (this.destroyed) return;
    const peer = this.peer;
    if (!peer || peer.destroyed) {
      this.destroyPeerInstance();
      this.openPeerAndDial();
    } else if (peer.disconnected) {
      try {
        peer.reconnect(); // al abrirse, marca de nuevo si hace falta
      } catch {
        this.scheduleRetry();
      }
    } else if (peer.open && !this.conn?.open) {
      this.closeConnection();
      this.dialHost(peer);
    }
  }

  /** Quien ya estaba en la sala sigue intentándolo solo; en la primera entrada se avisa enseguida. */
  private retryOrFail(message: string): void {
    this.attempts += 1;
    const inRoom = this.everOnline || this.isReconnectFlow;
    if (inRoom && this.attempts <= (this.everOnline ? MAX_RETRIES : 5)) {
      this.callbacks.onStatusChange('reconnecting', message);
      this.scheduleRetry(this.attempts === 1 ? 500 : RETRY_MS);
      return;
    }
    this.callbacks.onStatusChange('error', message);
  }

  private scheduleRetry(delay = RETRY_MS): void {
    this.clearReconnectTimer();
    this.reconnectTimer = window.setTimeout(() => this.retry(), delay);
  }

  private clearDialTimer(): void {
    if (this.dialTimer !== null) {
      window.clearTimeout(this.dialTimer);
      this.dialTimer = null;
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private closeConnection(): void {
    this.clearDialTimer();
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
