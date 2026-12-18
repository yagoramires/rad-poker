import { describe, expect, it } from 'vitest'
import { isValidRoomCode, normalizeRoomCode } from './room'

describe('room code', () => {
  it('normalizes', () => expect(normalizeRoomCode(' abc ')).toBe('ABC'))
  it('accepts letters, digits, dash and underscore up to 32', () => {
    expect(isValidRoomCode('TIME_1-A')).toBe(true)
    expect(isValidRoomCode('A'.repeat(32))).toBe(true)
  })
  it('rejects everything else', () => {
    for (const c of ['', 'A B', 'A/B', 'ÇÃO', 'A'.repeat(33)]) expect(isValidRoomCode(c)).toBe(false)
  })
})
