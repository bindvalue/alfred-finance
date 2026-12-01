import type { InputHTMLAttributes, ReactNode } from 'react'
import { cn } from '@/utils/cn'

export const fieldClass =
  'w-full h-10 rounded-xl bg-elevated border border-line px-3 text-sm text-ink placeholder:text-muted/70 ' +
  'transition hover:border-muted/50 focus:border-gold/60'

interface FieldProps { label?: string; hint?: string; children: ReactNode; className?: string }
export function Field({ label, hint, children, className }: FieldProps) {
  return (
    <label className={cn('block space-y-1.5', className)}>
      {label && <span className="text-xs font-medium text-muted">{label}</span>}
      {children}
      {hint && <span className="block text-xs text-muted/80">{hint}</span>}
    </label>
  )
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  hint?: string
  /** Adiciona prefixo (ex.: R$) e aplica tabular-nums */
  money?: boolean
  suffix?: string
}

export function Input({ label, hint, money, suffix, className, ...rest }: InputProps) {
  return (
    <Field label={label} hint={hint}>
      <div
        className={cn(
          'flex h-10 w-full items-center gap-2 rounded-xl border border-line bg-elevated px-3 transition',
          'hover:border-muted/50 focus-within:border-gold/60 focus-within:ring-2 focus-within:ring-gold/60',
        )}
      >
        {money && <span className="shrink-0 select-none text-sm text-muted">R$</span>}
        <input
          className={cn(
            'min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-muted/70 outline-none focus-visible:ring-0',
            (money || rest.type === 'number') && 'money',
            money && 'text-right',
            className,
          )}
          {...(money ? { type: 'number', step: '0.01', min: 0, inputMode: 'decimal' as const } : {})}
          {...rest}
        />
        {suffix && <span className="shrink-0 select-none whitespace-nowrap text-xs text-muted">{suffix}</span>}
      </div>
    </Field>
  )
}
