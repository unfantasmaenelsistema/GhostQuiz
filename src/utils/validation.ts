import type { Difficulty, ManagedBank, PublicPlayerSnapshot, Question, QuestionBank, TeamStats, TopicStats } from '../types';

// Excludes O, 0, I, 1 for unambiguous projector legibility
export const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const PLAYER_COLORS = [
  '#22d3ee', // cian
  '#22c55e', // verde
  '#f59e0b', // ambar
  '#f43f5e', // coral
  '#a78bfa', // lavanda
  '#38bdf8', // celeste
  '#fb7185', // rosa
  '#4ade80', // menta
  '#fbbf24', // oro
  '#2dd4bf', // turquesa
];

export const TOPIC_COLOR_PRESETS = [
  '#22d3ee',
  '#22c55e',
  '#f59e0b',
  '#ef4444',
  '#38bdf8',
  '#a78bfa',
  '#fb7185',
  '#2dd4bf',
];

export function generateRoomCode(length = 6): string {
  let code = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(length);
    crypto.getRandomValues(buf);
    for (let i = 0; i < length; i++) {
      code += ROOM_CODE_CHARS[buf[i] % ROOM_CODE_CHARS.length];
    }
    return code;
  }
  for (let i = 0; i < length; i++) {
    code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

export function isValidRoomCode(code: string): boolean {
  return /^[A-Z0-9]{4,8}$/.test(code);
}

export function formatHostPeerId(roomCode: string): string {
  const clean = normalizeRoomCode(roomCode);
  return `ghostquiz-${clean}`;
}

export function generateSessionKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function sanitizeAlias(raw: string, existingAliases: string[] = []): string {
  const trimmed = raw.trim().replace(/\s+/g, ' ').slice(0, 20);
  if (!trimmed) return '';
  const lowerSet = new Set(existingAliases.map((a) => a.toLowerCase()));
  if (!lowerSet.has(trimmed.toLowerCase())) {
    return trimmed;
  }
  let suffix = 2;
  while (lowerSet.has(`${trimmed.slice(0, 17)}-${suffix}`.toLowerCase())) {
    suffix++;
  }
  return `${trimmed.slice(0, 17)}-${suffix}`;
}

export function shuffleArray<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function readRoomCodeFromUrl(): string {
  if (typeof window === 'undefined') return '';
  const searchParams = new URLSearchParams(window.location.search);
  const fromSearch = searchParams.get('sala');
  if (fromSearch) return normalizeRoomCode(fromSearch);

  const hash = window.location.hash;
  if (hash) {
    const qIndex = hash.indexOf('?');
    if (qIndex >= 0) {
      const hashParams = new URLSearchParams(hash.slice(qIndex + 1));
      const fromHash = hashParams.get('sala');
      if (fromHash) return normalizeRoomCode(fromHash);
    }
  }
  return '';
}

export function buildShareUrl(roomCode: string): string {
  if (typeof window === 'undefined') return `?sala=${roomCode}`;
  const url = new URL(window.location.href);
  url.hash = '';
  url.searchParams.delete('autostart');
  url.searchParams.set('sala', normalizeRoomCode(roomCode));
  return url.toString();
}

export function isValidHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

export function isValidImageUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,/i.test(trimmed)) return true;
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^(\.\/|\/)/.test(trimmed)) return true;
  return false;
}

const VALID_DIFFICULTIES = new Set<Difficulty>(['facil', 'media', 'dificil']);

export interface BankValidationResult {
  ok: boolean;
  bank?: QuestionBank;
  errors: string[];
}

export function validateQuestionBank(raw: unknown): BankValidationResult {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['El archivo JSON debe contener un objeto válido en la raíz.'] };
  }

  const obj = raw as Record<string, unknown>;

  if (obj.schemaVersion !== '1.0') {
    errors.push('El campo "schemaVersion" debe ser "1.0".');
  }
  if (typeof obj.id !== 'string' || !obj.id.trim()) {
    errors.push('Falta un campo "id" válido (texto no vacío).');
  }
  if (typeof obj.titulo !== 'string' || !obj.titulo.trim()) {
    errors.push('Falta un campo "titulo" válido (texto no vacío).');
  }

  const descripcion = typeof obj.descripcion === 'string' ? obj.descripcion.trim() : '';
  const color = typeof obj.color === 'string' && isValidHexColor(obj.color) ? obj.color : '#22d3ee';

  if (!Array.isArray(obj.preguntas) || obj.preguntas.length === 0) {
    errors.push('El campo "preguntas" debe ser una lista con al menos 1 pregunta.');
    return { ok: false, errors };
  }

  const seenIds = new Set<string>();
  const preguntas: Question[] = [];

  obj.preguntas.forEach((item, idx) => {
    const label = `Pregunta #${idx + 1}`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push(`${label}: debe ser un objeto.`);
      return;
    }
    const q = item as Record<string, unknown>;

    const id = typeof q.id === 'string' ? q.id.trim() : '';
    if (!id) {
      errors.push(`${label}: falta el identificador "id".`);
    } else if (seenIds.has(id)) {
      errors.push(`${label}: el id "${id}" está duplicado dentro del tema.`);
    } else {
      seenIds.add(id);
    }

    const dificultad = q.dificultad as Difficulty;
    if (!VALID_DIFFICULTIES.has(dificultad)) {
      errors.push(`${label}: "dificultad" debe ser "facil", "media" o "dificil".`);
    }

    const enunciado = typeof q.enunciado === 'string' ? q.enunciado.trim() : '';
    if (!enunciado) {
      errors.push(`${label}: el "enunciado" no puede estar vacío.`);
    }

    if (!Array.isArray(q.opciones) || q.opciones.length < 2 || q.opciones.length > 4) {
      errors.push(`${label}: "opciones" debe tener entre 2 y 4 elementos.`);
      return;
    }

    const opciones = q.opciones.map((op) => (typeof op === 'string' ? op.trim() : ''));
    if (opciones.some((op) => !op)) {
      errors.push(`${label}: todas las opciones deben tener texto no vacío.`);
    }

    const indiceCorrecta = typeof q.indiceCorrecta === 'number' ? q.indiceCorrecta : -1;
    if (!Number.isInteger(indiceCorrecta) || indiceCorrecta < 0 || indiceCorrecta >= opciones.length) {
      errors.push(
        `${label}: "indiceCorrecta" debe ser un entero entre 0 y ${opciones.length - 1}.`
      );
    }

    const codigo =
      typeof q.codigo === 'string' && q.codigo.trim() ? q.codigo.replace(/\r\n/g, '\n').trimEnd() : undefined;

    let imagen: string | undefined;
    if (typeof q.imagen === 'string' && q.imagen.trim()) {
      if (isValidImageUrl(q.imagen)) {
        imagen = q.imagen.trim();
      } else {
        errors.push(`${label}: "imagen" debe ser una URL http(s), ruta relativa o imagen data URI válida.`);
      }
    }
    const imagenAlt =
      typeof q.imagenAlt === 'string' && q.imagenAlt.trim() ? q.imagenAlt.trim() : undefined;

    const explicacion = typeof q.explicacion === 'string' && q.explicacion.trim() ? q.explicacion.trim() : undefined;
    const pista = typeof q.pista === 'string' && q.pista.trim() ? q.pista.trim() : undefined;

    if (
      errors.length === 0 ||
      (id &&
        enunciado &&
        VALID_DIFFICULTIES.has(dificultad) &&
        opciones.every(Boolean) &&
        indiceCorrecta >= 0 &&
        indiceCorrecta < opciones.length)
    ) {
      preguntas.push({
        id: id || `q-${idx + 1}`,
        dificultad,
        enunciado,
        codigo,
        imagen,
        imagenAlt,
        opciones,
        indiceCorrecta,
        explicacion,
        pista,
      });
    }
  });

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    bank: {
      schemaVersion: '1.0',
      id: (obj.id as string).trim(),
      titulo: (obj.titulo as string).trim(),
      descripcion,
      color,
      preguntas,
    },
    errors: [],
  };
}

export function countBankDifficulties(bank: Pick<ManagedBank, 'preguntas'>): {
  facil: number;
  media: number;
  dificil: number;
  total: number;
} {
  let facil = 0;
  let media = 0;
  let dificil = 0;
  for (const q of bank.preguntas) {
    if (q.dificultad === 'facil') facil++;
    else if (q.dificultad === 'media') media++;
    else if (q.dificultad === 'dificil') dificil++;
  }
  return { facil, media, dificil, total: bank.preguntas.length };
}

export function slugifyId(text: string): string {
  const clean = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return clean || `tema-${Date.now().toString(36)}`;
}

function escapeCsvCell(value: string | number | undefined): string {
  let str = String(value ?? '');
  // Un alias como "=HYPERLINK(...)" se ejecutaría como fórmula al abrir el CSV en Excel
  if (typeof value === 'string' && /^[=+\-@\t\r]./.test(str)) str = `'${str}`;
  if (/[";\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildResultsCsv(
  players: PublicPlayerSnapshot[],
  topicStats: TopicStats[],
  teams: TeamStats[] = []
): string {
  const lines: string[] = [];
  lines.push(
    ['Posicion', 'Alias', 'Equipo', 'Progreso', 'Meta', 'Puntos', 'Bonus_rapidez', 'Aciertos', 'Fallos', 'Precision_%', 'Racha_maxima', 'Estado']
      .map(escapeCsvCell)
      .join(';')
  );

  players.forEach((p, idx) => {
    const attempts = p.correctCount + p.wrongCount;
    const acc = attempts > 0 ? Math.round((p.correctCount / attempts) * 100) : 0;
    const pos = p.rank ?? idx + 1;
    lines.push(
      [
        pos,
        p.alias,
        p.teamName ?? '-',
        p.position,
        p.goal,
        p.score,
        p.speedBonusTotal,
        p.correctCount,
        p.wrongCount,
        acc,
        p.maxStreak,
        p.status === 'finished' ? 'Meta' : 'En carrera',
      ]
        .map(escapeCsvCell)
        .join(';')
    );
  });

  if (teams.length > 0) {
    lines.push('');
    lines.push(['Ranking_Equipo', 'Equipo', 'Miembros', 'En_Meta', 'Progreso_Medio_%', 'Puntos_Totales', 'Aciertos', 'Fallos', 'Precision_%'].map(escapeCsvCell).join(';'));
    teams.forEach((t, idx) => {
      lines.push(
        [idx + 1, t.name, t.members, t.finished, t.avgProgress, t.totalScore, t.totalCorrect, t.totalWrong, t.accuracy]
          .map(escapeCsvCell)
          .join(';')
      );
    });
  }

  if (topicStats.length > 0) {
    lines.push('');
    lines.push(['Tema', 'Intentos', 'Aciertos', 'Fallos', 'Precision_%'].map(escapeCsvCell).join(';'));
    topicStats.forEach((t) => {
      lines.push([t.titulo, t.attempts, t.correct, t.wrong, t.accuracy].map(escapeCsvCell).join(';'));
    });
  }

  return lines.join('\n');
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function stripBankForExport(bank: ManagedBank): QuestionBank {
  return {
    schemaVersion: '1.0',
    id: bank.id,
    titulo: bank.titulo,
    descripcion: bank.descripcion,
    color: bank.color,
    preguntas: bank.preguntas.map((q) => {
      const clean: Question = {
        id: q.id,
        dificultad: q.dificultad,
        enunciado: q.enunciado,
        opciones: [...q.opciones],
        indiceCorrecta: q.indiceCorrecta,
      };
      if (q.codigo?.trim()) clean.codigo = q.codigo.trimEnd();
      if (q.imagen?.trim()) clean.imagen = q.imagen.trim();
      if (q.imagenAlt?.trim()) clean.imagenAlt = q.imagenAlt.trim();
      if (q.explicacion?.trim()) clean.explicacion = q.explicacion.trim();
      if (q.pista?.trim()) clean.pista = q.pista.trim();
      return clean;
    }),
  };
}

export function difficultyLabel(d: Difficulty): string {
  if (d === 'facil') return 'Fácil';
  if (d === 'media') return 'Media';
  return 'Difícil';
}

export function difficultyShort(d: Difficulty): string {
  if (d === 'facil') return 'F';
  if (d === 'media') return 'M';
  return 'D';
}
