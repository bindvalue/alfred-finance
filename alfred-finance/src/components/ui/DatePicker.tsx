import { useEffect, useMemo, useRef, useState } from 'react'
import { Calendar, CalendarRange, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { Field, fieldClass } from './Input'
import { Popover } from './Popover'
import { addMonths, currentMonth, formatDate, formatDateShort, monthLabel, monthStartEnd, todayISO } from '@/utils/format'
import { cn } from '@/utils/cn'

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

function buildCalendarDays(month: string) {
  const [y, m] = month.split('-').map(Number)
  const firstDow = new Date(y, m - 1, 1).getDay()
  const daysInMonth = new Date(y, m, 0).getDate()
  const cells: ({ iso: string; day: number } | null)[] = []
  for (let i = 0; i < firstDow; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ iso: `${month}-${String(d).padStart(2, '0')}`, day: d })
  }
  return cells
}

interface DatePickerProps {
  label?: string
  value: string // YYYY-MM-DD
  onChange: (iso: string) => void
  min?: string
  max?: string
  compact?: boolean
  placeholder?: string
  className?: string
  'aria-label'?: string
}

export function DatePicker({
  label, value, onChange, min, max, compact = false, placeholder = 'Selecionar data', className, 'aria-label': ariaLabel,
}: DatePickerProps) {
  const [open, setOpen] = useState(false)
  const [viewMonth, setViewMonth] = useState(() => (value ? value.slice(0, 7) : currentMonth()))
  const triggerRef = useRef<HTMLButtonElement>(null)
  const today = todayISO()

  useEffect(() => {
    if (open) setViewMonth(value ? value.slice(0, 7) : currentMonth())
  }, [open, value])

  const cells = useMemo(() => buildCalendarDays(viewMonth), [viewMonth])

  const selectDay = (iso: string) => {
    if ((min && iso < min) || (max && iso > max)) return
    onChange(iso)
    setOpen(false)
  }

  const trigger = (
    <button
      ref={triggerRef}
      type="button"
      aria-label={ariaLabel ?? label ?? 'Data'}
      aria-expanded={open}
      onClick={() => setOpen((o) => !o)}
      className={cn(
        fieldClass,
        'flex items-center justify-between gap-2 text-left',
        compact && 'h-8 rounded-lg px-2.5 text-xs',
        open && 'border-gold/60 ring-2 ring-gold/30',
        className,
      )}
    >
      <span className="flex items-center gap-2 truncate">
        <Calendar size={compact ? 13 : 15} className="shrink-0 text-muted" />
        <span className={cn('money', !value && 'text-muted')}>
          {value ? (compact ? formatDateShort(value) : formatDate(value)) : placeholder}
        </span>
      </span>
      <ChevronDown size={compact ? 13 : 15} className={cn('shrink-0 text-muted transition-transform duration-200', open && 'rotate-180 text-gold')} />
    </button>
  )

  return (
    <>
      {label ? <Field label={label}>{trigger}</Field> : trigger}
      <Popover open={open} onClose={() => setOpen(false)} anchorRef={triggerRef} minWidth={276}>
        <div className="p-2">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label="Mês anterior" onClick={() => setViewMonth((m) => addMonths(m, -1))}
              className="rounded-lg p-1.5 text-muted hover:bg-line/50 hover:text-ink">
              <ChevronLeft size={16} />
            </button>
            <span className="text-sm font-semibold capitalize">{monthLabel(viewMonth, true)}</span>
            <button type="button" aria-label="Próximo mês" onClick={() => setViewMonth((m) => addMonths(m, 1))}
              className="rounded-lg p-1.5 text-muted hover:bg-line/50 hover:text-ink">
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-medium text-muted">
            {WEEKDAYS.map((w, i) => <div key={i} className="py-1">{w}</div>)}
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center">
            {cells.map((c, i) => {
              if (!c) return <div key={`empty-${i}`} />
              const selected = c.iso === value
              const isToday = c.iso === today
              const disabled = Boolean((min && c.iso < min) || (max && c.iso > max))
              return (
                <button
                  key={c.iso}
                  type="button"
                  disabled={disabled}
                  onClick={() => selectDay(c.iso)}
                  className={cn(
                    'money mx-auto flex h-8 w-8 items-center justify-center rounded-full text-xs transition',
                    selected ? 'bg-gold font-semibold text-[#1a1608]' : 'hover:bg-line/60',
                    !selected && isToday && 'ring-1 ring-gold/60 text-gold',
                    disabled && 'opacity-30 pointer-events-none',
                  )}
                >
                  {c.day}
                </button>
              )
            })}
          </div>

          <div className="mt-2 flex items-center justify-between border-t border-line pt-2 text-xs">
            <button type="button" onClick={() => selectDay(today)}
              className="rounded-lg px-2 py-1 font-medium text-gold hover:bg-gold/10">
              Hoje
            </button>
            <span className="money text-muted">{value ? formatDate(value) : ''}</span>
          </div>
        </div>
      </Popover>
    </>
  )
}

interface DateRangePickerProps {
  value: { start: string; end: string }
  onChange: (range: { start: string; end: string }) => void
  className?: string
}

export function DateRangePicker({ value, onChange, className }: DateRangePickerProps) {
  const [open, setOpen] = useState(false)
  const [viewMonth, setViewMonth] = useState(() => (value.start ? value.start.slice(0, 7) : currentMonth()))
  const [draftStart, setDraftStart] = useState<string | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const today = todayISO()

  useEffect(() => {
    if (open) {
      setViewMonth(value.start ? value.start.slice(0, 7) : currentMonth())
      setDraftStart(null)
    }
  }, [open, value.start])

  const cells = useMemo(() => buildCalendarDays(viewMonth), [viewMonth])

  const onPickDay = (iso: string) => {
    if (!draftStart) {
      setDraftStart(iso)
      return
    }
    const [start, end] = iso < draftStart ? [iso, draftStart] : [draftStart, iso]
    onChange({ start, end })
    setDraftStart(null)
    setOpen(false)
  }

  const cm = currentMonth()
  const year = cm.slice(0, 4)
  const presets = [
    { label: 'Este mês', range: monthStartEnd(cm) },
    { label: 'Últ. 3 meses', range: { start: monthStartEnd(addMonths(cm, -2)).start, end: monthStartEnd(cm).end } },
    { label: 'Próx. 3 meses', range: { start: monthStartEnd(cm).start, end: monthStartEnd(addMonths(cm, 2)).end } },
    { label: 'Próx. 6 meses', range: { start: monthStartEnd(cm).start, end: monthStartEnd(addMonths(cm, 5)).end } },
    { label: 'Este ano', range: { start: `${year}-01-01`, end: `${year}-12-31` } },
  ]

  const activeStart = draftStart ?? value.start
  const activeEnd = draftStart ? draftStart : value.end

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label="Selecionar período"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          fieldClass,
          'flex w-auto items-center justify-between gap-2 whitespace-nowrap',
          open && 'border-gold/60 ring-2 ring-gold/30',
          className,
        )}
      >
        <span className="flex items-center gap-2">
          <CalendarRange size={15} className="shrink-0 text-gold" />
          <span className="money text-sm">
            {formatDateShort(value.start)} → {formatDateShort(value.end)}
          </span>
        </span>
        <ChevronDown size={15} className={cn('text-muted transition-transform duration-200', open && 'rotate-180 text-gold')} />
      </button>

      <Popover open={open} onClose={() => setOpen(false)} anchorRef={triggerRef} minWidth={310}>
        <div className="p-2">
          <div className="mb-3 flex flex-wrap gap-1.5">
            {presets.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => { onChange(p.range); setDraftStart(null); setOpen(false) }}
                className="rounded-lg border border-line bg-surface px-2 py-1 text-[11px] text-muted transition hover:border-gold/50 hover:text-ink"
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label="Mês anterior" onClick={() => setViewMonth((m) => addMonths(m, -1))}
              className="rounded-lg p-1.5 text-muted hover:bg-line/50 hover:text-ink">
              <ChevronLeft size={16} />
            </button>
            <span className="text-sm font-semibold capitalize">{monthLabel(viewMonth, true)}</span>
            <button type="button" aria-label="Próximo mês" onClick={() => setViewMonth((m) => addMonths(m, 1))}
              className="rounded-lg p-1.5 text-muted hover:bg-line/50 hover:text-ink">
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-medium text-muted">
            {WEEKDAYS.map((w, i) => <div key={i} className="py-1">{w}</div>)}
          </div>

          <div className="grid grid-cols-7 gap-y-0.5 text-center">
            {cells.map((c, i) => {
              if (!c) return <div key={`e-${i}`} />
              const isEdge = c.iso === activeStart || c.iso === activeEnd
              const inRange = activeStart && activeEnd && c.iso > activeStart && c.iso < activeEnd
              const isToday = c.iso === today
              return (
                <button
                  key={c.iso}
                  type="button"
                  onClick={() => onPickDay(c.iso)}
                  className={cn(
                    'money flex h-8 items-center justify-center text-xs transition',
                    isEdge
                      ? 'rounded-full bg-gold font-semibold text-[#1a1608]'
                      : inRange
                        ? 'bg-gold/15 text-ink'
                        : 'rounded-full hover:bg-line/60',
                    !isEdge && isToday && 'ring-1 ring-gold/60 text-gold',
                  )}
                >
                  {c.day}
                </button>
              )
            })}
          </div>

          <div className="mt-2 border-t border-line pt-2 text-center text-[11px] text-muted">
            {draftStart ? `Início: ${formatDate(draftStart)} — clique na data final` : `${formatDate(value.start)} até ${formatDate(value.end)}`}
          </div>
        </div>
      </Popover>
    </>
  )
}
