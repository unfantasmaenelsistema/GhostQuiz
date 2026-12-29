import type { Difficulty, ManagedBank, RoomConfig, SectorNode, TrackConfig, TrackType } from '../types';

export interface TrackMeta {
  type: TrackType;
  titulo: string;
  subtitulo: string;
  descripcion: string;
}

export const TRACK_META: Record<TrackType, TrackMeta> = {
  sprint: {
    type: 'sprint',
    titulo: 'Carrera Sprint',
    subtitulo: 'Lineal',
    descripcion: 'Recta de casillas. Acertar avanza +1; fallar activa tiempo de espera.',
  },
  fork: {
    type: 'fork',
    titulo: 'Bifurcación',
    subtitulo: 'Segura vs. Riesgo',
    descripcion: 'En cada tramo elige ruta fácil/media (+1) o atajo difícil (+2 con riesgo).',
  },
  sectors: {
    type: 'sectors',
    titulo: 'Mapa de Sectores',
    subtitulo: 'Conquista de nodos',
    descripcion: 'Conquista todos los temas para desbloquear y vencer al Nodo Final.',
  },
  tower: {
    type: 'tower',
    titulo: 'Ascenso por Torre',
    subtitulo: 'Con checkpoints',
    descripcion: 'Escala peldaño a peldaño. Fallar baja -1 sin caer bajo tu último checkpoint.',
  },
};

export const DEFAULT_TRACK_CONFIG: TrackConfig = {
  type: 'sprint',
  sprintLength: 12,
  forkLength: 10,
  forkRiskPenaltyBack: true,
  sectorHitsRequired: 2,
  towerLevels: 12,
  towerCheckpointStep: 3,
};

export interface TeamPreset {
  id: string;
  name: string;
  color: string;
}

export const TEAM_PRESETS: TeamPreset[] = [
  { id: 'team-cyan', name: 'Equipo Cian', color: '#22d3ee' },
  { id: 'team-emerald', name: 'Equipo Esmeralda', color: '#22c55e' },
  { id: 'team-amber', name: 'Equipo Ámbar', color: '#f59e0b' },
  { id: 'team-violet', name: 'Equipo Violeta', color: '#a78bfa' },
  { id: 'team-coral', name: 'Equipo Coral', color: '#fb7185' },
  { id: 'team-teal', name: 'Equipo Turquesa', color: '#2dd4bf' },
];

export const DEFAULT_ROOM_CONFIG: RoomConfig = {
  track: DEFAULT_TRACK_CONFIG,
  cooldownSeconds: 5,
  questionTimeLimitSeconds: 0,
  winnerMode: 'top3',
  showExplanation: true,
  allowHints: true,
  streakShieldEnabled: true,
  streakShieldThreshold: 3,
  teamMode: false,
  teamCount: 2,
};

export function getTowerCheckpoints(levels: number, step: 3 | 4): number[] {
  const cps: number[] = [0];
  for (let i = step; i < levels; i += step) {
    cps.push(i);
  }
  return cps;
}

export function getHighestCheckpoint(level: number, checkpoints: number[]): number {
  let highest = 0;
  for (const cp of checkpoints) {
    if (level >= cp && cp > highest) {
      highest = cp;
    }
  }
  return highest;
}

/**
 * Builds the sector conquest graph from active question banks.
 * If only 1 topic is active, it automatically splits into 3 sub-sectors by difficulty.
 */
export function buildSectorGraph(banks: ManagedBank[], hitsRequired: 1 | 2 | 3): SectorNode[] {
  const active = banks.filter((b) => b.active && b.preguntas.length > 0);
  if (active.length === 0) return [];

  const nodes: SectorNode[] = [];
  const startId = '__start__';
  const bossId = '__boss__';

  nodes.push({
    id: startId,
    temaId: '__start__',
    titulo: 'SALIDA',
    color: '#94a3b8',
    isStart: true,
    x: 90,
    y: 230,
    hitsRequired: 0,
    nextIds: [],
    prevIds: [],
  });

  interface SectorDraft {
    id: string;
    temaId: string;
    titulo: string;
    color: string;
    filterDifficulties?: Difficulty[];
  }

  let drafts: SectorDraft[] = [];

  if (active.length === 1) {
    const bank = active[0];
    const hasFacil = bank.preguntas.some((q) => q.dificultad === 'facil');
    const hasMedia = bank.preguntas.some((q) => q.dificultad === 'media');
    const hasDificil = bank.preguntas.some((q) => q.dificultad === 'dificil');
    const shortBase = bank.titulo.replace(/\s*\[Demo\]\s*$/i, '').trim();

    if (hasFacil) {
      drafts.push({
        id: `${bank.id}-sub-facil`,
        temaId: bank.id,
        titulo: `${shortBase} · Base`,
        color: '#22c55e',
        filterDifficulties: ['facil'],
      });
    }
    if (hasMedia) {
      drafts.push({
        id: `${bank.id}-sub-media`,
        temaId: bank.id,
        titulo: `${shortBase} · Medio`,
        color: '#22d3ee',
        filterDifficulties: ['media'],
      });
    }
    if (hasDificil) {
      drafts.push({
        id: `${bank.id}-sub-dificil`,
        temaId: bank.id,
        titulo: `${shortBase} · Experto`,
        color: '#f59e0b',
        filterDifficulties: ['dificil'],
      });
    }
    if (drafts.length < 2) {
      drafts = [
        {
          id: `${bank.id}-sub-a`,
          temaId: bank.id,
          titulo: `${shortBase} · Sector A`,
          color: '#22d3ee',
        },
        {
          id: `${bank.id}-sub-b`,
          temaId: bank.id,
          titulo: `${shortBase} · Sector B`,
          color: '#f59e0b',
        },
      ];
    }
  } else {
    drafts = active.map((bank) => ({
      id: `sector-${bank.id}`,
      temaId: bank.id,
      titulo: bank.titulo.replace(/\s*\[Demo\]\s*$/i, '').trim(),
      color: bank.color,
    }));
  }

  // Distribute nodes cleanly across 1 or 2 columns between x=90 and x=910
  const count = drafts.length;
  const cols = count <= 4 ? 1 : 2;
  const sectorIds: string[] = [];

  drafts.forEach((draft, idx) => {
    let x = 500;
    let y = 230;

    if (cols === 1) {
      const span = Math.min(300, Math.max(150, (count - 1) * 115));
      const top = 230 - span / 2;
      y = count === 1 ? 230 : top + (idx * span) / (count - 1);
      // Slight gentle arc for visual clarity
      const mid = (count - 1) / 2;
      const dist = Math.abs(idx - mid);
      x = 500 - dist * 28;
    } else {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const rowsInCol = Math.ceil((count - col) / 2);
      x = col === 0 ? 360 : 640;
      const span = Math.min(310, Math.max(160, (rowsInCol - 1) * 120));
      const top = 230 - span / 2;
      y = rowsInCol === 1 ? 230 : top + (row * span) / (rowsInCol - 1);
    }

    sectorIds.push(draft.id);
    nodes.push({
      id: draft.id,
      temaId: draft.temaId,
      titulo: draft.titulo,
      color: draft.color,
      x: Math.round(x),
      y: Math.round(y),
      hitsRequired,
      filterDifficulties: draft.filterDifficulties,
      nextIds: [bossId],
      prevIds: [startId],
    });
  });

  nodes[0].nextIds = [...sectorIds];

  // Add subtle cross-links between adjacent sectors for graph topology look
  for (let i = 0; i < sectorIds.length - 1; i++) {
    const a = nodes.find((n) => n.id === sectorIds[i]);
    const b = nodes.find((n) => n.id === sectorIds[i + 1]);
    if (a && b && cols === 2 && i % 2 === 0) {
      a.nextIds.push(b.id);
    }
  }

  nodes.push({
    id: bossId,
    temaId: '__boss__',
    titulo: 'META · JEFE FINAL',
    color: '#ef4444',
    isBoss: true,
    x: 910,
    y: 230,
    hitsRequired: 1,
    nextIds: [],
    prevIds: [...sectorIds],
  });

  return nodes;
}

export function getGoalForTrack(track: TrackConfig, sectors: SectorNode[]): number {
  if (track.type === 'sprint') return track.sprintLength;
  if (track.type === 'fork') return track.forkLength;
  if (track.type === 'tower') return track.towerLevels;
  const conquerable = sectors.filter((n) => !n.isStart && !n.isBoss).length;
  return conquerable + 1; // all sectors + final boss
}

export function getSprintNodePosition(index: number, total: number, laneOffset = 0): { x: number; y: number } {
  const safeTotal = Math.max(1, total);
  const clamped = Math.max(0, Math.min(safeTotal, index));
  const t = clamped / safeTotal;
  const xStart = 76;
  const xEnd = 924;
  const x = xStart + t * (xEnd - xStart);
  // Subtle racing track S-curve
  const y = 215 + Math.sin(t * Math.PI * 2) * 58 + laneOffset;
  return { x, y };
}

export function getForkNodePosition(
  index: number,
  total: number,
  route: 'center' | 'safe' | 'risk'
): { x: number; y: number } {
  const safeTotal = Math.max(1, total);
  const clamped = Math.max(0, Math.min(safeTotal, index));
  const t = clamped / safeTotal;
  const x = 76 + t * 848;
  if (clamped === 0 || clamped === safeTotal || route === 'center') {
    return { x, y: 220 };
  }
  const offset = route === 'safe' ? -72 : 76;
  return { x, y: 220 + offset };
}

export function getTowerNodePosition(level: number, totalLevels: number, laneOffset = 0): { x: number; y: number } {
  const safeTotal = Math.max(1, totalLevels);
  const clamped = Math.max(0, Math.min(safeTotal, level));
  const t = clamped / safeTotal;
  const yBottom = 415;
  const yTop = 55;
  const y = yBottom - t * (yBottom - yTop);
  // Gentle switchback across tower width so all rungs have generous room
  const xCenter = 500 + Math.sin(t * Math.PI * 1.5) * 42 + laneOffset;
  return { x: xCenter, y };
}
