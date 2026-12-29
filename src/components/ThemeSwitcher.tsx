import { Contrast, Moon, Sun } from 'lucide-react';
import { type AppTheme } from '../utils/theme';

interface ThemeSwitcherProps {
  theme: AppTheme;
  onChange: (theme: AppTheme) => void;
  compact?: boolean;
}

const OPTIONS: Array<{ id: AppTheme; label: string; short: string; Icon: typeof Moon }> = [
  { id: 'dark', label: 'Modo oscuro', short: 'Oscuro', Icon: Moon },
  { id: 'light', label: 'Modo claro', short: 'Claro', Icon: Sun },
  { id: 'contrast', label: 'Alto contraste para proyector', short: 'Contraste', Icon: Contrast },
];

export function ThemeSwitcher({ theme, onChange, compact = false }: ThemeSwitcherProps) {
  return (
    <div
      role="group"
      aria-label="Tema visual"
      className="gq-card-subtle inline-flex items-center gap-0.5 p-0.5 rounded-lg border shrink-0"
    >
      {OPTIONS.map(({ id, label, short, Icon }) => {
        const active = theme === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            aria-label={label}
            aria-pressed={active}
            title={label}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              active ? 'gq-tab-active' : 'gq-tab-idle'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {!compact && <span className="hidden sm:inline">{short}</span>}
          </button>
        );
      })}
    </div>
  );
}
