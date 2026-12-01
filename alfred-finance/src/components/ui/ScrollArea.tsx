import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '@/utils/cn'

interface ScrollAreaProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode
  orientation?: 'vertical' | 'horizontal' | 'both'
  thin?: boolean
}

/** Container de rolagem customizado com barra discreta estilo macOS adaptada ao tema. */
export function ScrollArea({
  children,
  orientation = 'vertical',
  thin = true,
  className,
  ...rest
}: ScrollAreaProps) {
  const overflowClass =
    orientation === 'horizontal'
      ? 'overflow-x-auto overflow-y-hidden'
      : orientation === 'both'
        ? 'overflow-auto'
        : 'overflow-y-auto overflow-x-hidden'

  return (
    <div
      className={cn(
        overflowClass,
        'scroll-smooth overscroll-contain',
        thin && 'alfred-scroll',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  )
}
