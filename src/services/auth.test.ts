import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkAccess } from './auth'

afterEach(() => vi.unstubAllGlobals())

describe('checkAccess', () => {
  it('returns ok on 200 and sends the bearer token', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ status: 200, ok: true })
    vi.stubGlobal('fetch', fetchMock)
    expect(await checkAccess('t1')).toBe('ok')
    const headers = fetchMock.mock.calls[0][1].headers
    expect(headers.Authorization).toBe('Bearer t1')
  })
  it('returns unauthorized on 401', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: 401, ok: false }))
    expect(await checkAccess('t')).toBe('unauthorized')
  })
  it('returns unreachable on 500 and when fetch rejects', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: 500, ok: false }))
    expect(await checkAccess('t')).toBe('unreachable')
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('down')))
    expect(await checkAccess('t')).toBe('unreachable')
  })
})
