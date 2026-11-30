import { useEffect, useRef, useState } from 'react'
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { Field, fieldClass } from './Input'
import { Popover } from './Popover'
import { addMonths, currentMonth, monthLabel } from '@/utils/format'
import { cn } from '@/utils/cn'

const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

interface MonthPickerProps {
  value: string // YYYY-MM
  onChange: (month: string) => void
  label?: string
  variant?: 'stepper' | 'field'
  className?: string
}

export function MonthPicker({ value, onChange, label, variant = 'stepper', className }: MonthPickerProps) {
  const [open, setOpen] = useState(false)
  const [year, setYear] = useState(() => Number(value.slice(0, 4)) || new Date().getFullYear())
  const anchorRef = useRef<HTMLDivElement>(null)
  const cm = currentMonth()

  useEffect(() => {
    if (open) setYear(Number(value.slice(0, 4)) || new Date().getFullYear())
  }, [open, value])

  const pickMonth = (monthIndex: number) => {
    onChange(`${year}-${String(monthIndex + 1).padStart(2, '0')}`)
    setOpen(false)
  }

  const trigger = variant === 'stepper' ? (
    <div ref={anchorRef} className={cn('flex h-10 items-center rounded-xl border border-line bg-elevated', open && 'border-gold/60 ring-2 ring-gold/30', className)}>
      <button type="button" aria-label="Mês anterior" className="px-2.5 text-muted hover:text-ink"
        onClick={() => onChange(addMonths(value, -1))}>
        <ChevronLeft size={18} />
      </button>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)}
        className="flex min-w-32 items-center justify-center gap-1.5 px-1 text-sm font-medium capitalize hover:text-gold">
        {monthLabel(value, true)}
        <ChevronDown size={14} className={cn('text-muted transition-transform duration-200', open && 'rotate-180 text-gold')} />
      </button>
      <button type="button" aria-label="Próximo mês" className="px-2.5 text-muted hover:text-ink"
        onClick={() => onChange(addMonths(value, 1))}>
        <ChevronRight size={18} />
      </button>
    </div>
  ) : (
    <div ref={anchorRef}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          fieldClass,
          'flex items-center justify-between gap-2 text-left capitalize',
          open && 'border-gold/60 ring-2 ring-gold/30',
          className,
        )}
      >
        <span className="flex items-center gap-2 truncate">
          <Calendar size={15} className="shrink-0 text-muted" />
          <span className="truncate">{monthLabel(value, true)}</span>
        </span>
        <ChevronDown size={15} className={cn('shrink-0 text-muted transition-transform duration-200', open && 'rotate-180 text-gold')} />
      </button>
    </div>
  )

  return (
    <>
      {label ? <Field label={label}>{trigger}</Field> : trigger}
      <Popover open={open} onClose={() => setOpen(false)} anchorRef={anchorRef} minWidth={248}>
        <div className="p-2">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label="Ano anterior" onClick={() => setYear((y) => y - 1)}
              className="rounded-lg p-1.5 text-muted hover:bg-line/50 hover:text-ink">
              <ChevronLeft size={16} />
            </button>
            <span className="money text-sm font-semibold">{year}</span>
            <button type="button" aria-label="Próximo ano" onClick={() => setYear((y) => y + 1)}
              className="rounded-lg p-1.5 text-muted hover:bg-line/50 hover:text-ink">
              <ChevronRight size={16} />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {MONTHS.map((m, idx) => {
              const iso = `${year}-${String(idx + 1).padStart(2, '0')}`
              const active = iso === value
              const isCur = iso === cm
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => pickMonth(idx)}
                  className={cn(
                    'rounded-xl py-2 text-xs font-medium transition',
                    active ? 'bg-gold font-semibold text-[#1a1608]' : 'hover:bg-line/50',
                    !active && isCur && 'ring-1 ring-gold/50 text-gold',
                  )}
                >
                  {m}
                </button>
              )
            })}
          </div>
          <div className="mt-2 border-t border-line pt-2 text-center">
            <button type="button" onClick={() => { onChange(cm); setOpen(false) }}
              className="rounded-lg px-3 py-1 text-xs font-medium text-gold hover:bg-gold/10">
              Mês atual
            </button>
          </div>
        </div>
      </Popover>
    </>
  )
}
