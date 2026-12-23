import { Globe2, Shield, Swords, Trophy, Cpu, ArrowRight } from 'lucide-react';
import { LanguageSelector } from '../components/LanguageSelector';
import { ThemePreference } from '../data/models';
import { ThemeToggle } from '../components/ThemeToggle';
import { APP_PACKAGE_ID, SUPPORT_EMAIL } from '../firebase/config';
import { useI18n } from '../i18n';

export function AuthScreen({
  loading,
  theme,
  contactEmail = SUPPORT_EMAIL,
  onChangeTheme,
  onSignInGoogle,
  onOpenOfflineTraining,
  onOpenPrivacy,
}: {
  loading: boolean;
  theme: ThemePreference;
  contactEmail?: string;
  onChangeTheme: (t: ThemePreference) => void;
  onSignInGoogle: () => void;
  onOpenOfflineTraining: () => void;
  onOpenPrivacy: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="min-h-screen bg-[var(--bg-obsidian)] text-[var(--text-primary)] flex flex-col">
      {/* Top Bar */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img
            src={`${import.meta.env.BASE_URL}images/ic_launcher_art.jpg`}
            alt="Xadrez Mundial"
            className="w-10 h-10 rounded-xl object-cover border border-[var(--gold-accent)]/40 shadow"
          />
          <div>
            <span className="font-display text-lg font-bold tracking-wide text-[var(--gold-accent)]">
              Xadrez Mundial
            </span>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Arena Global • Web & Android
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <LanguageSelector />
          <ThemeToggle theme={theme} onChange={onChangeTheme} compact />
          <button
            type="button"
            onClick={onOpenPrivacy}
            className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer"
          >
            {t('privacyAndAbout')}
          </button>
        </div>
      </header>

      {/* Main Hero */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-6 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[var(--gold-accent)]/35 bg-[var(--gold-soft)] text-xs font-semibold text-[var(--gold-accent)]">
            <Trophy className="w-3.5 h-3.5" />
            <span>{t('unifiedAccount')}</span>
          </div>

          <h1 className="font-display text-3xl sm:text-5xl font-bold leading-tight tracking-tight">
            {t('authHeroPre')}{' '}
            <span className="text-[var(--gold-accent)]">{t('authHeroHighlight')}</span>
          </h1>

          <p className="text-base text-[var(--text-secondary)] leading-relaxed">
            {t('authHeroDesc')}
          </p>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="button"
              disabled={loading}
              onClick={onSignInGoogle}
              className="inline-flex items-center justify-center gap-3 px-6 py-3.5 rounded-2xl bg-[var(--gold-accent)] text-[#111318] font-bold text-sm shadow-lg hover:opacity-95 disabled:opacity-60 transition cursor-pointer"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path
                  fill="#111318"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              <span>{loading ? t('connectingGoogle') : t('signInGoogle')}</span>
            </button>

            <button
              type="button"
              onClick={onOpenOfflineTraining}
              className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--gold-accent)]/60 transition cursor-pointer"
            >
              <Cpu className="w-4 h-4 text-[var(--emerald-accent)]" />
              <span>{t('trainOfflineNow')}</span>
              <ArrowRight className="w-4 h-4 text-[var(--text-secondary)]" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-3.5 space-y-1">
              <Globe2 className="w-4 h-4 text-[var(--gold-accent)]" />
              <div className="text-xs font-bold">Cross-Play Real</div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Mesmas partidas, saldo e ligas entre celular e PC.
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-3.5 space-y-1">
              <Swords className="w-4 h-4 text-[var(--emerald-accent)]" />
              <div className="text-xs font-bold">Duelos 1 vs 1</div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Desafie amigos ou oponentes abertos com Moedas da Arena.
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-3.5 space-y-1">
              <Shield className="w-4 h-4 text-[var(--gold-accent)]" />
              <div className="text-xs font-bold">Ranking Mensal</div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Pontos zeram todo mês com pódio eterno no Hall da Fama.
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="relative rounded-3xl overflow-hidden border border-[var(--gold-accent)]/35 shadow-2xl bg-[var(--surface-charcoal)]">
            <img
              src={`${import.meta.env.BASE_URL}images/img_worldcup_hero.jpg`}
              alt="Copa do Mundo Xadrez Mundial"
              className="w-full h-[300px] sm:h-[400px] object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent flex flex-col justify-end p-6">
              <span className="text-[11px] font-bold uppercase tracking-widest text-[var(--gold-accent)]">
                Temporada Internacional
              </span>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white mt-1">
                Classificatórias Nacionais & Ligas 30 Dias
              </h2>
              <p className="text-xs text-slate-200 mt-1">
                Conquiste o título do seu país e dispute o pódio mundial com jogadores reais.
              </p>
            </div>
          </div>
        </div>
      </main>

      {/* Discrete Legal Footer */}
      <footer className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 border-t border-[var(--border-subtle)]/70 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
        <div>
          Xadrez Mundial ({APP_PACKAGE_ID}) • Moedas virtuais sem saque em dinheiro real
        </div>
        <div className="flex flex-wrap items-center justify-center gap-4">
          <a
            href={`${import.meta.env.BASE_URL}privacidade`}
            className="hover:text-[var(--gold-accent)] hover:underline transition"
          >
            Política de Privacidade
          </a>
          <a
            href={`${import.meta.env.BASE_URL}termos`}
            className="hover:text-[var(--gold-accent)] hover:underline transition"
          >
            Termos de Uso
          </a>
          <a
            href={`${import.meta.env.BASE_URL}excluir-conta`}
            className="hover:text-[var(--gold-accent)] hover:underline transition"
          >
            Excluir Conta e Dados
          </a>
          <a
            href={`mailto:${contactEmail}`}
            className="hover:text-[var(--gold-accent)] hover:underline transition"
          >
            {contactEmail}
          </a>
        </div>
      </footer>
    </div>
  );
}
