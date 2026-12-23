import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

export function ToastBanner({
  toast,
  onDismiss,
}: {
  toast: ToastMessage | null;
  onDismiss: () => void;
}) {
  if (!toast) return null;

  const styles =
    toast.type === 'error'
      ? 'border-[var(--danger-accent)]/50 bg-[var(--surface-charcoal)] text-[var(--text-primary)]'
      : toast.type === 'success'
      ? 'border-[var(--emerald-accent)]/50 bg-[var(--surface-charcoal)] text-[var(--text-primary)]'
      : 'border-[var(--gold-accent)]/50 bg-[var(--surface-charcoal)] text-[var(--text-primary)]';

  const Icon =
    toast.type === 'error'
      ? AlertTriangle
      : toast.type === 'success'
      ? CheckCircle2
      : Info;

  const iconColor =
    toast.type === 'error'
      ? 'text-[var(--danger-accent)]'
      : toast.type === 'success'
      ? 'text-[var(--emerald-accent)]'
      : 'text-[var(--gold-accent)]';

  return (
    <div className="fixed bottom-20 md:bottom-6 right-4 left-4 md:left-auto md:max-w-md z-50 pointer-events-auto">
      <div
        className={`flex items-start gap-3 rounded-xl border px-4 py-3 shadow-xl backdrop-blur-md ${styles}`}
      >
        <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${iconColor}`} />
        <p className="text-sm leading-snug flex-1">{toast.text}</p>
        <button
          type="button"
          onClick={onDismiss}
          className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] p-0.5 cursor-pointer"
          aria-label="Fechar aviso"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
