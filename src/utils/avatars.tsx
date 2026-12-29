import {
  Compass,
  Cpu,
  Crown,
  Flame,
  Ghost,
  Rocket,
  Shield,
  Zap,
  type LucideIcon,
} from 'lucide-react';

export interface AvatarMeta {
  index: number;
  label: string;
  Icon: LucideIcon;
  // Compact single-color SVG path(s) in a 24x24 viewBox for live track tokens
  svgPaths: string[];
}

export const AVATARS: AvatarMeta[] = [
  {
    index: 0,
    label: 'Fantasma',
    Icon: Ghost,
    svgPaths: [
      'M9 10h.01M15 10h.01M12 2a8 8 0 0 0-8 8v12l3-3 2.5 2.5L12 19l2.5 2.5L17 19l3 3V10a8 8 0 0 0-8-8z',
    ],
  },
  {
    index: 1,
    label: 'Cohete',
    Icon: Rocket,
    svgPaths: [
      'M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z',
      'M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z',
    ],
  },
  {
    index: 2,
    label: 'Rayo',
    Icon: Zap,
    svgPaths: ['M13 2 3 14h7l-1 8 10-12h-7l1-8z'],
  },
  {
    index: 3,
    label: 'Chip',
    Icon: Cpu,
    svgPaths: [
      'M6 6h12v12H6z',
      'M9 9h6v6H9z',
      'M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4',
    ],
  },
  {
    index: 4,
    label: 'Llama',
    Icon: Flame,
    svgPaths: [
      'M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z',
    ],
  },
  {
    index: 5,
    label: 'Escudo',
    Icon: Shield,
    svgPaths: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'],
  },
  {
    index: 6,
    label: 'Brújula',
    Icon: Compass,
    svgPaths: [
      'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z',
      'M16.24 7.76l-2.12 6.36-6.36 2.12 2.12-6.36 6.36-2.12z',
    ],
  },
  {
    index: 7,
    label: 'Corona',
    Icon: Crown,
    svgPaths: ['M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18z'],
  },
];

export function getAvatarMeta(avatarIndex: number | undefined): AvatarMeta {
  const safe = typeof avatarIndex === 'number' && Number.isFinite(avatarIndex)
    ? Math.abs(Math.floor(avatarIndex)) % AVATARS.length
    : 0;
  return AVATARS[safe];
}

export function PlayerAvatarBadge({
  avatarIndex,
  color,
  size = 'md',
  hasShield = false,
  className = '',
}: {
  avatarIndex: number | undefined;
  color: string;
  size?: 'sm' | 'md' | 'lg';
  hasShield?: boolean;
  className?: string;
}) {
  const { Icon } = getAvatarMeta(avatarIndex);
  const dim = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-12 h-12' : 'w-8 h-8';
  const iconDim = size === 'sm' ? 'w-3.5 h-3.5' : size === 'lg' ? 'w-6 h-6' : 'w-4 h-4';

  return (
    <span
      className={`relative ${dim} rounded-full inline-flex items-center justify-center text-[#05080f] shrink-0 ${
        hasShield ? 'ring-2 ring-cyan-300 ring-offset-1 ring-offset-transparent' : ''
      } ${className}`}
      style={{ backgroundColor: color }}
      aria-hidden="true"
    >
      <Icon className={iconDim} strokeWidth={2.4} />
      {hasShield && (
        <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-cyan-400 border border-[#05080f] flex items-center justify-center">
          <Shield className="w-2 h-2 text-[#05080f]" strokeWidth={3} />
        </span>
      )}
    </span>
  );
}
