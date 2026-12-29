import type { ClientToHostMessage } from '../types';

const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 200;
const avatar = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 8 ? v : undefined;

/**
 * Todo lo que llega de un alumno es de fiar cero: se reconstruye el mensaje campo a campo
 * y se descarta lo que no encaje, para que nadie pueda tumbar la pantalla del profesor.
 */
export function parseClientMessage(raw: unknown): ClientToHostMessage | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Record<string, unknown>;
  switch (m.type) {
    case 'join':
    case 'reconnect':
      if (!isId(m.sessionKey) || typeof m.alias !== 'string') return null;
      return {
        type: m.type,
        sessionKey: m.sessionKey,
        alias: m.alias.slice(0, 60),
        color: typeof m.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(m.color) ? m.color : undefined,
        avatarIndex: avatar(m.avatarIndex),
      };
    case 'choose':
      return {
        type: 'choose',
        route: m.route === 'safe' || m.route === 'risk' ? m.route : undefined,
        nodeId: isId(m.nodeId) ? m.nodeId : undefined,
      };
    case 'request_hint':
      return isId(m.questionId) ? { type: 'request_hint', questionId: m.questionId } : null;
    case 'answer':
      return isId(m.questionId) && isId(m.selectedOptionId)
        ? { type: 'answer', questionId: m.questionId, selectedOptionId: m.selectedOptionId }
        : null;
    case 'timeout':
      return isId(m.questionId) ? { type: 'timeout', questionId: m.questionId } : null;
    case 'request_question':
      return { type: 'request_question' };
    case 'leave':
      return { type: 'leave' };
    default:
      return null;
  }
}

/**
 * Diferencia entre el reloj del profesor y el del alumno. La muestra con menos retraso de red
 * es la mayor; si el reloj del dispositivo salta, se vuelve a empezar.
 */
export function nextClockOffset(prev: number | null, serverTime: number, now: number): number {
  const sample = serverTime - now;
  if (!Number.isFinite(sample)) return prev ?? 0;
  if (prev === null || Math.abs(sample - prev) > 2000) return sample;
  return Math.max(prev, sample);
}
