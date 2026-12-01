const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

export async function checkAccess(token: string): Promise<'ok' | 'unauthorized' | 'unreachable'> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/me`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10000),
    })
    if (res.ok) return 'ok'
    return res.status === 401 ? 'unauthorized' : 'unreachable'
  } catch {
    return 'unreachable'
  }
}
