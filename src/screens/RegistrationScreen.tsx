import React, { useMemo, useState } from 'react';
import { Check, Lock, MapPin, Search, UserCheck } from 'lucide-react';
import { CountryFlag } from '../components/CountryFlag';
import { LanguageSelector } from '../components/LanguageSelector';
import { WORLD_COUNTRIES, findCountryByCode } from '../data/countries';
import { useI18n } from '../i18n';

export function RegistrationScreen({
  initialName = '',
  initialCountryCode = 'BR',
  initialLocality = '',
  isEditing = false,
  saving = false,
  onSubmit,
  onCancel,
  onOpenPrivacy,
}: {
  initialName?: string;
  initialCountryCode?: string;
  initialLocality?: string;
  isEditing?: boolean;
  saving?: boolean;
  onSubmit: (data: { displayName: string; countryCode: string; locality: string }) => void;
  onCancel?: () => void;
  onOpenPrivacy?: () => void;
}) {
  const { t } = useI18n();
  const [displayName, setDisplayName] = useState(initialName.slice(0, 24));
  const [countryCode, setCountryCode] = useState(initialCountryCode || 'BR');
  const [locality, setLocality] = useState(initialLocality);
  const [countrySearch, setCountrySearch] = useState('');
  const [error, setError] = useState('');

  const effectiveCountryCode = isEditing ? initialCountryCode || 'BR' : countryCode;

  const filteredCountries = useMemo(() => {
    const q = countrySearch.trim().toLowerCase();
    if (!q) return WORLD_COUNTRIES;
    return WORLD_COUNTRIES.filter(
      (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)
    );
  }, [countrySearch]);

  const selectedCountry = findCountryByCode(effectiveCountryCode);

  function validateAndSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = displayName.trim().replace(/\s+/g, ' ');
    const words = trimmed.split(' ').filter(Boolean);

    if (trimmed.length < 3 || trimmed.length > 24) {
      setError(t('errNameLength'));
      return;
    }
    if (words.length > 2) {
      setError(t('errNameWords'));
      return;
    }
    const loc = locality.trim();
    if (loc.length < 2) {
      setError(t('errLocalityLength'));
      return;
    }
    setError('');
    onSubmit({
      displayName: trimmed,
      countryCode: effectiveCountryCode,
      locality: loc.slice(0, 80),
    });
  }

  return (
    <div className="min-h-screen bg-[var(--bg-obsidian)] text-[var(--text-primary)] flex items-center justify-center p-4">
      <form
        onSubmit={validateAndSubmit}
        className="w-full max-w-lg rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-6 sm:p-8 shadow-2xl space-y-5"
      >
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[var(--gold-soft)] text-[var(--gold-accent)] flex items-center justify-center shrink-0">
            <UserCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold">
              {isEditing ? t('editProfileTitle') : t('createProfileTitle')}
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              {isEditing ? t('editProfileSubtitle') : t('createProfileSubtitle')}
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            {t('playerNameLabel')}
          </label>
          <input
            type="text"
            value={displayName}
            maxLength={24}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Ex.: Magnus Silva"
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-4 py-3 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--gold-accent)]"
          />
        </div>

        <div className="space-y-2">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
            <span>{t('countryLabel')}</span>
            {!isEditing && (
              <>
                <span>(</span>
                <CountryFlag code={selectedCountry.code} size="xs" />
                <span>{selectedCountry.name})</span>
              </>
            )}
          </label>

          {isEditing ? (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)]/60 px-4 py-3 space-y-1.5 opacity-90">
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2.5 text-sm font-semibold text-[var(--text-primary)]">
                  <CountryFlag code={selectedCountry.code} size="md" />
                  <span>{selectedCountry.name}</span>
                </span>
                <Lock className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {t('countryLockedNote')}
              </p>
            </div>
          ) : (
            <>
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={countrySearch}
                  onChange={(e) => setCountrySearch(e.target.value)}
                  placeholder={t('searchCountryPlaceholder')}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] pl-10 pr-4 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--gold-accent)]"
                />
              </div>
              <div className="max-h-44 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-obsidian)]/60 divide-y divide-[var(--border-subtle)]/50">
                {filteredCountries.map((c) => {
                  const active = c.code === countryCode;
                  return (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => setCountryCode(c.code)}
                      className={`w-full px-3.5 py-2.5 flex items-center justify-between text-left text-sm transition cursor-pointer ${
                        active
                          ? 'bg-[var(--gold-soft)] text-[var(--gold-accent)] font-semibold'
                          : 'hover:bg-[var(--surface-variant)] text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <CountryFlag code={c.code} size="md" />
                        <span>{c.name}</span>
                      </span>
                      {active && <Check className="w-4 h-4" />}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            {t('localityLabel')}
          </label>
          <div className="relative">
            <MapPin className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={locality}
              maxLength={80}
              onChange={(e) => setLocality(e.target.value)}
              placeholder="Ex.: Luanda, Lisboa, São Paulo..."
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] pl-10 pr-4 py-3 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--gold-accent)]"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            {t('language')}
          </label>
          <LanguageSelector variant="pills" />
        </div>

        {error && (
          <div className="rounded-xl bg-[var(--danger-accent)]/15 border border-[var(--danger-accent)]/40 px-3.5 py-2.5 text-xs text-[var(--danger-accent)]">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 rounded-xl border border-[var(--border-subtle)] text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-variant)] cursor-pointer"
            >
              {t('cancel')}
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-3 rounded-xl bg-[var(--gold-accent)] text-[#111318] font-bold text-sm hover:opacity-90 disabled:opacity-60 transition cursor-pointer"
          >
            {saving ? t('saving') : isEditing ? t('save') : t('enterArena')}
          </button>
        </div>

        <div className="pt-3 border-t border-[var(--border-subtle)]/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
          <div className="flex flex-wrap items-center gap-3">
            <a
              href={`${import.meta.env.BASE_URL}privacidade`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--gold-accent)] hover:underline"
            >
              Política de Privacidade
            </a>
            <a
              href={`${import.meta.env.BASE_URL}termos`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--gold-accent)] hover:underline"
            >
              Termos de Uso
            </a>
            <a
              href={`${import.meta.env.BASE_URL}excluir-conta`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--danger-accent)] hover:underline"
            >
              Excluir Conta e Dados
            </a>
          </div>
          {isEditing && onOpenPrivacy && (
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="text-[var(--gold-accent)] font-semibold hover:underline cursor-pointer"
            >
              Privacidade & Exclusão de Conta
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
