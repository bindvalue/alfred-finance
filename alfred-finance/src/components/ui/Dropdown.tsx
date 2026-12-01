import { useRef, useState, type ReactNode } from 'react'
import { Popover } from './Popover'
import { cn } from '@/utils/cn'

export interface DropdownItem { label: string; icon?: ReactNode; onClick: () => void; danger?: boolean }

export function Dropdown({ trigger, items, align = 'right' }: {
  trigger: ReactNode; items: DropdownItem[]; align?: 'left' | 'right'
}) {
  const [open, setOpen] = useState(false)
  const btnRef = useRef<HTMLButtonElement>(null)

  return (
    <div className="inline-flex">
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="rounded-lg p-1.5 text-muted transition hover:bg-elevated hover:text-ink"
      >
        {trigger}
      </button>

      <Popover open={open} onClose={() => setOpen(false)} anchorRef={btnRef} align={align} minWidth={192} className="p-1">
        <div role="menu" className="space-y-0.5">
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              onClick={() => { it.onClick(); setOpen(false) }}
              className={cn(
                'flex w-full items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-left text-sm transition hover:bg-surface/80',
                it.danger ? 'text-neg' : 'text-ink',
              )}
            >
              {it.icon}
              <span>{it.label}</span>
            </button>
          ))}
        </div>
      </Popover>
    </div>
  )
}
