export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase()
}

export function isValidRoomCode(code: string): boolean {
  return /^[A-Z0-9_-]{1,32}$/.test(code)
}
