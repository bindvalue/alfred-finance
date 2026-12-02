import type { ReactNode } from 'react'
import { cn } from '@/utils/cn'

type Tone = 'neutral' | 'pos' | 'neg' | 'warn' | 'gold'
const tones: Record<Tone, string> = {
  neutral: 'bg-elevated text-muted',
  pos: 'bg-pos/15 text-pos',
  neg: 'bg-neg/15 text-neg',
  warn: 'bg-warn/15 text-warn',
  gold: 'bg-gold/15 text-gold',
}

export function Badge({ tone = 'neutral', children, className, title }: {
  tone?: Tone; children: ReactNode; className?: string; title?: string
}) {
  return (
    <span title={title} className={cn('inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium', tones[tone], className)}>
      {children}
    </span>
  )
}
