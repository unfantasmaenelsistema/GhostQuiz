import assert from 'node:assert/strict';
import test from 'node:test';
import type { RaceState, RoomConfig } from '../types';
import { buildDemoManagedBanks } from '../data/demoBanks';
import { nextClockOffset, parseClientMessage } from '../network/protocol';
import { buildResultsCsv } from '../utils/validation';
import {
  buildTopicStats,
  createInitialRaceState,
  finishRace,
  getPublicRaceSnapshot,
  leavePlayer,
  pauseRace,
  registerOrReconnectPlayer,
  removePlayer,
  resetRaceKeepPlayers,
  resumeRace,
  startRace,
  startReviewRace,
  submitAnswer,
} from './engine';
import { DEFAULT_ROOM_CONFIG } from './tracks';

const config = (patch: Partial<RoomConfig> = {}): RoomConfig => ({
  ...DEFAULT_ROOM_CONFIG,
  ...patch,
  track: { ...DEFAULT_ROOM_CONFIG.track, type: 'sprint', sprintLength: 1 },
});

function race(patch: Partial<RoomConfig>, ids: string[]): RaceState {
  let state = createInitialRaceState('ABC234', config(patch), buildDemoManagedBanks());
  for (const id of ids) state = registerOrReconnectPlayer(state, { playerId: id, alias: id }).state;
  return startRace(state, 1000);
}

function answer(state: RaceState, playerId: string, good: boolean, now = 2000): RaceState {
  const q = state.players[playerId].pendingQuestion!;
  const selectedOptionId = good ? q.correctOptionId : q.opciones.find((o) => o.id !== q.correctOptionId)!.id;
  return submitAnswer(state, { playerId, questionId: q.questionId, selectedOptionId }, now).state;
}

test('parseClientMessage descarta lo malformado y nunca confía en un playerId', () => {
  for (const bad of [null, 'x', {}, { type: 'join' }, { type: 'join', sessionKey: 's', alias: {} }, { type: 'answer', questionId: 1 }]) {
    assert.equal(parseClientMessage(bad), null);
  }
  assert.deepEqual(parseClientMessage({ type: 'leave', playerId: 'otra' }), { type: 'leave' });
  const join = parseClientMessage({ type: 'join', sessionKey: 's', alias: 'Ana', avatarIndex: 99, color: 'red' });
  assert.deepEqual(join, { type: 'join', sessionKey: 's', alias: 'Ana', avatarIndex: undefined, color: undefined });
});

test('nextClockOffset se queda con la mejor muestra y se rehace si el reloj salta', () => {
  assert.equal(nextClockOffset(null, 10_000, 4_000), 6_000);
  assert.equal(nextClockOffset(6_000, 11_000, 5_300), 6_000);
  assert.equal(nextClockOffset(6_000, 12_000, 5_900), 6_100);
  assert.equal(nextClockOffset(6_000, 12_000, 12_000), 0);
});

test('los id de las opciones no revelan cuál era la primera del banco', () => {
  const ids = new Set<string>();
  for (let i = 0; i < 60; i++) ids.add(race({}, ['p']).players.p.pendingQuestion!.correctOptionId);
  assert.ok(ids.size > 1);
  assert.ok([...ids].every((id) => /^opt-[1-4]$/.test(id)));
});

test('«Todos terminan» acaba si quien falta abandona o es expulsado', () => {
  const state = answer(race({ winnerMode: 'all' }, ['a', 'b']), 'a', true);
  assert.equal(state.phase, 'running');
  assert.equal(leavePlayer(state, 'b').phase, 'finished');
  assert.equal(removePlayer(state, 'b').phase, 'finished');
  assert.deepEqual(Object.keys(resetRaceKeepPlayers(leavePlayer(state, 'b')).players), ['a']);
});

test('irse sin que nadie haya llegado no termina la carrera', () => {
  assert.equal(leavePlayer(race({ winnerMode: 'all' }, ['a', 'b']), 'b').phase, 'running');
});

test('expulsar a quien llegó primero recoloca los puestos', () => {
  let state = race({ winnerMode: 'all' }, ['a', 'b', 'c']);
  state = removePlayer(answer(answer(state, 'a', true), 'b', true), 'a');
  assert.equal(state.players.b.rank, 1);
});

test('la pausa no cuenta en la duración', () => {
  const resumed = resumeRace(pauseRace(race({}, ['a']), 5000), 65_000);
  assert.equal(resumed.startedAt, 61_000);
  assert.equal(finishRace(pauseRace(resumed, 70_000), 99_000).finishedAt, 70_000);
});

test('la ronda de repaso conserva el tema de cada pregunta', () => {
  const failed = finishRace(answer(race({}, ['a']), 'a', false));
  const temaId = failed.questionStats[Object.keys(failed.questionStats)[0]].temaId;
  const { state, questionCount } = startReviewRace(failed, 9000);
  assert.equal(questionCount, 1);
  const done = answer(state, 'a', true, 9500);
  assert.equal(buildTopicStats(done).find((t) => t.temaId === temaId)?.correct, 1);
});

test('el CSV neutraliza alias que parecen fórmulas', () => {
  let state = createInitialRaceState('ABC234', config(), buildDemoManagedBanks());
  state = registerOrReconnectPlayer(state, { playerId: 'x', alias: '=1+1' }).state;
  const snap = getPublicRaceSnapshot(state);
  assert.ok(buildResultsCsv(snap.players, snap.topicStats).includes(";'=1+1;"));
});
