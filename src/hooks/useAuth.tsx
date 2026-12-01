import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { onAuthStateChanged, signInWithPopup, signOut as firebaseSignOut } from 'firebase/auth'
import { auth, googleProvider } from '../services/firebase'
import { checkAccess } from '../services/auth'
import { authErrorMessage } from '../utils/authErrors'

export interface AuthUser {
  uid: string
  name: string
  email: string
}

interface AuthContextValue {
  user: AuthUser | null
  loading: boolean
  error: string | null
  signIn(): Promise<void>
  signOut(reason?: string): Promise<void>
  getToken(): Promise<string>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const signOut = useCallback(async (reason?: string) => {
    if (reason) setError(authErrorMessage(reason))
    await firebaseSignOut(auth)
  }, [])

  useEffect(() => {
    let current = 0
    const unsubscribe = onAuthStateChanged(auth, async fbUser => {
      const run = ++current // a newer auth event supersedes this check
      if (!fbUser) {
        setUser(null)
        setLoading(false)
        return
      }
      setLoading(true) // /api/me can take seconds on a cold start
      let access: Awaited<ReturnType<typeof checkAccess>> = 'unreachable'
      try {
        access = await checkAccess(await fbUser.getIdToken())
      } catch {
        // token fetch failed: keep the person logged in, like an unreachable server
      }
      if (run !== current) return
      if (access === 'unauthorized') {
        await signOut('unauthorized').catch(() => {
          setUser(null)
          setLoading(false)
        })
        return
      }
      setError(null)
      setUser({ uid: fbUser.uid, name: fbUser.displayName ?? fbUser.email ?? '', email: fbUser.email ?? '' })
      setLoading(false)
    }, () => setLoading(false))
    return unsubscribe
  }, [signOut])

  const signIn = useCallback(async () => {
    setError(null)
    try {
      await signInWithPopup(auth, googleProvider)
    } catch (e) {
      // Closing the popup yields null: no message, and nothing stays loading.
      setError(authErrorMessage((e as { code?: string }).code ?? ''))
    }
  }, [])

  const getToken = useCallback(async () => {
    if (!auth.currentUser) throw new Error('not signed in')
    return auth.currentUser.getIdToken()
  }, [])

  const value = useMemo(
    () => ({ user, loading, error, signIn, signOut, getToken }),
    [user, loading, error, signIn, signOut, getToken],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
