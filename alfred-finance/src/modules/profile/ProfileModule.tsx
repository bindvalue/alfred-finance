import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import { Topbar } from '@/components/layout/Layout'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader, Stat } from '@/components/ui/Card'
import { Input, fieldClass } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { categoryMeta, expenseCategories } from '@/data/categories'
import { useFinance } from '@/context/FinanceContext'
import { profileMetrics } from '@/services/financeEngine'
import type { CategoryId, CategoryMeta, FixedExpense, Profile } from '@/types'
import { formatBRL, formatPct, uid } from '@/utils/format'
import { CategoryManagerModal } from '@/modules/transactions/CategoryManagerModal'
import { cn } from '@/utils/cn'

export function ProfileModule() {
  const { profile, setProfile, categories } = useFinance()
  const [draft, setDraft] = useState<Profile>(profile)
  const prevProfileRef = useRef(profile)
  const [saved, setSaved] = useState(false)
  const [catOpen, setCatOpen] = useState(false)
  const [onCatCreated, setOnCatCreated] = useState<((c: CategoryMeta) => void) | undefined>(undefined)

  useEffect(() => {
    const hadPendingEdits = JSON.stringify(draft) !== JSON.stringify(prevProfileRef.current)
    prevProfileRef.current = profile
    if (!hadPendingEdits) setDraft(profile)
  }, [profile, draft])

  const m = useMemo(() => profileMetrics(draft), [draft])
  const dirty = JSON.stringify(draft) !== JSON.stringify(profile)
  const expCats = useMemo(() => expenseCategories(categories), [categories])
  const estimateCats = useMemo(() => expCats.filter((c) => c.id !== 'housing'), [expCats])

  const patch = (p: Partial<Profile>) => { setSaved(false); setDraft((d) => ({ ...d, ...p })) }
  const num = (v: string) => Math.max(Number(v) || 0, 0)

  return (
    <>
      <Topbar title="Perfil financeiro" subtitle="A base de todos os cálculos do Alfred."
        actions={<Button disabled={!dirty} onClick={() => { setProfile(draft); setSaved(true) }}>{saved && !dirty ? 'Salvo ✓' : 'Salvar alterações'}</Button>} />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat label="Sobra mensal" value={formatBRL(m.leftover)} tone={m.leftover >= 0 ? 'pos' : 'neg'} sub={`Renda ${formatBRL(draft.monthlyIncome)} − gastos ${formatBRL(m.committed)}`} />
        <Stat label="Comprometimento de renda" value={formatPct(m.commitmentPct, 1)}
          tone={m.commitmentPct > 80 ? 'neg' : m.commitmentPct > 70 ? 'warn' : 'pos'} sub="Recomendado: até 70%" />
        <Stat label="Reserva" value={formatPct(m.reserveProgressPct)} tone="gold"
          sub={m.monthsToReserve === null ? 'Sem sobra para atingir a meta' : m.monthsToReserve === 0 ? 'Meta atingida' : `Meta em ~${m.monthsToReserve} meses`} />
      </section>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Renda e saldo" />
          <div className="space-y-4 p-5">
            <Input label="Seu nome" value={draft.name} onChange={(e) => patch({ name: e.target.value })} />
            <Input label="Salário / renda mensal líquida" money value={draft.monthlyIncome || ''} onChange={(e) => patch({ monthlyIncome: num(e.target.value) })} />
            <Input label="Saldo atual em conta" money value={draft.currentBalance || ''} onChange={(e) => patch({ currentBalance: Number(e.target.value) || 0 })}
              hint="Ponto de partida das projeções." />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input label="Meta de reserva" money value={draft.reserveGoal || ''} onChange={(e) => patch({ reserveGoal: num(e.target.value) })} hint="Sugestão: 6× seus gastos." />
              <Input label="Reserva atual" money value={draft.reserveCurrent || ''} onChange={(e) => patch({ reserveCurrent: num(e.target.value) })} />
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Estimativas mensais (variáveis)"
            subtitle={`Total ${formatBRL(m.variableTotal)}`}
            action={<Button size="sm" variant="ghost" onClick={() => { setOnCatCreated(undefined); setCatOpen(true) }}><Plus size={14} />Categoria</Button>}
          />
          <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2">
            {estimateCats.map((c) => (
              <Input key={c.id} label={c.label} money value={draft.estimates[c.id] || ''}
                onChange={(e) => patch({ estimates: { ...draft.estimates, [c.id]: num(e.target.value) } })} />
            ))}
          </div>
        </Card>
      </div>

      <FixedExpenses
        draft={draft}
        patch={patch}
        total={m.fixedTotal}
        unsynced={JSON.stringify(draft.fixedExpenses) !== JSON.stringify(profile.fixedExpenses)}
        categories={categories}
        expenseCats={expCats}
        onOpenNewCategory={(cb) => { setOnCatCreated(() => cb); setCatOpen(true) }}
      />

      <CategoryManagerModal
        open={catOpen}
        onClose={() => setCatOpen(false)}
        defaultKind="expense"
        onCreated={onCatCreated}
      />
    </>
  )
}

const clampDay = (v: string | number) => Math.max(1, Math.min(31, Math.round(Number(v) || 10)))

function FixedExpenses({
  draft, patch, total, unsynced, categories, expenseCats, onOpenNewCategory,
}: {
  draft: Profile
  patch: (p: Partial<Profile>) => void
  total: number
  unsynced: boolean
  categories: CategoryMeta[]
  expenseCats: CategoryMeta[]
  onOpenNewCategory: (cb: (c: CategoryMeta) => void) => void
}) {
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [dueDay, setDueDay] = useState('10')
  const [cat, setCat] = useState<CategoryId>('housing')

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editAmount, setEditAmount] = useState('')
  const [editDueDay, setEditDueDay] = useState('10')
  const [editCat, setEditCat] = useState<CategoryId>('housing')

  const add = () => {
    const val = Number(amount)
    if (!name.trim() || !(val > 0)) return
    patch({
      fixedExpenses: [
        { id: uid(), name: name.trim(), amount: val, category: cat, dueDay: clampDay(dueDay) },
        ...draft.fixedExpenses,
      ],
    })
    setName('')
    setAmount('')
    setDueDay('10')
  }

  const startEdit = (f: FixedExpense) => {
    setEditingId(f.id)
    setEditName(f.name)
    setEditAmount(String(f.amount))
    setEditDueDay(String(f.dueDay ?? 10))
    setEditCat(f.category)
  }

  const commitEdit = (id: string) => {
    const val = Number(editAmount)
    if (!editName.trim() || !(val > 0)) return
    patch({
      fixedExpenses: draft.fixedExpenses.map((f) =>
        f.id === id
          ? { ...f, name: editName.trim(), amount: val, category: editCat, dueDay: clampDay(editDueDay) }
          : f,
      ),
    })
    setEditingId(null)
  }

  return (
    <Card className="mt-4">
      <CardHeader
        title="Despesas fixas"
        subtitle="Lançadas automaticamente na planilha pelos próximos 12 meses · remover exclui parcelas pendentes."
        action={
          <div className="flex items-center gap-2">
            {unsynced && <Badge tone="warn">Clique em Salvar alterações</Badge>}
            <Badge tone="gold" className="money">{formatBRL(total)}</Badge>
          </div>
        }
      />
      <div
        className={cn(
          'grid grid-cols-1 items-end gap-3 p-5 sm:grid-cols-[1fr_140px_100px_175px_auto]',
          draft.fixedExpenses.length > 0 && 'border-b border-line bg-elevated/25',
        )}
      >
        <Input
          label="Nova despesa fixa"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          placeholder="Ex.: Spotify, Plano de telefone…"
        />
        <Input
          label="Valor"
          money
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <Input
          label="Vencimento"
          type="number"
          min={1}
          max={31}
          suffix="dia"
          value={dueDay}
          onChange={(e) => setDueDay(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <Select
          label="Categoria"
          value={cat}
          onChange={(v) => setCat(v as CategoryId)}
          options={expenseCats.map((c) => ({ value: c.id, label: c.label, color: c.color }))}
          footer={(close) => (
            <button type="button" onClick={() => { close(); onOpenNewCategory((created) => setCat(created.id)) }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-gold hover:bg-gold/10">
              <Plus size={14} />Nova categoria
            </button>
          )}
        />
        <Button variant="secondary" disabled={!name.trim() || !(Number(amount) > 0)} onClick={add}>
          <Plus size={16} />Adicionar
        </Button>
      </div>
      {draft.fixedExpenses.length > 0 && (
        <ul className="divide-y divide-line px-5">
          {draft.fixedExpenses.map((f) => {
            const meta = categoryMeta(f.category, categories)
            if (editingId === f.id) {
              return (
                <li key={f.id} className="grid grid-cols-1 items-center gap-2 py-2.5 sm:grid-cols-[1fr_130px_92px_165px_auto]">
                  <input
                    autoFocus
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitEdit(f.id)
                      if (e.key === 'Escape') setEditingId(null)
                    }}
                    placeholder="Nome"
                    className={cn(fieldClass, 'h-9 text-sm')}
                  />
                  <input
                    type="number"
                    step="0.01"
                    min={0.01}
                    value={editAmount}
                    onChange={(e) => setEditAmount(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitEdit(f.id)
                      if (e.key === 'Escape') setEditingId(null)
                    }}
                    placeholder="Valor"
                    className={cn(fieldClass, 'money h-9 text-right text-sm')}
                  />
                  <input
                    type="number"
                    min={1}
                    max={31}
                    title="Dia de vencimento"
                    value={editDueDay}
                    onChange={(e) => setEditDueDay(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitEdit(f.id)
                      if (e.key === 'Escape') setEditingId(null)
                    }}
                    placeholder="Dia"
                    className={cn(fieldClass, 'money h-9 text-center text-sm')}
                  />
                  <Select
                    compact
                    value={editCat}
                    onChange={(v) => setEditCat(v as CategoryId)}
                    options={expenseCats.map((c) => ({ value: c.id, label: c.label, color: c.color }))}
                  />
                  <div className="flex items-center justify-end gap-1">
                    <button
                      type="button"
                      aria-label="Confirmar edição"
                      disabled={!editName.trim() || !(Number(editAmount) > 0)}
                      onClick={() => commitEdit(f.id)}
                      className="rounded-lg bg-pos/15 p-1.5 text-pos hover:bg-pos/25 disabled:opacity-40"
                    >
                      <Check size={15} />
                    </button>
                    <button
                      type="button"
                      aria-label="Cancelar edição"
                      onClick={() => setEditingId(null)}
                      className="rounded-lg p-1.5 text-muted hover:bg-elevated hover:text-ink"
                    >
                      <X size={15} />
                    </button>
                  </div>
                </li>
              )
            }

            return (
              <li key={f.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: meta.color }} />
                  <span className="truncate font-medium">{f.name}</span>
                  <span className="hidden text-xs text-muted sm:inline">{meta.label}</span>
                  <span className="shrink-0 rounded-md bg-elevated px-1.5 py-0.5 text-[11px] text-muted">
                    Dia {f.dueDay ?? 10}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2.5">
                  <span className="money font-medium">{formatBRL(f.amount)}</span>
                  <button
                    type="button"
                    aria-label={`Editar ${f.name}`}
                    className="rounded-lg p-1 text-muted transition hover:bg-elevated hover:text-ink"
                    onClick={() => startEdit(f)}
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remover ${f.name}`}
                    className="rounded-lg p-1 text-muted transition hover:bg-neg/15 hover:text-neg"
                    onClick={() => patch({ fixedExpenses: draft.fixedExpenses.filter((x) => x.id !== f.id) })}
                  >
                    <Trash2 size={14} />
                  </button>
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
