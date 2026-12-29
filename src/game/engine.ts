import type {
  AnswerFeedback,
  Difficulty,
  InternalPlayerState,
  ManagedBank,
  PendingQuestionRecord,
  PublicPlayerSnapshot,
  PublicRaceSnapshot,
  Question,
  QuestionStat,
  RaceState,
  RoomConfig,
  RouteChoice,
  SanitizedQuestion,
  TeamStats,
  TopicStats,
} from '../types';
import {
  TEAM_PRESETS,
  buildSectorGraph,
  getGoalForTrack,
  getHighestCheckpoint,
  getTowerCheckpoints,
} from './tracks';
import { PLAYER_COLORS, sanitizeAlias, shuffleArray } from '../utils/validation';

function getActiveTeamPresets(count: number) {
  return TEAM_PRESETS.slice(0, Math.max(2, Math.min(TEAM_PRESETS.length, count)));
}

function getTeamMeta(teamId: string | undefined, count: number) {
  if (!teamId) return undefined;
  return getActiveTeamPresets(count).find((t) => t.id === teamId) ?? TEAM_PRESETS.find((t) => t.id === teamId);
}

function pickBalancedTeamId(players: Record<string, InternalPlayerState>, teamCount: number): string {
  const presets = getActiveTeamPresets(teamCount);
  const counts: Record<string, number> = {};
  for (const preset of presets) counts[preset.id] = 0;
  for (const p of Object.values(players)) {
    if (p.teamId && counts[p.teamId] !== undefined) {
      counts[p.teamId]++;
    }
  }
  let chosen = presets[0];
  for (const preset of presets) {
    if (counts[preset.id] < counts[chosen.id]) {
      chosen = preset;
    }
  }
  return chosen.id;
}

export function createInitialRaceState(
  roomCode: string,
  config: RoomConfig,
  banks: ManagedBank[]
): RaceState {
  const activeBanks = banks.filter((b) => b.active && b.preguntas.length > 0);
  const sectors =
    config.track.type === 'sectors'
      ? buildSectorGraph(activeBanks, config.track.sectorHitsRequired)
      : [];

  return {
    roomCode,
    phase: 'lobby',
    config: {
      ...config,
      track: { ...config.track },
    },
    banks: banks.map((b) => ({
      ...b,
      preguntas: b.preguntas.map((q) => ({ ...q, opciones: [...q.opciones] })),
    })),
    sectors,
    players: {},
    finishOrder: [],
    questionStats: {},
  };
}

export function updateRaceConfig(state: RaceState, config: RoomConfig): RaceState {
  const activeBanks = state.banks.filter((b) => b.active && b.preguntas.length > 0);
  const sectors =
    config.track.type === 'sectors'
      ? buildSectorGraph(activeBanks, config.track.sectorHitsRequired)
      : [];
  const goal = getGoalForTrack(config.track, sectors);

  const nextPlayers: Record<string, InternalPlayerState> = {};
  const validTeamIds = new Set(getActiveTeamPresets(config.teamCount).map((t) => t.id));
  for (const [id, p] of Object.entries(state.players)) {
    let teamId = p.teamId;
    if (config.teamMode) {
      if (!teamId || !validTeamIds.has(teamId)) {
        teamId = pickBalancedTeamId(nextPlayers, config.teamCount);
      }
      const meta = getTeamMeta(teamId, config.teamCount);
      nextPlayers[id] = {
        ...p,
        goal,
        teamId,
        teamName: meta?.name,
        teamColor: meta?.color,
      };
    } else {
      nextPlayers[id] = {
        ...p,
        goal,
        teamId: undefined,
        teamName: undefined,
        teamColor: undefined,
      };
    }
  }

  return {
    ...state,
    config: {
      ...config,
      track: { ...config.track },
    },
    sectors,
    players: nextPlayers,
  };
}

export function updateRaceBanks(state: RaceState, banks: ManagedBank[]): RaceState {
  const copied = banks.map((b) => ({
    ...b,
    preguntas: b.preguntas.map((q) => ({ ...q, opciones: [...q.opciones] })),
  }));
  const activeBanks = copied.filter((b) => b.active && b.preguntas.length > 0);
  const sectors =
    state.config.track.type === 'sectors'
      ? buildSectorGraph(activeBanks, state.config.track.sectorHitsRequired)
      : [];
  const goal = getGoalForTrack(state.config.track, sectors);
  const nextPlayers: Record<string, InternalPlayerState> = {};
  for (const [id, p] of Object.entries(state.players)) {
    nextPlayers[id] = { ...p, goal };
  }
  return {
    ...state,
    banks: copied,
    sectors,
    players: nextPlayers,
  };
}

export function toPublicPlayer(p: InternalPlayerState, revealMissed = false): PublicPlayerSnapshot {
  return {
    playerId: p.playerId,
    alias: p.alias,
    color: p.color,
    avatarIndex: p.avatarIndex,
    connected: p.connected,
    teamId: p.teamId,
    teamName: p.teamName,
    teamColor: p.teamColor,
    position: p.position,
    goal: p.goal,
    checkpoint: p.checkpoint,
    conqueredNodes: [...p.conqueredNodes],
    sectorProgress: { ...p.sectorProgress },
    activeNodeId: p.activeNodeId,
    bossUnlocked: p.bossUnlocked,
    lastRoute: p.lastRoute,
    correctCount: p.correctCount,
    wrongCount: p.wrongCount,
    score: p.score,
    lastSpeedBonus: p.lastSpeedBonus,
    speedBonusTotal: p.speedBonusTotal,
    streak: p.streak,
    maxStreak: p.maxStreak,
    hasShield: p.hasShield,
    shieldsUsed: p.shieldsUsed,
    lockedUntil: p.lockedUntil,
    status: p.status,
    rank: p.rank,
    finishedAt: p.finishedAt,
    missedQuestionKeys: revealMissed ? [...p.missedKeys] : undefined,
  };
}

export function toSanitizedQuestion(record: PendingQuestionRecord): SanitizedQuestion {
  return {
    questionId: record.questionId,
    temaId: record.temaId,
    temaTitulo: record.temaTitulo,
    temaColor: record.temaColor,
    dificultad: record.dificultad,
    enunciado: record.enunciado,
    codigo: record.codigo,
    imagen: record.imagen,
    imagenAlt: record.imagenAlt,
    opciones: record.opciones.map((o) => ({ id: o.id, texto: o.texto })),
    hasHint: Boolean(record.pista && record.pista.trim()),
    hintText: record.hintUsed ? record.pista : undefined,
    hintUnlockAt: record.hintUsed ? record.hintUnlockAt : undefined,
    routeChoice: record.routeChoice,
    nodeId: record.nodeId,
    isBossQuestion: record.isBossQuestion,
    startedAt: record.servedAt,
    deadlineAt: record.deadlineAt,
    timeLimitSeconds: record.timeLimitSeconds,
  };
}

export function registerOrReconnectPlayer(
  state: RaceState,
  payload: { playerId: string; alias: string; peerId?: string; color?: string; avatarIndex?: number },
  now = Date.now()
): { state: RaceState; player: InternalPlayerState; isReconnect: boolean } {
  const existing = state.players[payload.playerId];
  if (existing) {
    const updated: InternalPlayerState = {
      ...existing,
      connected: true,
      abandoned: false,
      peerId: payload.peerId ?? existing.peerId,
      avatarIndex: typeof payload.avatarIndex === 'number' ? payload.avatarIndex : existing.avatarIndex,
      lastHeartbeat: now,
    };
    return {
      state: {
        ...state,
        players: { ...state.players, [payload.playerId]: updated },
      },
      player: updated,
      isReconnect: true,
    };
  }

  const otherAliases = Object.values(state.players).map((p) => p.alias);
  const assignedAlias = sanitizeAlias(payload.alias, otherAliases) || `Corredor-${Object.keys(state.players).length + 1}`;
  const index = Object.keys(state.players).length;
  const color = payload.color && /^#[0-9a-fA-F]{6}$/.test(payload.color)
    ? payload.color
    : PLAYER_COLORS[index % PLAYER_COLORS.length];
  const goal = getGoalForTrack(state.config.track, state.sectors);

  const teamId = state.config.teamMode
    ? pickBalancedTeamId(state.players, state.config.teamCount)
    : undefined;
  const teamMeta = getTeamMeta(teamId, state.config.teamCount);

  const player: InternalPlayerState = {
    playerId: payload.playerId,
    peerId: payload.peerId,
    alias: assignedAlias,
    color,
    avatarIndex: payload.avatarIndex ?? index,
    connected: true,
    teamId,
    teamName: teamMeta?.name,
    teamColor: teamMeta?.color,
    position: 0,
    goal,
    checkpoint: 0,
    conqueredNodes: [],
    sectorProgress: {},
    bossUnlocked: false,
    correctCount: 0,
    wrongCount: 0,
    score: 0,
    speedBonusTotal: 0,
    streak: 0,
    maxStreak: 0,
    hasShield: false,
    shieldsUsed: 0,
    lockedUntil: 0,
    status: state.phase === 'running' && (state.config.track.type === 'fork' || state.config.track.type === 'sectors')
      ? 'choosing'
      : 'answering',
    usedQuestionKeys: {},
    missedKeys: [],
    topicAttempts: {},
    totalAnswerTimeMs: 0,
    lastHeartbeat: now,
  };

  return {
    state: {
      ...state,
      players: { ...state.players, [player.playerId]: player },
    },
    player,
    isReconnect: false,
  };
}

/** Cierra la carrera si ya se cumple la condición de final (tras llegar a meta, irse o ser expulsado alguien). */
function endRaceIfDone(state: RaceState, now: number): RaceState {
  if (state.phase !== 'running' && state.phase !== 'paused') return state;
  const finishedCount = state.finishOrder.length;
  const pending = Object.values(state.players).filter((p) => p.status !== 'finished' && !p.abandoned).length;
  const { winnerMode } = state.config;
  const done =
    finishedCount >= 1 &&
    (winnerMode === 'first' || (winnerMode === 'top3' && finishedCount >= 3) || pending === 0);
  return done ? finishRace(state, now) : state;
}

/** El alumno pulsa «Salir»: en el vestíbulo desaparece; en carrera conserva su resultado sin bloquear el final. */
export function leavePlayer(state: RaceState, playerId: string, now = Date.now()): RaceState {
  const player = state.players[playerId];
  if (!player) return state;
  if (state.phase === 'lobby') return removePlayer(state, playerId, now);
  return endRaceIfDone(
    {
      ...state,
      players: { ...state.players, [playerId]: { ...player, connected: false, abandoned: true } },
    },
    now
  );
}

export function disconnectPlayer(state: RaceState, playerId: string): RaceState {
  const existing = state.players[playerId];
  if (!existing) return state;
  return {
    ...state,
    players: {
      ...state.players,
      [playerId]: { ...existing, connected: false },
    },
  };
}

export function removePlayer(state: RaceState, playerId: string, now = Date.now()): RaceState {
  if (!state.players[playerId]) return state;
  const nextPlayers = { ...state.players };
  delete nextPlayers[playerId];
  const finishOrder = state.finishOrder.filter((id) => id !== playerId);
  finishOrder.forEach((id, idx) => {
    if (nextPlayers[id]) nextPlayers[id] = { ...nextPlayers[id], rank: idx + 1 };
  });
  return endRaceIfDone({ ...state, players: nextPlayers, finishOrder }, now);
}

export function reassignPlayerTeam(state: RaceState, playerId: string, nextTeamId?: string): RaceState {
  if (!state.config.teamMode) return state;
  const player = state.players[playerId];
  if (!player) return state;
  const presets = getActiveTeamPresets(state.config.teamCount);
  let targetId = nextTeamId;
  if (!targetId || !presets.some((t) => t.id === targetId)) {
    const currentIdx = presets.findIndex((t) => t.id === player.teamId);
    targetId = presets[(currentIdx + 1) % presets.length].id;
  }
  const meta = getTeamMeta(targetId, state.config.teamCount);
  return {
    ...state,
    players: {
      ...state.players,
      [playerId]: {
        ...player,
        teamId: meta?.id,
        teamName: meta?.name,
        teamColor: meta?.color,
      },
    },
  };
}

export function shuffleTeams(state: RaceState, rng: () => number = Math.random): RaceState {
  if (!state.config.teamMode) return state;
  const presets = getActiveTeamPresets(state.config.teamCount);
  const ids = shuffleArray(Object.keys(state.players), rng);
  const nextPlayers: Record<string, InternalPlayerState> = { ...state.players };
  ids.forEach((id, idx) => {
    const team = presets[idx % presets.length];
    nextPlayers[id] = {
      ...nextPlayers[id],
      teamId: team.id,
      teamName: team.name,
      teamColor: team.color,
    };
  });
  return {
    ...state,
    players: nextPlayers,
  };
}

function getSourceBanks(state: RaceState): ManagedBank[] {
  if (state.isReviewRound && state.reviewBanks && state.reviewBanks.length > 0) {
    return state.reviewBanks;
  }
  return state.banks;
}

function selectQuestionCandidate(
  state: RaceState,
  player: InternalPlayerState,
  options: {
    temaId?: string;
    difficulties?: Difficulty[];
  },
  rng: () => number
): { bank: ManagedBank; question: Question; deckKey: string; updatedUsed: Record<string, string[]> } | null {
  const activeBanks = getSourceBanks(state).filter((b) => b.active && b.preguntas.length > 0);
  if (activeBanks.length === 0) return null;

  const candidateBanks = options.temaId
    ? activeBanks.filter((b) => b.id === options.temaId)
    : activeBanks;
  if (candidateBanks.length === 0) return null;

  const pool: Array<{ bank: ManagedBank; question: Question }> = [];
  for (const bank of candidateBanks) {
    const filtered = options.difficulties?.length
      ? bank.preguntas.filter((q) => options.difficulties!.includes(q.dificultad))
      : bank.preguntas;
    for (const q of filtered) {
      pool.push({ bank, question: q });
    }
  }

  // Fallback to any difficulty inside the selected topic(s) if requested difficulty has 0 questions
  if (pool.length === 0) {
    for (const bank of candidateBanks) {
      for (const q of bank.preguntas) {
        pool.push({ bank, question: q });
      }
    }
  }

  // Final fallback across all active banks
  if (pool.length === 0) {
    for (const bank of activeBanks) {
      for (const q of bank.preguntas) {
        pool.push({ bank, question: q });
      }
    }
  }

  if (pool.length === 0) return null;

  const diffTag = options.difficulties?.length ? options.difficulties.slice().sort().join('+') : 'all';
  const deckKey = `${options.temaId ?? 'any'}:${diffTag}`;
  const usedIds = new Set(player.usedQuestionKeys[deckKey] ?? []);

  let available = pool.filter((item) => !usedIds.has(`${item.bank.id}::${item.question.id}`));
  let nextUsedForKey = [...usedIds];

  // Exhausted deck -> reshuffle
  if (available.length === 0) {
    available = pool;
    nextUsedForKey = [];
  }

  const chosen = available[Math.floor(rng() * available.length)];
  const token = `${chosen.bank.id}::${chosen.question.id}`;
  nextUsedForKey.push(token);

  return {
    bank: chosen.bank,
    question: chosen.question,
    deckKey,
    updatedUsed: {
      ...player.usedQuestionKeys,
      [deckKey]: nextUsedForKey,
    },
  };
}

function buildPendingQuestion(
  bank: ManagedBank,
  question: Question,
  meta: { routeChoice?: RouteChoice; nodeId?: string; isBossQuestion?: boolean },
  rng: () => number,
  now = Date.now(),
  timeLimitSeconds = 0
): PendingQuestionRecord {
  // El id no debe delatar la posición original: en los bancos la correcta suele ser la primera
  const indexed = question.opciones.map((texto, originalIdx) => ({
    id: '',
    texto,
    originalIdx,
  }));
  const shuffled = shuffleArray(indexed, rng).map((item, pos) => ({ ...item, id: `opt-${pos + 1}` }));
  const correctItem = shuffled.find((item) => item.originalIdx === question.indiceCorrecta);
  const correctOptionId = correctItem ? correctItem.id : shuffled[0].id;
  const limit = timeLimitSeconds > 0 ? timeLimitSeconds : 0;

  return {
    questionId: `${bank.id}:${question.id}:${Math.floor(rng() * 1e7).toString(36)}`,
    questionKey: `${bank.id}:${question.id}`,
    temaId: bank.id,
    temaTitulo: bank.titulo.replace(/\s*\[Demo\]\s*$/i, '').trim(),
    temaColor: bank.color,
    dificultad: question.dificultad,
    enunciado: question.enunciado,
    codigo: question.codigo,
    imagen: question.imagen,
    imagenAlt: question.imagenAlt,
    opciones: shuffled.map((s) => ({ id: s.id, texto: s.texto })),
    correctOptionId,
    explicacion: question.explicacion,
    pista: question.pista,
    hintUsed: false,
    hintUnlockAt: 0,
    routeChoice: meta.routeChoice,
    nodeId: meta.nodeId,
    isBossQuestion: meta.isBossQuestion,
    servedAt: now,
    deadlineAt: limit > 0 ? now + limit * 1000 : undefined,
    timeLimitSeconds: limit > 0 ? limit : undefined,
  };
}

export function needsPlayerChoice(state: RaceState, player: InternalPlayerState): boolean {
  if (player.status === 'finished') return false;
  if (state.config.track.type === 'fork') {
    return !player.pendingQuestion;
  }
  if (state.config.track.type === 'sectors') {
    return !player.pendingQuestion;
  }
  return false;
}

export function serveQuestionForPlayer(
  state: RaceState,
  playerId: string,
  options?: { route?: RouteChoice; nodeId?: string },
  now = Date.now(),
  rng: () => number = Math.random
): { state: RaceState; question: SanitizedQuestion | null; requiresChoice: boolean } {
  const player = state.players[playerId];
  if (!player || player.status === 'finished') {
    return { state, question: null, requiresChoice: false };
  }

  // If still locked in cooldown, do not serve a new question yet
  if (player.lockedUntil > now) {
    return { state, question: null, requiresChoice: false };
  }

  // Reuse pending question if already assigned (prevents skipping/farming questions)
  if (player.pendingQuestion) {
    return {
      state,
      question: toSanitizedQuestion(player.pendingQuestion),
      requiresChoice: false,
    };
  }

  const trackType = state.config.track.type;
  const timeLimit = state.config.questionTimeLimitSeconds ?? 0;

  if (trackType === 'fork') {
    const route = options?.route;
    if (!route) {
      const updated = { ...player, status: 'choosing' as const, lockedUntil: 0 };
      return {
        state: { ...state, players: { ...state.players, [playerId]: updated } },
        question: null,
        requiresChoice: true,
      };
    }
    const difficulties: Difficulty[] = route === 'safe' ? ['facil', 'media'] : ['dificil'];
    const picked = selectQuestionCandidate(state, player, { difficulties }, rng);
    if (!picked) return { state, question: null, requiresChoice: false };
    const pending = buildPendingQuestion(picked.bank, picked.question, { routeChoice: route }, rng, now, timeLimit);
    const updated: InternalPlayerState = {
      ...player,
      pendingQuestion: pending,
      usedQuestionKeys: picked.updatedUsed,
      lastRoute: route,
      status: 'answering',
      lockedUntil: 0,
      questionServedAt: now,
    };
    return {
      state: { ...state, players: { ...state.players, [playerId]: updated } },
      question: toSanitizedQuestion(pending),
      requiresChoice: false,
    };
  }

  if (trackType === 'sectors') {
    const nodeId = options?.nodeId;
    if (!nodeId) {
      const updated = { ...player, status: 'choosing' as const, lockedUntil: 0, activeNodeId: undefined };
      return {
        state: { ...state, players: { ...state.players, [playerId]: updated } },
        question: null,
        requiresChoice: true,
      };
    }
    const node = state.sectors.find((n) => n.id === nodeId);
    if (!node || node.isStart) {
      return { state, question: null, requiresChoice: true };
    }
    if (node.isBoss) {
      if (!player.bossUnlocked) {
        return { state, question: null, requiresChoice: true };
      }
      const picked = selectQuestionCandidate(state, player, { difficulties: ['dificil'] }, rng);
      if (!picked) return { state, question: null, requiresChoice: false };
      const pending = buildPendingQuestion(picked.bank, picked.question, { nodeId, isBossQuestion: true }, rng, now, timeLimit);
      const updated: InternalPlayerState = {
        ...player,
        pendingQuestion: pending,
        usedQuestionKeys: picked.updatedUsed,
        activeNodeId: nodeId,
        status: 'answering',
        lockedUntil: 0,
        questionServedAt: now,
      };
      return {
        state: { ...state, players: { ...state.players, [playerId]: updated } },
        question: toSanitizedQuestion(pending),
        requiresChoice: false,
      };
    }

    if (player.conqueredNodes.includes(nodeId)) {
      return { state, question: null, requiresChoice: true };
    }
    const picked = selectQuestionCandidate(
      state,
      player,
      { temaId: node.temaId, difficulties: node.filterDifficulties },
      rng
    );
    if (!picked) return { state, question: null, requiresChoice: false };
    const pending = buildPendingQuestion(picked.bank, picked.question, { nodeId }, rng, now, timeLimit);
    const updated: InternalPlayerState = {
      ...player,
      pendingQuestion: pending,
      usedQuestionKeys: picked.updatedUsed,
      activeNodeId: nodeId,
      status: 'answering',
      lockedUntil: 0,
      questionServedAt: now,
    };
    return {
      state: { ...state, players: { ...state.players, [playerId]: updated } },
      question: toSanitizedQuestion(pending),
      requiresChoice: false,
    };
  }

  // sprint & tower draw randomly from all active banks
  const picked = selectQuestionCandidate(state, player, {}, rng);
  if (!picked) return { state, question: null, requiresChoice: false };
  const pending = buildPendingQuestion(picked.bank, picked.question, {}, rng, now, timeLimit);
  const updated: InternalPlayerState = {
    ...player,
    pendingQuestion: pending,
    usedQuestionKeys: picked.updatedUsed,
    status: 'answering',
    lockedUntil: 0,
    questionServedAt: now,
  };
  return {
    state: { ...state, players: { ...state.players, [playerId]: updated } },
    question: toSanitizedQuestion(pending),
    requiresChoice: false,
  };
}

export function startRace(
  state: RaceState,
  now = Date.now(),
  rng: () => number = Math.random
): RaceState {
  const activeBanks = state.banks.filter((b) => b.active && b.preguntas.length > 0);
  if (activeBanks.length === 0) return state;

  const sectors =
    state.config.track.type === 'sectors'
      ? buildSectorGraph(activeBanks, state.config.track.sectorHitsRequired)
      : [];
  const goal = getGoalForTrack(state.config.track, sectors);
  const requiresChoiceOnStart = state.config.track.type === 'fork' || state.config.track.type === 'sectors';

  let nextState: RaceState = {
    ...state,
    phase: 'running',
    isReviewRound: false,
    reviewBanks: undefined,
    sectors,
    startedAt: now,
    finishedAt: undefined,
    pausedAt: undefined,
    finishOrder: [],
    questionStats: {},
    players: {},
  };

  for (const [id, p] of Object.entries(state.players)) {
    nextState.players[id] = {
      ...p,
      position: 0,
      goal,
      checkpoint: 0,
      conqueredNodes: [],
      sectorProgress: {},
      activeNodeId: undefined,
      bossUnlocked: false,
      lastRoute: undefined,
      correctCount: 0,
      wrongCount: 0,
      score: 0,
      lastSpeedBonus: undefined,
      speedBonusTotal: 0,
      streak: 0,
      maxStreak: 0,
      hasShield: false,
      shieldsUsed: 0,
      lockedUntil: 0,
      status: requiresChoiceOnStart ? 'choosing' : 'answering',
      rank: undefined,
      finishedAt: undefined,
      pendingQuestion: undefined,
      usedQuestionKeys: {},
      missedKeys: [],
      topicAttempts: {},
      totalAnswerTimeMs: 0,
      questionServedAt: undefined,
    };
  }

  if (!requiresChoiceOnStart) {
    for (const id of Object.keys(nextState.players)) {
      const res = serveQuestionForPlayer(nextState, id, undefined, now, rng);
      nextState = res.state;
    }
  }

  return nextState;
}

/**
 * Launches a short Sprint review round using only questions missed during the finished race.
 * Does not modify state.banks (the teacher's permanent library).
 */
export function startReviewRace(
  state: RaceState,
  now = Date.now(),
  rng: () => number = Math.random
): { state: RaceState; questionCount: number } {
  const missedStats = getSortedQuestionStats(state).filter((q) => q.wrong > 0);
  if (missedStats.length === 0) {
    return { state, questionCount: 0 };
  }

  // Cada pregunta sigue en su tema: así las estadísticas del repaso también salen por tema
  const missedKeys = new Set(missedStats.map((stat) => stat.questionKey));
  const reviewBanks: ManagedBank[] = getSourceBanks(state)
    .map((bank) => ({
      ...bank,
      active: true,
      preguntas: bank.preguntas.filter((q) => missedKeys.has(`${bank.id}:${q.id}`)),
    }))
    .filter((bank) => bank.preguntas.length > 0);
  const questionCount = reviewBanks.reduce((sum, bank) => sum + bank.preguntas.length, 0);

  if (questionCount === 0) {
    return { state, questionCount: 0 };
  }

  const reviewLength = Math.min(questionCount, 15);
  const reviewConfig: RoomConfig = {
    ...state.config,
    track: {
      ...state.config.track,
      type: 'sprint',
      sprintLength: reviewLength,
    },
    showExplanation: true,
  };

  let nextState: RaceState = {
    ...state,
    phase: 'running',
    isReviewRound: true,
    config: reviewConfig,
    reviewBanks,
    sectors: [],
    startedAt: now,
    finishedAt: undefined,
    pausedAt: undefined,
    finishOrder: [],
    questionStats: {},
    players: {},
  };

  for (const [id, p] of Object.entries(state.players)) {
    if (p.abandoned) continue;
    nextState.players[id] = {
      ...p,
      position: 0,
      goal: reviewLength,
      checkpoint: 0,
      conqueredNodes: [],
      sectorProgress: {},
      activeNodeId: undefined,
      bossUnlocked: false,
      lastRoute: undefined,
      correctCount: 0,
      wrongCount: 0,
      score: 0,
      lastSpeedBonus: undefined,
      speedBonusTotal: 0,
      streak: 0,
      maxStreak: 0,
      hasShield: false,
      shieldsUsed: 0,
      lockedUntil: 0,
      status: 'answering',
      rank: undefined,
      finishedAt: undefined,
      pendingQuestion: undefined,
      usedQuestionKeys: {},
      missedKeys: [],
      topicAttempts: {},
      totalAnswerTimeMs: 0,
      questionServedAt: undefined,
    };
  }

  for (const id of Object.keys(nextState.players)) {
    const res = serveQuestionForPlayer(nextState, id, undefined, now, rng);
    nextState = res.state;
  }

  return { state: nextState, questionCount };
}

export function pauseRace(state: RaceState, now = Date.now()): RaceState {
  if (state.phase !== 'running') return state;
  return { ...state, phase: 'paused', pausedAt: now };
}

export function resumeRace(state: RaceState, now = Date.now()): RaceState {
  if (state.phase !== 'paused') return state;
  const pauseDuration = state.pausedAt ? Math.max(0, now - state.pausedAt) : 0;
  const nextPlayers: Record<string, InternalPlayerState> = {};
  for (const [id, p] of Object.entries(state.players)) {
    nextPlayers[id] = {
      ...p,
      lockedUntil: p.lockedUntil > 0 ? p.lockedUntil + pauseDuration : 0,
      questionServedAt: p.questionServedAt ? p.questionServedAt + pauseDuration : undefined,
      pendingQuestion: p.pendingQuestion
        ? {
            ...p.pendingQuestion,
            servedAt: p.pendingQuestion.servedAt ? p.pendingQuestion.servedAt + pauseDuration : undefined,
            hintUnlockAt:
              p.pendingQuestion.hintUnlockAt > 0
                ? p.pendingQuestion.hintUnlockAt + pauseDuration
                : 0,
            deadlineAt:
              p.pendingQuestion.deadlineAt && p.pendingQuestion.deadlineAt > 0
                ? p.pendingQuestion.deadlineAt + pauseDuration
                : p.pendingQuestion.deadlineAt,
          }
        : p.pendingQuestion,
    };
  }
  return {
    ...state,
    phase: 'running',
    startedAt: state.startedAt ? state.startedAt + pauseDuration : undefined,
    pausedAt: undefined,
    players: nextPlayers,
  };
}

export function finishRace(state: RaceState, now = Date.now()): RaceState {
  return {
    ...state,
    phase: 'finished',
    finishedAt: state.finishedAt ?? state.pausedAt ?? now,
    pausedAt: undefined,
  };
}

export function resetRaceKeepPlayers(state: RaceState): RaceState {
  const goal = getGoalForTrack(state.config.track, state.sectors);
  const nextPlayers: Record<string, InternalPlayerState> = {};
  for (const [id, p] of Object.entries(state.players)) {
    if (p.abandoned) continue;
    nextPlayers[id] = {
      ...p,
      position: 0,
      goal,
      checkpoint: 0,
      conqueredNodes: [],
      sectorProgress: {},
      activeNodeId: undefined,
      bossUnlocked: false,
      lastRoute: undefined,
      correctCount: 0,
      wrongCount: 0,
      score: 0,
      lastSpeedBonus: undefined,
      speedBonusTotal: 0,
      streak: 0,
      maxStreak: 0,
      hasShield: false,
      shieldsUsed: 0,
      lockedUntil: 0,
      status: 'answering',
      rank: undefined,
      finishedAt: undefined,
      pendingQuestion: undefined,
      usedQuestionKeys: {},
      missedKeys: [],
      topicAttempts: {},
      totalAnswerTimeMs: 0,
      questionServedAt: undefined,
    };
  }
  return {
    ...state,
    phase: 'lobby',
    isReviewRound: false,
    reviewBanks: undefined,
    startedAt: undefined,
    finishedAt: undefined,
    pausedAt: undefined,
    finishOrder: [],
    questionStats: {},
    players: nextPlayers,
  };
}

export function requestHint(
  state: RaceState,
  playerId: string,
  questionId: string,
  now = Date.now()
): { state: RaceState; hintText?: string; hintUnlockAt?: number; error?: string } {
  if (state.phase !== 'running') {
    return { state, error: 'La carrera no está en marcha.' };
  }
  if (!state.config.allowHints) {
    return { state, error: 'Las pistas están desactivadas en esta sala.' };
  }
  const player = state.players[playerId];
  if (!player || !player.pendingQuestion || player.pendingQuestion.questionId !== questionId) {
    return { state, error: 'No hay pregunta activa.' };
  }
  const pista = player.pendingQuestion.pista?.trim();
  if (!pista) {
    return { state, error: 'Esta pregunta no tiene pista disponible.' };
  }
  if (player.pendingQuestion.hintUsed) {
    return {
      state,
      hintText: pista,
      hintUnlockAt: player.pendingQuestion.hintUnlockAt,
    };
  }
  // Using a hint adds a mandatory 2-second wait before submitting
  const hintUnlockAt = now + 2000;
  const updated: InternalPlayerState = {
    ...player,
    pendingQuestion: {
      ...player.pendingQuestion,
      hintUsed: true,
      hintUnlockAt,
    },
  };
  return {
    state: {
      ...state,
      players: { ...state.players, [playerId]: updated },
    },
    hintText: pista,
    hintUnlockAt,
  };
}

export function submitAnswer(
  state: RaceState,
  payload: { playerId: string; questionId: string; selectedOptionId: string; forceTimeout?: boolean },
  now = Date.now()
): { state: RaceState; feedback?: AnswerFeedback; error?: string } {
  if (state.phase !== 'running') {
    return { state, error: 'La carrera no está en marcha.' };
  }
  const player = state.players[payload.playerId];
  if (!player) {
    return { state, error: 'Jugador no encontrado.' };
  }
  if (player.status === 'finished') {
    return { state, error: 'Ya llegaste a la meta.' };
  }
  if (player.lockedUntil > now) {
    return { state, error: 'Debes esperar a que termine el bloqueo temporal.' };
  }

  const pending = player.pendingQuestion;
  if (!pending || pending.questionId !== payload.questionId) {
    return { state, error: 'La pregunta no coincide con la activa.' };
  }
  if (payload.forceTimeout && !(pending.deadlineAt && now >= pending.deadlineAt - 500)) {
    return { state, error: 'Todavía queda tiempo para responder.' };
  }
  if (!payload.forceTimeout && pending.hintUsed && pending.hintUnlockAt > now) {
    return { state, error: 'Espera 2 segundos tras solicitar la pista para responder.' };
  }

  const expiredByDeadline = Boolean(
    pending.deadlineAt && now > pending.deadlineAt + 1500
  );
  const timedOut = Boolean(payload.forceTimeout || expiredByDeadline);
  const isCorrect = !timedOut && payload.selectedOptionId === pending.correctOptionId;
  const track = state.config.track;
  const baseCooldownMs = state.config.cooldownSeconds * 1000;

  let speedBonus = 0;
  let pointsEarned = 0;
  if (isCorrect) {
    const basePoints = 100;
    if (pending.timeLimitSeconds && pending.timeLimitSeconds > 0 && pending.deadlineAt) {
      const totalMs = pending.timeLimitSeconds * 1000;
      const remainingMs = Math.max(0, Math.min(totalMs, pending.deadlineAt - now));
      speedBonus = Math.round((remainingMs / totalMs) * 100);
    }
    pointsEarned = basePoints + speedBonus;
  }

  const prevTopicStat = player.topicAttempts[pending.temaId] ?? { attempts: 0, correct: 0, wrong: 0 };
  const nextTopicAttempts = {
    ...player.topicAttempts,
    [pending.temaId]: {
      attempts: prevTopicStat.attempts + 1,
      correct: prevTopicStat.correct + (isCorrect ? 1 : 0),
      wrong: prevTopicStat.wrong + (isCorrect ? 0 : 1),
    },
  };

  let position = player.position;
  let checkpoint = player.checkpoint;
  const conqueredNodes = [...player.conqueredNodes];
  const sectorProgress = { ...player.sectorProgress };
  let bossUnlocked = player.bossUnlocked;
  let lockedUntil = 0;
  let deltaPosition = 0;
  let fellToCheckpoint = false;
  let conqueredNodeId: string | undefined;
  let finished = false;
  let rank = player.rank;
  let finishedAt = player.finishedAt;
  const finishOrder = [...state.finishOrder];

  const shieldActive = Boolean(state.config.streakShieldEnabled && player.hasShield);
  let hasShield = player.hasShield;
  let shieldsUsed = player.shieldsUsed;
  let shieldEarned = false;
  let shieldConsumed = false;

  const conquerableNodes = state.sectors.filter((n) => !n.isStart && !n.isBoss);
  const goal = getGoalForTrack(track, state.sectors);

  if (track.type === 'sprint') {
    if (isCorrect) {
      deltaPosition = 1;
      position = Math.min(goal, position + 1);
      if (position >= goal) finished = true;
    } else if (shieldActive) {
      hasShield = false;
      shieldsUsed += 1;
      shieldConsumed = true;
      lockedUntil = 0;
    } else {
      lockedUntil = baseCooldownMs > 0 ? now + baseCooldownMs : 0;
    }
  } else if (track.type === 'fork') {
    const isRisk = pending.routeChoice === 'risk';
    if (isCorrect) {
      deltaPosition = isRisk ? 2 : 1;
      position = Math.min(goal, position + deltaPosition);
      if (position >= goal) finished = true;
    } else if (shieldActive) {
      hasShield = false;
      shieldsUsed += 1;
      shieldConsumed = true;
      lockedUntil = 0;
    } else {
      if (isRisk) {
        lockedUntil = baseCooldownMs > 0 ? now + baseCooldownMs * 2 : 0;
        if (track.forkRiskPenaltyBack && position > 0) {
          position = Math.max(0, position - 1);
          deltaPosition = -1;
        }
      } else {
        lockedUntil = baseCooldownMs > 0 ? now + baseCooldownMs : 0;
      }
    }
  } else if (track.type === 'tower') {
    const checkpoints = getTowerCheckpoints(track.towerLevels, track.towerCheckpointStep);
    if (isCorrect) {
      deltaPosition = 1;
      position = Math.min(goal, position + 1);
      checkpoint = getHighestCheckpoint(position, checkpoints);
      if (position >= goal) finished = true;
    } else if (shieldActive) {
      hasShield = false;
      shieldsUsed += 1;
      shieldConsumed = true;
      lockedUntil = 0;
    } else {
      const target = Math.max(checkpoint, position - 1);
      deltaPosition = target - position;
      if (position > checkpoint && target === checkpoint) {
        fellToCheckpoint = true;
      }
      position = target;
      lockedUntil = baseCooldownMs > 0 ? now + baseCooldownMs : 0;
    }
  } else if (track.type === 'sectors') {
    const nodeId = pending.nodeId;
    if (pending.isBossQuestion) {
      if (isCorrect) {
        deltaPosition = 1;
        position = goal;
        finished = true;
      } else if (shieldActive) {
        hasShield = false;
        shieldsUsed += 1;
        shieldConsumed = true;
        lockedUntil = 0;
      } else {
        lockedUntil = baseCooldownMs > 0 ? now + baseCooldownMs : 0;
      }
    } else if (nodeId) {
      const node = state.sectors.find((n) => n.id === nodeId);
      if (node && !conqueredNodes.includes(nodeId)) {
        if (isCorrect) {
          const nextHits = (sectorProgress[nodeId] ?? 0) + 1;
          sectorProgress[nodeId] = nextHits;
          if (nextHits >= node.hitsRequired) {
            conqueredNodes.push(nodeId);
            conqueredNodeId = nodeId;
            deltaPosition = 1;
            position = conqueredNodes.length;
            if (conqueredNodes.length >= conquerableNodes.length) {
              bossUnlocked = true;
            }
          }
        } else if (shieldActive) {
          hasShield = false;
          shieldsUsed += 1;
          shieldConsumed = true;
          lockedUntil = 0;
        } else {
          lockedUntil = baseCooldownMs > 0 ? now + baseCooldownMs : 0;
        }
      }
    }
  }

  if (finished && !finishOrder.includes(player.playerId)) {
    finishOrder.push(player.playerId);
    rank = finishOrder.length;
    finishedAt = now;
  }

  const nextStreak = isCorrect ? player.streak + 1 : 0;
  const nextMaxStreak = Math.max(player.maxStreak, nextStreak);
  const shieldThreshold = state.config.streakShieldThreshold ?? 3;
  if (
    isCorrect &&
    state.config.streakShieldEnabled &&
    !hasShield &&
    nextStreak >= shieldThreshold &&
    nextStreak % shieldThreshold === 0
  ) {
    hasShield = true;
    shieldEarned = true;
  }

  const answerElapsed = player.questionServedAt ? Math.max(0, now - player.questionServedAt) : 0;
  const qKey = pending.questionKey;
  const missedKeys = !isCorrect
    ? player.missedKeys.includes(qKey)
      ? player.missedKeys
      : [...player.missedKeys, qKey]
    : player.missedKeys;

  const nextStatus = finished
    ? 'finished'
    : lockedUntil > now
    ? 'cooldown'
    : track.type === 'fork' || track.type === 'sectors'
    ? 'choosing'
    : 'answering';

  const updatedPlayer: InternalPlayerState = {
    ...player,
    position,
    goal,
    checkpoint,
    conqueredNodes,
    sectorProgress,
    activeNodeId: finished ? undefined : track.type === 'sectors' && conqueredNodeId ? undefined : player.activeNodeId,
    bossUnlocked,
    correctCount: player.correctCount + (isCorrect ? 1 : 0),
    wrongCount: player.wrongCount + (isCorrect ? 0 : 1),
    score: player.score + pointsEarned,
    lastSpeedBonus: isCorrect && speedBonus > 0 ? speedBonus : undefined,
    speedBonusTotal: player.speedBonusTotal + speedBonus,
    streak: nextStreak,
    maxStreak: nextMaxStreak,
    hasShield,
    shieldsUsed,
    lockedUntil,
    status: nextStatus,
    rank,
    finishedAt,
    pendingQuestion: undefined,
    missedKeys,
    topicAttempts: nextTopicAttempts,
    totalAnswerTimeMs: player.totalAnswerTimeMs + answerElapsed,
    questionServedAt: undefined,
  };

  // Track aggregate per-question stats (only exposed on host/clients once race finishes)
  const prevQ = state.questionStats[qKey];
  const correctOpt = pending.opciones.find((o) => o.id === pending.correctOptionId);
  const nextAttempts = (prevQ?.attempts ?? 0) + 1;
  const nextCorrect = (prevQ?.correct ?? 0) + (isCorrect ? 1 : 0);
  const nextWrong = (prevQ?.wrong ?? 0) + (isCorrect ? 0 : 1);
  const nextQuestionStats = {
    ...state.questionStats,
    [qKey]: {
      questionKey: qKey,
      temaId: pending.temaId,
      temaTitulo: pending.temaTitulo,
      dificultad: pending.dificultad,
      enunciado: pending.enunciado,
      codigo: pending.codigo,
      imagen: pending.imagen,
      imagenAlt: pending.imagenAlt,
      correctAnswerText: correctOpt?.texto ?? '',
      explicacion: pending.explicacion,
      attempts: nextAttempts,
      correct: nextCorrect,
      wrong: nextWrong,
      accuracy: Math.round((nextCorrect / nextAttempts) * 100),
    },
  };

  let nextState: RaceState = {
    ...state,
    finishOrder,
    questionStats: nextQuestionStats,
    players: {
      ...state.players,
      [player.playerId]: updatedPlayer,
    },
  };

  nextState = endRaceIfDone(nextState, now);

  const revealMissed = nextState.phase === 'finished';
  const feedback: AnswerFeedback = {
    questionId: pending.questionId,
    correct: isCorrect,
    correctOptionId: isCorrect ? pending.correctOptionId : undefined,
    explicacion: isCorrect && state.config.showExplanation ? pending.explicacion : undefined,
    deltaPosition,
    fellToCheckpoint,
    conqueredNodeId,
    bossUnlocked: bossUnlocked && !player.bossUnlocked ? true : undefined,
    shieldEarned: shieldEarned || undefined,
    shieldConsumed: shieldConsumed || undefined,
    lockedUntil,
    finished,
    rank,
    pointsEarned,
    speedBonus: speedBonus > 0 ? speedBonus : undefined,
    timedOut: timedOut || undefined,
    newState: toPublicPlayer(updatedPlayer, revealMissed),
  };

  return { state: nextState, feedback };
}

export function buildTopicStats(state: RaceState): TopicStats[] {
  const agg: Record<string, { attempts: number; correct: number; wrong: number }> = {};
  for (const player of Object.values(state.players)) {
    for (const [temaId, stat] of Object.entries(player.topicAttempts)) {
      const prev = agg[temaId] ?? { attempts: 0, correct: 0, wrong: 0 };
      agg[temaId] = {
        attempts: prev.attempts + stat.attempts,
        correct: prev.correct + stat.correct,
        wrong: prev.wrong + stat.wrong,
      };
    }
  }

  return state.banks
    .filter((b) => agg[b.id] || b.active)
    .map((bank) => {
      const stat = agg[bank.id] ?? { attempts: 0, correct: 0, wrong: 0 };
      const accuracy = stat.attempts > 0 ? Math.round((stat.correct / stat.attempts) * 100) : 0;
      return {
        temaId: bank.id,
        titulo: bank.titulo.replace(/\s*\[Demo\]\s*$/i, '').trim(),
        color: bank.color,
        attempts: stat.attempts,
        correct: stat.correct,
        wrong: stat.wrong,
        accuracy,
      };
    })
    .sort((a, b) => a.accuracy - b.accuracy || b.attempts - a.attempts);
}

export function buildTeamStats(state: RaceState): TeamStats[] {
  if (!state.config.teamMode) return [];
  const presets = getActiveTeamPresets(state.config.teamCount);
  const players = Object.values(state.players);

  return presets
    .map((preset) => {
      const members = players.filter((p) => p.teamId === preset.id);
      const count = members.length;
      const finished = members.filter((p) => p.status === 'finished').length;
      const totalProgress = members.reduce((sum, p) => sum + p.position, 0);
      const avgProgress =
        count > 0
          ? Math.round(
              (members.reduce((sum, p) => sum + (p.goal > 0 ? p.position / p.goal : 0), 0) / count) *
                100
            )
          : 0;
      const totalScore = members.reduce((sum, p) => sum + p.score, 0);
      const totalCorrect = members.reduce((sum, p) => sum + p.correctCount, 0);
      const totalWrong = members.reduce((sum, p) => sum + p.wrongCount, 0);
      const attempts = totalCorrect + totalWrong;
      const accuracy = attempts > 0 ? Math.round((totalCorrect / attempts) * 100) : 0;

      return {
        id: preset.id,
        name: preset.name,
        color: preset.color,
        members: count,
        finished,
        totalProgress,
        avgProgress,
        totalScore,
        totalCorrect,
        totalWrong,
        accuracy,
      };
    })
    .sort((a, b) => {
      if (b.avgProgress !== a.avgProgress) return b.avgProgress - a.avgProgress;
      if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
      if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
      return a.name.localeCompare(b.name, 'es');
    });
}

export function getSortedPublicPlayers(state: RaceState): PublicPlayerSnapshot[] {
  const revealMissed = state.phase === 'finished';
  return Object.values(state.players)
    .map((p) => toPublicPlayer(p, revealMissed))
    .sort((a, b) => {
      if (a.rank !== undefined && b.rank !== undefined) return a.rank - b.rank;
      if (a.rank !== undefined) return -1;
      if (b.rank !== undefined) return 1;
      if (b.position !== a.position) return b.position - a.position;
      if (b.score !== a.score) return b.score - a.score;
      if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
      if (a.wrongCount !== b.wrongCount) return a.wrongCount - b.wrongCount;
      return a.alias.localeCompare(b.alias, 'es');
    });
}

export function getSortedQuestionStats(state: RaceState): QuestionStat[] {
  return Object.values(state.questionStats).sort(
    (a, b) => b.wrong - a.wrong || a.accuracy - b.accuracy || b.attempts - a.attempts
  );
}

export function getPublicRaceSnapshot(state: RaceState, now = Date.now()): PublicRaceSnapshot {
  return {
    roomCode: state.roomCode,
    phase: state.phase,
    isReviewRound: state.isReviewRound || undefined,
    config: {
      ...state.config,
      track: { ...state.config.track },
    },
    sectors: state.sectors,
    players: getSortedPublicPlayers(state),
    teams: buildTeamStats(state),
    startedAt: state.startedAt,
    finishedAt: state.finishedAt,
    topicStats: buildTopicStats(state),
    // Anti-cheat: never expose question answer keys while race is running
    questionStats: state.phase === 'finished' ? getSortedQuestionStats(state) : undefined,
    serverTime: now,
  };
}
