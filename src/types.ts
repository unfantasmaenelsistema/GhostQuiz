export type Difficulty = 'facil' | 'media' | 'dificil';

export type TrackType = 'sprint' | 'fork' | 'sectors' | 'tower';

export type WinnerMode = 'first' | 'top3' | 'all';

export type CooldownSeconds = 0 | 3 | 5 | 8 | 12;

export type QuestionTimeLimitSeconds = 0 | 15 | 20 | 30 | 45 | 60;

export type TeamCount = 2 | 3 | 4 | 5 | 6;

export type ConnectionStatus = 'connecting' | 'online' | 'reconnecting' | 'error';

export type RacePhase = 'lobby' | 'running' | 'paused' | 'finished';

export type RouteChoice = 'safe' | 'risk';

export type PlayerActionPhase = 'choosing' | 'answering' | 'cooldown' | 'finished';

export interface Question {
  id: string;
  dificultad: Difficulty;
  enunciado: string;
  codigo?: string; // optional command / code snippet shown in monospace block
  imagen?: string; // optional image URL or data:image/* URI
  imagenAlt?: string; // optional alt text for accessibility
  opciones: string[]; // min 2, max 4
  indiceCorrecta: number; // 0-based index into opciones
  explicacion?: string;
  pista?: string;
}

export interface QuestionBank {
  schemaVersion: '1.0';
  id: string;
  titulo: string;
  descripcion: string;
  color: string;
  preguntas: Question[];
}

export interface ManagedBank extends QuestionBank {
  active: boolean;
  isDemo?: boolean;
}

export interface TrackConfig {
  type: TrackType;
  sprintLength: number; // 6-25, default 12
  forkLength: number; // 6-16, default 10
  forkRiskPenaltyBack: boolean; // retract -1 on risk miss
  sectorHitsRequired: 1 | 2 | 3; // hits to conquer each sector
  towerLevels: 9 | 12 | 15; // default 12
  towerCheckpointStep: 3 | 4; // every 3 or 4 levels
}

export type StreakShieldThreshold = 3 | 4 | 5;

export interface RoomConfig {
  track: TrackConfig;
  cooldownSeconds: CooldownSeconds;
  questionTimeLimitSeconds: QuestionTimeLimitSeconds; // 0 = sin límite
  winnerMode: WinnerMode;
  showExplanation: boolean;
  allowHints: boolean;
  streakShieldEnabled: boolean;
  streakShieldThreshold: StreakShieldThreshold;
  teamMode: boolean;
  teamCount: TeamCount;
}

export interface SectorNode {
  id: string;
  temaId: string;
  titulo: string;
  color: string;
  isBoss?: boolean;
  isStart?: boolean;
  x: number; // 0..1000 logical SVG coordinate
  y: number; // 0..460 logical SVG coordinate
  hitsRequired: number;
  filterDifficulties?: Difficulty[];
  nextIds: string[];
  prevIds: string[];
}

export interface SanitizedOption {
  id: string;
  texto: string;
}

export interface SanitizedQuestion {
  questionId: string;
  temaId: string;
  temaTitulo: string;
  temaColor: string;
  dificultad: Difficulty;
  enunciado: string;
  codigo?: string;
  imagen?: string;
  imagenAlt?: string;
  opciones: SanitizedOption[];
  hasHint: boolean;
  hintText?: string;
  hintUnlockAt?: number; // timestamp ms when submit unlocks after requesting hint
  routeChoice?: RouteChoice;
  nodeId?: string;
  isBossQuestion?: boolean;
  startedAt?: number; // timestamp ms when served
  deadlineAt?: number; // timestamp ms when question timer expires
  timeLimitSeconds?: number; // 0/undefined if no timer
}

export interface PublicPlayerSnapshot {
  playerId: string;
  alias: string;
  color: string;
  avatarIndex: number;
  connected: boolean;
  teamId?: string;
  teamName?: string;
  teamColor?: string;
  position: number; // tile / segment / level / conquered count
  goal: number;
  checkpoint: number; // tower mode
  conqueredNodes: string[]; // sector mode
  sectorProgress: Record<string, number>; // nodeId -> hits
  activeNodeId?: string;
  bossUnlocked: boolean;
  lastRoute?: RouteChoice;
  correctCount: number;
  wrongCount: number;
  score: number; // base + speed bonus points
  lastSpeedBonus?: number;
  speedBonusTotal: number;
  streak: number;
  maxStreak: number;
  hasShield: boolean;
  shieldsUsed: number;
  lockedUntil: number; // 0 if not locked
  status: PlayerActionPhase;
  rank?: number;
  finishedAt?: number;
  missedQuestionKeys?: string[]; // only exposed once phase === 'finished' (anti-cheat!)
}

export interface TopicStats {
  temaId: string;
  titulo: string;
  color: string;
  attempts: number;
  correct: number;
  wrong: number;
  accuracy: number; // 0..100
}

export interface QuestionStat {
  questionKey: string;
  temaId: string;
  temaTitulo: string;
  dificultad: Difficulty;
  enunciado: string;
  codigo?: string;
  imagen?: string;
  imagenAlt?: string;
  correctAnswerText: string;
  explicacion?: string;
  attempts: number;
  correct: number;
  wrong: number;
  accuracy: number; // 0..100
}

export interface TeamStats {
  id: string;
  name: string;
  color: string;
  members: number;
  finished: number;
  totalProgress: number;
  avgProgress: number; // 0..100 fair across uneven team sizes
  totalScore: number;
  totalCorrect: number;
  totalWrong: number;
  accuracy: number; // 0..100
}

export interface PublicRaceSnapshot {
  roomCode: string;
  phase: RacePhase;
  isReviewRound?: boolean;
  config: RoomConfig;
  sectors: SectorNode[];
  players: PublicPlayerSnapshot[];
  teams: TeamStats[];
  startedAt?: number;
  finishedAt?: number;
  topicStats: TopicStats[];
  questionStats?: QuestionStat[]; // only populated once phase === 'finished' (anti-cheat!)
  serverTime: number;
}

export interface AnswerFeedback {
  questionId: string;
  correct: boolean;
  correctOptionId?: string;
  explicacion?: string;
  deltaPosition: number;
  fellToCheckpoint?: boolean;
  conqueredNodeId?: string;
  bossUnlocked?: boolean;
  shieldEarned?: boolean;
  shieldConsumed?: boolean;
  lockedUntil: number;
  finished: boolean;
  rank?: number;
  pointsEarned?: number;
  speedBonus?: number;
  timedOut?: boolean;
  newState: PublicPlayerSnapshot;
}

export interface PendingQuestionRecord {
  questionId: string;
  questionKey: string; // tema:pregunta, para las estadísticas
  temaId: string;
  temaTitulo: string;
  temaColor: string;
  dificultad: Difficulty;
  enunciado: string;
  codigo?: string;
  imagen?: string;
  imagenAlt?: string;
  opciones: SanitizedOption[];
  correctOptionId: string;
  explicacion?: string;
  pista?: string;
  hintUsed: boolean;
  hintUnlockAt: number;
  routeChoice?: RouteChoice;
  nodeId?: string;
  isBossQuestion?: boolean;
  servedAt?: number;
  deadlineAt?: number;
  timeLimitSeconds?: number;
}

export interface InternalPlayerState extends PublicPlayerSnapshot {
  peerId?: string;
  abandoned?: boolean; // salió a propósito: ya no bloquea el final de la carrera
  pendingQuestion?: PendingQuestionRecord;
  usedQuestionKeys: Record<string, string[]>; // key: `${temaId}:${diff}` -> questionIds
  missedKeys: string[]; // internal tracking of missed qKeys
  topicAttempts: Record<string, { attempts: number; correct: number; wrong: number }>;
  totalAnswerTimeMs: number;
  questionServedAt?: number;
  lastHeartbeat: number;
}

export interface RaceState {
  roomCode: string;
  phase: RacePhase;
  isReviewRound?: boolean;
  config: RoomConfig;
  banks: ManagedBank[];
  reviewBanks?: ManagedBank[]; // temporary review deck when isReviewRound is true
  sectors: SectorNode[];
  players: Record<string, InternalPlayerState>;
  startedAt?: number;
  finishedAt?: number;
  pausedAt?: number;
  finishOrder: string[];
  questionStats: Record<string, QuestionStat>;
}

// Strict P2P Protocol Messages (Host <-> Client)
export type ClientToHostMessage =
// sessionKey es secreta: solo la conocen el alumno y el profesor. El playerId público lo asigna
// el profesor y nunca viaja en estos mensajes: el autor se deduce de la conexión.
  | { type: 'join' | 'reconnect'; sessionKey: string; alias: string; color?: string; avatarIndex?: number }
  | { type: 'choose'; route?: RouteChoice; nodeId?: string }
  | { type: 'request_hint'; questionId: string }
  | { type: 'answer'; questionId: string; selectedOptionId: string }
  | { type: 'timeout'; questionId: string }
  | { type: 'request_question' }
  | { type: 'leave' };

export type HostToClientMessage =
  | {
      type: 'welcome';
      playerId: string;
      assignedAlias: string;
      snapshot: PublicRaceSnapshot;
      question?: SanitizedQuestion | null;
      message?: string;
    }
  | { type: 'state'; snapshot: PublicRaceSnapshot }
  | { type: 'question'; question: SanitizedQuestion | null; requiresChoice?: boolean }
  | { type: 'hint_result'; questionId: string; hintText: string; hintUnlockAt: number }
  | { type: 'answer_result'; result: AnswerFeedback }
  | { type: 'error'; code: string; message: string }
  | { type: 'kicked'; message: string };
