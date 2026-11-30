import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { Field, fieldClass } from './Input'
import { Popover } from './Popover'
import { cn } from '@/utils/cn'

export interface SelectOption {
  value: string
  label: string
  color?: string
}

interface Props {
  label?: string
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  compact?: boolean
  disabled?: boolean
  footer?: (close: () => void) => ReactNode
  'aria-label'?: string
}

export function Select({
  label, value, options, onChange, placeholder = 'Selecione…', className,
  compact = false, disabled = false, footer, 'aria-label': ariaLabel,
}: Props) {
  const [open, setOpen] = useState(false)
  const [focusIdx, setFocusIdx] = useState(-1)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const current = options.find((o) => o.value === value)

  const toggle = () => {
    if (disabled) return
    setOpen((o) => {
      const next = !o
      if (next) setFocusIdx(Math.max(0, options.findIndex((x) => x.value === value)))
      return next
    })
  }

  const pick = (val: string) => {
    onChange(val)
    setOpen(false)
    triggerRef.current?.focus()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault()
      setOpen(true)
      setFocusIdx(Math.max(0, options.findIndex((x) => x.value === value)))
      return
    }
    if (!open) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setFocusIdx((i) => Math.min(options.length - 1, i + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setFocusIdx((i) => Math.max(0, i - 1))
    } else if (e.key === 'Enter' && focusIdx >= 0 && options[focusIdx]) {
      e.preventDefault()
      pick(options[focusIdx].value)
    }
  }

  const button = (
    <button
      ref={triggerRef}
      type="button"
      disabled={disabled}
      aria-label={ariaLabel ?? label}
      aria-haspopup="listbox"
      aria-expanded={open}
      onClick={toggle}
      onKeyDown={onKeyDown}
      className={cn(
        fieldClass,
        'flex items-center justify-between gap-2 text-left',
        compact && 'h-8 rounded-lg px-2.5 text-xs',
        open && 'border-gold/60 ring-2 ring-gold/30',
        disabled && 'cursor-not-allowed opacity-50',
        className,
      )}
    >
      <span className="flex min-w-0 items-center gap-2 truncate">
        {current?.color && <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: current.color }} />}
        <span className={cn('truncate', !current && 'text-muted')}>
          {current?.label ?? placeholder}
        </span>
      </span>
      <ChevronDown size={compact ? 14 : 16} className={cn('shrink-0 text-muted transition-transform duration-200', open && 'rotate-180 text-gold')} />
    </button>
  )

  return (
    <>
      {label ? <Field label={label}>{button}</Field> : button}
      <Popover open={open} onClose={() => setOpen(false)} anchorRef={triggerRef} matchWidth minWidth={190}>
        <div role="listbox" className="max-h-64 overflow-y-auto py-0.5">
          {options.map((o, idx) => {
            const active = o.value === value
            const focused = idx === focusIdx
            return (
              <button
                key={o.value}
                type="button"
                role="option"
                aria-selected={active}
                onMouseEnter={() => setFocusIdx(idx)}
                onClick={() => pick(o.value)}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-sm transition-colors',
                  active ? 'bg-gold/15 text-gold font-medium' : focused ? 'bg-line/50 text-ink' : 'text-ink hover:bg-line/40',
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {o.color && <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: o.color }} />}
                  <span className="truncate">{o.label}</span>
                </span>
                {active && <Check size={14} className="shrink-0 text-gold" />}
              </button>
            )
          })}
        </div>
        {footer && (
          <div className="mt-1 border-t border-line pt-1">
            {footer(() => setOpen(false))}
          </div>
        )}
      </Popover>
    </>
  )
}
