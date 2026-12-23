import { Globe } from 'lucide-react';
import { AppLanguage, LANGUAGE_OPTIONS, useI18n } from '../i18n';
import { CountryFlag } from './CountryFlag';

export function LanguageSelector({
  variant = 'compact',
}: {
  variant?: 'compact' | 'pills';
}) {
  const { language, setLanguage, t } = useI18n();

  if (variant === 'pills') {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {LANGUAGE_OPTIONS.map((opt) => {
          const active = opt.code === language;
          return (
            <button
              key={opt.code}
              type="button"
              onClick={() => setLanguage(opt.code)}
              className={`inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                active
                  ? 'border-[var(--gold-accent)] bg-[var(--gold-soft)] text-[var(--gold-accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-variant)] text-[var(--text-primary)] hover:border-[var(--gold-accent)]/50'
              }`}
            >
              <CountryFlag code={opt.flagCode} size="xs" />
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] hover:border-[var(--gold-accent)]/60 transition"
      title={t('language')}
    >
      <Globe className="w-3.5 h-3.5 text-[var(--gold-accent)] shrink-0" />
      <select
        aria-label={t('language')}
        value={language}
        onChange={(e) => setLanguage(e.target.value as AppLanguage)}
        className="bg-transparent text-xs font-bold text-[var(--text-primary)] focus:outline-none cursor-pointer pr-1"
      >
        {LANGUAGE_OPTIONS.map((opt) => (
          <option
            key={opt.code}
            value={opt.code}
            className="bg-[var(--surface-charcoal)] text-[var(--text-primary)]"
          >
            {opt.shortLabel} — {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}
