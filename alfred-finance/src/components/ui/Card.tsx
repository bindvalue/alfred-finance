import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '@/utils/cn'

export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('rounded-2xl border border-line bg-surface shadow-card', className)} {...rest} />
}

export function CardHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 px-5 pt-5">
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

export function Stat({ label, value, sub, tone, icon }: {
  label: string; value: string; sub?: ReactNode; tone?: 'pos' | 'neg' | 'warn' | 'gold'; icon?: ReactNode
}) {
  const color = tone ? { pos: 'text-pos', neg: 'text-neg', warn: 'text-warn', gold: 'text-gold' }[tone] : 'text-ink'
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between text-xs font-medium text-muted">
        {label}{icon}
      </div>
      <div className={cn('money mt-2 text-2xl font-semibold', color)}>{value}</div>
      {sub && <div className="mt-1 text-xs text-muted">{sub}</div>}
    </Card>
  )
}
