import { useEffect, useState } from 'react'
import { AuthContext } from './authContext.js'
import { isSupabaseConfigured, supabase } from '../lib/supabase.js'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured)
  const [sessionError, setSessionError] = useState('')
  const [recoveryPending, setRecoveryPending] = useState(false)

  useEffect(() => {
    if (!supabase) return undefined

    let active = true
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return
      setUser(session?.user ?? null)
      setAuthLoading(false)
      if (event === 'PASSWORD_RECOVERY') setRecoveryPending(true)
    })

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return
        if (error) {
          setSessionError(error.message)
        } else {
          setUser(data.session?.user ?? null)
        }
        setAuthLoading(false)
      })
      .catch((error) => {
        if (!active) return
        setSessionError(
          error instanceof Error ? error.message : 'Could not restore your session.',
        )
        setAuthLoading(false)
      })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  return (
    <AuthContext.Provider
      value={{
        authLoading,
        clearRecovery: () => setRecoveryPending(false),
        isConfigured: isSupabaseConfigured,
        recoveryPending,
        sessionError,
        user,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
