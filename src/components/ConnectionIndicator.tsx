import { RefreshCw, Wifi, WifiOff, AlertTriangle } from 'lucide-react';
import type { ConnectionStatus } from '../types';

interface ConnectionIndicatorProps {
  status: ConnectionStatus;
  detail?: string;
  onReconnect?: () => void;
  compact?: boolean;
}

const STATUS_MAP: Record<
  ConnectionStatus,
  { label: string; colorClass: string; Icon: typeof Wifi }
> = {
  connecting: {
    label: 'Conectando',
    colorClass: 'gq-amber-text',
    Icon: RefreshCw,
  },
  online: {
    label: 'En línea',
    colorClass: 'gq-emerald-text',
    Icon: Wifi,
  },
  reconnecting: {
    label: 'Reconectando',
    colorClass: 'gq-amber-text',
    Icon: WifiOff,
  },
  error: {
    label: 'Error',
    colorClass: 'text-red-500 dark:text-red-400',
    Icon: AlertTriangle,
  },
};

export function ConnectionIndicator({
  status,
  detail,
  onReconnect,
  compact = false,
}: ConnectionIndicatorProps) {
  const { label, colorClass, Icon } = STATUS_MAP[status];
  const spinning = status === 'connecting' || status === 'reconnecting';

  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <div
        className={`flex items-center gap-1.5 text-xs font-mono font-medium whitespace-nowrap shrink-0 ${colorClass}`}
        title={detail || label}
      >
        <Icon className={`w-3.5 h-3.5 ${spinning ? 'animate-spin' : ''}`} aria-hidden="true" />
        <span>{label}</span>
      </div>
      {!compact && detail && status !== 'online' && (
        <span className="hidden lg:inline text-xs gq-muted truncate max-w-[260px]" title={detail}>
          {detail}
        </span>
      )}
      {onReconnect && status !== 'online' && (
        <button
          type="button"
          onClick={onReconnect}
          aria-label="Reconectar conexión"
          className="gq-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className="w-3 h-3" aria-hidden="true" />
          <span className={compact ? 'hidden sm:inline' : ''}>Reconectar</span>
        </button>
      )}
    </div>
  );
}
