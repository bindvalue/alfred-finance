import { useEffect, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { ScrollArea } from './ScrollArea'

/** Sheet: sobe de baixo no mobile, modal centralizado no desktop. Animação de entrada e saída. */
export function Modal({ open, onClose, title, children, footer }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode
}) {
  const [mounted, setMounted] = useState(open)
  const closing = mounted && !open

  useEffect(() => {
    if (open) { setMounted(true); return }
    const t = setTimeout(() => setMounted(false), 180)
    return () => clearTimeout(t)
  }, [open])

  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', esc)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = '' }
  }, [open, onClose])

  if (!mounted) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className={`absolute inset-0 bg-black/55 backdrop-blur-sm ${closing ? 'animate-fade-out' : 'animate-fade-in'}`} onClick={onClose} />
      <div className={`relative flex max-h-[92vh] w-full flex-col rounded-t-2xl border border-line bg-surface shadow-2xl sm:max-w-lg sm:rounded-2xl ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`}>
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="font-display text-lg">{title}</h2>
          <button onClick={onClose} aria-label="Fechar" className="rounded-full p-1.5 text-muted hover:bg-elevated hover:text-ink">
            <X size={18} />
          </button>
        </header>
        <ScrollArea thin className="flex-1 px-5 py-4">{children}</ScrollArea>
        {footer && <footer className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</footer>}
      </div>
    </div>
  )
}
