import { Flag, Shield, Trophy, Zap } from 'lucide-react';
import type { PublicPlayerSnapshot, SectorNode, TrackConfig, TrackType } from '../types';
import { getAvatarMeta } from '../utils/avatars';
import {
  getForkNodePosition,
  getSprintNodePosition,
  getTowerCheckpoints,
  getTowerNodePosition,
} from '../game/tracks';
import sprintBg from '../assets/images/track_sprint_circuit_1798555707760.jpg';
import forkBg from '../assets/images/track_fork_valley_1798555709306.jpg';
import sectorsBg from '../assets/images/track_sectors_archipelago_1798555710604.jpg';
import towerBg from '../assets/images/track_tower_alpine_1798555709827.jpg';

const TRACK_IMAGES: Record<TrackType, string> = {
  sprint: sprintBg,
  fork: forkBg,
  sectors: sectorsBg,
  tower: towerBg,
};

interface TrackThumbnailProps {
  type: TrackType;
  active?: boolean;
}

export function TrackThumbnail({ type, active = false }: TrackThumbnailProps) {
  const accent = active ? '#22d3ee' : '#cbd5e1';
  const borderColor = active ? '#22d3ee' : '#24324d';

  return (
    <div
      className="relative w-full h-20 rounded-lg overflow-hidden border transition-colors"
      style={{ borderColor }}
    >
      <img
        src={TRACK_IMAGES[type]}
        alt=""
        referrerPolicy="no-referrer"
        className={`absolute inset-0 w-full h-full object-cover transition-transform duration-300 ${
          active ? 'scale-[1.03] brightness-90' : 'brightness-[0.68] saturate-[0.88]'
        }`}
      />
      <div
        className={`absolute inset-0 transition-opacity ${
          active
            ? 'bg-gradient-to-t from-slate-950/75 via-slate-950/25 to-slate-950/35'
            : 'bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-slate-950/50'
        }`}
      />
      <svg
        viewBox="0 0 180 76"
        className="relative z-10 w-full h-full block"
        aria-hidden="true"
      >
        {type === 'sprint' && (
          <>
            <path
              d="M 16 48 C 56 14, 124 68, 164 28"
              fill="none"
              stroke="#090d16"
              strokeOpacity="0.65"
              strokeWidth="13"
              strokeLinecap="round"
            />
            <path
              d="M 16 48 C 56 14, 124 68, 164 28"
              fill="none"
              stroke="#ef4444"
              strokeWidth="11"
              strokeDasharray="6 6"
              strokeLinecap="round"
              opacity={active ? 0.9 : 0.6}
            />
            <path
              d="M 16 48 C 56 14, 124 68, 164 28"
              fill="none"
              stroke="#1e293b"
              strokeWidth="8.5"
              strokeLinecap="round"
            />
            <path
              d="M 16 48 C 56 14, 124 68, 164 28"
              fill="none"
              stroke={accent}
              strokeWidth="1.6"
              strokeDasharray="5 5"
              strokeLinecap="round"
            />
            <circle cx="16" cy="48" r="4" fill="#f8fafc" stroke="#090d16" strokeWidth="1.5" />
            <circle cx="164" cy="28" r="5" fill="#22c55e" stroke="#f8fafc" strokeWidth="1.6" />
          </>
        )}
        {type === 'fork' && (
          <>
            <path
              d="M 18 38 C 52 38, 56 18, 90 18 C 124 18, 128 38, 162 38"
              fill="none"
              stroke="#090d16"
              strokeWidth="8"
              strokeOpacity="0.6"
              strokeLinecap="round"
            />
            <path
              d="M 18 38 C 52 38, 56 18, 90 18 C 124 18, 128 38, 162 38"
              fill="none"
              stroke="#22c55e"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              d="M 18 38 C 52 38, 56 58, 90 58 C 124 58, 128 38, 162 38"
              fill="none"
              stroke="#090d16"
              strokeWidth="8"
              strokeOpacity="0.6"
              strokeLinecap="round"
            />
            <path
              d="M 18 38 C 52 38, 56 58, 90 58 C 124 58, 128 38, 162 38"
              fill="none"
              stroke="#f59e0b"
              strokeWidth="3"
              strokeDasharray="5 4"
              strokeLinecap="round"
            />
            <circle cx="18" cy="38" r="4.5" fill="#f8fafc" stroke="#090d16" strokeWidth="1.5" />
            <circle cx="90" cy="18" r="4" fill="#22c55e" stroke="#090d16" strokeWidth="1.2" />
            <circle cx="90" cy="58" r="4" fill="#f59e0b" stroke="#090d16" strokeWidth="1.2" />
            <circle cx="162" cy="38" r="5" fill="#22c55e" stroke="#f8fafc" strokeWidth="1.5" />
          </>
        )}
        {type === 'sectors' && (
          <>
            <line x1="26" y1="38" x2="72" y2="20" stroke="#e2e8f0" strokeOpacity="0.55" strokeWidth="1.8" />
            <line x1="26" y1="38" x2="72" y2="56" stroke="#e2e8f0" strokeOpacity="0.55" strokeWidth="1.8" />
            <line x1="72" y1="20" x2="116" y2="38" stroke="#e2e8f0" strokeOpacity="0.55" strokeWidth="1.8" />
            <line x1="72" y1="56" x2="116" y2="38" stroke="#e2e8f0" strokeOpacity="0.55" strokeWidth="1.8" />
            <line x1="116" y1="38" x2="154" y2="38" stroke="#ef4444" strokeWidth="1.8" strokeDasharray="3 3" />
            <circle cx="26" cy="38" r="5" fill="#0f172a" stroke="#f8fafc" strokeWidth="1.8" />
            <circle cx="72" cy="20" r="6.5" fill="#0f172a" stroke="#22d3ee" strokeWidth="2.2" />
            <circle cx="72" cy="56" r="6.5" fill="#0f172a" stroke="#22c55e" strokeWidth="2.2" />
            <circle cx="116" cy="38" r="6.5" fill="#0f172a" stroke="#f59e0b" strokeWidth="2.2" />
            <polygon points="154,29 162,38 154,47 146,38" fill="#991b1b" stroke="#fca5a5" strokeWidth="1.5" />
          </>
        )}
        {type === 'tower' && (
          <>
            <path
              d="M 90 64 L 90 15"
              stroke="#e2e8f0"
              strokeOpacity="0.45"
              strokeWidth="2"
              strokeDasharray="3 3"
            />
            {[62, 51, 40, 29, 17].map((y, idx) => {
              const isCk = idx === 2;
              const isTop = idx === 4;
              const w = isTop ? 40 : isCk ? 64 : 46;
              return (
                <g key={idx}>
                  <rect
                    x={90 - w / 2}
                    y={y}
                    width={w}
                    height={isTop || isCk ? 5 : 3.5}
                    rx="2"
                    fill={isTop ? '#22c55e' : isCk ? '#f59e0b' : '#cbd5e1'}
                    stroke="#090d16"
                    strokeWidth="0.9"
                  />
                </g>
              );
            })}
            <circle cx="90" cy="11" r="4" fill="#22c55e" stroke="#f8fafc" strokeWidth="1.3" />
          </>
        )}
      </svg>
    </div>
  );
}

interface TrackMapProps {
  track: TrackConfig;
  sectors: SectorNode[];
  players: PublicPlayerSnapshot[];
  highlightPlayerId?: string;
  compact?: boolean;
  fullscreen?: boolean;
  interactiveNodes?: boolean;
  onSelectSector?: (nodeId: string) => void;
}

function renderCheckeredGate(x: number, y: number, angleDeg = 0) {
  const cols = 2;
  const rows = 8;
  const cell = 6;
  const w = cols * cell;
  const h = rows * cell;
  return (
    <g transform={`translate(${x}, ${y}) rotate(${angleDeg})`}>
      <rect x={-w / 2 - 2} y={-h / 2 - 2} width={w + 4} height={h + 4} rx="3" fill="#090d16" stroke="#22c55e" strokeWidth="1.8" />
      {Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => (
          <rect
            key={`${r}-${c}`}
            x={-w / 2 + c * cell}
            y={-h / 2 + r * cell}
            width={cell}
            height={cell}
            fill={(r + c) % 2 === 0 ? '#f8fafc' : '#0f172a'}
          />
        ))
      )}
    </g>
  );
}

function PlayerToken({
  player,
  x,
  y,
  radius,
  isHighlighted,
  isLeader,
  compact,
}: {
  player: PublicPlayerSnapshot;
  x: number;
  y: number;
  radius: number;
  isHighlighted: boolean;
  isLeader: boolean;
  compact: boolean;
}) {
  const ringColor = isHighlighted
    ? '#ffffff'
    : player.hasShield
    ? '#22d3ee'
    : player.teamColor
    ? player.teamColor
    : '#090d16';

  const avatar = getAvatarMeta(player.avatarIndex);
  const iconScale = (radius * 1.18) / 24;

  return (
    <g
      className="race-token"
      style={{ transform: `translate(${x}px, ${y}px)` }}
    >
      {/* Contact ground shadow */}
      <ellipse cx="0" cy={radius + 2} rx={radius * 0.85} ry={radius * 0.34} fill="#020617" opacity="0.65" />

      {/* Active Streak Shield Aura */}
      {player.hasShield && (
        <circle
          r={radius + (isLeader ? 10 : 6)}
          fill="none"
          stroke="#22d3ee"
          strokeWidth="2"
          opacity="0.85"
        />
      )}

      {/* Leader golden halo */}
      {isLeader && (
        <circle
          r={radius + 6}
          fill="none"
          stroke="#fbbf24"
          strokeWidth="2.2"
          strokeDasharray="5 3"
          className="beacon-pulse"
        />
      )}

      {/* Metallic outer puck rim */}
      <circle
        r={radius + 2}
        fill="#0b1120"
        stroke={ringColor}
        strokeWidth={isHighlighted || player.hasShield ? 2.8 : player.teamColor ? 2.4 : 1.5}
        opacity={player.connected ? 1 : 0.5}
      />

      {/* Main glossy token disc */}
      <circle
        r={radius - 0.5}
        fill={player.color}
        opacity={player.connected ? 1 : 0.48}
      />

      {/* Subtle top specular arc */}
      <path
        d={`M ${-radius * 0.62} ${-radius * 0.36} A ${radius * 0.72} ${radius * 0.68} 0 0 1 ${radius * 0.62} ${-radius * 0.36}`}
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.42"
        strokeWidth="2.2"
        strokeLinecap="round"
      />

      {/* Crisp Avatar Vector Icon */}
      <g
        transform={`translate(${-12 * iconScale}, ${-12 * iconScale}) scale(${iconScale})`}
        fill="none"
        stroke="#05080f"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={player.connected ? 1 : 0.6}
      >
        {avatar.svgPaths.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>

      {/* Leader tiny crown badge */}
      {isLeader && (
        <g transform={`translate(${radius - 2}, ${-radius + 1})`}>
          <circle r="7.5" fill="#f59e0b" stroke="#090d16" strokeWidth="1.5" />
          <text y="3" textAnchor="middle" fill="#090d16" fontSize="8" fontWeight="900" className="font-mono">
            1
          </text>
        </g>
      )}

      {/* Floating name label */}
      {!compact && (
        <g transform={`translate(0, ${-radius - 11})`}>
          <rect
            x={-Math.max(28, player.alias.length * 3.8)}
            y={-12}
            width={Math.max(56, player.alias.length * 7.6)}
            height={16}
            rx="4.5"
            fill="#090d16"
            fillOpacity="0.9"
            stroke={isLeader ? '#fbbf24' : player.teamColor ?? '#334155'}
            strokeWidth="1.1"
          />
          <text
            y={-0.5}
            textAnchor="middle"
            fill={isLeader ? '#fde68a' : '#f1f5f9'}
            fontSize="10"
            fontWeight="600"
          >
            {player.alias.length > 11 ? `${player.alias.slice(0, 10)}…` : player.alias}
          </text>
        </g>
      )}
    </g>
  );
}

export function LiveTrackMap({
  track,
  sectors,
  players,
  highlightPlayerId,
  compact = false,
  fullscreen = false,
  interactiveNodes = false,
  onSelectSector,
}: TrackMapProps) {
  const heightClass = (normal: string, compactClass: string) =>
    compact ? compactClass : fullscreen ? 'max-h-[76vh]' : normal;
  const leaderId =
    players.length > 0 && players[0].position > 0 ? players[0].playerId : undefined;

  if (track.type === 'sprint') {
    const total = track.sprintLength;
    const pathPoints = Array.from({ length: 65 }, (_, i) => {
      const p = getSprintNodePosition((i / 64) * total, total, 0);
      return `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    }).join(' ');

    const startPt = getSprintNodePosition(0, total, 0);
    const finishPt = getSprintNodePosition(total, total, 0);
    const prevFinishPt = getSprintNodePosition(Math.max(0, total - 0.15), total, 0);
    const finishAngle = (Math.atan2(finishPt.y - prevFinishPt.y, finishPt.x - prevFinishPt.x) * 180) / Math.PI;

    // Group players by position to prevent token overlap
    const buckets = new Map<number, PublicPlayerSnapshot[]>();
    players.forEach((p) => {
      const key = Math.min(total, Math.max(0, p.position));
      const list = buckets.get(key) ?? [];
      list.push(p);
      buckets.set(key, list);
    });

    return (
      <div
        className="w-full rounded-xl overflow-hidden border border-slate-700/80 shadow-2xl"
        data-testid="track-map-sprint"
      >
        <svg viewBox="0 0 1000 390" className={`w-full ${heightClass('max-h-[440px]', 'max-h-44')} block`}>
          <defs>
            <clipPath id="sprintClip">
              <rect x="0" y="0" width="1000" height="390" rx="12" />
            </clipPath>
            <radialGradient id="sprintVignette" cx="50%" cy="50%" r="65%">
              <stop offset="0%" stopColor="#090d16" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#05080f" stopOpacity="0.72" />
            </radialGradient>
            <radialGradient id="finishGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#22c55e" stopOpacity="0.62" />
              <stop offset="55%" stopColor="#22c55e" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#22c55e" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="sprintAsphalt" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#1e2430" />
              <stop offset="50%" stopColor="#262e3d" />
              <stop offset="100%" stopColor="#1a2630" />
            </linearGradient>
            <filter id="trackShadow" x="-10%" y="-20%" width="120%" height="140%">
              <feDropShadow dx="0" dy="8" stdDeviation="6" floodColor="#020617" floodOpacity="0.82" />
            </filter>
          </defs>

          <g clipPath="url(#sprintClip)">
            {/* Realistic aerial racing circuit photo */}
            <image
              href={sprintBg}
              x="0"
              y="0"
              width="1000"
              height="390"
              preserveAspectRatio="xMidYMid slice"
              opacity="0.92"
            />
            <rect x="0" y="0" width="1000" height="390" fill="url(#sprintVignette)" />
            <rect x="0" y="0" width="1000" height="390" fill="#090d16" opacity="0.24" />

            {/* Layered asphalt circuit */}
            <g filter="url(#trackShadow)">
              {/* Outer gravel shoulder */}
              <path d={pathPoints} fill="none" stroke="#3f464e" strokeWidth="76" strokeLinecap="round" opacity="0.45" />
              {/* Motorsport red/white rumble curbs */}
              <path d={pathPoints} fill="none" stroke="#f8fafc" strokeWidth="64" strokeLinecap="round" />
              <path d={pathPoints} fill="none" stroke="#dc2626" strokeWidth="64" strokeDasharray="18 18" strokeLinecap="butt" />
              {/* Main dark asphalt tarmac */}
              <path d={pathPoints} fill="none" stroke="url(#sprintAsphalt)" strokeWidth="52" strokeLinecap="round" />
              {/* Subtle tire-wear racing groove */}
              <path d={pathPoints} fill="none" stroke="#0b0f18" strokeWidth="26" strokeLinecap="round" opacity="0.38" />
            </g>

            {/* White lane edges & glowing center line */}
            <path d={pathPoints} fill="none" stroke="#cbd5e1" strokeWidth="44" strokeLinecap="round" opacity="0.1" />
            <path d={pathPoints} fill="none" stroke="#22d3ee" strokeWidth="2.4" strokeDasharray="12 12" opacity="0.8" />

            {/* Start line marker */}
            <circle cx={startPt.x} cy={startPt.y} r="22" fill="#0f172a" stroke="#f8fafc" strokeWidth="2.5" opacity="0.92" />
            <text
              x={startPt.x}
              y={startPt.y + 4}
              textAnchor="middle"
              fill="#f8fafc"
              fontSize="10"
              fontWeight="700"
              className="font-mono"
            >
              INI
            </text>

            {/* Intermediate tarmac distance markers */}
            {Array.from({ length: Math.max(0, total - 1) }, (_, idx) => {
              const i = idx + 1;
              const pt = getSprintNodePosition(i, total, 0);
              return (
                <g key={i}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={compact ? 6 : 11.5}
                    fill="#090d16"
                    fillOpacity="0.88"
                    stroke="#64748b"
                    strokeWidth="1.5"
                  />
                  {!compact && (
                    <text
                      x={pt.x}
                      y={pt.y + 3.5}
                      textAnchor="middle"
                      fill="#e2e8f0"
                      fontSize="10"
                      fontWeight="600"
                      className="font-mono"
                    >
                      {i}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Checkered finish gantry */}
            <circle
              cx={finishPt.x}
              cy={finishPt.y}
              r="38"
              fill="url(#finishGlow)"
              className="beacon-pulse"
            />
            {renderCheckeredGate(finishPt.x, finishPt.y, finishAngle)}
            {!compact && (
              <g transform={`translate(${finishPt.x}, ${finishPt.y + 40})`}>
                <rect x="-28" y="-10" width="56" height="18" rx="4" fill="#052e16" stroke="#22c55e" strokeWidth="1.4" />
                <text y="3" textAnchor="middle" fill="#86efac" fontSize="10.5" fontWeight="700" className="font-mono">
                  META
                </text>
              </g>
            )}

            {/* Players */}
            {Array.from(buckets.entries()).map(([pos, list]) => {
              const base = getSprintNodePosition(pos, total, 0);
              return list.map((p, idx) => {
                const cols = Math.min(3, list.length);
                const col = idx % cols;
                const row = Math.floor(idx / cols);
                const dx = (col - (cols - 1) / 2) * 34;
                const dy = -42 - row * 36;
                return (
                  <PlayerToken
                    key={p.playerId}
                    player={p}
                    x={base.x + dx}
                    y={base.y + dy}
                    radius={highlightPlayerId === p.playerId ? 16 : compact ? 12.5 : 14.5}
                    isHighlighted={highlightPlayerId === p.playerId}
                    isLeader={leaderId === p.playerId && !compact}
                    compact={compact}
                  />
                );
              });
            })}

            {!compact && (
              <g transform="translate(26, 356)">
                <rect x="0" y="-14" width="288" height="24" rx="6" fill="#090d16" fillOpacity="0.82" stroke="#334155" strokeWidth="1" />
                <text x="12" y="2" fill="#cbd5e1" fontSize="10.5" fontWeight="600" className="font-mono">
                  {`CIRCUITO DE ${total} CASILLAS · +1 POR ACIERTO`}
                </text>
              </g>
            )}
          </g>
        </svg>
      </div>
    );
  }

  if (track.type === 'fork') {
    const total = track.forkLength;
    const safePts = Array.from({ length: total + 1 }, (_, i) =>
      getForkNodePosition(i, total, 'safe')
    );
    const riskPts = Array.from({ length: total + 1 }, (_, i) =>
      getForkNodePosition(i, total, 'risk')
    );

    const safeLine = safePts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
    const riskLine = riskPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');

    const buckets = new Map<string, PublicPlayerSnapshot[]>();
    players.forEach((p) => {
      const route = p.position === 0 || p.position >= total ? 'center' : p.lastRoute ?? 'safe';
      const key = `${Math.min(total, p.position)}:${route}`;
      const list = buckets.get(key) ?? [];
      list.push(p);
      buckets.set(key, list);
    });

    const startPt = getForkNodePosition(0, total, 'center');
    const finishPt = getForkNodePosition(total, total, 'center');

    return (
      <div
        className="w-full rounded-xl overflow-hidden border border-slate-700/80 shadow-2xl"
        data-testid="track-map-fork"
      >
        <svg viewBox="0 0 1000 390" className={`w-full ${heightClass('max-h-[440px]', 'max-h-44')} block`}>
          <defs>
            <clipPath id="forkClip">
              <rect x="0" y="0" width="1000" height="390" rx="12" />
            </clipPath>
            <radialGradient id="forkFinishGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#22c55e" stopOpacity="0.62" />
              <stop offset="55%" stopColor="#22c55e" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#22c55e" stopOpacity="0" />
            </radialGradient>
            <filter id="forkShadow" x="-10%" y="-20%" width="120%" height="140%">
              <feDropShadow dx="0" dy="6" stdDeviation="5" floodColor="#020617" floodOpacity="0.85" />
            </filter>
          </defs>

          <g clipPath="url(#forkClip)">
            {/* Realistic split valley aerial photograph */}
            <image
              href={forkBg}
              x="0"
              y="0"
              width="1000"
              height="390"
              preserveAspectRatio="xMidYMid slice"
              opacity="0.92"
            />
            <rect x="0" y="0" width="1000" height="390" fill="#05080f" opacity="0.34" />

            {/* Safe Upper Forest Road */}
            <g filter="url(#forkShadow)">
              <path d={safeLine} fill="none" stroke="#14532d" strokeWidth="46" strokeLinejoin="round" strokeLinecap="round" opacity="0.65" />
              <path d={safeLine} fill="none" stroke="#1f2937" strokeWidth="34" strokeLinejoin="round" strokeLinecap="round" />
              <path d={safeLine} fill="none" stroke="#4ade80" strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round" />
            </g>

            {/* Risk Lower Canyon Road */}
            <g filter="url(#forkShadow)">
              <path d={riskLine} fill="none" stroke="#7c2d12" strokeWidth="46" strokeLinejoin="round" strokeLinecap="round" opacity="0.65" />
              <path d={riskLine} fill="none" stroke="#1c1917" strokeWidth="34" strokeLinejoin="round" strokeLinecap="round" />
              <path d={riskLine} fill="none" stroke="#fbbf24" strokeWidth="2.8" strokeDasharray="10 7" strokeLinejoin="round" strokeLinecap="round" />
            </g>

            {/* High-contrast Route Legends */}
            {!compact && (
              <>
                <g transform="translate(500, 74)">
                  <rect x="-152" y="-14" width="304" height="24" rx="6" fill="#052e16" fillOpacity="0.9" stroke="#22c55e" strokeWidth="1.2" />
                  <text y="2" textAnchor="middle" fill="#86efac" fontSize="11.5" fontWeight="700" className="font-mono">
                    RUTA SEGURA · FÁCIL / MEDIA (+1)
                  </text>
                </g>
                <g transform="translate(500, 344)">
                  <rect x="-210" y="-14" width="420" height="24" rx="6" fill="#451a03" fillOpacity="0.9" stroke="#f59e0b" strokeWidth="1.2" />
                  <text y="2" textAnchor="middle" fill="#fde68a" fontSize="11.5" fontWeight="700" className="font-mono">
                    {`ATAJO DE RIESGO · DIFÍCIL (+2 · 2x ESPERA${track.forkRiskPenaltyBack ? ' · -1' : ''})`}
                  </text>
                </g>
              </>
            )}

            {/* Start Stone Plateau */}
            <circle cx={startPt.x} cy={startPt.y} r="27" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2.5" />
            <text x={startPt.x} y={startPt.y + 4} textAnchor="middle" fill="#f8fafc" fontSize="9.5" fontWeight="700" className="font-mono">
              SALIDA
            </text>

            {/* Intermediate Route Check Nodes */}
            {Array.from({ length: total - 1 }, (_, idx) => {
              const i = idx + 1;
              const sp = getForkNodePosition(i, total, 'safe');
              const rp = getForkNodePosition(i, total, 'risk');
              return (
                <g key={i}>
                  <circle cx={sp.x} cy={sp.y} r={compact ? 8 : 11.5} fill="#052e16" stroke="#4ade80" strokeWidth="2" />
                  <circle cx={rp.x} cy={rp.y} r={compact ? 8 : 11.5} fill="#451a03" stroke="#fbbf24" strokeWidth="2" />
                  {!compact && (
                    <>
                      <text x={sp.x} y={sp.y + 3.5} textAnchor="middle" fill="#dcfce7" fontSize="9.5" fontWeight="700" className="font-mono">{i}</text>
                      <text x={rp.x} y={rp.y + 3.5} textAnchor="middle" fill="#fef3c7" fontSize="9.5" fontWeight="700" className="font-mono">{i}</text>
                    </>
                  )}
                </g>
              );
            })}

            {/* Finish Gate */}
            <circle cx={finishPt.x} cy={finishPt.y} r="38" fill="url(#forkFinishGlow)" className="beacon-pulse" />
            {renderCheckeredGate(finishPt.x, finishPt.y, 0)}
            {!compact && (
              <g transform={`translate(${finishPt.x}, ${finishPt.y + 38})`}>
                <rect x="-28" y="-10" width="56" height="18" rx="4" fill="#052e16" stroke="#22c55e" strokeWidth="1.4" />
                <text y="3" textAnchor="middle" fill="#86efac" fontSize="10.5" fontWeight="700" className="font-mono">
                  META
                </text>
              </g>
            )}

            {/* Players */}
            {Array.from(buckets.entries()).map(([key, list]) => {
              const [posStr, route] = key.split(':') as [string, 'center' | 'safe' | 'risk'];
              const base = getForkNodePosition(Number(posStr), total, route);
              return list.map((p, idx) => {
                const dx = (idx - (list.length - 1) / 2) * 28;
                const dy = route === 'risk' ? -30 : -34;
                return (
                  <PlayerToken
                    key={p.playerId}
                    player={p}
                    x={base.x + dx}
                    y={base.y + dy}
                    radius={highlightPlayerId === p.playerId ? 15.5 : compact ? 12 : 13.5}
                    isHighlighted={highlightPlayerId === p.playerId}
                    isLeader={leaderId === p.playerId && !compact}
                    compact={compact}
                  />
                );
              });
            })}
          </g>
        </svg>
      </div>
    );
  }

  if (track.type === 'sectors') {
    const me = highlightPlayerId ? players.find((p) => p.playerId === highlightPlayerId) : undefined;
    const nodeMap = new Map(sectors.map((n) => [n.id, n]));

    return (
      <div
        className="w-full rounded-xl overflow-hidden border border-slate-700/80 shadow-2xl"
        data-testid="track-map-sectors"
      >
        <svg viewBox="0 0 1000 460" className={`w-full ${heightClass('max-h-[460px]', 'max-h-56')} block`}>
          <defs>
            <clipPath id="sectorsClip">
              <rect x="0" y="0" width="1000" height="460" rx="12" />
            </clipPath>
            <radialGradient id="sectorsVignette" cx="50%" cy="50%" r="65%">
              <stop offset="0%" stopColor="#090d16" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#020617" stopOpacity="0.72" />
            </radialGradient>
            <filter id="nodeShadow" x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="8" stdDeviation="6" floodColor="#020617" floodOpacity="0.88" />
            </filter>
          </defs>

          <g clipPath="url(#sectorsClip)">
            {/* Realistic archipelago night satellite view */}
            <image
              href={sectorsBg}
              x="0"
              y="0"
              width="1000"
              height="460"
              preserveAspectRatio="xMidYMid slice"
              opacity="0.95"
            />
            <rect x="0" y="0" width="1000" height="460" fill="url(#sectorsVignette)" />

            {/* Illuminated Causeway Bridges */}
            {sectors.map((node) =>
              node.nextIds.map((targetId) => {
                const target = nodeMap.get(targetId);
                if (!target) return null;
                const isConqueredEdge =
                  me?.conqueredNodes.includes(node.id) || (node.isStart && me && me.conqueredNodes.length > 0);
                return (
                  <g key={`${node.id}-${targetId}`}>
                    {/* Bridge shadow on water */}
                    <line
                      x1={node.x}
                      y1={node.y + 4}
                      x2={target.x}
                      y2={target.y + 4}
                      stroke="#020617"
                      strokeWidth="9"
                      strokeOpacity="0.55"
                    />
                    {/* Causeway deck */}
                    <line
                      x1={node.x}
                      y1={node.y}
                      x2={target.x}
                      y2={target.y}
                      stroke={target.isBoss && (!me || me.bossUnlocked) ? '#7f1d1d' : '#1e293b'}
                      strokeWidth="6"
                    />
                    {/* Glowing guide rail */}
                    <line
                      x1={node.x}
                      y1={node.y}
                      x2={target.x}
                      y2={target.y}
                      stroke={
                        isConqueredEdge
                          ? '#22d3ee'
                          : target.isBoss
                          ? '#f87171'
                          : '#94a3b8'
                      }
                      strokeWidth={isConqueredEdge ? 2.5 : 1.6}
                      strokeDasharray={target.isBoss ? '7 6' : '3 6'}
                      opacity={target.isBoss && me && !me.bossUnlocked ? 0.35 : 0.9}
                    />
                  </g>
                );
              })
            )}

            {/* Fortified Island Sector Nodes */}
            {sectors.map((node) => {
              const conqueredByMe = Boolean(me?.conqueredNodes.includes(node.id));
              const myHits = me?.sectorProgress[node.id] ?? 0;
              const isSelectable =
                interactiveNodes &&
                onSelectSector &&
                !node.isStart &&
                ((node.isBoss && Boolean(me?.bossUnlocked)) || (!node.isBoss && !conqueredByMe));

              const r = node.isBoss ? 44 : node.isStart ? 32 : 38;
              const strokeColor = node.isStart
                ? '#e2e8f0'
                : node.isBoss
                ? me?.bossUnlocked
                  ? '#ef4444'
                  : '#64748b'
                : node.color;
              const fillColor = node.isStart
                ? '#0f172a'
                : node.isBoss
                ? me?.bossUnlocked
                  ? '#7f1d1d'
                  : '#141b2b'
                : conqueredByMe
                ? node.color
                : '#0b1220';

              const conquerCount = !node.isStart && !node.isBoss
                ? players.filter((p) => p.conqueredNodes.includes(node.id)).length
                : 0;

              const progressRatio = node.hitsRequired > 0 ? Math.min(1, myHits / node.hitsRequired) : 0;
              const circum = 2 * Math.PI * (r - 5);
              const dashOffset = circum * (1 - progressRatio);
              const shortTitle = node.titulo.length > 22 ? `${node.titulo.slice(0, 20)}…` : node.titulo;
              const labelW = Math.max(88, shortTitle.length * 6.8 + 18);

              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  filter="url(#nodeShadow)"
                  className={isSelectable ? 'cursor-pointer' : undefined}
                  onClick={isSelectable ? () => onSelectSector?.(node.id) : undefined}
                >
                  {/* Ambient beacon ring for selectable or unlocked boss */}
                  {(isSelectable || (node.isBoss && !me && players.some((p) => p.bossUnlocked))) && (
                    <circle
                      r={r + 10}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth="2.5"
                      strokeDasharray="8 5"
                      className="beacon-pulse"
                    />
                  )}

                  {/* Outer island rock pedestal */}
                  <circle r={r + 3} fill="#090d16" fillOpacity="0.92" stroke="#334155" strokeWidth="1.5" />

                  {/* Core node fill */}
                  <circle
                    r={r}
                    fill={fillColor}
                    stroke={strokeColor}
                    strokeWidth={conqueredByMe || isSelectable ? 3.5 : 2.5}
                  />

                  {/* Sector radial progress ring for student view */}
                  {me && !node.isStart && !node.isBoss && !conqueredByMe && myHits > 0 && (
                    <circle
                      r={r - 5}
                      fill="none"
                      stroke={node.color}
                      strokeWidth="4"
                      strokeDasharray={circum}
                      strokeDashoffset={dashOffset}
                      strokeLinecap="round"
                      transform="rotate(-90)"
                    />
                  )}

                  <text
                    y={node.isStart ? 4 : -4}
                    textAnchor="middle"
                    fill={conqueredByMe && !node.isBoss ? '#05080f' : '#f8fafc'}
                    fontSize={node.isBoss ? 12 : node.isStart ? 10.5 : 12}
                    fontWeight="800"
                    className="font-mono"
                  >
                    {node.isStart
                      ? 'SALIDA'
                      : node.isBoss
                      ? 'JEFE'
                      : me
                      ? `${myHits}/${node.hitsRequired}`
                      : `${conquerCount} OK`}
                  </text>
                  {!node.isStart && !node.isBoss && (
                    <text
                      y={13}
                      textAnchor="middle"
                      fill={conqueredByMe ? '#05080f' : '#cbd5e1'}
                      fontSize="10"
                      fontWeight="600"
                      className="font-mono"
                    >
                      {me ? (conqueredByMe ? 'LISTO' : `${conquerCount} OK`) : `Meta ${node.hitsRequired}`}
                    </text>
                  )}
                  {node.isBoss && (
                    <text y={12} textAnchor="middle" fill={me?.bossUnlocked ? '#fecaca' : '#94a3b8'} fontSize="9.5" fontWeight="700" className="font-mono">
                      {me ? (me.bossUnlocked ? 'FINAL' : 'BLOQ.') : 'FINAL'}
                    </text>
                  )}

                  {/* Crisp backed nameplate over dark ocean water */}
                  {!node.isStart && (
                    <g transform={`translate(0, ${r + 18})`}>
                      <rect
                        x={-labelW / 2}
                        y="-12"
                        width={labelW}
                        height="20"
                        rx="5"
                        fill="#05080f"
                        fillOpacity="0.88"
                        stroke={node.isBoss ? '#ef4444' : '#334155'}
                        strokeWidth="1"
                      />
                      <text
                        y="2"
                        textAnchor="middle"
                        fill={node.isBoss ? '#fecaca' : '#e2e8f0'}
                        fontSize={compact ? 10.5 : 11.5}
                        fontWeight="600"
                      >
                        {shortTitle}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Player Tokens orbiting target island */}
            {players.map((p, globalIdx) => {
              const targetId = p.status === 'finished' ? '__boss__' : p.activeNodeId ?? '__start__';
              const targetNode = nodeMap.get(targetId) ?? sectors[0];
              if (!targetNode) return null;
              const angle = ((globalIdx % 8) / 8) * Math.PI * 2;
              const dist = targetNode.isStart ? 46 : 52;
              return (
                <PlayerToken
                  key={p.playerId}
                  player={p}
                  x={targetNode.x + Math.cos(angle) * dist}
                  y={targetNode.y + Math.sin(angle) * dist}
                  radius={highlightPlayerId === p.playerId ? 13 : 11}
                  isHighlighted={highlightPlayerId === p.playerId}
                  isLeader={false}
                  compact={true}
                />
              );
            })}
          </g>
        </svg>
      </div>
    );
  }

  // TOWER MODE (Ascenso Alpino con Checkpoints)
  const totalLevels = track.towerLevels;
  const checkpoints = getTowerCheckpoints(totalLevels, track.towerCheckpointStep);
  const buckets = new Map<number, PublicPlayerSnapshot[]>();
  players.forEach((p) => {
    const lvl = Math.min(totalLevels, Math.max(0, p.position));
    const list = buckets.get(lvl) ?? [];
    list.push(p);
    buckets.set(lvl, list);
  });

  const spinePath = Array.from({ length: totalLevels + 1 }, (_, lvl) => {
    const pt = getTowerNodePosition(lvl, totalLevels, 0);
    return `${lvl === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
  }).join(' ');
  const summitPt = getTowerNodePosition(totalLevels, totalLevels, 0);

  return (
    <div
      className="w-full rounded-xl overflow-hidden border border-slate-700/80 shadow-2xl"
      data-testid="track-map-tower"
    >
      <svg viewBox="0 0 1000 465" className={`w-full ${heightClass('max-h-[465px]', 'max-h-56')} block`}>
        <defs>
          <clipPath id="towerClip">
            <rect x="0" y="0" width="1000" height="465" rx="12" />
          </clipPath>
          <linearGradient id="towerScrim" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#05080f" stopOpacity="0.22" />
            <stop offset="55%" stopColor="#05080f" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#05080f" stopOpacity="0.64" />
          </linearGradient>
          <radialGradient id="summitGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#4ade80" stopOpacity="0.58" />
            <stop offset="55%" stopColor="#22c55e" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#22c55e" stopOpacity="0" />
          </radialGradient>
          <filter id="ledgeShadow" x="-15%" y="-30%" width="130%" height="180%">
            <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#020617" floodOpacity="0.9" />
          </filter>
        </defs>

        <g clipPath="url(#towerClip)">
          {/* Dramatic alpine granite peak at twilight */}
          <image
            href={towerBg}
            x="0"
            y="0"
            width="1000"
            height="465"
            preserveAspectRatio="xMidYMid slice"
            opacity="0.95"
          />
          <rect x="0" y="0" width="1000" height="465" fill="url(#towerScrim)" />

          {/* Bolted Alpine Climbing Cable */}
          <path d={spinePath} fill="none" stroke="#05080f" strokeOpacity="0.7" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" />
          <path d={spinePath} fill="none" stroke="#cbd5e1" strokeOpacity="0.55" strokeWidth="3.5" strokeDasharray="8 6" strokeLinecap="round" strokeLinejoin="round" />

          {/* Summit Beacon Glow & Flag */}
          <circle cx={summitPt.x} cy={summitPt.y - 12} r="58" fill="url(#summitGlow)" className="beacon-pulse" />
          <g transform={`translate(${summitPt.x}, ${summitPt.y - 6})`}>
            <line x1="0" y1="0" x2="0" y2="-28" stroke="#f8fafc" strokeWidth="2.2" strokeLinecap="round" />
            <polygon points="1,-28 24,-21 1,-14" fill="#22c55e" stroke="#dcfce7" strokeWidth="1" />
          </g>

          {/* Stone / Steel Ledge Rungs */}
          {Array.from({ length: totalLevels + 1 }, (_, lvl) => {
            const pt = getTowerNodePosition(lvl, totalLevels, 0);
            const isCheckpoint = checkpoints.includes(lvl) && lvl > 0;
            const isTop = lvl === totalLevels;
            const isBase = lvl === 0;
            const halfWidth = isTop ? 132 : isCheckpoint ? 156 : isBase ? 120 : 96;
            const barH = isTop || isCheckpoint ? 10 : isBase ? 9 : 6.5;

            return (
              <g key={lvl} filter="url(#ledgeShadow)">
                {/* Rock / Steel ledge body */}
                <rect
                  x={pt.x - halfWidth}
                  y={pt.y - barH / 2}
                  width={halfWidth * 2}
                  height={barH}
                  rx="4"
                  fill={isTop ? '#166534' : isCheckpoint ? '#92400e' : isBase ? '#334155' : '#1e293b'}
                  stroke={isTop ? '#4ade80' : isCheckpoint ? '#fbbf24' : isBase ? '#94a3b8' : '#64748b'}
                  strokeWidth={isTop || isCheckpoint ? 1.8 : 1.1}
                />
                {/* Top snow/metal rim highlight */}
                <line
                  x1={pt.x - halfWidth + 4}
                  y1={pt.y - barH / 2 + 1.5}
                  x2={pt.x + halfWidth - 4}
                  y2={pt.y - barH / 2 + 1.5}
                  stroke="#f8fafc"
                  strokeOpacity={isTop ? 0.7 : 0.35}
                  strokeWidth="1.2"
                />

                {/* Piton / lantern marker on checkpoint ends */}
                {isCheckpoint && (
                  <>
                    <circle cx={pt.x - halfWidth + 2} cy={pt.y} r="4.5" fill="#fbbf24" stroke="#05080f" strokeWidth="1" />
                    <circle cx={pt.x + halfWidth - 2} cy={pt.y} r="4.5" fill="#fbbf24" stroke="#05080f" strokeWidth="1" />
                  </>
                )}

                {/* Left level label pill */}
                <g transform={`translate(${pt.x - halfWidth - 10}, ${pt.y})`}>
                  <rect
                    x={isTop || isBase ? -48 : -34}
                    y="-10"
                    width={isTop || isBase ? 48 : 34}
                    height="20"
                    rx="4"
                    fill="#05080f"
                    fillOpacity="0.86"
                    stroke={isTop ? '#22c55e' : isCheckpoint ? '#f59e0b' : '#334155'}
                    strokeWidth="1"
                  />
                  <text
                    x={isTop || isBase ? -24 : -17}
                    y="3.5"
                    textAnchor="middle"
                    fill={isTop ? '#86efac' : isCheckpoint ? '#fde68a' : '#e2e8f0'}
                    fontSize={isTop || isCheckpoint ? 10.5 : 10}
                    fontWeight={isTop || isCheckpoint ? 700 : 600}
                    className="font-mono"
                  >
                    {isTop ? 'CIMA' : isBase ? 'BASE' : `N${lvl}`}
                  </text>
                </g>

                {/* Right badge for Checkpoint & Summit */}
                {isCheckpoint && (
                  <g transform={`translate(${pt.x + halfWidth + 10}, ${pt.y})`}>
                    <rect x="0" y="-10" width="90" height="20" rx="4" fill="#451a03" fillOpacity="0.92" stroke="#f59e0b" strokeWidth="1.1" />
                    <text x="45" y="3.5" textAnchor="middle" fill="#fde68a" fontSize="10" fontWeight="700" className="font-mono">
                      CHECKPOINT
                    </text>
                  </g>
                )}
                {isTop && (
                  <g transform={`translate(${pt.x + halfWidth + 10}, ${pt.y})`}>
                    <rect x="0" y="-10" width="56" height="20" rx="4" fill="#052e16" fillOpacity="0.92" stroke="#22c55e" strokeWidth="1.1" />
                    <text x="28" y="3.5" textAnchor="middle" fill="#86efac" fontSize="10.5" fontWeight="700" className="font-mono">
                      META
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Players standing on rock ledges */}
          {Array.from(buckets.entries()).map(([lvl, list]) => {
            const base = getTowerNodePosition(lvl, totalLevels, 0);
            return list.map((p, idx) => {
              const dx = (idx - (list.length - 1) / 2) * 36;
              return (
                <PlayerToken
                  key={p.playerId}
                  player={p}
                  x={base.x + dx}
                  y={base.y - 16}
                  radius={highlightPlayerId === p.playerId ? 15 : 13}
                  isHighlighted={highlightPlayerId === p.playerId}
                  isLeader={leaderId === p.playerId && !compact}
                  compact={compact}
                />
              );
            });
          })}
        </g>
      </svg>
    </div>
  );
}

export function TrackIconBadge({ type }: { type: TrackType }) {
  if (type === 'sprint') return <Flag className="w-4 h-4 text-cyan-400" aria-hidden="true" />;
  if (type === 'fork') return <Zap className="w-4 h-4 text-amber-400" aria-hidden="true" />;
  if (type === 'sectors') return <Shield className="w-4 h-4 text-emerald-400" aria-hidden="true" />;
  return <Trophy className="w-4 h-4 text-amber-300" aria-hidden="true" />;
}
