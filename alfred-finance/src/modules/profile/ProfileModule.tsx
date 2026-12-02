import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import { Topbar } from '@/components/layout/Layout'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader, Stat } from '@/components/ui/Card'
import { Input, fieldClass } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { categoryMeta, expenseCategories, incomeCategories } from '@/data/categories'
import { useFinance } from '@/context/FinanceContext'
import { profileMetrics } from '@/services/financeEngine'
import type { CategoryId, CategoryMeta, FixedExpense, Profile, TxType } from '@/types'
import { formatBRL, formatPct, uid } from '@/utils/format'
import { CategoryManagerModal } from '@/modules/transactions/CategoryManagerModal'
import { cn } from '@/utils/cn'

export function ProfileModule() {
  const { profile, setProfile, categories } = useFinance()
  const [draft, setDraft] = useState<Profile>(profile)
  const prevProfileRef = useRef(profile)
  const [saved, setSaved] = useState(false)
  const [catOpen, setCatOpen] = useState(false)
  const [catModalKind, setCatModalKind] = useState<TxType>('expense')
  const [onCatCreated, setOnCatCreated] = useState<((c: CategoryMeta) => void) | undefined>(undefined)

  useEffect(() => {
    const hadPendingEdits = JSON.stringify(draft) !== JSON.stringify(prevProfileRef.current)
    prevProfileRef.current = profile
    if (!hadPendingEdits) setDraft(profile)
  }, [profile, draft])

  const m = useMemo(() => profileMetrics(draft), [draft])
  const dirty = JSON.stringify(draft) !== JSON.stringify(profile)
  const incCats = useMemo(() => incomeCategories(categories), [categories])
  const expCats = useMemo(() => expenseCategories(categories), [categories])
  const estimateCats = useMemo(() => expCats.filter((c) => c.id !== 'housing'), [expCats])

  const patch = (p: Partial<Profile>) => { setSaved(false); setDraft((d) => ({ ...d, ...p })) }
  const num = (v: string) => Math.max(Number(v) || 0, 0)

  const openCatManager = (kind: TxType, cb?: (c: CategoryMeta) => void) => {
    setCatModalKind(kind)
    setOnCatCreated(() => cb)
    setCatOpen(true)
  }

  return (
    <>
      <Topbar title="Perfil financeiro" subtitle="A base de todos os cálculos do Alfred."
        actions={<Button disabled={!dirty} onClick={() => { setProfile(draft); setSaved(true) }}>{saved && !dirty ? 'Salvo ✓' : 'Salvar alterações'}</Button>} />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat label="Sobra mensal" value={formatBRL(m.leftover)} tone={m.leftover >= 0 ? 'pos' : 'neg'} sub={`Renda ${formatBRL(m.totalIncome)} − gastos ${formatBRL(m.committed)}`} />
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
            <Input
              label="Salário / renda mensal líquida"
              money
              value={draft.monthlyIncome || ''}
              onChange={(e) => patch({ monthlyIncome: num(e.target.value) })}
              hint={
                m.fixedIncomeTotal > 0
                  ? `+ ${formatBRL(m.fixedIncomeTotal)} de entradas fixas = ${formatBRL(m.totalIncome)}/mês`
                  : undefined
              }
            />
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
            action={<Button size="sm" variant="ghost" onClick={() => openCatManager('expense')}><Plus size={14} />Categoria</Button>}
          />
          <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2">
            {estimateCats.map((c) => (
              <Input key={c.id} label={c.label} money value={draft.estimates[c.id] || ''}
                onChange={(e) => patch({ estimates: { ...draft.estimates, [c.id]: num(e.target.value) } })} />
            ))}
          </div>
        </Card>
      </div>

      <FixedItemsCard
        kind="income"
        title="Entradas fixas previstas"
        subtitle="Complementos de renda (vale-alimentação, pensão, cliente fixo…) · lançados automaticamente pelos próximos 12 meses."
        placeholder="Ex.: Vale-alimentação, Pensão, Cliente fixo…"
        newLabel="Nova entrada fixa"
        dayLabel="Recebimento"
        defaultDay="5"
        defaultCat={incCats.find((c) => c.id === 'extra')?.id ?? incCats[0]?.id ?? 'extra'}
        draft={draft}
        profileItems={profile.fixedExpenses}
        patch={patch}
        total={m.fixedIncomeTotal}
        categories={categories}
        kindCats={incCats}
        onOpenNewCategory={(cb) => openCatManager('income', cb)}
      />

      <FixedItemsCard
        kind="expense"
        title="Despesas fixas"
        subtitle="Lançadas automaticamente na planilha pelos próximos 12 meses · remover exclui parcelas pendentes."
        placeholder="Ex.: Spotify, Plano de telefone…"
        newLabel="Nova despesa fixa"
        dayLabel="Vencimento"
        defaultDay="10"
        defaultCat={expCats.find((c) => c.id === 'housing')?.id ?? expCats[0]?.id ?? 'housing'}
        draft={draft}
        profileItems={profile.fixedExpenses}
        patch={patch}
        total={m.fixedTotal}
        categories={categories}
        kindCats={expCats}
        onOpenNewCategory={(cb) => openCatManager('expense', cb)}
      />

      <CategoryManagerModal
        open={catOpen}
        onClose={() => setCatOpen(false)}
        defaultKind={catModalKind}
        onCreated={onCatCreated}
      />
    </>
  )
}

const clampDay = (v: string | number, fallback = 10) =>
  Math.max(1, Math.min(31, Math.round(Number(v) || fallback)))

function FixedItemsCard({
  kind, title, subtitle, placeholder, newLabel, dayLabel, defaultDay, defaultCat,
  draft, profileItems, patch, total, categories, kindCats, onOpenNewCategory,
}: {
  kind: TxType
  title: string
  subtitle: string
  placeholder: string
  newLabel: string
  dayLabel: string
  defaultDay: string
  defaultCat: CategoryId
  draft: Profile
  profileItems: FixedExpense[]
  patch: (p: Partial<Profile>) => void
  total: number
  categories: CategoryMeta[]
  kindCats: CategoryMeta[]
  onOpenNewCategory: (cb: (c: CategoryMeta) => void) => void
}) {
  const isIncome = kind === 'income'
  const items = useMemo(
    () => draft.fixedExpenses.filter((f) => (f.type ?? 'expense') === kind),
    [draft.fixedExpenses, kind],
  )
  const unsynced = useMemo(
    () => JSON.stringify(items) !== JSON.stringify(profileItems.filter((f) => (f.type ?? 'expense') === kind)),
    [items, profileItems, kind],
  )

  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [dueDay, setDueDay] = useState(defaultDay)
  const [cat, setCat] = useState<CategoryId>(defaultCat)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editAmount, setEditAmount] = useState('')
  const [editDueDay, setEditDueDay] = useState(defaultDay)
  const [editCat, setEditCat] = useState<CategoryId>(defaultCat)

  const add = () => {
    const val = Number(amount)
    if (!name.trim() || !(val > 0)) return
    patch({
      fixedExpenses: [
        {
          id: uid(),
          type: kind,
          name: name.trim(),
          amount: val,
          category: cat,
          dueDay: clampDay(dueDay, Number(defaultDay)),
        },
        ...draft.fixedExpenses,
      ],
    })
    setName('')
    setAmount('')
    setDueDay(defaultDay)
  }

  const startEdit = (f: FixedExpense) => {
    setEditingId(f.id)
    setEditName(f.name)
    setEditAmount(String(f.amount))
    setEditDueDay(String(f.dueDay ?? Number(defaultDay)))
    setEditCat(f.category)
  }

  const commitEdit = (id: string) => {
    const val = Number(editAmount)
    if (!editName.trim() || !(val > 0)) return
    patch({
      fixedExpenses: draft.fixedExpenses.map((f) =>
        f.id === id
          ? {
              ...f,
              type: kind,
              name: editName.trim(),
              amount: val,
              category: editCat,
              dueDay: clampDay(editDueDay, Number(defaultDay)),
            }
          : f,
      ),
    })
    setEditingId(null)
  }

  return (
    <Card className="mt-4">
      <CardHeader
        title={title}
        subtitle={subtitle}
        action={
          <div className="flex items-center gap-2">
            {unsynced && <Badge tone="warn">Clique em Salvar alterações</Badge>}
            <Badge tone={isIncome ? 'pos' : 'gold'} className="money">
              {isIncome && total > 0 ? `+ ${formatBRL(total)}` : formatBRL(total)}
            </Badge>
          </div>
        }
      />
      <div
        className={cn(
          'grid grid-cols-1 items-end gap-3 p-5 sm:grid-cols-[1fr_140px_100px_175px_auto]',
          items.length > 0 && 'border-b border-line bg-elevated/25',
        )}
      >
        <Input
          label={newLabel}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          placeholder={placeholder}
        />
        <Input
          label="Valor"
          money
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <Input
          label={dayLabel}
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
          options={kindCats.map((c) => ({ value: c.id, label: c.label, color: c.color }))}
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
      {items.length > 0 && (
        <ul className="divide-y divide-line px-5">
          {items.map((f) => {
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
                    title={`Dia de ${dayLabel.toLowerCase()}`}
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
                    options={kindCats.map((c) => ({ value: c.id, label: c.label, color: c.color }))}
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
                    Dia {f.dueDay ?? Number(defaultDay)}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2.5">
                  <span className={cn('money font-medium', isIncome && 'text-pos')}>
                    {isIncome ? `+ ${formatBRL(f.amount)}` : formatBRL(f.amount)}
                  </span>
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
