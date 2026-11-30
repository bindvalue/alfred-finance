import { LayoutDashboard, ListOrdered, Landmark, Sparkles, Gem, UserRound, Moon, Sun, LogOut, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { AlfredLogo } from '@/components/ui/AlfredLogo'
import { useFinance } from '@/context/FinanceContext'
import { useSession } from '@/context/AuthContext'
import { cn } from '@/utils/cn'

/** Aviso discreto quando uma gravação no Supabase falha. */
export function SyncBanner() {
  const { syncError, clearSyncError } = useFinance()
  if (!syncError) return null
  return (
    <div role="alert" className="fixed inset-x-0 top-0 z-[60] flex animate-fade-in items-center justify-center gap-3 bg-neg px-4 py-2 text-sm text-white">
      Falha ao salvar: {syncError}
      <button onClick={clearSyncError} className="underline">Fechar</button>
    </div>
  )
}

export type ModuleId = 'overview' | 'transactions' | 'profile' | 'advisor' | 'wish' | 'open-finance'

export const NAV: { id: ModuleId; label: string; icon: LucideIcon }[] = [
  { id: 'overview', label: 'Visão geral', icon: LayoutDashboard },
  { id: 'transactions', label: 'Lançamentos', icon: ListOrdered },
  { id: 'profile', label: 'Perfil financeiro', icon: UserRound },
  { id: 'advisor', label: 'Agente Alfred', icon: Sparkles },
  { id: 'wish', label: 'Novo brinquedo', icon: Gem },
  { id: 'open-finance', label: 'Open Finance', icon: Landmark },
]

export function Sidebar({ active, onNavigate }: { active: ModuleId; onNavigate: (m: ModuleId) => void }) {
  const session = useSession()
  return (
    <aside className="hidden w-64 shrink-0 flex-col border-r border-line bg-surface/80 p-4 backdrop-blur-xl lg:sticky lg:top-0 lg:flex lg:h-screen lg:self-start lg:overflow-y-auto">
      <div className="mb-8 flex items-center gap-3 px-2 pt-2">
        <AlfredLogo size="sm" replayOnClick />
        <div>
          <div className="font-display text-lg leading-none">Alfred</div>
          <div className="mt-1 text-[11px] text-muted">Seu mordomo financeiro</div>
        </div>
      </div>
      <nav className="flex-1 space-y-1">
        {NAV.map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => onNavigate(id)} aria-current={active === id}
            className={cn('relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm',
              active === id ? 'bg-elevated text-gold' : 'text-muted hover:bg-elevated/70 hover:text-ink')}>
            <span className={cn('absolute left-0 top-1/2 w-[3px] -translate-y-1/2 rounded-full bg-gold transition-all duration-300 ease-apple',
              active === id ? 'h-5 opacity-100' : 'h-0 opacity-0')} />
            <Icon size={18} className={cn('transition-transform duration-300 ease-apple', active === id && 'scale-110')} />{label}
          </button>
        ))}
      </nav>
      <div className="mt-auto space-y-2 border-t border-line px-2 pt-4 text-xs text-muted">
        <div className="flex items-center gap-2">
          <span className={cn('h-2 w-2 rounded-full', session.mode === 'supabase' ? 'bg-pos' : 'bg-warn')} />
          {session.mode === 'supabase' ? 'Sincronizado (Supabase)' : 'Modo local (demo)'}
        </div>
        {session.email && <div className="truncate">{session.email}</div>}
        {session.signOut && (
          <button onClick={session.signOut} className="flex items-center gap-2 hover:text-ink"><LogOut size={14} />Sair</button>
        )}
      </div>
    </aside>
  )
}

export function MobileNav({ active, onNavigate }: { active: ModuleId; onNavigate: (m: ModuleId) => void }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex justify-around border-t border-line bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      {NAV.map(({ id, label, icon: Icon }) => (
        <button key={id} onClick={() => onNavigate(id)} aria-label={label}
          className={cn('flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px]', active === id ? 'text-gold' : 'text-muted')}>
          <Icon size={20} />{label.split(' ')[0]}
        </button>
      ))}
    </nav>
  )
}

export function Topbar({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  const { theme, toggleTheme } = useFinance()
  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      <div className="flex items-center gap-2">
        {actions}
        <button onClick={toggleTheme} aria-label="Alternar tema"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-elevated text-muted transition hover:text-ink">
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>
    </header>
  )
}

export function Container({ children }: { children: ReactNode }) {
  return <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 sm:px-8 lg:pb-8">{children}</main>
}
