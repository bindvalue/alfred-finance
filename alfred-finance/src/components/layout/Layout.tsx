import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ChevronUp, Gem, Instagram, Landmark, LayoutDashboard, LayoutGrid, ListOrdered,
  LogOut, Minimize2, Moon, PanelLeftClose, PanelLeftOpen, Phone, PiggyBank, Sparkles, Sun, TrendingUp, UserRound,
  type LucideIcon,
} from 'lucide-react'
import { AlfredLogo } from '@/components/ui/AlfredLogo'
import { useFinance } from '@/context/FinanceContext'
import { useSession } from '@/context/AuthContext'
import { useLocalStorage } from '@/hooks/useLocalStorage'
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

export type ModuleId = 'overview' | 'transactions' | 'reserves' | 'investments' | 'profile' | 'advisor' | 'wish' | 'open-finance'

export const NAV: { id: ModuleId; label: string; short: string; icon: LucideIcon }[] = [
  { id: 'overview', label: 'Visão geral', short: 'Início', icon: LayoutDashboard },
  { id: 'profile', label: 'Perfil financeiro', short: 'Perfil', icon: UserRound },
  { id: 'transactions', label: 'Lançamentos', short: 'Gastos', icon: ListOrdered },
  { id: 'reserves', label: 'Reservas', short: 'Reserva', icon: PiggyBank },
  { id: 'investments', label: 'Investimentos', short: 'Carteira', icon: TrendingUp },
  { id: 'advisor', label: 'Agente Alfred', short: 'Alfred', icon: Sparkles },
  { id: 'wish', label: 'Novo brinquedo', short: 'Simular', icon: Gem },
  { id: 'open-finance', label: 'Open Finance', short: 'Bancos', icon: Landmark },
]

const DOCK_IDS: ModuleId[] = ['overview', 'transactions', 'reserves', 'advisor', 'wish']
const DOCK_ITEMS = DOCK_IDS.map((id) => NAV.find((n) => n.id === id)!)

export function Sidebar({ active, onNavigate }: { active: ModuleId; onNavigate: (m: ModuleId) => void }) {
  const session = useSession()
  const [collapsed, setCollapsed] = useLocalStorage<boolean>('alfred:sidebar-collapsed', false)

  return (
    <aside
      className={cn(
        'hidden shrink-0 flex-col border-r border-line bg-surface/80 backdrop-blur-xl transition-[width,padding] duration-300 ease-apple lg:sticky lg:top-0 lg:flex lg:h-screen lg:self-start',
        collapsed ? 'w-[82px] px-2.5 py-4' : 'w-[272px] p-4',
      )}
    >
      <div className={cn('mb-7 flex items-center pt-1', collapsed ? 'flex-col gap-3' : 'justify-between gap-1.5 px-0.5')}>
        <div className="flex min-w-0 items-center gap-2.5">
          <AlfredLogo size="sm" replayOnClick />
          <div
            className={cn(
              'overflow-hidden whitespace-nowrap transition-all duration-300 ease-apple',
              collapsed ? 'max-w-0 opacity-0' : 'max-w-[170px] opacity-100',
            )}
          >
            <div className="font-display text-lg leading-none">Alfred</div>
            <div className="mt-1 text-[11px] text-muted">Seu mordomo financeiro</div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? 'Expandir menu lateral' : 'Encolher menu lateral'}
          title={collapsed ? 'Expandir menu' : 'Encolher menu'}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-muted transition hover:bg-elevated hover:text-ink"
        >
          {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </button>
      </div>

      <nav className="flex-1 space-y-1">
        {NAV.map(({ id, label, icon: Icon }) => {
          const isActive = active === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              aria-current={isActive ? 'page' : undefined}
              title={collapsed ? label : undefined}
              className={cn(
                'group relative flex w-full items-center rounded-xl py-2.5 text-sm transition-all duration-300 ease-apple',
                collapsed ? 'justify-center px-0' : 'gap-3 px-3',
                isActive ? 'bg-elevated text-gold' : 'text-muted hover:bg-elevated/70 hover:text-ink',
              )}
            >
              <span
                className={cn(
                  'absolute left-0 top-1/2 w-[3px] -translate-y-1/2 rounded-full bg-gold transition-all duration-300 ease-apple',
                  isActive ? 'h-5 opacity-100' : 'h-0 opacity-0',
                )}
              />
              <Icon size={18} className={cn('shrink-0 transition-transform duration-300 ease-apple', isActive && 'scale-110')} />
              <span
                className={cn(
                  'overflow-hidden whitespace-nowrap text-left transition-all duration-300 ease-apple',
                  collapsed ? 'max-w-0 opacity-0' : 'max-w-[160px] opacity-100',
                )}
              >
                {label}
              </span>

              {collapsed && (
                <span className="pointer-events-none absolute left-full z-40 ml-3 whitespace-nowrap rounded-xl border border-line bg-elevated px-2.5 py-1.5 text-xs font-medium text-ink opacity-0 shadow-card transition-all duration-150 group-hover:translate-x-0.5 group-hover:opacity-100">
                  {label}
                </span>
              )}
            </button>
          )
        })}
      </nav>

      <div className={cn('mt-auto space-y-2 border-t border-line pt-4 text-xs text-muted', collapsed ? 'flex flex-col items-center px-0' : 'px-2')}>
        <div className={cn('flex items-center gap-2', collapsed && 'justify-center')} title={session.mode === 'supabase' ? 'Sincronizado (Supabase)' : 'Modo local (demo)'}>
          <span className={cn('h-2 w-2 shrink-0 rounded-full', session.mode === 'supabase' ? 'bg-pos' : 'bg-warn')} />
          <span className={cn('overflow-hidden whitespace-nowrap transition-all duration-300 ease-apple', collapsed ? 'max-w-0 opacity-0' : 'max-w-[180px] opacity-100')}>
            {session.mode === 'supabase' ? 'Sincronizado (Supabase)' : 'Modo local (demo)'}
          </span>
        </div>
        {session.email && !collapsed && <div className="truncate">{session.email}</div>}
        {session.signOut && (
          <button
            type="button"
            onClick={session.signOut}
            title={collapsed ? 'Sair' : undefined}
            className={cn('flex items-center gap-2 rounded-lg py-1 hover:text-ink', collapsed && 'justify-center px-2')}
          >
            <LogOut size={14} className="shrink-0" />
            <span className={cn('overflow-hidden whitespace-nowrap transition-all duration-300 ease-apple', collapsed ? 'max-w-0 opacity-0' : 'max-w-[80px] opacity-100')}>
              Sair
            </span>
          </button>
        )}
      </div>
    </aside>
  )
}

export function MobileNav({ active, onNavigate }: { active: ModuleId; onNavigate: (m: ModuleId) => void }) {
  const { theme, toggleTheme } = useFinance()
  const session = useSession()
  const [expanded, setExpanded] = useState(false)
  const [minimized, setMinimized] = useState(false)
  const lastY = useRef(0)

  const currentItem = NAV.find((n) => n.id === active) ?? NAV[0]
  const CurrentIcon = currentItem.icon

  // Encolhe suavemente ao rolar para baixo e reexpande ao rolar para cima
  useEffect(() => {
    lastY.current = window.scrollY
    const onScroll = () => {
      if (expanded) return
      const y = window.scrollY
      const delta = y - lastY.current
      if (y < 40) setMinimized(false)
      else if (y > 120 && delta > 14) setMinimized(true)
      else if (delta < -10) setMinimized(false)
      lastY.current = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [expanded])

  const selectModule = (id: ModuleId) => {
    onNavigate(id)
    setExpanded(false)
    setMinimized(false)
  }

  return (
    <div className="lg:hidden">
      {expanded && (
        <div
          className="fixed inset-0 z-30 bg-black/45 backdrop-blur-[2px] animate-fade-in"
          onClick={() => setExpanded(false)}
          aria-hidden="true"
        />
      )}

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-md flex-col items-center">
          {/* Painel acoplado expandido (todos os 6 módulos + sessão/tema) */}
          {expanded && (
            <div
              role="dialog"
              aria-label="Menu completo"
              className="pointer-events-auto mb-2.5 w-full origin-bottom animate-pop-in rounded-[26px] border border-line/80 bg-surface/95 p-3 shadow-2xl backdrop-blur-2xl"
            >
              <div className="mb-2.5 flex items-center justify-between px-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">Navegação</span>
                <button
                  type="button"
                  onClick={() => { setExpanded(false); setMinimized(true) }}
                  className="inline-flex items-center gap-1 rounded-full bg-elevated px-2.5 py-1 text-[11px] font-medium text-muted hover:text-ink"
                >
                  <Minimize2 size={12} />Recolher barra
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {NAV.map(({ id, label, icon: Icon }) => {
                  const isActive = active === id
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => selectModule(id)}
                      className={cn(
                        'flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left text-xs font-medium transition',
                        isActive
                          ? 'border-gold/40 bg-gold/15 text-gold'
                          : 'border-line/60 bg-elevated/70 text-ink hover:bg-elevated',
                      )}
                    >
                      <Icon size={17} className="shrink-0" />
                      <span className="truncate">{label}</span>
                    </button>
                  )
                })}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/80 px-1 pt-2.5 text-xs text-muted">
                <div className="flex min-w-0 items-center gap-2">
                  <span className={cn('h-2 w-2 shrink-0 rounded-full', session.mode === 'supabase' ? 'bg-pos' : 'bg-warn')} />
                  <span className="truncate">
                    {session.email || (session.mode === 'supabase' ? 'Sincronizado' : 'Modo local')}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="inline-flex items-center gap-1 rounded-xl border border-line bg-elevated px-2.5 py-1.5 text-xs text-ink"
                  >
                    {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
                    {theme === 'dark' ? 'Claro' : 'Escuro'}
                  </button>
                  {session.signOut && (
                    <button
                      type="button"
                      onClick={session.signOut}
                      className="inline-flex items-center gap-1 rounded-xl border border-line bg-elevated px-2.5 py-1.5 text-xs text-neg"
                    >
                      <LogOut size={13} />Sair
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Dock estilo novo Instagram: alterna entre mini-pílula e dock clean */}
          {minimized && !expanded ? (
            <button
              type="button"
              onClick={() => setMinimized(false)}
              aria-label="Expandir menu inferior"
              className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-line/80 bg-surface/85 px-4 py-2 text-xs font-medium text-ink shadow-2xl backdrop-blur-2xl transition-all duration-300 ease-apple hover:border-gold/50 active:scale-95"
            >
              <CurrentIcon size={16} className="text-gold" />
              <span>{currentItem.label}</span>
              <ChevronUp size={14} className="text-muted" />
            </button>
          ) : (
            <nav
              aria-label="Menu principal"
              className="pointer-events-auto flex w-full items-center justify-between gap-1 rounded-[28px] border border-line/80 bg-surface/85 px-2 py-1.5 shadow-2xl backdrop-blur-2xl transition-all duration-300 ease-apple"
            >
              {DOCK_ITEMS.map(({ id, label, short, icon: Icon }) => {
                const isActive = active === id
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => selectModule(id)}
                    aria-label={label}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 transition-all duration-300 ease-apple',
                      isActive ? 'bg-gold/15 text-gold' : 'text-muted hover:text-ink',
                    )}
                  >
                    <Icon size={20} strokeWidth={isActive ? 2.2 : 1.8} className={cn('transition-transform duration-300 ease-apple', isActive && 'scale-105')} />
                    <span className="text-[10px] font-medium leading-none">{short}</span>
                    <span className={cn('mt-0.5 h-1 w-1 rounded-full bg-gold transition-all duration-300', isActive ? 'opacity-100 scale-100' : 'opacity-0 scale-0')} />
                  </button>
                )
              })}

              <button
                type="button"
                onClick={() => setExpanded((e) => !e)}
                aria-label={expanded ? 'Fechar mais opções' : 'Mais opções'}
                aria-expanded={expanded}
                className={cn(
                  'relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 transition-all duration-300 ease-apple',
                  expanded || !DOCK_IDS.includes(active) ? 'bg-gold/15 text-gold' : 'text-muted hover:text-ink',
                )}
              >
                {expanded ? (
                  <ChevronUp size={20} className="rotate-180 transition-transform duration-300 ease-apple" />
                ) : (
                  <LayoutGrid size={20} strokeWidth={!DOCK_IDS.includes(active) ? 2.2 : 1.8} />
                )}
                <span className="text-[10px] font-medium leading-none">Menu</span>
                <span className={cn('mt-0.5 h-1 w-1 rounded-full bg-gold transition-all duration-300', !DOCK_IDS.includes(active) ? 'opacity-100 scale-100' : 'opacity-0 scale-0')} />
              </button>
            </nav>
          )}
        </div>
      </div>
    </div>
  )
}

export function Topbar({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  const { theme, toggleTheme } = useFinance()
  return (
    <header className="mb-6">
      <div className="mb-3 flex items-center justify-between lg:hidden">
        <div className="flex items-center gap-2.5">
          <AlfredLogo size="sm" replayOnClick />
          <div>
            <div className="font-display text-base leading-none">Alfred</div>
            <div className="mt-0.5 text-[10px] text-muted">Seu mordomo financeiro</div>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Alternar tema"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-elevated text-muted transition hover:text-ink"
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {actions}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Alternar tema"
            className="hidden h-10 w-10 items-center justify-center rounded-xl border border-line bg-elevated text-muted transition hover:text-ink lg:flex"
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </div>
    </header>
  )
}

export function Footer({ compact = false, className }: { compact?: boolean; className?: string }) {
  const year = new Date().getFullYear()
  return (
    <footer
      className={cn(
        'border-t border-line/70 flex flex-col items-center justify-between gap-2.5 text-xs text-muted sm:flex-row',
        compact ? 'mt-8 pt-4' : 'mt-12 pt-5',
        className,
      )}
    >
      <div className="text-center sm:text-left">
        © {year} <span className="font-display text-ink">Alfred</span> · Desenvolvido por{' '}
        <span className="font-medium text-ink">Luiz F Corsini</span>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-4">
        <a
          href="https://instagram.com/bindvalue.dev"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 transition hover:text-gold"
        >
          <Instagram size={13} />
          <span>@bindvalue.dev</span>
        </a>
        <a
          href="https://wa.me/5531982363598"
          target="_blank"
          rel="noopener noreferrer"
          className="money inline-flex items-center gap-1.5 transition hover:text-gold"
        >
          <Phone size={13} />
          <span>(31) 9 8236-3598</span>
        </a>
      </div>
    </footer>
  )
}

export function Container({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen w-full min-w-0 max-w-6xl flex-1 flex-col px-4 py-5 pb-28 sm:px-8 lg:py-6 lg:pb-8">
      <div className="flex-1">{children}</div>
      <Footer />
    </main>
  )
}
