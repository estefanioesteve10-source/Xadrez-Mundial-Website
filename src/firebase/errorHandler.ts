export function mapFirebaseError(error: unknown, fallback = 'Ocorreu um erro inesperado.'): string {
  if (!error) return fallback;
  const errObj = error as { code?: string; message?: string };
  const code = (errObj.code ?? '').toLowerCase();
  const msg = errObj.message ?? '';

  if (code.includes('permission-denied') || msg.includes('PERMISSION_DENIED')) {
    return 'Permissão insuficiente no servidor para esta operação. Verifique se sua sessão Google está ativa.';
  }
  if (code.includes('unauthenticated')) {
    return 'Sua sessão expirou. Faça login novamente com sua conta Google.';
  }
  if (code.includes('unavailable') || code.includes('network-request-failed')) {
    return 'Sem conexão estável com o servidor. Verifique sua internet e tente novamente.';
  }
  if (code.includes('failed-precondition') && msg.toLowerCase().includes('index')) {
    return 'Índice de consulta em sincronização no Firebase. Tente novamente em instantes.';
  }
  if (code.includes('not-found')) {
    return 'Registro não encontrado ou já foi removido.';
  }
  if (code.includes('already-exists')) {
    return 'Este registro já existe.';
  }
  if (code.includes('popup-closed-by-user')) {
    return 'Login cancelado porque a janela do Google foi fechada.';
  }
  if (code.includes('popup-blocked')) {
    return 'Pop-up bloqueado pelo navegador. Redirecionando para o login do Google...';
  }
  if (msg.trim()) return msg;
  return fallback;
}
