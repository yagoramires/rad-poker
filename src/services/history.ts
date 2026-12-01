import type { Estimate } from '../types/poker'

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

export class UnauthorizedError extends Error {}

export async function fetchHistory(token: string, before?: string): Promise<{ items: Estimate[]; next: string | null }> {
  const query = `limit=50${before ? `&before=${encodeURIComponent(before)}` : ''}`
  const res = await fetch(`${API_BASE_URL}/api/history?${query}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10000),
  })
  if (res.status === 401) throw new UnauthorizedError('unauthorized')
  if (!res.ok) throw new Error(`history request failed: ${res.status}`)
  return res.json()
}
