import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/utils/cn'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
}

const variants: Record<Variant, string> = {
  primary: 'bg-gold text-[#1a1608] hover:brightness-110 active:brightness-95 font-semibold',
  secondary: 'bg-elevated text-ink border border-line hover:bg-line/50',
  ghost: 'text-muted hover:text-ink hover:bg-elevated',
  danger: 'bg-neg/15 text-neg hover:bg-neg/25',
}
const sizes: Record<Size, string> = { sm: 'h-8 px-3 text-sm', md: 'h-10 px-4 text-sm' }

export function Button({ variant = 'primary', size = 'md', className, ...rest }: Props) {
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition',
        'disabled:opacity-40 disabled:pointer-events-none',
        variants[variant], sizes[size], className,
      )}
      {...rest}
    />
  )
}
