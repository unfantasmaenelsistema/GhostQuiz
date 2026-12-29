import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Lightbulb,
  LogOut,
  Pause,
  Shield,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
  Zap,
} from 'lucide-react';
import type {
  AnswerFeedback,
  ConnectionStatus,
  HostToClientMessage,
  PublicRaceSnapshot,
  RouteChoice,
  SanitizedQuestion,
} from '../types';
import { QuizPeerClient, loadStudentSession, clearStudentSession } from '../network/peerClient';
import { TRACK_META } from '../game/tracks';
import {
  PLAYER_COLORS,
  difficultyLabel,
  isValidRoomCode,
  normalizeRoomCode,
} from '../utils/validation';
import {
  isSoundEnabled,
  playClickSound,
  playCorrectSound,
  playFinishSound,
  playShieldEarnedSound,
  playShieldSavedSound,
  playWrongSound,
  setSoundEnabled,
} from '../utils/sound';
import { AVATARS, PlayerAvatarBadge } from '../utils/avatars';
import { type AppTheme } from '../utils/theme';
import { ConnectionIndicator } from './ConnectionIndicator';
import { LiveTrackMap } from './TrackMaps';
import { ThemeSwitcher } from './ThemeSwitcher';
import { ConfettiBurst } from './ConfettiBurst';
import { nextClockOffset } from '../network/protocol';
import { BrandLogo } from './Brand';
import { QuestionCodeBlock, QuestionImage } from './QuestionMedia';

interface StudentViewProps {
  initialRoomCode?: string;
  onBackHome: () => void;
  theme: AppTheme;
  onThemeChange: (theme: AppTheme) => void;
}

export function StudentView({
  initialRoomCode = '',
  onBackHome,
  theme,
  onThemeChange,
}: StudentViewProps) {
  const [savedSession, setSavedSession] = useState(() => loadStudentSession());

  const [roomCodeInput, setRoomCodeInput] = useState(
    initialRoomCode || savedSession?.roomCode || ''
  );
  const [aliasInput, setAliasInput] = useState(savedSession?.alias || '');
  const [selectedColor, setSelectedColor] = useState(
    savedSession?.color && PLAYER_COLORS.slice(0, 8).includes(savedSession.color)
      ? savedSession.color
      : PLAYER_COLORS[Math.floor(Math.random() * 8)]
  );
  const [selectedAvatar, setSelectedAvatar] = useState<number>(
    typeof savedSession?.avatarIndex === 'number' ? savedSession.avatarIndex : 0
  );
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const [formError, setFormError] = useState<string | null>(null);

  const [joined, setJoined] = useState(false);
  const [playerId, setPlayerId] = useState<string>('');
  const [assignedAlias, setAssignedAlias] = useState<string>(savedSession?.alias || '');
  const [connStatus, setConnStatus] = useState<ConnectionStatus>('connecting');
  const [connDetail, setConnDetail] = useState<string | undefined>();
  const [notice, setNotice] = useState<string | null>(null);

  const [snapshot, setSnapshot] = useState<PublicRaceSnapshot | null>(null);
  const [currentQuestion, setCurrentQuestion] = useState<SanitizedQuestion | null>(null);
  const [requiresChoice, setRequiresChoice] = useState(false);
  const [lastFeedback, setLastFeedback] = useState<AnswerFeedback | null>(null);
  const [hintState, setHintState] = useState<{ text: string; unlockAt: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [tickNow, setTickNow] = useState(() => Date.now());
  const [kickedMsg, setKickedMsg] = useState<string | null>(null);

  const clientRef = useRef<QuizPeerClient | null>(null);
  const clockOffsetRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const autoRequestedAfterCooldownRef = useRef<number>(0);
  const timedOutQuestionIdRef = useRef<string | null>(null);

  // Ticker for smooth countdowns (cooldown & 2s hint lock)
  useEffect(() => {
    // Todos los límites vienen en hora del profesor: aquí se cuenta con su reloj, no con el del móvil
    const id = window.setInterval(() => setTickNow(Date.now() + (clockOffsetRef.current ?? 0)), 120);
    return () => window.clearInterval(id);
  }, []);

  const clearFeedbackTimer = () => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
  };

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
  };

  const handleHostMessage = (msg: HostToClientMessage) => {
    if (msg.type === 'welcome' || msg.type === 'state') {
      const now = Date.now();
      clockOffsetRef.current = nextClockOffset(clockOffsetRef.current, msg.snapshot.serverTime, now);
      setTickNow(now + clockOffsetRef.current);
    }
    if (msg.type === 'welcome') {
      setJoined(true);
      setPlayerId(msg.playerId);
      setAssignedAlias(msg.assignedAlias);
      setSnapshot(msg.snapshot);
      setCurrentQuestion(msg.question ?? null);
      setHintState(
        msg.question?.hintText && msg.question.hintUnlockAt
          ? { text: msg.question.hintText, unlockAt: msg.question.hintUnlockAt }
          : null
      );
      setSubmitting(false);
      setKickedMsg(null);
      if (msg.message) {
        setNotice(msg.message);
        window.setTimeout(() => setNotice(null), 3500);
      }
      const me = msg.snapshot.players.find((p) => p.playerId === msg.playerId);
      if (me && msg.snapshot.phase === 'running' && !msg.question && me.status === 'choosing') {
        setRequiresChoice(true);
      } else {
        setRequiresChoice(false);
      }
      return;
    }

    if (msg.type === 'state') {
      setSnapshot(msg.snapshot);
      const me = msg.snapshot.players.find((p) => p.playerId === playerId);
      if (msg.snapshot.phase === 'lobby') {
        setCurrentQuestion(null);
        setLastFeedback(null);
        setHintState(null);
        setRequiresChoice(false);
        setSubmitting(false);
      } else if (msg.snapshot.phase === 'running' && me) {
        if (me.status === 'choosing' && !currentQuestion) {
          setRequiresChoice(true);
        }
      }
      return;
    }

    if (msg.type === 'question') {
      timedOutQuestionIdRef.current = null;
      setCurrentQuestion(msg.question);
      setRequiresChoice(Boolean(msg.requiresChoice));
      setHintState(
        msg.question?.hintText && msg.question.hintUnlockAt
          ? { text: msg.question.hintText, unlockAt: msg.question.hintUnlockAt }
          : null
      );
      setSubmitting(false);
      return;
    }

    if (msg.type === 'hint_result') {
      setHintState({ text: msg.hintText, unlockAt: msg.hintUnlockAt });
      return;
    }

    if (msg.type === 'answer_result') {
      const fb = msg.result;
      setLastFeedback(fb);
      setSubmitting(false);
      setCurrentQuestion(null);
      setHintState(null);

      if (fb.finished) {
        playFinishSound();
      } else if (fb.shieldConsumed) {
        playShieldSavedSound();
      } else if (fb.shieldEarned) {
        playShieldEarnedSound();
      } else if (fb.correct) {
        playCorrectSound();
      } else {
        playWrongSound();
      }

      clearFeedbackTimer();
      // Keep explanation/shield feedback visible briefly before transitioning
      const holdMs = fb.shieldConsumed || fb.shieldEarned
        ? 2500
        : fb.correct
        ? fb.explicacion
          ? 2400
          : 1200
        : 1400;
      feedbackTimerRef.current = window.setTimeout(() => {
        setLastFeedback((prev) => (prev?.questionId === fb.questionId ? null : prev));
      }, holdMs);

      if (fb.newState.status === 'choosing') {
        setRequiresChoice(true);
      } else {
        setRequiresChoice(false);
      }
      return;
    }

    if (msg.type === 'kicked') {
      setKickedMsg(msg.message);
      setSavedSession(null);
      clearStudentSession();
      setJoined(false);
      setSnapshot(null);
      setCurrentQuestion(null);
      clientRef.current?.destroy();
      return;
    }

    if (msg.type === 'error') {
      setSubmitting(false);
      setNotice(msg.message);
      window.setTimeout(() => setNotice(null), 3500);
    }
  };

  const handlerRef = useRef(handleHostMessage);
  handlerRef.current = handleHostMessage;

  useEffect(() => {
    const client = new QuizPeerClient({
      onStatusChange: (status, detail) => {
        setConnStatus(status);
        setConnDetail(detail);
      },
      onMessage: (msg) => handlerRef.current(msg),
    });
    clientRef.current = client;

    // Auto-reconnect on page reload (F5) if session exists and matches URL code (or no URL code)
    if (
      savedSession &&
      (!initialRoomCode || normalizeRoomCode(initialRoomCode) === savedSession.roomCode)
    ) {
      client.connect({
        roomCode: savedSession.roomCode,
        alias: savedSession.alias,
        sessionKey: savedSession.sessionKey,
        color: savedSession.color,
        avatarIndex: savedSession.avatarIndex,
        isReconnect: true,
      });
    }

    const onBeforeUnload = () => client.destroy();
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      clearFeedbackTimer();
      window.removeEventListener('beforeunload', onBeforeUnload);
      client.destroy();
      clientRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const me = useMemo(
    () => snapshot?.players.find((p) => p.playerId === playerId) ?? null,
    [snapshot, playerId]
  );

  const personalMissedQuestions = useMemo(() => {
    if (!snapshot || snapshot.phase !== 'finished' || !me?.missedQuestionKeys?.length) {
      return [];
    }
    const missedSet = new Set(me.missedQuestionKeys);
    return (snapshot.questionStats ?? []).filter((q) => missedSet.has(q.questionKey));
  }, [snapshot, me]);

  const cooldownLeftMs = me && me.lockedUntil > tickNow ? me.lockedUntil - tickNow : 0;
  const isCoolingDown = cooldownLeftMs > 0;
  const hintLockLeftMs = hintState && hintState.unlockAt > tickNow ? hintState.unlockAt - tickNow : 0;
  const isHintLocked = hintLockLeftMs > 0;

  const questionTotalMs =
    currentQuestion?.timeLimitSeconds && currentQuestion.timeLimitSeconds > 0
      ? currentQuestion.timeLimitSeconds * 1000
      : 0;
  const questionLeftMs =
    currentQuestion?.deadlineAt && questionTotalMs > 0
      ? Math.max(0, currentQuestion.deadlineAt - tickNow)
      : 0;
  const questionRatio = questionTotalMs > 0 ? Math.min(1, questionLeftMs / questionTotalMs) : 0;

  // Auto-notify host when per-question timer reaches zero
  useEffect(() => {
    if (!joined || !snapshot || snapshot.phase !== 'running' || !me || !currentQuestion) return;
    if (!currentQuestion.deadlineAt || submitting || isCoolingDown) return;
    if (tickNow >= currentQuestion.deadlineAt && timedOutQuestionIdRef.current !== currentQuestion.questionId) {
      timedOutQuestionIdRef.current = currentQuestion.questionId;
      setSubmitting(true);
      clientRef.current?.send({
        type: 'timeout',
        questionId: currentQuestion.questionId,
      });
    }
  }, [joined, snapshot, me, currentQuestion, submitting, isCoolingDown, tickNow]);

  // Automatically request next question when cooldown ends (for linear sprint & tower modes)
  useEffect(() => {
    if (!joined || !snapshot || snapshot.phase !== 'running' || !me) return;
    if (me.status === 'finished' || currentQuestion || isCoolingDown) return;
    if (snapshot.config.track.type === 'fork' || snapshot.config.track.type === 'sectors') {
      if (!requiresChoice && me.lockedUntil <= tickNow) {
        setRequiresChoice(true);
      }
      return;
    }
    if (me.lockedUntil > 0 && me.lockedUntil <= tickNow && autoRequestedAfterCooldownRef.current !== me.lockedUntil) {
      autoRequestedAfterCooldownRef.current = me.lockedUntil;
      clientRef.current?.send({ type: 'request_question' });
    }
  }, [joined, snapshot, me, currentQuestion, isCoolingDown, requiresChoice, tickNow]);

  const handleJoinSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanCode = normalizeRoomCode(roomCodeInput);
    const cleanAlias = aliasInput.trim();

    if (!isValidRoomCode(cleanCode)) {
      setFormError('Introduce un código de sala válido (por ejemplo K7M4P2).');
      return;
    }
    if (!cleanAlias) {
      setFormError('Escribe tu alias o nombre para participar.');
      return;
    }

    setFormError(null);
    setKickedMsg(null);
    playClickSound();

    const reuseId =
      savedSession && savedSession.roomCode === cleanCode ? savedSession.sessionKey : undefined;

    clientRef.current?.connect({
      roomCode: cleanCode,
      alias: cleanAlias,
      sessionKey: reuseId,
      color: selectedColor,
      avatarIndex: selectedAvatar,
      isReconnect: Boolean(reuseId),
    });
  };

  const handleLeave = () => {
    clientRef.current?.leaveAndClear();
    setJoined(false);
    setSnapshot(null);
    setCurrentQuestion(null);
    setLastFeedback(null);
    setHintState(null);
    onBackHome();
  };

  const handleChooseRoute = (route: RouteChoice) => {
    if (!me || isCoolingDown || snapshot?.phase !== 'running') return;
    playClickSound();
    setRequiresChoice(false);
    clientRef.current?.send({ type: 'choose', route });
  };

  const handleChooseSector = (nodeId: string) => {
    if (!me || isCoolingDown || snapshot?.phase !== 'running') return;
    playClickSound();
    setRequiresChoice(false);
    clientRef.current?.send({ type: 'choose', nodeId });
  };

  const handleRequestHint = () => {
    if (!me || !currentQuestion || hintState) return;
    playClickSound();
    clientRef.current?.send({
      type: 'request_hint',
      questionId: currentQuestion.questionId,
    });
  };

  const handleSubmitOption = (optionId: string) => {
    if (
      !me ||
      !currentQuestion ||
      submitting ||
      isCoolingDown ||
      isHintLocked ||
      snapshot?.phase !== 'running'
    ) {
      return;
    }
    const sent = clientRef.current?.send({
      type: 'answer',
      questionId: currentQuestion.questionId,
      selectedOptionId: optionId,
    });
    if (sent) {
      setSubmitting(true);
    } else {
      setNotice('Sin conexión con el profesor: tu respuesta no se ha enviado. Reconectando…');
      window.setTimeout(() => setNotice(null), 3500);
    }
  };

  // Keyboard shortcuts 1, 2, 3, 4 for fast answers
  useEffect(() => {
    if (!currentQuestion || submitting || isCoolingDown || isHintLocked || snapshot?.phase !== 'running') {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const idx = ['1', '2', '3', '4'].indexOf(e.key);
      if (idx >= 0 && currentQuestion.opciones[idx]) {
        e.preventDefault();
        handleSubmitOption(currentQuestion.opciones[idx].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // --- JOIN SCREEN ---
  if (!joined) {
    return (
      <div className="gq-page min-h-screen flex flex-col transition-colors">
        <header className="gq-header px-4 sm:px-6 py-3.5 border-b flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-sm gq-muted hover:opacity-80 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Inicio
          </button>
          <span className="inline-flex items-center gap-2 font-display text-lg font-bold gq-text whitespace-nowrap shrink-0">
            <BrandLogo className="h-6" />
            GhostQuiz
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <ThemeSwitcher theme={theme} onChange={onThemeChange} compact />
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <form
            onSubmit={handleJoinSubmit}
            className="gq-card w-full max-w-md border rounded-2xl p-6 sm:p-7 space-y-5"
            noValidate
          >
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-1">
                <h1 className="font-display text-2xl font-extrabold gq-text">Unirme a la carrera</h1>
                <p className="text-sm gq-muted">
                  Introduce el código de sala, elige tu alias y personaliza tu ficha.
                </p>
              </div>
              <PlayerAvatarBadge
                avatarIndex={selectedAvatar}
                color={selectedColor}
                size="lg"
                className="shadow-sm"
              />
            </div>

            {kickedMsg && (
              <div className="p-3 rounded-lg bg-red-100 dark:bg-red-950/50 border border-red-300 dark:border-red-800/60 text-xs text-red-900 dark:text-red-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{kickedMsg}</span>
              </div>
            )}

            {formError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-100 dark:bg-red-950/50 border border-red-300 dark:border-red-800/60 text-xs text-red-900 dark:text-red-300 flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div>
              <label htmlFor="room-code-input" className="block text-xs font-medium gq-muted mb-1.5">
                Código de sala
              </label>
              <input
                id="room-code-input"
                type="text"
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(normalizeRoomCode(e.target.value))}
                placeholder="Ej. K7M4P2"
                maxLength={8}
                autoComplete="off"
                className="gq-input gq-accent-text w-full px-4 py-3 text-xl font-mono font-bold tracking-[0.18em] uppercase text-center border rounded-xl focus:outline-none focus:ring-2 focus:ring-cyan-400"
              />
            </div>

            <div>
              <label htmlFor="alias-input" className="block text-xs font-medium gq-muted mb-1.5">
                Tu alias
              </label>
              <input
                id="alias-input"
                type="text"
                value={aliasInput}
                onChange={(e) => setAliasInput(e.target.value)}
                placeholder="Ej. Lucía"
                maxLength={20}
                autoComplete="off"
                className="gq-input w-full px-4 py-3 text-base border rounded-xl focus:outline-none focus:ring-2 focus:ring-cyan-400"
              />
            </div>

            <div>
              <span className="block text-xs font-medium gq-muted mb-2">Tu avatar</span>
              <div className="grid grid-cols-4 gap-2">
                {AVATARS.map(({ index, label, Icon }) => {
                  const active = selectedAvatar === index;
                  return (
                    <button
                      key={index}
                      type="button"
                      onClick={() => setSelectedAvatar(index)}
                      aria-label={`Elegir avatar ${label}`}
                      aria-pressed={active}
                      className={`py-2 px-1 rounded-xl border flex flex-col items-center gap-1 transition-colors cursor-pointer ${
                        active ? 'gq-accent-soft border-2' : 'gq-card-subtle hover:opacity-90'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="text-[10px] font-medium truncate max-w-full">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium gq-muted mb-2">Color de tu ficha</span>
              <div className="grid grid-cols-8 gap-2">
                {PLAYER_COLORS.slice(0, 8).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setSelectedColor(c)}
                    aria-label={`Elegir color ${c}`}
                    aria-pressed={selectedColor === c}
                    className={`aspect-square w-full max-w-[34px] mx-auto rounded-full cursor-pointer transition-transform ${
                      selectedColor === c
                        ? 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#0f1624] ring-slate-900 dark:ring-white scale-110'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="gq-btn-primary w-full py-3.5 text-base font-display font-bold rounded-xl transition-colors cursor-pointer"
            >
              Entrar a la sala
            </button>

            {connStatus !== 'online' && connDetail && (
              <div className="pt-1 flex items-center justify-center">
                <ConnectionIndicator
                  status={connStatus}
                  detail={connDetail}
                  onReconnect={
                    roomCodeInput && aliasInput.trim()
                      ? () => clientRef.current?.manualReconnect()
                      : undefined
                  }
                />
              </div>
            )}
          </form>
        </main>
      </div>
    );
  }

  const rankPosition = snapshot ? snapshot.players.findIndex((p) => p.playerId === playerId) + 1 : 0;

  return (
    <div className="gq-page min-h-screen flex flex-col transition-colors">
      <ConfettiBurst active={me?.status === 'finished' || snapshot?.phase === 'finished'} />

      {/* Compact Top Bar */}
      <header className="gq-header px-3 sm:px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <PlayerAvatarBadge
            avatarIndex={me?.avatarIndex ?? selectedAvatar}
            color={me?.color || selectedColor}
            size="md"
            hasShield={Boolean(me?.hasShield)}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-bold gq-text truncate">{assignedAlias}</span>
              {me?.hasShield && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-100 dark:bg-cyan-950/60 border border-cyan-400/70 text-[10px] font-mono font-bold text-cyan-900 dark:text-cyan-300 shrink-0">
                  <Shield className="w-3 h-3" aria-hidden="true" />
                  Escudo
                </span>
              )}
              {me?.teamName && (
                <span className="gq-card-subtle inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold gq-text shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: me.teamColor }} />
                  {me.teamName.replace(/^Equipo\s+/i, '')}
                </span>
              )}
            </div>
            <div className="text-[11px] font-mono gq-muted tabular-nums">
              {rankPosition > 0 ? `#${rankPosition}` : '—'}
              {me ? ` · ${me.position}/${me.goal}` : ''}
              {me ? ` · ${me.score} pts` : ''}
              {me && me.streak > 0 ? ` · Racha ${me.streak}` : ''}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <ConnectionIndicator
            status={connStatus}
            detail={connDetail}
            compact
            onReconnect={() => clientRef.current?.manualReconnect()}
          />
          <ThemeSwitcher theme={theme} onChange={onThemeChange} compact />
          <button
            type="button"
            onClick={handleToggleSound}
            aria-label={soundOn ? 'Silenciar sonidos' : 'Activar sonidos'}
            className="gq-btn-secondary p-2 border rounded-lg transition-colors cursor-pointer shrink-0"
          >
            {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={handleLeave}
            aria-label="Salir de la sala"
            className="gq-btn-secondary p-2 hover:text-red-500 border rounded-lg cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {notice && (
        <div className="gq-accent-soft border-b px-4 py-2 text-xs text-center font-medium">
          {notice}
        </div>
      )}

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-5 space-y-5">
        {/* LOBBY WAITING */}
        {snapshot?.phase === 'lobby' && (
          <section className="gq-card border rounded-2xl p-6 sm:p-8 text-center space-y-4">
            <p className="text-xs font-mono gq-accent-text font-semibold">
              SALA {snapshot.roomCode} · {TRACK_META[snapshot.config.track.type].titulo.toUpperCase()}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold gq-text">
              ¡Estás dentro, {assignedAlias}!
            </h1>
            {me?.teamName && (
              <div className="gq-card-subtle inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold gq-text">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: me.teamColor }} />
                Tu equipo: <span>{me.teamName}</span>
              </div>
            )}
            <p className="text-sm gq-muted">
              Esperando a que el profesor inicie la carrera. ({snapshot.players.length} alumno
              {snapshot.players.length === 1 ? '' : 's'} en sala)
            </p>
            {snapshot.config.streakShieldEnabled && (
              <p className="text-xs font-mono gq-accent-text">
                Escudo de racha activo: cada {snapshot.config.streakShieldThreshold} aciertos seguidos.
              </p>
            )}
            <div className="pt-2 max-w-xl mx-auto">
              <LiveTrackMap
                track={snapshot.config.track}
                sectors={snapshot.sectors}
                players={snapshot.players}
                highlightPlayerId={playerId}
                compact
              />
            </div>
          </section>
        )}

        {/* ACTIVE RACE */}
        {(snapshot?.phase === 'running' || snapshot?.phase === 'paused') && me && (
          <>
            {/* Personal Mini Map */}
            <section className="gq-card border rounded-2xl p-3">
              <LiveTrackMap
                track={snapshot.config.track}
                sectors={snapshot.sectors}
                players={snapshot.players}
                highlightPlayerId={playerId}
                compact
                interactiveNodes={
                  snapshot.config.track.type === 'sectors' &&
                  snapshot.phase === 'running' &&
                  !isCoolingDown &&
                  me.status !== 'finished' &&
                  requiresChoice
                }
                onSelectSector={handleChooseSector}
              />
            </section>

            {/* PAUSED OVERLAY */}
            {snapshot.phase === 'paused' && (
              <div className="bg-amber-100/90 dark:bg-amber-950/35 border border-amber-400 dark:border-amber-500/40 rounded-2xl p-6 text-center space-y-2">
                <Pause className="w-8 h-8 text-amber-700 dark:text-amber-400 mx-auto" />
                <h2 className="font-display text-xl font-bold text-amber-950 dark:text-white">Carrera en pausa</h2>
                <p className="text-xs text-amber-900 dark:text-slate-300">
                  Espera a que el profesor reanude la partida.
                </p>
              </div>
            )}

            {/* FINISHED CELEBRATION */}
            {me.status === 'finished' && (
              <section className="gq-card border-2 border-emerald-500/60 rounded-2xl p-8 text-center space-y-4">
                <Trophy className="w-12 h-12 text-amber-500 dark:text-amber-400 mx-auto" />
                <h1 className="font-display text-3xl font-extrabold gq-text">
                  ¡Meta alcanzada! Puesto #{me.rank}
                </h1>
                <p className="text-sm font-mono gq-muted tabular-nums">
                  Aciertos: {me.correctCount} · Fallos: {me.wrongCount} · Racha máxima: {me.maxStreak}
                  {me.shieldsUsed > 0 ? ` · Escudos usados: ${me.shieldsUsed}` : ''}
                </p>
                <p className="text-xs gq-subtle">
                  Puedes seguir el resto de la carrera en el mapa de arriba o en el proyector.
                </p>
              </section>
            )}

            {/* COOLDOWN SCREEN */}
            {me.status !== 'finished' && isCoolingDown && snapshot.phase === 'running' && (
              <section className="bg-red-100/90 dark:bg-red-950/30 border border-red-400 dark:border-red-500/40 rounded-2xl p-8 text-center space-y-3">
                <Clock className="w-10 h-10 text-red-700 dark:text-red-400 mx-auto" />
                <h2 className="font-display text-xl font-bold text-red-950 dark:text-white">
                  Penalización temporal
                </h2>
                <div className="font-mono text-5xl font-extrabold text-amber-700 dark:text-amber-400 tabular-nums">
                  {(cooldownLeftMs / 1000).toFixed(1)}s
                </div>
                <p className="text-xs text-red-900 dark:text-slate-300">
                  {lastFeedback?.fellToCheckpoint
                    ? `Bajaste hasta tu último checkpoint (nivel ${me.checkpoint}).`
                    : lastFeedback?.deltaPosition === -1
                    ? 'Retrocediste 1 tramo por fallar en el atajo.'
                    : 'Respira y prepárate para la siguiente pregunta.'}
                </p>
              </section>
            )}

            {/* FEEDBACK BANNER */}
            {lastFeedback && !isCoolingDown && me.status !== 'finished' && (
              <div
                className={`p-4 rounded-xl border flex items-start gap-3 ${
                  lastFeedback.shieldConsumed
                    ? 'bg-cyan-100 dark:bg-cyan-950/45 border-cyan-500/60 text-cyan-950 dark:text-cyan-100'
                    : lastFeedback.correct
                    ? 'bg-emerald-100 dark:bg-emerald-950/40 border-emerald-500/50 text-emerald-950 dark:text-emerald-200'
                    : 'bg-red-100 dark:bg-red-950/40 border-red-500/50 text-red-950 dark:text-red-200'
                }`}
              >
                {lastFeedback.shieldConsumed ? (
                  <Shield className="w-5 h-5 text-cyan-700 dark:text-cyan-300 shrink-0 mt-0.5" />
                ) : lastFeedback.correct ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-5 h-5 text-red-700 dark:text-red-400 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1 text-sm">
                  <div className="font-bold flex flex-wrap items-center gap-2">
                    <span>
                      {lastFeedback.shieldConsumed
                        ? '¡Tu escudo te salvó del fallo!'
                        : lastFeedback.timedOut
                        ? 'Tiempo agotado'
                        : lastFeedback.correct
                        ? lastFeedback.conqueredNodeId
                          ? '¡Sector conquistado!'
                          : lastFeedback.deltaPosition > 1
                          ? `¡Correcto! Avanzas +${lastFeedback.deltaPosition} tramos`
                          : '¡Correcto! Avanzas +1'
                        : 'Respuesta incorrecta'}
                    </span>
                    {lastFeedback.correct && lastFeedback.pointsEarned ? (
                      <span className="font-mono text-xs gq-amber-text">
                        +{lastFeedback.pointsEarned} pts
                        {lastFeedback.speedBonus ? ` (+${lastFeedback.speedBonus} rapidez)` : ''}
                      </span>
                    ) : null}
                  </div>
                  {lastFeedback.shieldConsumed && (
                    <div className="text-xs font-medium">
                      Sin penalización de tiempo ni retroceso. ¡Mantén la concentración!
                    </div>
                  )}
                  {lastFeedback.shieldEarned && (
                    <div className="text-xs font-bold gq-accent-text inline-flex items-center gap-1">
                      <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                      ¡Escudo ganado por tu racha! Te protegerá en el próximo fallo.
                    </div>
                  )}
                  {lastFeedback.bossUnlocked && (
                    <div className="text-xs font-semibold gq-amber-text">
                      ¡Desbloqueaste el Nodo Final (Jefe Final)!
                    </div>
                  )}
                  {lastFeedback.explicacion && (
                    <p className="text-xs leading-relaxed opacity-90">{lastFeedback.explicacion}</p>
                  )}
                </div>
              </div>
            )}

            {/* CHOICE: FORK MODE */}
            {snapshot.phase === 'running' &&
              me.status !== 'finished' &&
              !isCoolingDown &&
              !currentQuestion &&
              snapshot.config.track.type === 'fork' && (
                <section className="space-y-3">
                  <h2 className="font-display text-lg font-bold gq-text text-center">
                    Elige tu camino para este tramo
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <button
                      type="button"
                      onClick={() => handleChooseRoute('safe')}
                      className="gq-card p-5 rounded-2xl border-2 border-emerald-500/50 hover:border-emerald-400 text-left space-y-2 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-lg font-bold gq-emerald-text">Ruta Segura</span>
                        <Shield className="w-5 h-5 gq-emerald-text" />
                      </div>
                      <p className="text-xs gq-muted">
                        Pregunta fácil o media. Acertar avanza <strong className="gq-text">+1 tramo</strong>.
                      </p>
                      <p className="text-[11px] font-mono gq-subtle">
                        Fallo: espera base ({snapshot.config.cooldownSeconds}s)
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleChooseRoute('risk')}
                      className="gq-card p-5 rounded-2xl border-2 border-amber-500/50 hover:border-amber-400 text-left space-y-2 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-lg font-bold gq-amber-text">Atajo de Riesgo</span>
                        <Zap className="w-5 h-5 gq-amber-text" />
                      </div>
                      <p className="text-xs gq-muted">
                        Pregunta difícil. Acertar avanza <strong className="gq-text">+2 tramos</strong>.
                      </p>
                      <p className="text-[11px] font-mono gq-subtle">
                        Fallo: espera doble ({snapshot.config.cooldownSeconds * 2}s)
                        {snapshot.config.track.forkRiskPenaltyBack ? ' y -1 tramo' : ''}
                      </p>
                    </button>
                  </div>
                </section>
              )}

            {/* CHOICE: SECTORS MODE */}
            {snapshot.phase === 'running' &&
              me.status !== 'finished' &&
              !isCoolingDown &&
              !currentQuestion &&
              snapshot.config.track.type === 'sectors' && (
                <section className="space-y-3">
                  <h2 className="font-display text-lg font-bold gq-text text-center">
                    {me.bossUnlocked
                      ? '¡Todos los sectores conquistados! Ataca el Nodo Final'
                      : 'Elige un sector para conquistar'}
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {snapshot.sectors
                      .filter((n) => !n.isStart && !n.isBoss)
                      .map((node) => {
                        const conquered = me.conqueredNodes.includes(node.id);
                        const hits = me.sectorProgress[node.id] ?? 0;
                        return (
                          <button
                            key={node.id}
                            type="button"
                            disabled={conquered}
                            onClick={() => handleChooseSector(node.id)}
                            className={`p-4 rounded-xl border text-left transition-colors ${
                              conquered
                                ? 'bg-emerald-100 dark:bg-emerald-950/30 border-emerald-500/40 opacity-75 cursor-default'
                                : 'gq-card gq-card-hover cursor-pointer'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-sm gq-text flex items-center gap-2">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: node.color }}
                                />
                                {node.titulo}
                              </span>
                              <span className="font-mono text-xs gq-muted tabular-nums">
                                {conquered ? 'LISTO' : `${hits}/${node.hitsRequired}`}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    {me.bossUnlocked && (
                      <button
                        type="button"
                        onClick={() => handleChooseSector('__boss__')}
                        className="sm:col-span-2 p-5 rounded-xl bg-red-100 dark:bg-red-950/50 border-2 border-red-500 hover:bg-red-200 dark:hover:bg-red-900/60 text-center cursor-pointer transition-colors"
                      >
                        <div className="font-display text-lg font-extrabold text-red-900 dark:text-red-200 flex items-center justify-center gap-2">
                          <Sparkles className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                          Atacar Nodo Final (Pregunta Difícil)
                        </div>
                      </button>
                    )}
                  </div>
                </section>
              )}

            {/* ACTIVE QUESTION CARD */}
            {snapshot.phase === 'running' &&
              me.status !== 'finished' &&
              !isCoolingDown &&
              currentQuestion && (
                <section className="gq-card border rounded-2xl p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: currentQuestion.temaColor }}
                      />
                      <span className="font-semibold gq-text">{currentQuestion.temaTitulo}</span>
                      <span aria-hidden="true" className="gq-subtle">·</span>
                      <span
                        className={`font-mono font-semibold ${
                          currentQuestion.dificultad === 'facil'
                            ? 'gq-emerald-text'
                            : currentQuestion.dificultad === 'media'
                            ? 'gq-accent-text'
                            : 'gq-amber-text'
                        }`}
                      >
                        {difficultyLabel(currentQuestion.dificultad)}
                      </span>
                      {currentQuestion.isBossQuestion && (
                        <span className="font-mono font-bold text-red-600 dark:text-red-400">· JEFE FINAL</span>
                      )}
                      {snapshot.isReviewRound && (
                        <span className="font-mono font-bold gq-amber-text">· REPASO</span>
                      )}
                    </div>

                    {snapshot.config.allowHints && currentQuestion.hasHint && !hintState && (
                      <button
                        type="button"
                        onClick={handleRequestHint}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-amber-900 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/40 hover:bg-amber-200 dark:hover:bg-amber-900/50 border border-amber-400 dark:border-amber-500/40 rounded-lg cursor-pointer"
                      >
                        <Lightbulb className="w-3.5 h-3.5" />
                        Pedir pista (+2s)
                      </button>
                    )}
                  </div>

                  {questionTotalMs > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                        <span className="gq-muted">Tiempo restante (bonus rapidez)</span>
                        <span
                          className={`font-bold ${
                            questionLeftMs <= 5000
                              ? 'text-red-600 dark:text-red-400'
                              : questionLeftMs <= 10000
                              ? 'gq-amber-text'
                              : 'gq-accent-text'
                          }`}
                        >
                          {Math.ceil(questionLeftMs / 1000)}s
                        </span>
                      </div>
                      <div className="gq-card-subtle h-2 rounded-full overflow-hidden border">
                        <div
                          className="h-full rounded-full transition-all duration-150"
                          style={{
                            width: `${questionRatio * 100}%`,
                            backgroundColor:
                              questionLeftMs <= 5000
                                ? '#ef4444'
                                : questionLeftMs <= 10000
                                ? '#f59e0b'
                                : '#06b6d4',
                          }}
                        />
                      </div>
                    </div>
                  )}

                  <h2 className="font-display text-xl sm:text-2xl font-bold gq-text leading-snug">
                    {currentQuestion.enunciado}
                  </h2>

                  {currentQuestion.codigo && <QuestionCodeBlock codigo={currentQuestion.codigo} />}

                  {currentQuestion.imagen && (
                    <QuestionImage
                      imagen={currentQuestion.imagen}
                      imagenAlt={currentQuestion.imagenAlt}
                    />
                  )}

                  {hintState && (
                    <div className="p-3 rounded-lg bg-amber-100 dark:bg-amber-950/35 border border-amber-400 dark:border-amber-500/40 text-xs text-amber-950 dark:text-amber-200 flex items-start gap-2">
                      <Lightbulb className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
                      <div className="space-y-0.5">
                        <div>{hintState.text}</div>
                        {isHintLocked && (
                          <div className="font-mono font-semibold text-amber-800 dark:text-amber-400 tabular-nums">
                            Desbloqueando envío en {(hintLockLeftMs / 1000).toFixed(1)}s…
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {currentQuestion.opciones.map((opt, idx) => (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={submitting || isHintLocked}
                        onClick={() => handleSubmitOption(opt.id)}
                        className="gq-card-subtle gq-card-hover group min-h-[64px] p-4 rounded-xl border disabled:opacity-50 disabled:cursor-not-allowed text-left flex items-center gap-3 transition-colors cursor-pointer"
                      >
                        <span className="gq-btn-secondary w-8 h-8 rounded-lg border font-mono text-sm font-bold flex items-center justify-center shrink-0 transition-colors">
                          {idx + 1}
                        </span>
                        <span className="text-sm sm:text-base font-medium gq-text leading-snug">
                          {opt.texto}
                        </span>
                      </button>
                    ))}
                  </div>

                  <p className="text-[11px] font-mono gq-subtle text-center">
                    Atajo de teclado: pulsa 1, 2, 3 o 4 para responder
                  </p>
                </section>
              )}
          </>
        )}

        {/* RACE FINISHED */}
        {snapshot?.phase === 'finished' && (
          <div className="space-y-5">
            <section className="gq-card border rounded-2xl p-6 sm:p-8 text-center space-y-4">
              <Trophy className="w-12 h-12 text-amber-500 dark:text-amber-400 mx-auto" />
              <h1 className="font-display text-3xl font-extrabold gq-text">
                {snapshot.isReviewRound ? 'Ronda de repaso terminada' : 'Carrera terminada'}
              </h1>
              {me && (
                <p className="text-base font-mono gq-accent-text tabular-nums font-semibold">
                  Tu puesto: #{rankPosition} · {me.position}/{me.goal} · {me.score} pts · {me.correctCount} aciertos / {me.wrongCount} fallos
                </p>
              )}
              {snapshot.config.teamMode && snapshot.teams.length > 0 && (
                <div className="max-w-md mx-auto text-left pt-2 space-y-1.5">
                  <p className="text-xs font-mono gq-emerald-text uppercase tracking-wide font-semibold">
                    Ranking por equipos
                  </p>
                  <div className="gq-card-subtle divide-y gq-divider border rounded-xl overflow-hidden">
                    {snapshot.teams.map((t, idx) => (
                      <div key={t.id} className="px-3 py-2 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold gq-muted w-4">{idx + 1}º</span>
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: t.color }} />
                          <span className="font-semibold gq-text">{t.name}</span>
                        </div>
                        <span className="font-mono gq-muted tabular-nums">
                          {t.avgProgress}% · <span className="gq-amber-text font-semibold">{t.totalScore} pts</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="pt-2 max-w-md mx-auto text-left divide-y gq-divider">
                {snapshot.players.slice(0, 5).map((p, idx) => (
                  <div key={p.playerId} className="py-2.5 flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono font-bold gq-muted w-5">{p.rank ?? idx + 1}º</span>
                      <PlayerAvatarBadge avatarIndex={p.avatarIndex} color={p.color} size="sm" />
                      <span className="font-semibold gq-text">{p.alias}</span>
                    </div>
                    <span className="font-mono text-xs gq-muted tabular-nums">
                      {p.position}/{p.goal} · <span className="gq-amber-text font-semibold">{p.score} pts</span>
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-xs gq-subtle">
                Espera en esta pantalla si el profesor lanza otra carrera o una ronda de repaso con los mismos alumnos.
              </p>
            </section>

            {/* Personal missed questions review (revealed only when phase === 'finished') */}
            {personalMissedQuestions.length > 0 && (
              <section className="gq-card border rounded-2xl p-5 sm:p-6 space-y-4">
                <div>
                  <h2 className="font-display text-lg font-bold gq-text">
                    Tus preguntas a repasar ({personalMissedQuestions.length})
                  </h2>
                  <p className="text-xs gq-muted">
                    Solo se muestran al terminar la partida para reforzar lo que fallaste.
                  </p>
                </div>
                <div className="divide-y gq-divider">
                  {personalMissedQuestions.map((q) => (
                    <div key={q.questionKey} className="py-3.5 space-y-2">
                      <div className="text-[11px] font-mono gq-muted">{q.temaTitulo}</div>
                      <p className="text-sm font-semibold gq-text leading-snug">{q.enunciado}</p>
                      {q.codigo && <QuestionCodeBlock codigo={q.codigo} compact />}
                      {q.imagen && (
                        <div className="max-w-xs">
                          <QuestionImage imagen={q.imagen} imagenAlt={q.imagenAlt} compact />
                        </div>
                      )}
                      <p className="text-xs font-semibold gq-emerald-text">
                        Respuesta correcta: {q.correctAnswerText}
                      </p>
                      {q.explicacion && (
                        <p className="text-xs gq-muted leading-relaxed">{q.explicacion}</p>
                      )}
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
