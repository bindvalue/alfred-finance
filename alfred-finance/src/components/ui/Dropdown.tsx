import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/utils/cn'

export interface DropdownItem { label: string; icon?: ReactNode; onClick: () => void; danger?: boolean }

export function Dropdown({ trigger, items, align = 'right' }: {
  trigger: ReactNode; items: DropdownItem[]; align?: 'left' | 'right'
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}
        className="rounded-lg p-1.5 text-muted hover:bg-elevated hover:text-ink transition">
        {trigger}
      </button>
      {open && (
        <div role="menu" className={cn(
          'absolute z-30 mt-1 min-w-40 animate-pop-in rounded-xl border border-line bg-elevated p-1 shadow-card',
          align === 'right' ? 'right-0 origin-top-right' : 'left-0 origin-top-left',
        )}>
          {items.map((it) => (
            <button key={it.label} role="menuitem"
              onClick={() => { it.onClick(); setOpen(false) }}
              className={cn('flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-line/60',
                it.danger ? 'text-neg' : 'text-ink')}>
              {it.icon}{it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
