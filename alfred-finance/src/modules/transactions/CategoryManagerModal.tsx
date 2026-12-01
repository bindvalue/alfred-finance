import { useEffect, useState, type FormEvent } from 'react'
import { Check, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ColorPicker } from '@/components/ui/ColorPicker'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { CATEGORY_COLORS } from '@/data/categories'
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
  const { categories, customCategories, addCategory, updateCategory, removeCategory } = useFinance()
  const [label, setLabel] = useState('')
  const [kind, setKind] = useState<TxType>(defaultKind)
  const [color, setColor] = useState(CATEGORY_COLORS[0])

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editLabel, setEditLabel] = useState('')
  const [editColor, setEditColor] = useState(CATEGORY_COLORS[0])
  const [editKind, setEditKind] = useState<TxType>('expense')

  const defaultList = categories.filter((c) => !c.custom)

  useEffect(() => {
    if (!open) return
    setKind(defaultKind)
    setLabel('')
    setColor(CATEGORY_COLORS[customCategories.length % CATEGORY_COLORS.length])
    setEditingId(null)
  }, [open, defaultKind, customCategories.length])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!label.trim()) return
    const created = addCategory({ label: label.trim(), color, kind })
    setLabel('')
    onCreated?.(created)
    if (onCreated) onClose()
  }

  const startEdit = (cat: CategoryMeta) => {
    setEditingId(cat.id)
    setEditLabel(cat.label)
    setEditColor(cat.color)
    setEditKind(cat.kind)
  }

  const saveEdit = (cat: CategoryMeta) => {
    if (!editLabel.trim()) return
    updateCategory({
      ...cat,
      label: editLabel.trim(),
      color: editColor,
      kind: cat.custom ? editKind : cat.kind,
    })
    setEditingId(null)
  }

  const renderRow = (c: CategoryMeta) => {
    const isEditing = editingId === c.id
    if (isEditing) {
      return (
        <li key={c.id} className="space-y-2 bg-elevated/50 px-3 py-2.5">
          <div className="flex items-center gap-2">
            <ColorPicker
              compact
              aria-label={`Cor de ${c.label}`}
              value={editColor}
              onChange={setEditColor}
            />
            <input
              autoFocus
              value={editLabel}
              onChange={(e) => setEditLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') { e.preventDefault(); saveEdit(c) }
                if (e.key === 'Escape') { e.nativeEvent.stopPropagation(); setEditingId(null) }
              }}
              className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-elevated px-2.5 text-sm text-ink placeholder:text-muted/70 transition hover:border-muted/50 focus:border-gold/60"
              placeholder="Nome da categoria"
            />
            <button
              type="button"
              aria-label="Salvar categoria"
              disabled={!editLabel.trim()}
              onClick={() => saveEdit(c)}
              className="shrink-0 rounded-lg bg-pos/15 p-1.5 text-pos hover:bg-pos/25 disabled:opacity-40"
            >
              <Check size={14} />
            </button>
            <button
              type="button"
              aria-label="Cancelar edição"
              onClick={() => setEditingId(null)}
              className="shrink-0 rounded-lg p-1.5 text-muted hover:bg-line/50 hover:text-ink"
            >
              <X size={14} />
            </button>
          </div>
          {c.custom && (
            <div className="flex rounded-lg border border-line bg-surface p-0.5 text-[11px] font-medium">
              {([['expense', 'Saída'], ['income', 'Entrada']] as [TxType, string][]).map(([t, lbl]) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setEditKind(t)}
                  className={cn(
                    'flex-1 rounded-md py-1 transition',
                    editKind === t ? (t === 'income' ? 'bg-pos/20 text-pos' : 'bg-neg/20 text-neg') : 'text-muted',
                  )}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}
        </li>
      )
    }

    return (
      <li key={c.id} className="flex items-center justify-between gap-2 px-3 py-2.5 text-sm">
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: c.color }} />
          <span className="truncate font-medium">{c.label}</span>
          {c.custom && (
            <Badge tone={c.kind === 'income' ? 'pos' : 'neutral'}>
              {c.kind === 'income' ? 'Entrada' : 'Saída'}
            </Badge>
          )}
          {c.customized && <Badge tone="gold">Editada</Badge>}
        </span>

        <span className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-label={`Editar ${c.label}`}
            title="Editar nome e cor"
            onClick={() => startEdit(c)}
            className="rounded-lg p-1.5 text-muted hover:bg-elevated hover:text-ink"
          >
            <Pencil size={14} />
          </button>
          {c.custom ? (
            <button
              type="button"
              aria-label={`Excluir ${c.label}`}
              title="Excluir categoria"
              onClick={() => removeCategory(c.id)}
              className="rounded-lg p-1.5 text-muted hover:bg-neg/15 hover:text-neg"
            >
              <Trash2 size={14} />
            </button>
          ) : c.customized ? (
            <button
              type="button"
              aria-label={`Restaurar ${c.label}`}
              title="Restaurar padrão"
              onClick={() => removeCategory(c.id)}
              className="rounded-lg p-1.5 text-muted hover:bg-gold/15 hover:text-gold"
            >
              <RotateCcw size={14} />
            </button>
          ) : null}
        </span>
      </li>
    )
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
          <ColorPicker
            label="Cor"
            value={color}
            onChange={setColor}
            previewLabel={label.trim() || 'Nova categoria'}
          />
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
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
              {customCategories.map(renderRow)}
            </ul>
          )}
        </div>

        <div>
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
            Categorias padrão ({defaultList.length})
          </div>
          <ul className="max-h-56 divide-y divide-line overflow-y-auto rounded-xl border border-line">
            {defaultList.map(renderRow)}
          </ul>
        </div>
      </div>
    </Modal>
  )
}
