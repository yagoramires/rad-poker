const SILENT = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request']

const MESSAGES: Record<string, string> = {
  'auth/popup-blocked': 'O navegador bloqueou a janela de login. Libere pop-ups para este site.',
  'auth/network-request-failed': 'Sem conexão. Tente de novo.',
  unauthorized: 'Use sua conta Google da Radhark para entrar.',
}

/** null = nothing to show (the person just closed the popup). */
export function authErrorMessage(code: string): string | null {
  if (SILENT.includes(code)) return null
  return MESSAGES[code] ?? 'Não foi possível entrar. Tente de novo.'
}
