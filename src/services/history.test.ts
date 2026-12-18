import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchHistory, UnauthorizedError } from './history'
import type { Estimate } from '../types/poker'

const e1: Estimate = {
  roomId: 'r', taskId: 't', title: 'T', subtasks: [], votes: [], mostVoted: null, rounds: 1,
  revealedAt: '2026-11-28T12:00:00Z', revealedBy: { uid: 'u', name: 'N' },
}

const stub = (res: Partial<Response> | Error) => {
  const fn = vi.fn(() => (res instanceof Error ? Promise.reject(res) : Promise.resolve(res as Response)))
  vi.stubGlobal('fetch', fn)
  return fn
}

describe('fetchHistory', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('requests the first page with the bearer token', async () => {
    const fn = stub({ ok: true, status: 200, json: async () => ({ items: [], next: null }) })
    await fetchHistory('t1')
    const [url, init] = fn.mock.calls[0] as unknown as [string, RequestInit]
    expect(url.endsWith('/api/history?limit=50')).toBe(true)
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer t1')
  })

  it('sends the cursor url-encoded', async () => {
    const fn = stub({ ok: true, status: 200, json: async () => ({ items: [], next: null }) })
    await fetchHistory('t1', 'a b/c')
    expect((fn.mock.calls[0] as unknown as [string])[0]).toContain('&before=a%20b%2Fc')
  })

  it('throws UnauthorizedError on 401', async () => {
    stub({ ok: false, status: 401 })
    await expect(fetchHistory('t1')).rejects.toBeInstanceOf(UnauthorizedError)
  })

  it('throws a plain Error on 500 and when fetch rejects', async () => {
    stub({ ok: false, status: 500 })
    await expect(fetchHistory('t1')).rejects.not.toBeInstanceOf(UnauthorizedError)
    await expect(fetchHistory('t1')).rejects.toThrow(Error)
    stub(new TypeError('network'))
    const err = await fetchHistory('t1').catch(e => e)
    expect(err).toBeInstanceOf(Error)
    expect(err).not.toBeInstanceOf(UnauthorizedError)
  })

  it('returns items and next', async () => {
    stub({ ok: true, status: 200, json: async () => ({ items: [e1], next: null }) })
    await expect(fetchHistory('t1')).resolves.toEqual({ items: [e1], next: null })
  })
})
