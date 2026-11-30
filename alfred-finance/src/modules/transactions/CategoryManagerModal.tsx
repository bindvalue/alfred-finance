import { useEffect, useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { CATEGORY_COLORS, DEFAULT_CATEGORIES } from '@/data/categories'
import { useFinance } from '@/context/FinanceContext'
import type { CategoryMeta, TxType } from '@/types'
import { cn } from '@/utils/cn'

interface Props {
  open: boolean
  onClose: () => void
  defaultKind?: TxType
  onCreated?: (cat: CategoryMeta) => void
}

export function CategoryManagerModal({ open, onClose, defaultKind = 'expense', onCreated }: Props) {
  const { customCategories, addCategory, removeCategory } = useFinance()
  const [label, setLabel] = useState('')
  const [kind, setKind] = useState<TxType>(defaultKind)
  const [color, setColor] = useState(CATEGORY_COLORS[0])

  useEffect(() => {
    if (!open) return
    setKind(defaultKind)
    setLabel('')
    setColor(CATEGORY_COLORS[customCategories.length % CATEGORY_COLORS.length])
  }, [open, defaultKind, customCategories.length])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!label.trim()) return
    const created = addCategory({ label: label.trim(), color, kind })
    setLabel('')
    onCreated?.(created)
    if (onCreated) onClose()
  }

  return (
    <Modal open={open} onClose={onClose} title="Gerenciar categorias"
      footer={<Button variant="ghost" onClick={onClose}>Fechar</Button>}>
      <div className="space-y-5">
        <form onSubmit={submit} className="space-y-3 rounded-2xl border border-line bg-elevated/60 p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted">Nova categoria</div>
          <div className="flex rounded-xl border border-line bg-surface p-0.5 text-xs font-medium">
            {([['expense', 'Saída'], ['income', 'Entrada']] as [TxType, string][]).map(([t, lbl]) => (
              <button key={t} type="button" onClick={() => setKind(t)}
                className={cn('flex-1 rounded-[10px] py-1.5 transition', kind === t
                  ? t === 'income' ? 'bg-pos/20 text-pos' : 'bg-neg/20 text-neg' : 'text-muted')}>
                {lbl}
              </button>
            ))}
          </div>
          <Input label="Nome da categoria" value={label} onChange={(e) => setLabel(e.target.value)}
            placeholder="Ex.: Carro, Internet, Água e Luz…" autoFocus />
          <div>
            <span className="text-xs font-medium text-muted">Cor</span>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {CATEGORY_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Cor ${c}`}
                  onClick={() => setColor(c)}
                  className={cn('h-7 w-7 rounded-full transition', color === c && 'ring-2 ring-gold ring-offset-2 ring-offset-surface scale-110')}
                  style={{ background: c }}
                />
              ))}
            </div>
          </div>
          <Button type="submit" disabled={!label.trim()} className="w-full">
            <Plus size={16} />Criar categoria
          </Button>
        </form>

        <div>
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
            Suas categorias ({customCategories.length})
          </div>
          {customCategories.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line py-4 text-center text-xs text-muted">
              Nenhuma categoria customizada criada ainda.
            </p>
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {customCategories.map((c) => (
                <li key={c.id} className="flex items-center justify-between px-3 py-2.5 text-sm">
                  <span className="flex items-center gap-2.5">
                    <span className="h-3 w-3 rounded-full" style={{ background: c.color }} />
                    <span>{c.label}</span>
                    <Badge tone={c.kind === 'income' ? 'pos' : 'neutral'}>
                      {c.kind === 'income' ? 'Entrada' : 'Saída'}
                    </Badge>
                  </span>
                  <button type="button" aria-label={`Excluir ${c.label}`} onClick={() => removeCategory(c.id)}
                    className="rounded-lg p-1.5 text-muted hover:bg-neg/15 hover:text-neg">
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
            Categorias padrão ({DEFAULT_CATEGORIES.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {DEFAULT_CATEGORIES.map((c) => (
              <span key={c.id} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-elevated/60 px-2.5 py-1 text-xs text-muted">
                <span className="h-2 w-2 rounded-full" style={{ background: c.color }} />
                {c.label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  )
}
