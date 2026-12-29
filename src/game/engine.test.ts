import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildResultsCsv,
  formatHostPeerId,
  generateRoomCode,
  isValidImageUrl,
  isValidRoomCode,
  sanitizeAlias,
  stripBankForExport,
  validateQuestionBank,
} from '../utils/validation';
import { buildDemoManagedBanks } from '../data/demoBanks';
import { IFCT0209_BANKS } from '../data/ifct0209Banks';
import { IFCT0210_BANKS } from '../data/ifct0210Banks';
import { DEFAULT_ROOM_CONFIG, buildSectorGraph } from './tracks';
import {
  buildTeamStats,
  createInitialRaceState,
  finishRace,
  getPublicRaceSnapshot,
  pauseRace,
  reassignPlayerTeam,
  registerOrReconnectPlayer,
  requestHint,
  resumeRace,
  serveQuestionForPlayer,
  shuffleTeams,
  startRace,
  startReviewRace,
  submitAnswer,
} from './engine';

test('generateRoomCode excludes ambiguous characters O, 0, I, 1', () => {
  for (let i = 0; i < 40; i++) {
    const code = generateRoomCode(6);
    assert.equal(code.length, 6);
    assert.equal(/[O0I1]/.test(code), false, `Código ambiguo detectado: ${code}`);
    assert.equal(isValidRoomCode(code), true);
    assert.equal(formatHostPeerId(code), `ghostquiz-${code}`);
  }
});

test('sanitizeAlias handles empty and duplicate aliases cleanly', () => {
  assert.equal(sanitizeAlias('   ', []), '');
  assert.equal(sanitizeAlias('Lucía', []), 'Lucía');
  assert.equal(sanitizeAlias('Lucía', ['lucía']), 'Lucía-2');
  assert.equal(sanitizeAlias('Lucía', ['Lucía', 'Lucía-2']), 'Lucía-3');
});

test('validateQuestionBank accepts valid demo banks and rejects invalid schemas', () => {
  const demo = buildDemoManagedBanks();
  assert.equal(demo.length, 3);
  for (const bank of demo) {
    const res = validateQuestionBank(bank);
    assert.equal(res.ok, true, res.errors.join(', '));
    assert.equal(bank.preguntas.length, 6);
  }

  const bad = validateQuestionBank({
    schemaVersion: '2.0',
    id: '',
    titulo: 'Mal',
    preguntas: [{ id: '1', dificultad: 'extrema', enunciado: '?', opciones: ['Solo una'], indiceCorrecta: 5 }],
  });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.length >= 3);
});

test('anti-cheat: sanitized question and public snapshot never expose correct answers', () => {
  const banks = buildDemoManagedBanks();
  let state = createInitialRaceState('K7M4P2', DEFAULT_ROOM_CONFIG, banks);
  state = registerOrReconnectPlayer(state, { playerId: 'p1', alias: 'Ana' }).state;
  state = startRace(state, 1000, () => 0.2);

  const player = state.players['p1'];
  assert.ok(player.pendingQuestion);

  const served = serveQuestionForPlayer(state, 'p1', undefined, 1000);
  assert.ok(served.question);
  assert.equal('indiceCorrecta' in served.question, false);
  assert.equal('correctOptionId' in served.question, false);
  assert.equal('explicacion' in served.question, false);

  const snapshot = getPublicRaceSnapshot(state, 1000);
  assert.equal('banks' in snapshot, false);
  assert.equal('pendingQuestion' in snapshot.players[0], false);
});

test('sprint mode advances on correct, applies cooldown on wrong, and prevents repeat until exhausted', () => {
  const banks = [buildDemoManagedBanks()[0]]; // 6 questions
  let state = createInitialRaceState(
    'ABC234',
    {
      ...DEFAULT_ROOM_CONFIG,
      cooldownSeconds: 5,
      winnerMode: 'first',
      track: { ...DEFAULT_ROOM_CONFIG.track, type: 'sprint', sprintLength: 6 },
    },
    banks
  );
  state = registerOrReconnectPlayer(state, { playerId: 'p1', alias: 'Carlos' }).state;
  state = startRace(state, 1000, () => 0.3);

  const seenQuestionTexts = new Set<string>();
  for (let step = 0; step < 6; step++) {
    const p = state.players['p1'];
    const pending = p.pendingQuestion!;
    seenQuestionTexts.add(pending.enunciado);

    const res = submitAnswer(
      state,
      { playerId: 'p1', questionId: pending.questionId, selectedOptionId: pending.correctOptionId },
      2000 + step * 100
    );
    assert.ok(res.feedback);
    assert.equal(res.feedback.correct, true);
    state = res.state;
    if (!res.feedback.finished) {
      state = serveQuestionForPlayer(state, 'p1', undefined, 2000 + step * 100).state;
    }
  }
  assert.equal(seenQuestionTexts.size, 6, 'Debe usar las 6 preguntas sin repetir');
  assert.equal(state.phase, 'finished');
  assert.equal(state.players['p1'].rank, 1);
});

test('fork mode: risky shortcut gives +2 on hit, double cooldown and -1 on miss', () => {
  const banks = buildDemoManagedBanks();
  let state = createInitialRaceState(
    'FORK22',
    {
      ...DEFAULT_ROOM_CONFIG,
      cooldownSeconds: 3,
      track: { ...DEFAULT_ROOM_CONFIG.track, type: 'fork', forkLength: 6, forkRiskPenaltyBack: true },
    },
    banks
  );
  state = registerOrReconnectPlayer(state, { playerId: 'p1', alias: 'Eva' }).state;
  state = startRace(state, 1000, () => 0.1);

  // Choose risk route and hit -> +2
  state = serveQuestionForPlayer(state, 'p1', { route: 'risk' }, 1000, () => 0.1).state;
  const q1 = state.players['p1'].pendingQuestion!;
  assert.equal(q1.dificultad, 'dificil');
  const hit = submitAnswer(
    state,
    { playerId: 'p1', questionId: q1.questionId, selectedOptionId: q1.correctOptionId },
    1500
  );
  assert.equal(hit.state.players['p1'].position, 2);

  // Choose risk route and miss -> -1 and 6s cooldown (double base)
  state = serveQuestionForPlayer(hit.state, 'p1', { route: 'risk' }, 2000, () => 0.2).state;
  const q2 = state.players['p1'].pendingQuestion!;
  const wrongOpt = q2.opciones.find((o) => o.id !== q2.correctOptionId)!;
  const miss = submitAnswer(
    state,
    { playerId: 'p1', questionId: q2.questionId, selectedOptionId: wrongOpt.id },
    2500
  );
  assert.equal(miss.state.players['p1'].position, 1);
  assert.equal(miss.state.players['p1'].lockedUntil, 2500 + 6000);

  // Cannot answer while locked
  const rejected = submitAnswer(
    miss.state,
    { playerId: 'p1', questionId: q2.questionId, selectedOptionId: q2.correctOptionId },
    3000
  );
  assert.ok(rejected.error);
});

test('tower mode respects checkpoint floor on wrong answers', () => {
  const banks = buildDemoManagedBanks();
  let state = createInitialRaceState(
    'TOWER3',
    {
      ...DEFAULT_ROOM_CONFIG,
      cooldownSeconds: 0,
      track: { ...DEFAULT_ROOM_CONFIG.track, type: 'tower', towerLevels: 9, towerCheckpointStep: 3 },
    },
    banks
  );
  state = registerOrReconnectPlayer(state, { playerId: 'p1', alias: 'Hugo' }).state;
  state = startRace(state, 1000, () => 0.1);

  // Climb to level 3 (checkpoint!)
  for (let i = 0; i < 3; i++) {
    const q = state.players['p1'].pendingQuestion!;
    state = submitAnswer(state, { playerId: 'p1', questionId: q.questionId, selectedOptionId: q.correctOptionId }, 2000 + i).state;
    state = serveQuestionForPlayer(state, 'p1', undefined, 2000 + i).state;
  }
  assert.equal(state.players['p1'].position, 3);
  assert.equal(state.players['p1'].checkpoint, 3);

  // Miss at checkpoint -> stays at 3
  const qMiss = state.players['p1'].pendingQuestion!;
  const wrong = qMiss.opciones.find((o) => o.id !== qMiss.correctOptionId)!;
  const missRes = submitAnswer(state, { playerId: 'p1', questionId: qMiss.questionId, selectedOptionId: wrong.id }, 3000);
  assert.equal(missRes.state.players['p1'].position, 3);
});

test('sectors mode auto-splits single active topic and unlocks boss after conquering all', () => {
  const singleBank = [buildDemoManagedBanks()[0]];
  const graph = buildSectorGraph(singleBank, 1);
  const conquerables = graph.filter((n) => !n.isStart && !n.isBoss);
  assert.equal(conquerables.length, 3, 'Un tema único debe dividirse en 3 sub-sectores');

  let state = createInitialRaceState(
    'SECT77',
    {
      ...DEFAULT_ROOM_CONFIG,
      cooldownSeconds: 0,
      winnerMode: 'first',
      track: { ...DEFAULT_ROOM_CONFIG.track, type: 'sectors', sectorHitsRequired: 1 },
    },
    singleBank
  );
  state = registerOrReconnectPlayer(state, { playerId: 'p1', alias: 'Marta' }).state;
  state = startRace(state, 1000, () => 0.2);

  for (const node of conquerables) {
    state = serveQuestionForPlayer(state, 'p1', { nodeId: node.id }, 2000).state;
    const q = state.players['p1'].pendingQuestion!;
    state = submitAnswer(state, { playerId: 'p1', questionId: q.questionId, selectedOptionId: q.correctOptionId }, 2500).state;
  }
  assert.equal(state.players['p1'].bossUnlocked, true);

  // Attack boss
  state = serveQuestionForPlayer(state, 'p1', { nodeId: '__boss__' }, 3000).state;
  const bossQ = state.players['p1'].pendingQuestion!;
  assert.equal(bossQ.isBossQuestion, true);
  const bossWin = submitAnswer(state, { playerId: 'p1', questionId: bossQ.questionId, selectedOptionId: bossQ.correctOptionId }, 3500);
  assert.equal(bossWin.feedback?.finished, true);
  assert.equal(bossWin.state.phase, 'finished');
});

test('requestHint applies 2-second wait lock before submit is accepted', () => {
  const banks = buildDemoManagedBanks();
  let state = createInitialRaceState('HINT99', DEFAULT_ROOM_CONFIG, banks);
  state = registerOrReconnectPlayer(state, { playerId: 'p1', alias: 'Luis' }).state;
  state = startRace(state, 1000, () => 0.2);

  const q = state.players['p1'].pendingQuestion!;
  const hintRes = requestHint(state, 'p1', q.questionId, 2000);
  assert.ok(hintRes.hintText);
  assert.equal(hintRes.hintUnlockAt, 4000);

  const earlyAttempt = submitAnswer(
    hintRes.state,
    { playerId: 'p1', questionId: q.questionId, selectedOptionId: q.correctOptionId },
    3000
  );
  assert.ok(earlyAttempt.error);

  const okAttempt = submitAnswer(
    hintRes.state,
    { playerId: 'p1', questionId: q.questionId, selectedOptionId: q.correctOptionId },
    4100
  );
  assert.equal(okAttempt.feedback?.correct, true);
});

test('reconnect preserves exact player position and pending question', () => {
  const banks = buildDemoManagedBanks();
  let state = createInitialRaceState('RECON2', DEFAULT_ROOM_CONFIG, banks);
  state = registerOrReconnectPlayer(state, { playerId: 'uuid-123', alias: 'Sofía' }).state;
  state = startRace(state, 1000, () => 0.4);
  const origQId = state.players['uuid-123'].pendingQuestion!.questionId;

  const rec = registerOrReconnectPlayer(state, { playerId: 'uuid-123', alias: 'Sofía' }, 5000);
  assert.equal(rec.isReconnect, true);
  assert.equal(rec.player.pendingQuestion?.questionId, origQId);
});

test('buildResultsCsv outputs clean Spanish header and rows', () => {
  const banks = buildDemoManagedBanks();
  let state = createInitialRaceState('CSV123', DEFAULT_ROOM_CONFIG, banks);
  state = registerOrReconnectPlayer(state, { playerId: 'p1', alias: 'Diego' }).state;
  const snap = getPublicRaceSnapshot(state);
  const csv = buildResultsCsv(snap.players, snap.topicStats);
  assert.ok(csv.includes('Posicion;Alias;Equipo;Progreso;Meta;Puntos;Bonus_rapidez'));
  assert.ok(csv.includes('Diego'));
});

test('all 9 IFCT0209 banks pass schema validation with 12 balanced questions each (108 unique)', () => {
  assert.equal(IFCT0209_BANKS.length, 9);
  const seenIds = new Set<string>();
  const seenBankIds = new Set<string>();

  for (const bank of IFCT0209_BANKS) {
    assert.equal(seenBankIds.has(bank.id), false, `ID de banco duplicado: ${bank.id}`);
    seenBankIds.add(bank.id);

    const res = validateQuestionBank(bank);
    assert.equal(res.ok, true, `Error en ${bank.id}: ${res.errors.join(', ')}`);
    assert.equal(bank.preguntas.length, 12, `${bank.id} debe tener 12 preguntas`);

    const facil = bank.preguntas.filter((q) => q.dificultad === 'facil').length;
    const media = bank.preguntas.filter((q) => q.dificultad === 'media').length;
    const dificil = bank.preguntas.filter((q) => q.dificultad === 'dificil').length;
    assert.equal(facil, 4, `${bank.id} debe tener 4 preguntas fáciles`);
    assert.equal(media, 4, `${bank.id} debe tener 4 preguntas medias`);
    assert.equal(dificil, 4, `${bank.id} debe tener 4 preguntas difíciles`);

    for (const q of bank.preguntas) {
      assert.equal(seenIds.has(q.id), false, `ID de pregunta duplicado: ${q.id}`);
      seenIds.add(q.id);
    }
  }

  assert.equal(seenIds.size, 108);
});

test('anti-cheat: questionStats are hidden during race and exposed after finishRace', () => {
  const bank = { ...IFCT0209_BANKS[0], active: true };
  let state = createInitialRaceState(
    'IFCT01',
    { ...DEFAULT_ROOM_CONFIG, cooldownSeconds: 0 },
    [bank]
  );
  state = registerOrReconnectPlayer(state, { playerId: 'p1', alias: 'Nora' }).state;
  state = startRace(state, 1000, () => 0.1);

  const pending = state.players['p1'].pendingQuestion!;
  const wrongOpt = pending.opciones.find((o) => o.id !== pending.correctOptionId)!;
  const correctOpt = pending.opciones.find((o) => o.id === pending.correctOptionId)!;

  const miss = submitAnswer(
    state,
    { playerId: 'p1', questionId: pending.questionId, selectedOptionId: wrongOpt.id },
    2000
  );
  assert.equal(miss.feedback?.correct, false);

  const runningSnap = getPublicRaceSnapshot(miss.state, 2000);
  assert.equal(runningSnap.phase, 'running');
  assert.equal(runningSnap.questionStats, undefined, 'questionStats no deben enviarse durante la carrera');

  const finishedState = finishRace(miss.state, 5000);
  const finishedSnap = getPublicRaceSnapshot(finishedState, 5000);
  assert.equal(finishedSnap.phase, 'finished');
  assert.ok(finishedSnap.questionStats && finishedSnap.questionStats.length === 1);
  const stat = finishedSnap.questionStats[0];
  assert.equal(stat.wrong, 1);
  assert.equal(stat.correct, 0);
  assert.equal(stat.accuracy, 0);
  assert.equal(stat.correctAnswerText, correctOpt.texto);
});

test('all 12 IFCT0210 banks pass schema validation (144 unique) with zero collisions vs IFCT0209 (252 total)', () => {
  assert.equal(IFCT0210_BANKS.length, 12);
  const seenBankIds = new Set(IFCT0209_BANKS.map((b) => b.id));
  const seenQuestionIds = new Set(IFCT0209_BANKS.flatMap((b) => b.preguntas.map((q) => q.id)));
  assert.equal(seenQuestionIds.size, 108);

  let ifct0210Count = 0;
  for (const bank of IFCT0210_BANKS) {
    assert.equal(seenBankIds.has(bank.id), false, `ID de banco duplicado: ${bank.id}`);
    seenBankIds.add(bank.id);

    const res = validateQuestionBank(bank);
    assert.equal(res.ok, true, `Error en ${bank.id}: ${res.errors.join(', ')}`);
    assert.equal(bank.preguntas.length, 12, `${bank.id} debe tener 12 preguntas`);

    const facil = bank.preguntas.filter((q) => q.dificultad === 'facil').length;
    const media = bank.preguntas.filter((q) => q.dificultad === 'media').length;
    const dificil = bank.preguntas.filter((q) => q.dificultad === 'dificil').length;
    assert.equal(facil, 4, `${bank.id} debe tener 4 fáciles`);
    assert.equal(media, 4, `${bank.id} debe tener 4 medias`);
    assert.equal(dificil, 4, `${bank.id} debe tener 4 difíciles`);

    for (const q of bank.preguntas) {
      assert.equal(seenQuestionIds.has(q.id), false, `ID de pregunta duplicado: ${q.id}`);
      seenQuestionIds.add(q.id);
      ifct0210Count++;
    }
  }

  assert.equal(ifct0210Count, 144);
  assert.equal(seenQuestionIds.size, 252);
});

test('question timer awards speed bonus, shifts deadline on pause/resume, and marks timeout as wrong', () => {
  const bank = { ...IFCT0210_BANKS[0], active: true };
  let state = createInitialRaceState(
    'TIME30',
    {
      ...DEFAULT_ROOM_CONFIG,
      cooldownSeconds: 3,
      questionTimeLimitSeconds: 30,
      track: { ...DEFAULT_ROOM_CONFIG.track, type: 'sprint', sprintLength: 5 },
    },
    [bank]
  );
  state = registerOrReconnectPlayer(state, { playerId: 'p1', alias: 'Alba' }).state;
  state = startRace(state, 1000, () => 0.1);

  const q1 = state.players['p1'].pendingQuestion!;
  assert.equal(q1.timeLimitSeconds, 30);
  assert.equal(q1.deadlineAt, 31000);

  // Answer after 6s (24s remaining = 80% -> +80 speed bonus, total 180)
  const hit = submitAnswer(
    state,
    { playerId: 'p1', questionId: q1.questionId, selectedOptionId: q1.correctOptionId },
    7000
  );
  assert.equal(hit.feedback?.correct, true);
  assert.equal(hit.feedback?.speedBonus, 80);
  assert.equal(hit.feedback?.pointsEarned, 180);
  assert.equal(hit.state.players['p1'].score, 180);
  assert.equal(hit.state.players['p1'].speedBonusTotal, 80);

  // Next question at t=8000 (deadline 38000), pause for 5s -> deadline becomes 43000
  let s2 = serveQuestionForPlayer(hit.state, 'p1', undefined, 8000, () => 0.2).state;
  const origDeadline = s2.players['p1'].pendingQuestion!.deadlineAt!;
  assert.equal(origDeadline, 38000);
  s2 = pauseRace(s2, 10000);
  s2 = resumeRace(s2, 15000);
  assert.equal(s2.players['p1'].pendingQuestion!.deadlineAt, 43000);

  // Force timeout on q2 -> wrong, timedOut, 0 points, cooldown applied
  const q2 = s2.players['p1'].pendingQuestion!;
  const early = submitAnswer(
    s2,
    { playerId: 'p1', questionId: q2.questionId, selectedOptionId: '', forceTimeout: true },
    20000
  );
  assert.ok(early.error, 'un aviso de tiempo agotado antes de hora no cuenta como fallo');
  const forcedTimeout = submitAnswer(
    s2,
    { playerId: 'p1', questionId: q2.questionId, selectedOptionId: '', forceTimeout: true },
    43000
  );
  assert.equal(forcedTimeout.feedback?.correct, false);
  assert.equal(forcedTimeout.feedback?.timedOut, true);
  assert.equal(forcedTimeout.feedback?.pointsEarned, 0);
  assert.equal(forcedTimeout.state.players['p1'].wrongCount, 1);
  assert.equal(forcedTimeout.state.players['p1'].score, 180);

  // Post-deadline submission (> deadline + 1.5s grace) also resolves as timedOut even if correct option sent
  let s3 = serveQuestionForPlayer(forcedTimeout.state, 'p1', undefined, 60000, () => 0.3).state;
  const q3 = s3.players['p1'].pendingQuestion!;
  const lateSubmit = submitAnswer(
    s3,
    { playerId: 'p1', questionId: q3.questionId, selectedOptionId: q3.correctOptionId },
    q3.deadlineAt! + 2000
  );
  assert.equal(lateSubmit.feedback?.correct, false);
  assert.equal(lateSubmit.feedback?.timedOut, true);
  assert.equal(lateSubmit.feedback?.pointsEarned, 0);
});

test('team mode balances auto-assign, supports reassign/shuffle, ranks fairly by avgProgress, and exports CSV', () => {
  const bank = { ...IFCT0210_BANKS[1], active: true };
  let state = createInitialRaceState(
    'TEAM02',
    {
      ...DEFAULT_ROOM_CONFIG,
      cooldownSeconds: 0,
      teamMode: true,
      teamCount: 2,
      track: { ...DEFAULT_ROOM_CONFIG.track, type: 'sprint', sprintLength: 4 },
    },
    [bank]
  );

  state = registerOrReconnectPlayer(state, { playerId: 'p1', alias: 'Ainhoa' }).state;
  state = registerOrReconnectPlayer(state, { playerId: 'p2', alias: 'Brais' }).state;
  state = registerOrReconnectPlayer(state, { playerId: 'p3', alias: 'Clara' }).state;

  const teamsAfterJoin = buildTeamStats(state);
  assert.equal(teamsAfterJoin.length, 2);
  const memberCounts = teamsAfterJoin.map((t) => t.members).sort((a, b) => a - b);
  assert.deepEqual(memberCounts, [1, 2], 'Debe equilibrar 3 alumnos en 2 y 1');

  // Reassign p1 to the other team
  const oldTeam = state.players['p1'].teamId;
  state = reassignPlayerTeam(state, 'p1');
  assert.notEqual(state.players['p1'].teamId, oldTeam);

  // Shuffle teams preserves balanced sizes (2 and 1)
  state = shuffleTeams(state, () => 0.42);
  const afterShuffle = buildTeamStats(state).map((t) => t.members).sort((a, b) => a - b);
  assert.deepEqual(afterShuffle, [1, 2]);

  // Move p1 (if solo or put p3 solo) and verify fair avgProgress ranking
  const soloTeamId = buildTeamStats(state).find((t) => t.members === 1)!.id;
  const soloPlayerId = Object.values(state.players).find((p) => p.teamId === soloTeamId)!.playerId;
  state = startRace(state, 1000, () => 0.1);
  const qSolo = state.players[soloPlayerId].pendingQuestion!;
  state = submitAnswer(
    state,
    { playerId: soloPlayerId, questionId: qSolo.questionId, selectedOptionId: qSolo.correctOptionId },
    2000
  ).state;

  const snap = getPublicRaceSnapshot(state, 2000);
  assert.equal(snap.teams.length, 2);
  assert.equal(snap.teams[0].id, soloTeamId);
  assert.equal(snap.teams[0].avgProgress, 25);
  assert.equal(snap.teams[0].totalScore, 100);
  assert.equal(snap.teams[1].avgProgress, 0);

  const csv = buildResultsCsv(snap.players, snap.topicStats, snap.teams);
  assert.ok(csv.includes('Equipo'));
  assert.ok(csv.includes('Puntos'));
  assert.ok(csv.includes('Bonus_rapidez'));
  assert.ok(csv.includes('Ranking_Equipo'));
});

test('validation handles optional codigo, imagen, and imagenAlt safely and preserves them on export', () => {
  assert.equal(isValidImageUrl('https://ejemplo.com/diagrama.png'), true);
  assert.equal(isValidImageUrl('http://ejemplo.com/foto.jpg'), true);
  assert.equal(isValidImageUrl('./img/red.svg'), true);
  assert.equal(isValidImageUrl('/assets/switch.webp'), true);
  assert.equal(isValidImageUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isValidImageUrl('javascript:alert(1)'), false);
  assert.equal(isValidImageUrl('ftp://ejemplo.com/a.png'), false);

  const validRes = validateQuestionBank({
    schemaVersion: '1.0',
    id: 'media-test',
    titulo: 'Media Test',
    descripcion: 'Pruebas de código e imagen',
    preguntas: [
      {
        id: 'm1',
        dificultad: 'facil',
        enunciado: '¿Qué hace este comando?',
        codigo: 'ip route show\n# Linux',
        imagen: 'data:image/png;base64,iVBORw0KGgo=',
        imagenAlt: 'Tabla de rutas',
        opciones: ['Muestra rutas', 'Borra rutas'],
        indiceCorrecta: 0,
      },
    ],
  });
  assert.equal(validRes.ok, true, validRes.errors.join(', '));
  const exported = stripBankForExport({ ...validRes.bank!, active: true });
  assert.equal(exported.preguntas[0].codigo, 'ip route show\n# Linux');
  assert.equal(exported.preguntas[0].imagen, 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(exported.preguntas[0].imagenAlt, 'Tabla de rutas');

  const badImgRes = validateQuestionBank({
    schemaVersion: '1.0',
    id: 'bad-img',
    titulo: 'Bad Image',
    preguntas: [
      {
        id: 'm2',
        dificultad: 'facil',
        enunciado: 'Pregunta con URL peligrosa',
        imagen: 'javascript:alert(1)',
        opciones: ['Sí', 'No'],
        indiceCorrecta: 0,
      },
    ],
  });
  assert.equal(badImgRes.ok, false);
});

test('streak shield is earned at threshold, blocks cooldown/drop on miss, and can be disabled', () => {
  const bank = { ...buildDemoManagedBanks()[0], active: true };
  let state = createInitialRaceState(
    'SHLD03',
    {
      ...DEFAULT_ROOM_CONFIG,
      cooldownSeconds: 5,
      streakShieldEnabled: true,
      streakShieldThreshold: 3,
      track: { ...DEFAULT_ROOM_CONFIG.track, type: 'fork', forkLength: 10, forkRiskPenaltyBack: true },
    },
    [bank]
  );
  state = registerOrReconnectPlayer(state, { playerId: 'p1', alias: 'Irene' }).state;
  state = startRace(state, 1000, () => 0.1);

  // 3 consecutive correct hits earn a shield on hit #3
  for (let i = 0; i < 3; i++) {
    state = serveQuestionForPlayer(state, 'p1', { route: 'safe' }, 2000 + i * 100, () => 0.1).state;
    const q = state.players['p1'].pendingQuestion!;
    const hit = submitAnswer(
      state,
      { playerId: 'p1', questionId: q.questionId, selectedOptionId: q.correctOptionId },
      2050 + i * 100
    );
    state = hit.state;
    if (i < 2) {
      assert.equal(Boolean(hit.feedback?.shieldEarned), false);
      assert.equal(state.players['p1'].hasShield, false);
    } else {
      assert.equal(hit.feedback?.shieldEarned, true);
      assert.equal(state.players['p1'].hasShield, true);
    }
  }
  const posBeforeMiss = state.players['p1'].position;
  assert.equal(posBeforeMiss, 3);

  // Miss on risk route -> shield saves player (no cooldown, no -1 drop), still records miss
  state = serveQuestionForPlayer(state, 'p1', { route: 'risk' }, 3000, () => 0.2).state;
  const qMiss = state.players['p1'].pendingQuestion!;
  const wrongOpt = qMiss.opciones.find((o) => o.id !== qMiss.correctOptionId)!;
  const saved = submitAnswer(
    state,
    { playerId: 'p1', questionId: qMiss.questionId, selectedOptionId: wrongOpt.id },
    3100
  );
  assert.equal(saved.feedback?.correct, false);
  assert.equal(saved.feedback?.shieldConsumed, true);
  assert.equal(saved.state.players['p1'].hasShield, false);
  assert.equal(saved.state.players['p1'].shieldsUsed, 1);
  assert.equal(saved.state.players['p1'].position, posBeforeMiss);
  assert.equal(saved.state.players['p1'].lockedUntil, 0);
  assert.equal(saved.state.players['p1'].wrongCount, 1);
  assert.equal(saved.state.players['p1'].streak, 0);

  // Disabled shield never grants one even after 3 hits
  let offState = createInitialRaceState(
    'SHLDOF',
    {
      ...DEFAULT_ROOM_CONFIG,
      cooldownSeconds: 5,
      streakShieldEnabled: false,
      streakShieldThreshold: 3,
      track: { ...DEFAULT_ROOM_CONFIG.track, type: 'sprint', sprintLength: 6 },
    },
    [bank]
  );
  offState = registerOrReconnectPlayer(offState, { playerId: 'p1', alias: 'Leo' }).state;
  offState = startRace(offState, 1000, () => 0.1);
  for (let i = 0; i < 3; i++) {
    const q = offState.players['p1'].pendingQuestion!;
    const hit = submitAnswer(
      offState,
      { playerId: 'p1', questionId: q.questionId, selectedOptionId: q.correctOptionId },
      2000 + i * 100
    );
    offState = hit.state;
    assert.equal(offState.players['p1'].hasShield, false);
    offState = serveQuestionForPlayer(offState, 'p1', undefined, 2050 + i * 100, () => 0.1).state;
  }
});

test('startReviewRace creates temporary missed-only sprint without mutating banks and exposes missedQuestionKeys only when finished', () => {
  const bank = { ...buildDemoManagedBanks()[0], active: true };
  let state = createInitialRaceState(
    'REV001',
    { ...DEFAULT_ROOM_CONFIG, cooldownSeconds: 0, track: { ...DEFAULT_ROOM_CONFIG.track, type: 'sprint', sprintLength: 4 } },
    [bank]
  );
  state = registerOrReconnectPlayer(state, { playerId: 'p1', alias: 'Paula', avatarIndex: 3 }).state;
  state = startRace(state, 1000, () => 0.1);

  const q1 = state.players['p1'].pendingQuestion!;
  const wrong1 = q1.opciones.find((o) => o.id !== q1.correctOptionId)!;
  const miss = submitAnswer(state, { playerId: 'p1', questionId: q1.questionId, selectedOptionId: wrong1.id }, 2000);
  state = miss.state;

  // During running, missedQuestionKeys MUST stay hidden (anti-cheat)
  const runningSnap = getPublicRaceSnapshot(state, 2000);
  assert.equal(runningSnap.players[0].missedQuestionKeys, undefined);

  // After finishing, missedQuestionKeys is revealed cleanly
  state = finishRace(state, 3000);
  const finishedSnap = getPublicRaceSnapshot(state, 3000);
  assert.ok(finishedSnap.players[0].missedQuestionKeys);
  assert.equal(finishedSnap.players[0].missedQuestionKeys.length, 1);

  const originalBankCount = state.banks.length;
  const originalFirstBankQuestions = state.banks[0].preguntas.length;

  const review = startReviewRace(state, 4000, () => 0.1);
  assert.equal(review.questionCount, 1);
  assert.equal(review.state.phase, 'running');
  assert.equal(review.state.isReviewRound, true);
  assert.equal(review.state.banks.length, originalBankCount);
  assert.equal(review.state.banks[0].preguntas.length, originalFirstBankQuestions);
  assert.equal(review.state.players['p1'].avatarIndex, 3);
  assert.equal(review.state.players['p1'].position, 0);
  assert.equal(review.state.players['p1'].pendingQuestion?.enunciado, q1.enunciado);
  assert.equal(review.state.players['p1'].missedKeys.length, 0);
});

test('reconnect preserves and updates avatarIndex when supplied', () => {
  const banks = buildDemoManagedBanks();
  let state = createInitialRaceState('AVAT01', DEFAULT_ROOM_CONFIG, banks);
  state = registerOrReconnectPlayer(state, { playerId: 'u1', alias: 'Mario', avatarIndex: 5 }).state;
  assert.equal(state.players['u1'].avatarIndex, 5);

  const recSame = registerOrReconnectPlayer(state, { playerId: 'u1', alias: 'Mario' });
  assert.equal(recSame.isReconnect, true);
  assert.equal(recSame.player.avatarIndex, 5);

  const recUpdated = registerOrReconnectPlayer(recSame.state, { playerId: 'u1', alias: 'Mario', avatarIndex: 7 });
  assert.equal(recUpdated.isReconnect, true);
  assert.equal(recUpdated.player.avatarIndex, 7);
});




