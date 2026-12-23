import { Monitor, Moon, Sun } from 'lucide-react';
import { ThemePreference } from '../data/models';

export function ThemeToggle({
  theme,
  onChange,
  compact = false,
}: {
  theme: ThemePreference;
  onChange: (next: ThemePreference) => void;
  compact?: boolean;
}) {
  const nextTheme: ThemePreference =
    theme === 'DARK' ? 'LIGHT' : theme === 'LIGHT' ? 'SYSTEM' : 'DARK';

  const Icon = theme === 'DARK' ? Moon : theme === 'LIGHT' ? Sun : Monitor;
  const label =
    theme === 'DARK' ? 'Tema Escuro' : theme === 'LIGHT' ? 'Tema Claro' : 'Sistema';

  return (
    <button
      type="button"
      onClick={() => onChange(nextTheme)}
      title={`Alternar tema (atual: ${label})`}
      className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--gold-accent)]/60 transition cursor-pointer"
    >
      <Icon className="w-4 h-4 text-[var(--gold-accent)]" />
      {!compact && <span>{label}</span>}
    </button>
  );
}
