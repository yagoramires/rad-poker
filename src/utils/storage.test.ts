import { describe, expect, it } from 'vitest'
import { isPlayerRole } from './storage'

describe('isPlayerRole', () => {
  it('accepts the known roles', () => {
    for (const r of ['frontend', 'backend', 'fullstack', 'designer', 'product', 'qa', 'other']) expect(isPlayerRole(r)).toBe(true)
  })
  it('rejects anything else', () => {
    for (const r of [null, '', 'admin', 'Frontend']) expect(isPlayerRole(r)).toBe(false)
  })
})
