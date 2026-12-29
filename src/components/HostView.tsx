import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Clock,
  Copy,
  Download,
  Flag,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  QrCode,
  RefreshCw,
  RotateCcw,
  Shield,
  Shuffle,
  Square,
  Trophy,
  UserMinus,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  ClientToHostMessage,
  ConnectionStatus,
  CooldownSeconds,
  ManagedBank,
  QuestionTimeLimitSeconds,
  RaceState,
  RoomConfig,
  StreakShieldThreshold,
  TeamCount,
  TrackType,
  WinnerMode,
} from '../types';
import { buildDemoManagedBanks } from '../data/demoBanks';
import {
  createInitialRaceState,
  disconnectPlayer,
  leavePlayer,
  finishRace,
  getPublicRaceSnapshot,
  reassignPlayerTeam,
  registerOrReconnectPlayer,
  removePlayer,
  requestHint,
  resetRaceKeepPlayers,
  resumeRace,
  pauseRace,
  serveQuestionForPlayer,
  shuffleTeams,
  startRace,
  startReviewRace,
  submitAnswer,
  toSanitizedQuestion,
  updateRaceBanks,
  updateRaceConfig,
} from '../game/engine';
import { DEFAULT_ROOM_CONFIG, TRACK_META } from '../game/tracks';
import { QuizPeerHost } from '../network/peerHost';
import {
  buildResultsCsv,
  buildShareUrl,
  countBankDifficulties,
  generateRoomCode,
  generateSessionKey,
  triggerFileDownload,
} from '../utils/validation';
import { PlayerAvatarBadge } from '../utils/avatars';
import { type AppTheme } from '../utils/theme';
import { isSoundEnabled, playFinishSound, playStartSound, setSoundEnabled } from '../utils/sound';
import { ConnectionIndicator } from './ConnectionIndicator';
import { BankManager } from './BankManager';
import { BrandLogo } from './Brand';
import { LiveTrackMap, TrackThumbnail } from './TrackMaps';
import { QrCodeModal, QrThumbnail } from './QrCodeModal';
import { ThemeSwitcher } from './ThemeSwitcher';
import { ConfettiBurst } from './ConfettiBurst';
import { QuestionCodeBlock, QuestionImage } from './QuestionMedia';

const BANKS_STORAGE_KEY = 'ghostquiz_teacher_banks_v1';
const MAX_PLAYERS = 60;
const COOLDOWN_OPTIONS: CooldownSeconds[] = [0, 3, 5, 8, 12];
const TIMER_OPTIONS: QuestionTimeLimitSeconds[] = [0, 15, 20, 30, 45, 60];
const TEAM_COUNT_OPTIONS: TeamCount[] = [2, 3, 4, 5, 6];
const SHIELD_THRESHOLD_OPTIONS: StreakShieldThreshold[] = [3, 4, 5];

function loadSavedBanks(): ManagedBank[] {
  try {
    const raw = localStorage.getItem(BANKS_STORAGE_KEY);
    if (!raw) return buildDemoManagedBanks();
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (b): b is ManagedBank => Boolean(b) && typeof b.id === 'string' && typeof b.titulo === 'string' && Array.isArray(b.preguntas)
      );
    }
  } catch {
    // ignore storage errors
  }
  return buildDemoManagedBanks();
}

interface HostViewProps {
  onBackHome: () => void;
  theme: AppTheme;
  onThemeChange: (theme: AppTheme) => void;
}

export function HostView({ onBackHome, theme, onThemeChange }: HostViewProps) {
  const [banks, setBanks] = useState<ManagedBank[]>(() => loadSavedBanks());
  const [config, setConfig] = useState<RoomConfig>(DEFAULT_ROOM_CONFIG);
  const [roomCode, setRoomCode] = useState<string>(() => generateRoomCode(6));
  const [raceState, setRaceState] = useState<RaceState>(() =>
    createInitialRaceState(roomCode, DEFAULT_ROOM_CONFIG, loadSavedBanks())
  );
  const [connStatus, setConnStatus] = useState<ConnectionStatus>('connecting');
  const [connDetail, setConnDetail] = useState<string | undefined>();
  const [showBankManager, setShowBankManager] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const [tickNow, setTickNow] = useState(() => Date.now());

  const hostRef = useRef<QuizPeerHost | null>(null);
  const stateRef = useRef<RaceState>(raceState);
  const peerToPlayerRef = useRef<Map<string, string>>(new Map());
  // Clave secreta de cada alumno -> playerId público
  const sessionToPlayerRef = useRef<Map<string, string>>(new Map());
  const preReviewConfigRef = useRef<RoomConfig | null>(null);

  stateRef.current = raceState;

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Persist banks to teacher's localStorage
  useEffect(() => {
    try {
      localStorage.setItem(BANKS_STORAGE_KEY, JSON.stringify(banks));
    } catch {
      // ignore quota error
    }
  }, [banks]);

  // Update countdown labels every second during active race
  useEffect(() => {
    if (raceState.phase !== 'running') return;
    const id = window.setInterval(() => setTickNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [raceState.phase]);

  const broadcastState = (next: RaceState) => {
    const snapshot = getPublicRaceSnapshot(next);
    hostRef.current?.broadcast({ type: 'state', snapshot }, peerToPlayerRef.current);
  };

  const commitState = (next: RaceState, shouldBroadcast = true) => {
    stateRef.current = next;
    setRaceState(next);
    if (shouldBroadcast) broadcastState(next);
  };

  const dropPeer = (peerId: string, message: string) => {
    peerToPlayerRef.current.delete(peerId);
    hostRef.current?.sendTo(peerId, { type: 'kicked', message });
    hostRef.current?.closePeerConnection(peerId);
  };

  const sendCurrentQuestion = (playerId: string) => {
    const player = stateRef.current.players[playerId];
    if (player?.peerId && player.pendingQuestion) {
      hostRef.current?.sendTo(player.peerId, {
        type: 'question',
        question: toSanitizedQuestion(player.pendingQuestion),
      });
    }
  };

  const handleClientMessage = (peerId: string, msg: ClientToHostMessage) => {
    const current = stateRef.current;

    if (msg.type === 'join' || msg.type === 'reconnect') {
      const known = sessionToPlayerRef.current.get(msg.sessionKey);
      const existing = known ? current.players[known] : undefined;
      const already = peerToPlayerRef.current.get(peerId);
      // Una conexión es un solo alumno
      if (already && current.players[already] && already !== existing?.playerId) return;
      if (!existing && Object.keys(current.players).length >= MAX_PLAYERS) {
        hostRef.current?.sendTo(peerId, { type: 'kicked', message: `La sala está completa (${MAX_PLAYERS} alumnos).` });
        hostRef.current?.closePeerConnection(peerId);
        return;
      }
      // Misma sesión abierta en otra pestaña: manda la última
      if (existing?.peerId && existing.peerId !== peerId && peerToPlayerRef.current.has(existing.peerId)) {
        dropPeer(existing.peerId, 'Has abierto la sala en otra pestaña.');
      }
      const playerId = existing?.playerId ?? generateSessionKey();
      sessionToPlayerRef.current.set(msg.sessionKey, playerId);

      const result = registerOrReconnectPlayer(current, {
        playerId,
        alias: msg.alias,
        peerId,
        color: msg.color,
        avatarIndex: msg.avatarIndex,
      });
      peerToPlayerRef.current.set(peerId, result.player.playerId);

      let nextState = result.state;
      let questionPayload = result.player.pendingQuestion
        ? toSanitizedQuestion(result.player.pendingQuestion)
        : null;

      // If joining mid-race and not choosing / not locked / no pending question, serve immediately
      if (
        nextState.phase === 'running' &&
        !questionPayload &&
        result.player.status !== 'finished' &&
        result.player.lockedUntil <= Date.now() &&
        nextState.config.track.type !== 'fork' &&
        nextState.config.track.type !== 'sectors'
      ) {
        const served = serveQuestionForPlayer(nextState, result.player.playerId);
        nextState = served.state;
        questionPayload = served.question;
      }

      commitState(nextState, false);
      const snapshot = getPublicRaceSnapshot(nextState);
      hostRef.current?.sendTo(peerId, {
        type: 'welcome',
        playerId: result.player.playerId,
        assignedAlias: result.player.alias,
        snapshot,
        question: questionPayload,
        message: result.isReconnect ? 'Sesión recuperada correctamente.' : undefined,
      });
      hostRef.current?.broadcast({ type: 'state', snapshot }, peerToPlayerRef.current);
      return;
    }

    // El autor es siempre el dueño de la conexión, nunca lo que diga el mensaje
    const playerId = peerToPlayerRef.current.get(peerId);
    if (!playerId || !current.players[playerId]) return;

    if (msg.type === 'leave') {
      peerToPlayerRef.current.delete(peerId);
      const next = leavePlayer(current, playerId);
      commitState(next, true);
      return;
    }

    if (msg.type === 'choose') {
      if (current.phase !== 'running') return;
      const served = serveQuestionForPlayer(current, playerId, {
        route: msg.route,
        nodeId: msg.nodeId,
      });
      commitState(served.state, true);
      hostRef.current?.sendTo(peerId, {
        type: 'question',
        question: served.question,
        requiresChoice: served.requiresChoice,
      });
      return;
    }

    if (msg.type === 'request_question') {
      if (current.phase !== 'running') return;
      const served = serveQuestionForPlayer(current, playerId);
      commitState(served.state, true);
      hostRef.current?.sendTo(peerId, {
        type: 'question',
        question: served.question,
        requiresChoice: served.requiresChoice,
      });
      return;
    }

    if (msg.type === 'request_hint') {
      const hintRes = requestHint(current, playerId, msg.questionId);
      if (hintRes.error || !hintRes.hintText || !hintRes.hintUnlockAt) {
        hostRef.current?.sendTo(peerId, {
          type: 'error',
          code: 'hint_unavailable',
          message: hintRes.error || 'No se pudo obtener la pista.',
        });
        return;
      }
      commitState(hintRes.state, false);
      hostRef.current?.sendTo(peerId, {
        type: 'hint_result',
        questionId: msg.questionId,
        hintText: hintRes.hintText,
        hintUnlockAt: hintRes.hintUnlockAt,
      });
      return;
    }

    if (msg.type === 'answer' || msg.type === 'timeout') {
      const wasRunning = current.phase === 'running';
      const ans = submitAnswer(current, {
        playerId: playerId,
        questionId: msg.questionId,
        selectedOptionId: msg.type === 'answer' ? msg.selectedOptionId : '__timeout__',
        forceTimeout: msg.type === 'timeout',
      });
      if (ans.error || !ans.feedback) {
        if (msg.type === 'answer') {
          hostRef.current?.sendTo(peerId, {
            type: 'error',
            code: 'answer_rejected',
            message: ans.error || 'Respuesta no válida.',
          });
        } else if (current.phase === 'running') {
          // Su reloj se adelantó: se le vuelve a sincronizar
          hostRef.current?.sendTo(peerId, { type: 'state', snapshot: getPublicRaceSnapshot(current) });
          sendCurrentQuestion(playerId);
        }
        return;
      }

      commitState(ans.state, true);
      hostRef.current?.sendTo(peerId, { type: 'answer_result', result: ans.feedback });

      if (wasRunning && ans.state.phase === 'finished') {
        playFinishSound();
      }

      // Auto-serve next question immediately when player isn't on cooldown and mode doesn't require choice
      if (
        ans.state.phase === 'running' &&
        !ans.feedback.finished &&
        ans.feedback.lockedUntil <= Date.now() &&
        ans.state.config.track.type !== 'fork' &&
        ans.state.config.track.type !== 'sectors'
      ) {
        const served = serveQuestionForPlayer(ans.state, playerId);
        commitState(served.state, true);
        hostRef.current?.sendTo(peerId, {
          type: 'question',
          question: served.question,
          requiresChoice: served.requiresChoice,
        });
      }
    }
  };

  // Keep latest message handler in ref to avoid re-creating PeerHost
  const handlerRef = useRef(handleClientMessage);
  handlerRef.current = handleClientMessage;

  useEffect(() => {
    const host = new QuizPeerHost(roomCode, {
      onStatusChange: (status, detail) => {
        setConnStatus(status);
        setConnDetail(detail);
      },
      onRoomCodeChange: (newCode) => {
        setRoomCode(newCode);
        setRaceState((prev) => {
          const next = { ...prev, roomCode: newCode };
          stateRef.current = next;
          return next;
        });
      },
      onMessage: (peerId, msg) => handlerRef.current(peerId, msg),
      onConnectionClosed: (peerId) => {
        const pid = peerToPlayerRef.current.get(peerId);
        if (pid) {
          peerToPlayerRef.current.delete(peerId);
          // Si ya ha vuelto por otra conexión, el cierre de la vieja no cuenta
          if (stateRef.current.players[pid]?.peerId === peerId) {
            commitState(disconnectPlayer(stateRef.current, pid), true);
          }
        }
      },
    });
    hostRef.current = host;
    host.start();

    // La partida vive en esta pestaña: avisar antes de cerrarla o recargarla por error
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (Object.keys(stateRef.current.players).length > 0) e.preventDefault();
    };
    const onPageHide = () => host.destroy();
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('pagehide', onPageHide);
      host.destroy();
      hostRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleBanksChange = (nextBanks: ManagedBank[]) => {
    setBanks(nextBanks);
    const updated = updateRaceBanks(stateRef.current, nextBanks);
    commitState(updated, true);
  };

  const handleConfigChange = (nextConfig: RoomConfig) => {
    setConfig(nextConfig);
    const updated = updateRaceConfig(stateRef.current, nextConfig);
    commitState(updated, true);
  };

  const handleChangeRoomCode = () => {
    const fresh = generateRoomCode(6);
    [...peerToPlayerRef.current.keys()].forEach((peerId) =>
      dropPeer(peerId, 'El profesor ha cambiado el código de la sala. Pídele el nuevo.')
    );
    sessionToPlayerRef.current.clear();
    preReviewConfigRef.current = null;
    setRoomCode(fresh);
    const reset = createInitialRaceState(fresh, config, banks);
    commitState(reset, false);
    hostRef.current?.changeRoomCode(fresh);
  };

  const handleKickPlayer = (playerId: string) => {
    const player = stateRef.current.players[playerId];
    if (player?.peerId) dropPeer(player.peerId, 'El profesor te retiró de la sala.');
    const next = removePlayer(stateRef.current, playerId);
    commitState(next, true);
  };

  const handleCyclePlayerTeam = (playerId: string) => {
    const next = reassignPlayerTeam(stateRef.current, playerId);
    commitState(next, true);
  };

  const handleShuffleTeams = () => {
    const next = shuffleTeams(stateRef.current);
    commitState(next, true);
  };

  const handleStartRace = () => {
    const activeCount = banks.filter((b) => b.active && b.preguntas.length > 0).length;
    if (activeCount === 0) {
      setShowBankManager(true);
      return;
    }
    playStartSound();
    const next = startRace(stateRef.current);
    commitState(next, true);
    // Push initial question to each connected player if sprint or tower
    if (next.config.track.type === 'sprint' || next.config.track.type === 'tower') {
      Object.values(next.players).forEach((p) => {
        if (p.peerId && p.pendingQuestion) {
          hostRef.current?.sendTo(p.peerId, {
            type: 'question',
            question: toSanitizedQuestion(p.pendingQuestion),
          });
        }
      });
    } else {
      Object.values(next.players).forEach((p) => {
        if (p.peerId) {
          hostRef.current?.sendTo(p.peerId, {
            type: 'question',
            question: null,
            requiresChoice: true,
          });
        }
      });
    }
  };

  const handlePauseToggle = () => {
    const current = stateRef.current;
    if (current.phase !== 'paused') {
      commitState(pauseRace(current), true);
      return;
    }
    let next = resumeRace(current);
    const { type } = next.config.track;
    if (type === 'sprint' || type === 'tower') {
      // Quien entró durante la pausa todavía no tiene pregunta
      Object.values(next.players).forEach((p) => {
        if (!p.pendingQuestion) next = serveQuestionForPlayer(next, p.playerId).state;
      });
    }
    commitState(next, true);
    // Reenviar la pregunta con el límite de tiempo ya desplazado
    Object.keys(next.players).forEach(sendCurrentQuestion);
  };

  const handleFinishNow = () => {
    playFinishSound();
    commitState(finishRace(stateRef.current), true);
  };

  const handleResetSamePlayers = () => {
    const restoreConfig = preReviewConfigRef.current;
    preReviewConfigRef.current = null;
    let next = resetRaceKeepPlayers(stateRef.current);
    if (restoreConfig) {
      setConfig(restoreConfig);
      next = updateRaceConfig(next, restoreConfig);
    }
    commitState(next, true);
  };

  const handleStartReviewRound = () => {
    if (!preReviewConfigRef.current) {
      preReviewConfigRef.current = config;
    }
    const { state: next, questionCount } = startReviewRace(stateRef.current);
    if (questionCount === 0) return;
    playStartSound();
    commitState(next, true);
    Object.values(next.players).forEach((p) => {
      if (p.peerId && p.pendingQuestion) {
        hostRef.current?.sendTo(p.peerId, {
          type: 'question',
          question: toSanitizedQuestion(p.pendingQuestion),
        });
      }
    });
  };

  const handleBackHome = () => {
    const count = Object.keys(stateRef.current.players).length;
    if (count > 0 && !window.confirm('Si vuelves al inicio se cierra la sala y se pierde la partida. ¿Salir?')) return;
    [...peerToPlayerRef.current.keys()].forEach((peerId) => dropPeer(peerId, 'El profesor ha cerrado la sala.'));
    // Margen para que el aviso salga antes de cerrar la conexión
    window.setTimeout(onBackHome, count > 0 ? 300 : 0);
  };

  const handleToggleFullscreen = () => {
    const next = !isFullscreen;
    setIsFullscreen(next);
    if (next) {
      document.documentElement.requestFullscreen?.().catch(() => {
        // graceful CSS fullscreen fallback stays active
      });
    } else if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const snapshot = useMemo(() => getPublicRaceSnapshot(raceState, tickNow), [raceState, tickNow]);
  const shareUrl = useMemo(() => buildShareUrl(roomCode), [roomCode]);
  const activeBanks = useMemo(() => banks.filter((b) => b.active && b.preguntas.length > 0), [banks]);
  const totalActiveQuestions = useMemo(
    () => activeBanks.reduce((sum, b) => sum + b.preguntas.length, 0),
    [activeBanks]
  );

  const copyText = (text: string, which: 'code' | 'url') => {
    navigator.clipboard?.writeText(text).catch(() => {});
    if (which === 'code') {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } else {
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    }
  };

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
  };

  const handleExportCsv = () => {
    const csv = buildResultsCsv(snapshot.players, snapshot.topicStats, snapshot.teams);
    // El BOM hace que Excel lea bien las tildes
    triggerFileDownload(`resultados-${roomCode}.csv`, `\ufeff${csv}`, 'text/csv;charset=utf-8');
  };

  const elapsedSeconds = useMemo(() => {
    if (!raceState.startedAt) return 0;
    const end = raceState.finishedAt ?? raceState.pausedAt ?? tickNow;
    return Math.max(0, Math.floor((end - raceState.startedAt) / 1000));
  }, [raceState.startedAt, raceState.finishedAt, raceState.pausedAt, tickNow]);

  const formattedElapsed = `${String(Math.floor(elapsedSeconds / 60)).padStart(2, '0')}:${String(
    elapsedSeconds % 60
  ).padStart(2, '0')}`;

  const handleExportJson = () => {
    triggerFileDownload(
      `resultados-${roomCode}.json`,
      JSON.stringify(
        {
          sala: roomCode,
          recorrido: config.track.type,
          modoEquipos: config.teamMode,
          limiteSegundosPorPregunta: config.questionTimeLimitSeconds,
          duracionSegundos: elapsedSeconds,
          fecha: new Date().toISOString(),
          rankingEquipos: snapshot.teams,
          clasificacion: snapshot.players,
          estadisticasPorTema: snapshot.topicStats,
          preguntasMasFalladas: (snapshot.questionStats ?? []).filter((q) => q.wrong > 0),
        },
        null,
        2
      ),
      'application/json'
    );
  };

  const updateTrack = (patch: Partial<RoomConfig['track']>) => {
    handleConfigChange({
      ...config,
      track: { ...config.track, ...patch },
    });
  };

  const missedQuestionCount = useMemo(
    () => (snapshot.questionStats ?? []).filter((q) => q.wrong > 0).length,
    [snapshot.questionStats]
  );

  return (
    <div
      className={`gq-page min-h-screen flex flex-col transition-colors ${
        isFullscreen ? 'fixed inset-0 z-40 overflow-y-auto' : ''
      }`}
    >
      <ConfettiBurst active={raceState.phase === 'finished'} />

      {/* Top Bar */}
      <header className="gq-header px-4 sm:px-6 py-3 border-b flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={handleBackHome}
            aria-label="Volver al inicio"
            className="inline-flex items-center gap-1.5 text-sm gq-muted hover:opacity-80 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Inicio</span>
          </button>
          <span className="gq-subtle" aria-hidden="true">|</span>
          <span className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight gq-text whitespace-nowrap shrink-0">
            <BrandLogo className="h-6" />
            GhostQuiz
          </span>
          <span className="hidden md:inline text-xs font-mono gq-muted whitespace-nowrap shrink-0">
            Sala <strong className="gq-accent-text">{roomCode}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <ConnectionIndicator
            status={connStatus}
            detail={connDetail}
            onReconnect={() => hostRef.current?.manualReconnect()}
          />
          <ThemeSwitcher theme={theme} onChange={onThemeChange} compact />
          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Modo pizarra a pantalla completa'}
            title={isFullscreen ? 'Salir de pantalla completa' : 'Modo pizarra a pantalla completa'}
            className="gq-btn-secondary p-2 border rounded-lg transition-colors cursor-pointer shrink-0"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={handleToggleSound}
            aria-label={soundOn ? 'Silenciar sonidos' : 'Activar sonidos'}
            className="gq-btn-secondary p-2 border rounded-lg transition-colors cursor-pointer shrink-0"
          >
            {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main
        className={`flex-1 w-full mx-auto px-4 sm:px-6 py-5 ${
          isFullscreen ? 'max-w-none' : 'max-w-[1440px]'
        }`}
      >
        {/* QR PROJECTABLE MODAL */}
        {showQrModal && (
          <QrCodeModal
            roomCode={roomCode}
            shareUrl={shareUrl}
            onClose={() => setShowQrModal(false)}
          />
        )}

        {/* BANK MANAGER MODAL */}
        {showBankManager && (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-6">
            <div className="w-full max-w-6xl">
              <BankManager
                banks={banks}
                track={config.track}
                onChange={handleBanksChange}
                onClose={() => setShowBankManager(false)}
              />
            </div>
          </div>
        )}

        {/* PHASE: LOBBY */}
        {raceState.phase === 'lobby' && (
          <div className="space-y-6">
            {/* Hero Room Code Banner */}
            <section className="gq-card border gq-divider rounded-2xl p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                <QrThumbnail shareUrl={shareUrl} onClick={() => setShowQrModal(true)} />
                <div className="space-y-2">
                  <p className="text-xs font-mono gq-muted tracking-wide">
                    CÓDIGO DE SALA PARA PROYECTAR
                  </p>
                  <div className="flex flex-wrap items-center gap-4">
                    <span
                      className="font-mono text-5xl sm:text-6xl font-bold tracking-[0.14em] gq-accent-text tabular-nums select-all"
                      data-testid="room-code-display"
                    >
                      {roomCode}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setShowQrModal(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#090d16] bg-cyan-400 hover:bg-cyan-300 rounded-lg cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        Código QR
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText(roomCode, 'code')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold gq-text gq-btn-secondary border rounded-lg cursor-pointer"
                      >
                        {copiedCode ? <Check className="w-3.5 h-3.5 gq-emerald-text" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedCode ? 'Copiado' : 'Copiar código'}
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText(shareUrl, 'url')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold gq-text gq-btn-secondary border rounded-lg cursor-pointer"
                      >
                        {copiedUrl ? <Check className="w-3.5 h-3.5 gq-emerald-text" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedUrl ? 'Enlace copiado' : 'Copiar enlace'}
                      </button>
                      <button
                        type="button"
                        onClick={handleChangeRoomCode}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium gq-muted hover:opacity-80 gq-card-subtle hover:opacity-85 border gq-divider rounded-lg cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Cambiar código
                      </button>
                    </div>
                  </div>
                  <p className="text-xs font-mono gq-subtle break-all">{shareUrl}</p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-3 shrink-0">
                <button
                  type="button"
                  onClick={handleStartRace}
                  disabled={activeBanks.length === 0}
                  className="inline-flex items-center justify-center gap-2.5 px-8 py-4 text-base font-display font-bold text-[#090d16] bg-emerald-400 hover:bg-emerald-300 disabled:bg-slate-700 disabled:text-slate-400 rounded-xl transition-colors cursor-pointer"
                >
                  <Flag className="w-5 h-5" />
                  Iniciar carrera
                </button>
                <button
                  type="button"
                  onClick={() => setShowBankManager(true)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold gq-accent-text gq-accent-soft hover:opacity-90 border rounded-lg transition-colors cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                  Bancos de preguntas ({activeBanks.length} temas · {totalActiveQuestions} preg.)
                </button>
              </div>
            </section>

            {/* Grid: Track Mode & Rules | Connected Players */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              {/* Left: Track Mode Selector + Modifiers */}
              <div className="xl:col-span-8 space-y-6">
                <section className="gq-card border gq-divider rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-bold gq-text">Tipo de recorrido</h2>
                    <span className="text-xs gq-muted font-mono">{TRACK_META[config.track.type].subtitulo}</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {(['sprint', 'fork', 'sectors', 'tower'] as TrackType[]).map((type) => {
                      const meta = TRACK_META[type];
                      const active = config.track.type === type;
                      return (
                        <button
                          key={type}
                          type="button"
                          onClick={() => updateTrack({ type })}
                          className={`text-left p-3 rounded-xl border transition-colors cursor-pointer flex flex-col gap-2 ${
                            active
                              ? 'gq-accent-soft border-2'
                              : 'gq-card-subtle gq-divider hover:border-cyan-400/60'
                          }`}
                        >
                          <TrackThumbnail type={type} active={active} />
                          <div>
                            <div className="text-sm font-semibold gq-text">{meta.titulo}</div>
                            <p className="text-[11px] gq-muted leading-snug mt-0.5">{meta.descripcion}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Mode-specific options */}
                  <div className="pt-4 border-t gq-divider grid grid-cols-1 md:grid-cols-2 gap-4">
                    {config.track.type === 'sprint' && (
                      <div>
                        <label className="flex items-center justify-between text-xs gq-muted mb-2">
                          <span>Número de casillas</span>
                          <span className="font-mono gq-accent-text font-semibold tabular-nums">
                            {config.track.sprintLength}
                          </span>
                        </label>
                        <input
                          type="range"
                          min={6}
                          max={25}
                          value={config.track.sprintLength}
                          onChange={(e) => updateTrack({ sprintLength: Number(e.target.value) })}
                          className="w-full accent-cyan-400"
                        />
                      </div>
                    )}

                    {config.track.type === 'fork' && (
                      <>
                        <div>
                          <label className="flex items-center justify-between text-xs gq-muted mb-2">
                            <span>Longitud en tramos</span>
                            <span className="font-mono gq-accent-text font-semibold tabular-nums">
                              {config.track.forkLength}
                            </span>
                          </label>
                          <input
                            type="range"
                            min={6}
                            max={16}
                            value={config.track.forkLength}
                            onChange={(e) => updateTrack({ forkLength: Number(e.target.value) })}
                            className="w-full accent-cyan-400"
                          />
                        </div>
                        <label className="flex items-center justify-between gap-3 p-3 rounded-lg gq-card-subtle border gq-divider cursor-pointer">
                          <span className="text-xs gq-text">Retroceder -1 al fallar en Atajo de Riesgo</span>
                          <input
                            type="checkbox"
                            checked={config.track.forkRiskPenaltyBack}
                            onChange={(e) => updateTrack({ forkRiskPenaltyBack: e.target.checked })}
                            className="w-4 h-4 accent-amber-400"
                          />
                        </label>
                      </>
                    )}

                    {config.track.type === 'sectors' && (
                      <>
                        <div>
                          <label className="block text-xs gq-muted mb-2">Aciertos para conquistar cada sector</label>
                          <div className="flex gap-2">
                            {([1, 2, 3] as const).map((k) => (
                              <button
                                key={k}
                                type="button"
                                onClick={() => updateTrack({ sectorHitsRequired: k })}
                                className={`flex-1 py-2 rounded-lg text-xs font-mono font-semibold border cursor-pointer ${
                                  config.track.sectorHitsRequired === k
                                    ? 'gq-accent-soft border-2 font-bold'
                                    : 'gq-card-subtle gq-divider gq-muted hover:opacity-80'
                                }`}
                              >
                                {k} acierto{k === 1 ? '' : 's'}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="flex items-center text-xs gq-muted p-3 rounded-lg gq-card-subtle border gq-divider">
                          {activeBanks.length === 1
                            ? 'Solo hay 1 tema activo: se dividirá automáticamente en sub-sectores por dificultad.'
                            : `Se crearán ${activeBanks.length} sectores (uno por tema activo) más el Nodo Final.`}
                        </div>
                      </>
                    )}

                    {config.track.type === 'tower' && (
                      <>
                        <div>
                          <label className="block text-xs gq-muted mb-2">Altura de la torre</label>
                          <div className="flex gap-2">
                            {([9, 12, 15] as const).map((lvl) => (
                              <button
                                key={lvl}
                                type="button"
                                onClick={() => updateTrack({ towerLevels: lvl })}
                                className={`flex-1 py-2 rounded-lg text-xs font-mono font-semibold border cursor-pointer ${
                                  config.track.towerLevels === lvl
                                    ? 'gq-accent-soft border-2 font-bold'
                                    : 'gq-card-subtle gq-divider gq-muted hover:opacity-80'
                                }`}
                              >
                                {lvl} peldaños
                              </button>
                            ))}
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs gq-muted mb-2">Checkpoint asegurado cada</label>
                          <div className="flex gap-2">
                            {([3, 4] as const).map((step) => (
                              <button
                                key={step}
                                type="button"
                                onClick={() => updateTrack({ towerCheckpointStep: step })}
                                className={`flex-1 py-2 rounded-lg text-xs font-mono font-semibold border cursor-pointer ${
                                  config.track.towerCheckpointStep === step
                                    ? 'bg-amber-100 dark:bg-amber-950/60 border-amber-600 dark:border-amber-400 text-amber-950 dark:text-amber-300'
                                    : 'gq-card-subtle gq-divider gq-muted hover:opacity-80'
                                }`}
                              >
                                {step} peldaños
                              </button>
                            ))}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </section>

                {/* General Modifiers */}
                <section className="gq-card border gq-divider rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div>
                    <label className="block text-xs gq-muted mb-2">Bloqueo (cooldown) por fallo</label>
                    <div className="flex flex-wrap gap-2">
                      {COOLDOWN_OPTIONS.map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => handleConfigChange({ ...config, cooldownSeconds: sec })}
                          className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border cursor-pointer ${
                            config.cooldownSeconds === sec
                              ? 'gq-accent-soft border-2 font-bold'
                              : 'gq-card-subtle gq-divider gq-muted hover:opacity-80'
                          }`}
                        >
                          {sec}s
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs gq-muted mb-2">Finalización de la carrera</label>
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          { id: 'first', label: 'Al llegar 1º' },
                          { id: 'top3', label: 'Podio (Top 3)' },
                          { id: 'all', label: 'Todos terminan' },
                        ] as Array<{ id: WinnerMode; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleConfigChange({ ...config, winnerMode: opt.id })}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                            config.winnerMode === opt.id
                              ? 'gq-accent-soft border-2 font-bold'
                              : 'gq-card-subtle gq-divider gq-muted hover:opacity-80'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex items-center justify-between gap-3 p-3 rounded-lg gq-card-subtle border gq-divider cursor-pointer">
                    <span className="text-xs gq-text">Mostrar explicación breve tras acertar</span>
                    <input
                      type="checkbox"
                      checked={config.showExplanation}
                      onChange={(e) => handleConfigChange({ ...config, showExplanation: e.target.checked })}
                      className="w-4 h-4 accent-cyan-400"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 p-3 rounded-lg gq-card-subtle border gq-divider cursor-pointer">
                    <span className="text-xs gq-text">Permitir pistas (+2s de espera antes de enviar)</span>
                    <input
                      type="checkbox"
                      checked={config.allowHints}
                      onChange={(e) => handleConfigChange({ ...config, allowHints: e.target.checked })}
                      className="w-4 h-4 accent-cyan-400"
                    />
                  </label>

                  {/* Question timer with speed bonus */}
                  <div className="md:col-span-2 pt-3 border-t gq-divider grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div>
                      <label className="flex items-center gap-1.5 text-xs gq-muted mb-2">
                        <Clock className="w-3.5 h-3.5 gq-accent-text" />
                        Temporizador por pregunta (bonus rapidez hasta +100 pts)
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {TIMER_OPTIONS.map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => handleConfigChange({ ...config, questionTimeLimitSeconds: sec })}
                            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border cursor-pointer ${
                              config.questionTimeLimitSeconds === sec
                                ? 'gq-accent-soft border-2 font-bold'
                                : 'gq-card-subtle gq-divider gq-muted hover:opacity-80'
                            }`}
                          >
                            {sec === 0 ? 'Sin límite' : `${sec}s`}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="flex items-center justify-between gap-3 p-2.5 rounded-lg gq-card-subtle border gq-divider cursor-pointer">
                        <span className="text-xs gq-text font-semibold flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 gq-emerald-text" />
                          Modo por equipos o parejas
                        </span>
                        <input
                          type="checkbox"
                          checked={config.teamMode}
                          onChange={(e) => handleConfigChange({ ...config, teamMode: e.target.checked })}
                          className="w-4 h-4 accent-emerald-400"
                        />
                      </label>
                      {config.teamMode && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] gq-muted">Número de equipos:</span>
                          <div className="flex gap-1.5">
                            {TEAM_COUNT_OPTIONS.map((n) => (
                              <button
                                key={n}
                                type="button"
                                onClick={() => handleConfigChange({ ...config, teamCount: n })}
                                className={`w-7 h-7 rounded-md text-xs font-mono font-bold border cursor-pointer ${
                                  config.teamCount === n
                                    ? 'bg-emerald-100 dark:bg-emerald-950 border-emerald-600 dark:border-emerald-400 text-emerald-900 dark:text-emerald-300'
                                    : 'gq-card-subtle gq-divider gq-muted hover:opacity-80'
                                }`}
                              >
                                {n}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Streak Shield modifier */}
                  <div className="md:col-span-2 pt-3 border-t gq-divider flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <label className="flex items-center justify-between sm:justify-start gap-3 p-2.5 rounded-lg gq-card-subtle border gq-divider cursor-pointer">
                      <span className="text-xs gq-text font-semibold flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5 gq-accent-text" />
                        Escudo de racha (evita bloqueo y retroceso en 1 fallo)
                      </span>
                      <input
                        type="checkbox"
                        checked={config.streakShieldEnabled}
                        onChange={(e) =>
                          handleConfigChange({ ...config, streakShieldEnabled: e.target.checked })
                        }
                        className="w-4 h-4 accent-cyan-400"
                      />
                    </label>
                    {config.streakShieldEnabled && (
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] gq-muted">Se gana cada:</span>
                        <div className="flex gap-1.5">
                          {SHIELD_THRESHOLD_OPTIONS.map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => handleConfigChange({ ...config, streakShieldThreshold: n })}
                              className={`px-2.5 py-1 rounded-md text-xs font-mono font-bold border cursor-pointer ${
                                config.streakShieldThreshold === n
                                  ? 'gq-accent-soft border-2 font-bold'
                                  : 'gq-card-subtle gq-divider gq-muted hover:opacity-80'
                              }`}
                            >
                              {n} aciertos
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </section>

                {/* Active Topics Summary Strip */}
                <section className="gq-card border gq-divider rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold gq-text">Temas activos en esta partida</h3>
                    <button
                      type="button"
                      onClick={() => setShowBankManager(true)}
                      className="text-xs gq-accent-text hover:opacity-80 cursor-pointer"
                    >
                      Gestionar temas
                    </button>
                  </div>
                  {activeBanks.length === 0 ? (
                    <p className="text-xs gq-amber-text">
                      Activa o importa al menos un tema para poder iniciar la carrera.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {activeBanks.map((bank) => {
                        const c = countBankDifficulties(bank);
                        return (
                          <div
                            key={bank.id}
                            className="p-3 rounded-lg gq-card-subtle border gq-divider space-y-1"
                          >
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: bank.color }} />
                              <span className="text-xs font-semibold gq-text truncate">{bank.titulo}</span>
                            </div>
                            <div className="text-[11px] font-mono gq-muted tabular-nums">
                              F: {c.facil} · M: {c.media} · D: {c.dificil}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>

              {/* Right: Connected Students List */}
              <aside className="xl:col-span-4 gq-card border gq-divider rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold gq-text flex items-center gap-2">
                    <Users className="w-4 h-4 gq-accent-text" aria-hidden="true" />
                    Alumnos conectados
                  </h2>
                  <div className="flex items-center gap-2">
                    {config.teamMode && snapshot.players.length >= 2 && (
                      <button
                        type="button"
                        onClick={handleShuffleTeams}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold gq-emerald-text bg-emerald-100 dark:bg-emerald-950/50 hover:bg-emerald-200 dark:hover:bg-emerald-900/60 border border-emerald-500/50 rounded-md cursor-pointer"
                        title="Repartir alumnos al azar en equipos equilibrados"
                      >
                        <Shuffle className="w-3 h-3" />
                        Mezclar
                      </button>
                    )}
                    <span className="font-mono text-sm font-bold gq-accent-text tabular-nums">
                      {snapshot.players.filter((p) => p.connected).length}
                    </span>
                  </div>
                </div>

                {snapshot.players.length === 0 ? (
                  <div className="py-12 text-center space-y-2 border border-dashed gq-divider rounded-xl">
                    <p className="text-sm gq-muted">Esperando corredores…</p>
                    <p className="text-xs gq-subtle">
                      Comparte el código <span className="font-mono gq-accent-text">{roomCode}</span>, el enlace o el QR.
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                    {snapshot.players.map((p) => (
                      <li
                        key={p.playerId}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-lg gq-card-subtle border gq-divider"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PlayerAvatarBadge
                            avatarIndex={p.avatarIndex}
                            color={p.color}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold gq-text truncate">{p.alias}</div>
                            <div className="text-[11px] font-mono gq-muted">
                              {p.connected ? 'Conectado' : 'Desconectado'}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {config.teamMode && p.teamName && (
                            <button
                              type="button"
                              onClick={() => handleCyclePlayerTeam(p.playerId)}
                              title="Pulsa para cambiar de equipo"
                              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border gq-divider gq-card-subtle hover:border-slate-500 text-[10px] font-semibold gq-text cursor-pointer"
                            >
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: p.teamColor }}
                              />
                              {p.teamName.replace(/^Equipo\s+/i, '')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleKickPlayer(p.playerId)}
                            aria-label={`Expulsar a ${p.alias}`}
                            className="p-1.5 gq-subtle hover:text-red-400 transition-colors cursor-pointer"
                          >
                            <UserMinus className="w-4 h-4" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </aside>
            </div>
          </div>
        )}

        {/* PHASE: RUNNING / PAUSED (PROJECTOR VIEW) */}
        {(raceState.phase === 'running' || raceState.phase === 'paused') && (
          <div className="space-y-5">
            {/* Control Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 gq-card border gq-divider rounded-xl px-4 py-3">
              <div className="flex items-center gap-3 sm:gap-4 flex-wrap">
                <span className="font-mono text-sm font-bold gq-text">
                  {raceState.isReviewRound ? 'Ronda de Repaso' : TRACK_META[raceState.config.track.type].titulo}
                </span>
                {raceState.isReviewRound && (
                  <span className="text-[11px] font-mono font-semibold gq-amber-text">
                    · Preguntas falladas
                  </span>
                )}
                <span className="text-xs font-mono gq-muted tabular-nums">
                  {snapshot.players.length} alumno{snapshot.players.length === 1 ? '' : 's'}
                </span>
                <span className="text-xs font-mono font-bold gq-accent-text tabular-nums">
                  {formattedElapsed}
                </span>
                {raceState.phase === 'paused' && (
                  <span className="text-xs font-mono font-bold gq-amber-text">EN PAUSA</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handlePauseToggle}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold gq-text gq-btn-secondary border rounded-lg cursor-pointer"
                >
                  {raceState.phase === 'paused' ? (
                    <>
                      <Play className="w-3.5 h-3.5 gq-emerald-text" />
                      Reanudar
                    </>
                  ) : (
                    <>
                      <Pause className="w-3.5 h-3.5 gq-amber-text" />
                      Pausar
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleFinishNow}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-900 dark:text-red-200 bg-red-100 dark:bg-red-950/60 hover:bg-red-200 dark:hover:bg-red-900/70 border border-red-400 dark:border-red-800/70 rounded-lg cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  Finalizar partida
                </button>
                <button
                  type="button"
                  onClick={handleResetSamePlayers}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium gq-muted hover:opacity-80 gq-card-subtle hover:opacity-85 border gq-divider rounded-lg cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reiniciar (mismos alumnos)
                </button>
              </div>
            </div>

            <div className={`grid grid-cols-1 gap-5 items-start ${isFullscreen ? 'xl:grid-cols-12' : 'xl:grid-cols-12'}`}>
              {/* Live SVG Track */}
              <div className={`${isFullscreen ? 'xl:col-span-9' : 'xl:col-span-8'} gq-card border gq-divider rounded-2xl p-4`}>
                <LiveTrackMap
                  track={raceState.config.track}
                  sectors={snapshot.sectors}
                  players={snapshot.players}
                  fullscreen={isFullscreen}
                />
              </div>

              {/* Lateral Compact Ranking */}
              <aside className={`${isFullscreen ? 'xl:col-span-3' : 'xl:col-span-4'} space-y-4`}>
                {config.teamMode && snapshot.teams.length > 0 && (
                  <div className="gq-card border gq-divider rounded-2xl overflow-hidden">
                    <div className="px-4 py-3 border-b gq-divider flex items-center justify-between">
                      <h2 className="font-display text-sm font-bold gq-text flex items-center gap-1.5">
                        <Users className="w-4 h-4 gq-emerald-text" />
                        Ranking por equipos
                      </h2>
                      <span className="text-[11px] font-mono gq-muted">Media · Pts</span>
                    </div>
                    <div className="divide-y gq-divider">
                      {snapshot.teams.map((t, idx) => (
                        <div key={t.id} className="px-4 py-2.5 space-y-1.5">
                          <div className="flex items-center justify-between text-xs gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono font-bold gq-muted w-4">{idx + 1}</span>
                              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
                              <span className="font-semibold gq-text truncate">{t.name}</span>
                              <span className="text-[10px] font-mono gq-subtle">({t.members})</span>
                            </div>
                            <div className="font-mono text-right shrink-0 tabular-nums">
                              <span className="font-bold gq-accent-text">{t.avgProgress}%</span>
                              <span className="gq-subtle mx-1">·</span>
                              <span className="gq-amber-text">{t.totalScore} pts</span>
                            </div>
                          </div>
                          <div className="h-1.5 rounded-full gq-card-subtle overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{ width: `${t.avgProgress}%`, backgroundColor: t.color }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="gq-card border gq-divider rounded-2xl overflow-hidden">
                  <div className="px-4 py-3 border-b gq-divider flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold gq-text">Clasificación en vivo</h2>
                    <span className="text-[11px] font-mono gq-muted">Progreso · Pts</span>
                  </div>
                  <div className="divide-y gq-divider max-h-[420px] overflow-y-auto">
                    {snapshot.players.map((p, idx) => {
                      const lockedLeft = p.lockedUntil > tickNow ? Math.ceil((p.lockedUntil - tickNow) / 1000) : 0;
                      const statusText =
                        p.status === 'finished'
                          ? `Meta #${p.rank}`
                          : !p.connected
                          ? 'Sin red'
                          : lockedLeft > 0
                          ? `Espera ${lockedLeft}s`
                          : p.status === 'choosing'
                          ? 'Eligiendo'
                          : 'Respondiendo';
                      return (
                        <div key={p.playerId} className="px-4 py-2.5 flex items-center gap-3 text-xs">
                          <span className="font-mono font-bold gq-muted w-5 tabular-nums">
                            {p.rank ?? idx + 1}
                          </span>
                          <PlayerAvatarBadge
                            avatarIndex={p.avatarIndex}
                            color={config.teamMode && p.teamColor ? p.teamColor : p.color}
                            size="sm"
                            hasShield={p.hasShield}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold gq-text truncate">{p.alias}</div>
                            <div
                              className={`font-mono text-[11px] ${
                                p.status === 'finished'
                                  ? 'gq-emerald-text'
                                  : lockedLeft > 0
                                  ? 'gq-amber-text'
                                  : 'gq-muted'
                              }`}
                            >
                              {statusText}
                              {p.streak >= 2 ? ` · Racha ${p.streak}` : ''}
                              {p.hasShield ? ' · Escudo' : ''}
                            </div>
                          </div>
                          <div className="text-right font-mono tabular-nums shrink-0">
                            <div className="gq-accent-text font-bold">
                              {p.position}/{p.goal}
                            </div>
                            <div className="text-[11px] gq-amber-text">
                              {p.score} pts · <span className="gq-emerald-text">{p.correctCount}</span>/
                              <span className="text-red-400">{p.wrongCount}</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleKickPlayer(p.playerId)}
                            aria-label={`Expulsar a ${p.alias}`}
                            title={`Expulsar a ${p.alias}`}
                            className="p-1 gq-subtle hover:text-red-400 transition-colors cursor-pointer shrink-0"
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                    {snapshot.players.length === 0 && (
                      <div className="p-6 text-center text-xs gq-subtle">
                        Sin alumnos conectados todavía.
                      </div>
                    )}
                  </div>
                </div>
              </aside>
            </div>
          </div>
        )}

        {/* PHASE: FINISHED / PODIUM */}
        {raceState.phase === 'finished' && (
          <div className="space-y-6">
            <section className="gq-card border gq-divider rounded-2xl p-6 sm:p-8 text-center space-y-6">
              <div className="space-y-1">
                <Trophy className="w-9 h-9 gq-amber-text mx-auto" aria-hidden="true" />
                <h1 className="font-display text-3xl font-extrabold gq-text">Carrera finalizada</h1>
                <p className="text-sm gq-muted">
                  Sala {roomCode} · {TRACK_META[config.track.type].titulo} · Duración {formattedElapsed}
                </p>
              </div>

              {/* Visual Podium */}
              {snapshot.players.length > 0 && (
                <div className="flex items-end justify-center gap-4 sm:gap-6 pt-4 pb-2 max-w-2xl mx-auto">
                  {[1, 0, 2].map((orderIdx) => {
                    const p = snapshot.players[orderIdx];
                    if (!p) return null;
                    const heights = ['h-36', 'h-28', 'h-22'];
                    const colors = ['bg-amber-500/20 border-amber-400/60', 'bg-slate-400/15 border-slate-400/50', 'bg-orange-700/20 border-orange-500/50'];
                    const medal = orderIdx === 0 ? '1º' : orderIdx === 1 ? '2º' : '3º';
                    return (
                      <div key={p.playerId} className="flex flex-col items-center flex-1 max-w-[170px]">
                        <PlayerAvatarBadge
                          avatarIndex={p.avatarIndex}
                          color={p.color}
                          size="lg"
                          className="mb-2"
                        />
                        <div className="text-sm font-bold gq-text truncate max-w-full">{p.alias}</div>
                        <div className="text-[11px] font-mono gq-muted tabular-nums mb-2">
                          {p.correctCount} aciertos · {p.position}/{p.goal}
                        </div>
                        <div
                          className={`w-full ${heights[orderIdx]} ${colors[orderIdx]} border rounded-t-xl flex items-center justify-center font-display text-2xl font-extrabold gq-text`}
                        >
                          {medal}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap justify-center gap-3 pt-2">
                {missedQuestionCount > 0 && (
                  <button
                    type="button"
                    onClick={handleStartReviewRound}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold text-[#090d16] bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Lanzar ronda de repaso ({missedQuestionCount} fallada{missedQuestionCount === 1 ? '' : 's'})
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold gq-text gq-btn-secondary border rounded-lg cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Exportar CSV
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold gq-text gq-btn-secondary border rounded-lg cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Exportar JSON
                </button>
                <button
                  type="button"
                  onClick={handleResetSamePlayers}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold text-[#090d16] bg-cyan-400 hover:bg-cyan-300 rounded-lg cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Volver al lobby (mismos alumnos)
                </button>
              </div>
            </section>

            {/* Final Team Ranking (when Team Mode enabled) */}
            {config.teamMode && snapshot.teams.length > 0 && (
              <section className="gq-card border gq-divider rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-base font-bold gq-text flex items-center gap-2">
                    <Users className="w-4 h-4 gq-emerald-text" />
                    Clasificación final por equipos
                  </h2>
                  {snapshot.teams[0] && (
                    <span className="text-xs font-mono gq-emerald-text">
                      Ganador: <strong>{snapshot.teams[0].name}</strong>
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {snapshot.teams.map((t, idx) => (
                    <div
                      key={t.id}
                      className={`p-4 rounded-xl border space-y-2 ${
                        idx === 0
                          ? 'bg-emerald-50 dark:bg-emerald-950/25 border-emerald-500/60'
                          : 'gq-card-subtle gq-divider'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono font-bold gq-muted">{idx + 1}º</span>
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
                          <span className="text-sm font-bold gq-text truncate">{t.name}</span>
                        </div>
                        <span className="font-mono text-xs font-bold gq-accent-text tabular-nums">
                          {t.avgProgress}%
                        </span>
                      </div>
                      <div className="h-2 rounded-full gq-card-subtle overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${t.avgProgress}%`, backgroundColor: t.color }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono gq-muted tabular-nums">
                        <span>{t.members} miemb. · {t.accuracy}% acierto</span>
                        <span className="gq-amber-text font-semibold">{t.totalScore} pts</span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Accuracy Breakdown by Topic */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="gq-card border gq-divider rounded-2xl p-5 space-y-4">
                <h2 className="font-display text-base font-bold gq-text">
                  Porcentaje de acierto por tema
                </h2>
                <p className="text-xs gq-muted">
                  Ordenado de menor a mayor acierto para detectar qué tema conviene repasar en clase.
                </p>
                <div className="space-y-3">
                  {snapshot.topicStats.map((t) => (
                    <div key={t.temaId} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold gq-text">{t.titulo}</span>
                        <span className="font-mono gq-muted tabular-nums">
                          {t.attempts > 0 ? `${t.accuracy}% (${t.correct}/${t.attempts})` : 'Sin intentos'}
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full gq-card-subtle overflow-hidden border gq-divider">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${t.attempts > 0 ? t.accuracy : 0}%`,
                            backgroundColor:
                              t.attempts === 0
                                ? '#334155'
                                : t.accuracy < 50
                                ? '#ef4444'
                                : t.accuracy < 75
                                ? '#f59e0b'
                                : '#22c55e',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="gq-card border gq-divider rounded-2xl p-5 space-y-3">
                <h2 className="font-display text-base font-bold gq-text">Tabla completa</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b gq-divider gq-muted font-mono">
                        <th className="py-2 pr-2">#</th>
                        <th className="py-2 pr-2">Alias</th>
                        {config.teamMode && <th className="py-2 pr-2">Equipo</th>}
                        <th className="py-2 pr-2 text-right">Progreso</th>
                        <th className="py-2 pr-2 text-right">Puntos</th>
                        <th className="py-2 pr-2 text-right">A/F</th>
                        <th className="py-2 text-right">Racha</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y gq-divider font-mono tabular-nums">
                      {snapshot.players.map((p, idx) => (
                        <tr key={p.playerId}>
                          <td className="py-2 pr-2 gq-muted">{p.rank ?? idx + 1}</td>
                          <td className="py-2 pr-2 font-sans font-semibold gq-text">{p.alias}</td>
                          {config.teamMode && (
                            <td className="py-2 pr-2 font-sans gq-muted">
                              <span className="inline-flex items-center gap-1">
                                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.teamColor }} />
                                {p.teamName?.replace(/^Equipo\s+/i, '') ?? '-'}
                              </span>
                            </td>
                          )}
                          <td className="py-2 pr-2 text-right gq-accent-text">{p.position}/{p.goal}</td>
                          <td className="py-2 pr-2 text-right gq-amber-text">{p.score}</td>
                          <td className="py-2 pr-2 text-right">
                            <span className="gq-emerald-text">{p.correctCount}</span>/
                            <span className="text-red-400">{p.wrongCount}</span>
                          </td>
                          <td className="py-2 text-right gq-amber-text">{p.maxStreak}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {/* Most Missed Questions Review Panel */}
            {snapshot.questionStats && snapshot.questionStats.some((q) => q.wrong > 0) && (
              <section className="gq-card border gq-divider rounded-2xl p-5 space-y-4">
                <div>
                  <h2 className="font-display text-base font-bold gq-text">
                    Preguntas más falladas (para repasar en clase)
                  </h2>
                  <p className="text-xs gq-muted">
                    Muestra la respuesta correcta únicamente al finalizar la partida.
                  </p>
                </div>
                <div className="divide-y gq-divider">
                  {snapshot.questionStats
                    .filter((q) => q.wrong > 0)
                    .slice(0, 6)
                    .map((q) => (
                      <div key={q.questionKey} className="py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-2 min-w-0 flex-1">
                          <div className="text-[11px] font-mono gq-muted">
                            {q.temaTitulo} · {q.accuracy}% acierto ({q.wrong} fallo{q.wrong === 1 ? '' : 's'})
                          </div>
                          <p className="text-sm font-semibold gq-text">{q.enunciado}</p>
                          {q.codigo && <QuestionCodeBlock codigo={q.codigo} compact />}
                          {q.imagen && <div className="max-w-xs"><QuestionImage imagen={q.imagen} imagenAlt={q.imagenAlt} compact /></div>}
                          <p className="text-xs gq-emerald-text">
                            Correcta: {q.correctAnswerText}
                          </p>
                          {q.explicacion && (
                            <p className="text-xs gq-muted">{q.explicacion}</p>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
