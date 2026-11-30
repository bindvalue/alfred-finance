import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { getSupabase } from '@/lib/supabase'
import { createSupabaseRepository } from '@/services/repositories/supabaseRepository'
import { localRepository } from '@/services/repositories/localRepository'
import type { FinanceRepository } from '@/services/repositories/types'
import { AlfredLogo } from '@/components/ui/AlfredLogo'
import { Login } from '@/modules/auth/Login'

interface SessionInfo { mode: 'local' | 'supabase'; email?: string; signOut?: () => void }
const SessionCtx = createContext<SessionInfo>({ mode: 'local' })
export const useSession = () => useContext(SessionCtx)

/**
 * Decide o modo de execução:
 *  - sem variáveis do Supabase -> modo local (localStorage), sem login
 *  - com variáveis             -> exige login e usa o Supabase
 */
export function AuthGate({ children }: { children: (repo: FinanceRepository) => ReactNode }) {
  const db = getSupabase()
  if (!db) {
    return <SessionCtx.Provider value={{ mode: 'local' }}>{children(localRepository)}</SessionCtx.Provider>
  }
  return <SupabaseGate db={db}>{children}</SupabaseGate>
}

function SupabaseGate({ db, children }: { db: SupabaseClient; children: (repo: FinanceRepository) => ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    db.auth.getSession().then(({ data }) => { setSession(data.session); setChecking(false) })
    const { data } = db.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [db])

  const userId = session?.user.id
  const repo = useMemo(() => (userId ? createSupabaseRepository(db, userId) : null), [db, userId])

  if (checking) return <Splash />
  if (!session || !repo) return <Login db={db} />

  return (
    <SessionCtx.Provider value={{ mode: 'supabase', email: session.user.email, signOut: () => void db.auth.signOut() }}>
      {/* key: troca de usuário remonta o provider e recarrega os dados */}
      <div key={userId}>{children(repo)}</div>
    </SessionCtx.Provider>
  )
}

export function Splash({ text }: { text?: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 text-sm text-muted">
      <AlfredLogo size="lg" />
      <span className="animate-fade-in">{text ?? 'Carregando…'}</span>
    </div>
  )
}
