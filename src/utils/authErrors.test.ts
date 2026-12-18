import { describe, expect, it } from 'vitest'
import { authErrorMessage } from './authErrors'

describe('authErrorMessage', () => {
  it('stays silent when the person closes the popup', () => {
    expect(authErrorMessage('auth/popup-closed-by-user')).toBe(null)
    expect(authErrorMessage('auth/cancelled-popup-request')).toBe(null)
  })
  it('explains a blocked popup', () =>
    expect(authErrorMessage('auth/popup-blocked')).toBe('O navegador bloqueou a janela de login. Libere pop-ups para este site.'))
  it('explains a network failure', () =>
    expect(authErrorMessage('auth/network-request-failed')).toBe('Sem conexão. Tente de novo.'))
  it('explains a refused account', () =>
    expect(authErrorMessage('unauthorized')).toBe('Use sua conta Google da Radhark para entrar.'))
  it('has a generic fallback', () =>
    expect(authErrorMessage('auth/whatever')).toBe('Não foi possível entrar. Tente de novo.'))
})
