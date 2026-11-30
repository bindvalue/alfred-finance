import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/utils/cn'

interface PopoverProps {
  open: boolean
  onClose: () => void
  anchorRef: RefObject<HTMLElement | null>
  children: ReactNode
  className?: string
  matchWidth?: boolean
  align?: 'left' | 'right'
  minWidth?: number
}

/**
 * Popover renderizado via portal em document.body (position: fixed) para nunca ser cortado
 * por containers com overflow-hidden ou overflow-y-auto (ex.: Modal, Card).
 */
export function Popover({
  open, onClose, anchorRef, children, className, matchWidth = false, align = 'left', minWidth = 200,
}: PopoverProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; left: number; width?: number; flip: boolean }>({
    top: 0, left: 0, flip: false,
  })

  useLayoutEffect(() => {
    if (!open) return
    const update = () => {
      const anchor = anchorRef.current
      if (!anchor) return
      const rect = anchor.getBoundingClientRect()
      const panelH = panelRef.current?.offsetHeight || 280
      const panelW = matchWidth ? rect.width : Math.max(panelRef.current?.offsetWidth || minWidth, minWidth)
      const spaceBelow = window.innerHeight - rect.bottom
      const flip = spaceBelow < panelH + 12 && rect.top > panelH + 12
      const top = flip ? Math.max(8, rect.top - panelH - 6) : Math.min(window.innerHeight - panelH - 8, rect.bottom + 6)
      const rawLeft = align === 'right' ? rect.right - panelW : rect.left
      const left = Math.max(8, Math.min(rawLeft, window.innerWidth - panelW - 8))
      setPos({ top, left, width: matchWidth ? Math.max(rect.width, minWidth) : undefined, flip })
    }
    update()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [open, anchorRef, matchWidth, align, minWidth])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (anchorRef.current?.contains(target) || panelRef.current?.contains(target)) return
      onClose()
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, onClose, anchorRef])

  if (!open) return null

  return createPortal(
    <div
      ref={panelRef}
      style={{ top: pos.top, left: pos.left, width: pos.width, minWidth: matchWidth ? undefined : minWidth }}
      className={cn(
        'fixed z-[70] rounded-2xl border border-line bg-elevated/95 p-1.5 shadow-2xl backdrop-blur-xl animate-pop-in',
        pos.flip ? 'origin-bottom' : 'origin-top',
        className,
      )}
    >
      {children}
    </div>,
    document.body,
  )
}
