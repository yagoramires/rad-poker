import type { PlayerRole } from '../types/poker'

const STORAGE_KEYS = {
  PLAYER_ROLE: 'poker_player_role',
  WINDOW_HEIGHT: 'poker_window_height'
} as const

const VALID_ROLES: readonly string[] = ['frontend', 'backend', 'fullstack', 'designer', 'product', 'qa', 'other'] satisfies PlayerRole[]

export function isPlayerRole(value: string | null): value is PlayerRole {
  return value !== null && VALID_ROLES.includes(value)
}

export function getCachedPlayerRole(): PlayerRole {
  if (typeof window === 'undefined') return 'other'
  try {
    const role = localStorage.getItem(STORAGE_KEYS.PLAYER_ROLE)
    return isPlayerRole(role) ? role : 'other'
  } catch {
    return 'other'
  }
}

export function setCachedPlayerRole(role: PlayerRole): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEYS.PLAYER_ROLE, role)
  } catch {
    console.error('Error setting cached player role:', role)
  }
}

export function clearPlayerCache(): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.removeItem(STORAGE_KEYS.PLAYER_ROLE)
  } catch {
    console.error('Error clearing player cache')
  }
}

export function getCachedWindowHeight(): number | null {
  if (typeof window === 'undefined') return null
  try {
    const height = localStorage.getItem(STORAGE_KEYS.WINDOW_HEIGHT)
    return height ? parseInt(height, 10) : null
  } catch {
    return null
  }
}

export function setCachedWindowHeight(height: number): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEYS.WINDOW_HEIGHT, height.toString())
  } catch {
    console.error('Error setting cached window height:', height)
  }
}
