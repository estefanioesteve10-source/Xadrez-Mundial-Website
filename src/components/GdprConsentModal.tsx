import { ShieldCheck } from 'lucide-react';

export function GdprConsentModal({
  open,
  onAccept,
  onOpenPrivacy,
}: {
  open: boolean;
  onAccept: () => void;
  onOpenPrivacy: () => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-[var(--gold-accent)]/30 bg-[var(--surface-charcoal)] p-6 shadow-2xl space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[var(--gold-soft)] flex items-center justify-center text-[var(--gold-accent)]">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Privacidade e Jogo Limpo (RGPD)
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Xadrez Mundial • Versão Web & Android Sincronizada
            </p>
          </div>
        </div>

        <div className="text-sm text-[var(--text-secondary)] space-y-2.5 leading-relaxed">
          <p>
            Para sincronizar seu perfil, partidas em tempo real, rankings mensais, ligas e carteira
            entre Web e Android, armazenamos seus dados de jogador e autenticação Google com
            segurança no Cloud Firestore.
          </p>
          <p>
            As <strong className="text-[var(--text-primary)]">Moedas da Arena</strong> são virtuais,
            não possuem valor monetário e destinam-se exclusivamente a duelos esportivos dentro da
            plataforma.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="text-xs font-medium text-[var(--gold-accent)] hover:underline cursor-pointer"
            >
              Ler Política de Privacidade
            </button>
            <a
              href={`${import.meta.env.BASE_URL}privacidade`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
            >
              /privacidade
            </a>
            <a
              href={`${import.meta.env.BASE_URL}termos`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
            >
              /termos
            </a>
            <a
              href={`${import.meta.env.BASE_URL}excluir-conta`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
            >
              /excluir-conta
            </a>
          </div>
          <button
            type="button"
            onClick={onAccept}
            className="px-5 py-2.5 rounded-xl bg-[var(--gold-accent)] text-[#111318] font-semibold text-sm hover:opacity-90 transition cursor-pointer"
          >
            Concordo e Continuar
          </button>
        </div>
      </div>
    </div>
  );
}
