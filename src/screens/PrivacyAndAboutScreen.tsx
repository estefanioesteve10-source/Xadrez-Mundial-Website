import { useState } from 'react';
import {
  ArrowLeft,
  ExternalLink,
  Globe,
  Mail,
  Scale,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { APP_PACKAGE_ID, SUPPORT_EMAIL } from '../firebase/config';

export function PrivacyAndAboutScreen({
  onBack,
  contactEmail = SUPPORT_EMAIL,
  isLoggedIn = false,
  deletingAccount = false,
  onDeleteAccount,
}: {
  onBack: () => void;
  contactEmail?: string;
  isLoggedIn?: boolean;
  deletingAccount?: boolean;
  onDeleteAccount?: () => Promise<void> | void;
}) {
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] hover:border-[var(--gold-accent)] cursor-pointer"
          aria-label="Voltar"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--gold-accent)]">
            Privacidade e Sobre o Xadrez Mundial
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Transparência, proteção de dados (LGPD / GDPR) e diretrizes de jogo limpo
          </p>
        </div>
      </div>

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-3">
        <div className="flex items-center gap-2 text-[var(--gold-accent)] font-bold text-sm">
          <Globe className="w-4 h-4" />
          <h2>Sobre a Plataforma</h2>
        </div>
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          O <strong className="text-[var(--text-primary)]">Xadrez Mundial</strong> (
          <code className="text-xs text-[var(--text-primary)]">{APP_PACKAGE_ID}</code>) é a arena
          competitiva multiplataforma (Web e Android) desenhada para unir jogadores de todos os
          países em partidas em tempo real, classificatórias nacionais, ligas dinâmicas e Copa do
          Mundo no formato oficial de grupos e eliminatórias.
        </p>
        <div className="flex flex-wrap gap-3 pt-1">
          <a
            href={`${import.meta.env.BASE_URL}privacidade`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--gold-accent)] hover:underline"
          >
            <span>Política de Privacidade (/privacidade)</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a
            href={`${import.meta.env.BASE_URL}termos`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
          >
            <span>Termos de Uso (/termos)</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a
            href={`${import.meta.env.BASE_URL}excluir-conta`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
          >
            <span>Exclusão de Conta (/excluir-conta)</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </section>

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-3">
        <div className="flex items-center gap-2 text-[var(--emerald-accent)] font-bold text-sm">
          <ShieldCheck className="w-4 h-4" />
          <h2>Dados Coletados & Sincronização Firebase (GDPR / LGPD)</h2>
        </div>
        <ul className="text-sm text-[var(--text-secondary)] space-y-2 list-disc pl-5">
          <li>
            <strong className="text-[var(--text-primary)]">Autenticação Google:</strong> Utilizamos
            exclusivamente seu identificador e e-mail autenticado para proteger o acesso à sua
            conta.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">Perfil Público:</strong> Nome de
            jogador, país selecionado, localidade, histórico de partidas, pontos mensais e pódios
            ficam visíveis para os demais competidores no ranking e nas salas.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">Pagamentos & Comprovativos:</strong>{' '}
            Pagamentos via cartão, MB WAY ou Pix são processados em ambiente seguro Stripe Web.
            Transferências locais (IBAN / Multicaixa Express) armazenam apenas a imagem/PDF do
            comprovativo para conferência administrativa.
          </li>
        </ul>
      </section>

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-3">
        <div className="flex items-center gap-2 text-[var(--gold-accent)] font-bold text-sm">
          <Scale className="w-4 h-4" />
          <h2>Moedas da Arena & Regras de Fair-Play</h2>
        </div>
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          As <strong className="text-[var(--text-primary)]">Moedas da Arena</strong> são créditos
          virtuais sem valor financeiro fora do ecossistema e{' '}
          <strong className="text-[var(--text-primary)]">
            não são sacáveis nem convertíveis em dinheiro real
          </strong>
          . As configurações de recebimento (PIX, MB WAY, Multicaixa, IBAN ou PayPal) destinam-se
          exclusivamente à entrega de prêmios oficiais conquistados por mérito em ligas e
          campeonatos encerrados.
        </p>
      </section>

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-2">
        <div className="flex items-center gap-2 text-[var(--text-primary)] font-bold text-sm">
          <Mail className="w-4 h-4 text-[var(--gold-accent)]" />
          <h2>Contato e Suporte Oficial (LGPD / GDPR)</h2>
        </div>
        <p className="text-sm text-[var(--text-secondary)]">
          Dúvidas, solicitações de privacidade, correção ou exclusão de dados podem ser enviadas
          para{' '}
          <a
            href={`mailto:${contactEmail}`}
            className="text-[var(--gold-accent)] font-semibold hover:underline"
          >
            {contactEmail}
          </a>
          .
        </p>
      </section>

      <section className="rounded-2xl border border-[var(--danger-accent)]/35 bg-[var(--surface-charcoal)] p-5 space-y-3">
        <div className="flex items-center gap-2 text-[var(--danger-accent)] font-bold text-sm">
          <Trash2 className="w-4 h-4" />
          <h2>Excluir Conta e Dados</h2>
        </div>
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          Em conformidade com as políticas do Google Play, GDPR e LGPD, você pode excluir
          permanentemente sua conta Google vinculada, perfil público de jogador, lista de amizades,
          salas em aberto e dados cadastrais de recebimento. Registros financeiros obrigatórios por
          lei podem permanecer retidos de forma restrita para auditoria.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          {isLoggedIn && onDeleteAccount && (
            <button
              type="button"
              disabled={deletingAccount}
              onClick={() => setConfirmDeleteOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--danger-accent)] text-white text-xs font-bold hover:opacity-90 disabled:opacity-60 transition cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>
                {deletingAccount
                  ? 'Excluindo conta...'
                  : 'Excluir Minha Conta Permanentemente'}
              </span>
            </button>
          )}

          <a
            href={`${import.meta.env.BASE_URL}excluir-conta`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--gold-accent)]/60 transition"
          >
            <span>Instruções completas (/excluir-conta)</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </section>

      <ConfirmModal
        open={confirmDeleteOpen}
        danger
        title="Excluir conta permanentemente?"
        message="Esta ação é irreversível. Seu perfil público, lista de amizades, salas em aberto, dados de recebimento e acesso no Firebase Auth serão removidos. Eventuais Moedas da Arena são virtuais (sem saque em dinheiro real) e serão encerradas com a conta."
        confirmLabel={deletingAccount ? 'Excluindo...' : 'Sim, excluir permanentemente'}
        cancelLabel="Cancelar"
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          onDeleteAccount?.();
        }}
      />
    </div>
  );
}
