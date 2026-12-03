import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Check, Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react'
import { Topbar } from '@/components/layout/Layout'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader, Stat } from '@/components/ui/Card'
import { Input, fieldClass } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import {
  categoryMeta, DEFAULT_VARIABLE_CATEGORY_IDS, expenseCategories, FIXED_BY_NATURE_CATEGORY_IDS,
  incomeCategories,
} from '@/data/categories'
import { useFinance } from '@/context/FinanceContext'
import {
  fixedExpensesByCategory, profileMetrics, sanitizeEstimates, variableHistorySummary,
} from '@/services/financeEngine'
import type { CategoryId, CategoryMeta, FixedExpense, Profile, TxType } from '@/types'
import { formatBRL, formatPct, uid } from '@/utils/format'
import { CategoryManagerModal } from '@/modules/transactions/CategoryManagerModal'
import { cn } from '@/utils/cn'

const normalizeProfileForCompare = (p: Profile) => ({ ...p, estimates: sanitizeEstimates(p.estimates) })

export function ProfileModule() {
  const { profile, setProfile, categories, transactions } = useFinance()
  const [draft, setDraft] = useState<Profile>(profile)
  const prevProfileRef = useRef(profile)
  const [saved, setSaved] = useState(false)
  const [catOpen, setCatOpen] = useState(false)
  const [catModalKind, setCatModalKind] = useState<TxType>('expense')
  const [onCatCreated, setOnCatCreated] = useState<((c: CategoryMeta) => void) | undefined>(undefined)

  useEffect(() => {
    const hadPendingEdits =
      JSON.stringify(normalizeProfileForCompare(draft)) !== JSON.stringify(normalizeProfileForCompare(prevProfileRef.current))
    prevProfileRef.current = profile
    if (!hadPendingEdits) setDraft(profile)
  }, [profile, draft])

  const m = useMemo(() => profileMetrics(draft), [draft])
  const dirty = useMemo(
    () => JSON.stringify(normalizeProfileForCompare(draft)) !== JSON.stringify(normalizeProfileForCompare(profile)),
    [draft, profile],
  )
  const incCats = useMemo(() => incomeCategories(categories), [categories])
  const expCats = useMemo(() => expenseCategories(categories), [categories])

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
        <Stat
          label="Sobra mensal"
          value={formatBRL(m.leftover)}
          tone={m.leftover >= 0 ? 'pos' : 'neg'}
          sub={
            m.variableTotal > 0
              ? `Renda ${formatBRL(m.totalIncome)} − fixas ${formatBRL(m.fixedTotal)} − variáveis ${formatBRL(m.variableTotal)}`
              : `Renda ${formatBRL(m.totalIncome)} − fixas ${formatBRL(m.fixedTotal)}`
          }
        />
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
              <Input label="Reserva atual" money value={draft.reserveCurrent || ''} onChange={(e) => patch({ reserveCurrent: num(e.target.value) })} hint="Sincronizado com o Pé de meia." />
            </div>
          </div>
        </Card>

        <VariableEstimatesCard
          draft={draft}
          patch={patch}
          total={m.variableTotal}
          categories={categories}
          expCats={expCats}
          transactions={transactions}
          onOpenNewCategory={(cb) => openCatManager('expense', cb)}
        />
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

function VariableEstimatesCard({
  draft, patch, total, categories, expCats, transactions, onOpenNewCategory,
}: {
  draft: Profile
  patch: (p: Partial<Profile>) => void
  total: number
  categories: CategoryMeta[]
  expCats: CategoryMeta[]
  transactions: ReturnType<typeof useFinance>['transactions']
  onOpenNewCategory: (cb: (c: CategoryMeta) => void) => void
}) {
  const fixedByCat = useMemo(() => fixedExpensesByCategory(draft), [draft])
  const fixedByNatureSet = useMemo(() => new Set(FIXED_BY_NATURE_CATEGORY_IDS), [])
  const defaultVariableOrder = useMemo(
    () => new Map(DEFAULT_VARIABLE_CATEGORY_IDS.map((id, i) => [id, i])),
    [],
  )
  const varHistory = useMemo(() => variableHistorySummary(transactions), [transactions])

  const activeIds = useMemo(() => {
    const keys = Object.keys(draft.estimates)
    const expOrder = new Map(expCats.map((c, i) => [c.id, i]))
    return keys.sort((a, b) => (expOrder.get(a) ?? 999) - (expOrder.get(b) ?? 999))
  }, [draft.estimates, expCats])

  const activeSet = useMemo(() => new Set(activeIds), [activeIds])

  const selectableCats = useMemo(() => {
    const eligible = expCats.filter((c) => {
      if (activeSet.has(c.id) || fixedByNatureSet.has(c.id)) return false
      // Categorias customizadas usadas apenas em Despesas fixas não devem poluir estimativas variáveis
      if (c.custom && fixedByCat[c.id]) return false
      return true
    })
    return eligible.sort((a, b) => {
      const aHasFixed = Boolean(fixedByCat[a.id])
      const bHasFixed = Boolean(fixedByCat[b.id])
      if (aHasFixed !== bHasFixed) return aHasFixed ? 1 : -1
      const aOrder = defaultVariableOrder.get(a.id) ?? 99
      const bOrder = defaultVariableOrder.get(b.id) ?? 99
      if (aOrder !== bOrder) return aOrder - bOrder
      return a.label.localeCompare(b.label, 'pt-BR')
    })
  }, [expCats, activeSet, fixedByNatureSet, fixedByCat, defaultVariableOrder])

  const quickChips = useMemo(
    () =>
      DEFAULT_VARIABLE_CATEGORY_IDS.map((id) => expCats.find((c) => c.id === id))
        .filter((c): c is CategoryMeta => Boolean(c && !activeSet.has(c.id) && !fixedByCat[c.id]))
        .slice(0, 5),
    [expCats, activeSet, fixedByCat],
  )

  const [selectedCat, setSelectedCat] = useState<CategoryId>('food')
  const [amount, setAmount] = useState('')
  const amountWrapRef = useRef<HTMLDivElement>(null)

  const effectiveCat = selectableCats.some((c) => c.id === selectedCat)
    ? selectedCat
    : (selectableCats[0]?.id ?? '')

  const addEstimate = () => {
    const val = Number(amount)
    if (!effectiveCat || !(val > 0)) return
    patch({ estimates: { ...draft.estimates, [effectiveCat]: Math.round(val * 100) / 100 } })
    setAmount('')
  }

  const updateEstimate = (catId: CategoryId, raw: string) => {
    const val = Math.max(Number(raw) || 0, 0)
    patch({ estimates: { ...draft.estimates, [catId]: val } })
  }

  const removeEstimate = (catId: CategoryId) => {
    const next = { ...draft.estimates }
    delete next[catId]
    patch({ estimates: next })
  }

  const applyHistoryAverage = () => {
    const next: Profile['estimates'] = {}
    for (const [catId, val] of Object.entries(varHistory.byCategory)) {
      if (fixedByNatureSet.has(catId)) continue
      if (val && val > 0) next[catId] = val
    }
    patch({ estimates: next })
  }

  return (
    <Card className="flex flex-col">
      <CardHeader
        title="Estimativas mensais (variáveis)"
        subtitle="Orçamento de gastos do dia a dia que variam todo mês · contas fixas ficam abaixo."
        action={<Badge tone="gold" className="money">{formatBRL(total)}</Badge>}
      />

      <div className="space-y-3 border-b border-line bg-elevated/25 p-5">
        {selectableCats.length > 0 ? (
          <div className="grid grid-cols-1 items-end gap-2.5 sm:grid-cols-[1fr_130px_auto]">
            <Select
              label="Categoria variável"
              value={effectiveCat}
              onChange={(v) => setSelectedCat(v as CategoryId)}
              options={selectableCats.map((c) => ({
                value: c.id,
                label: fixedByCat[c.id] ? `${c.label} · já tem fixa` : c.label,
                color: c.color,
              }))}
              footer={(close) => (
                <button
                  type="button"
                  onClick={() => { close(); onOpenNewCategory((created) => setSelectedCat(created.id)) }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-gold hover:bg-gold/10"
                >
                  <Plus size={14} />Nova categoria
                </button>
              )}
            />
            <div ref={amountWrapRef}>
              <Input
                label="Estimativa mensal"
                money
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addEstimate()}
              />
            </div>
            <Button variant="secondary" disabled={!effectiveCat || !(Number(amount) > 0)} onClick={addEstimate}>
              <Plus size={16} />Adicionar
            </Button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 text-xs text-muted">
            <span>Todas as categorias variáveis disponíveis já possuem estimativa.</span>
            <Button size="sm" variant="ghost" onClick={() => onOpenNewCategory((created) => setSelectedCat(created.id))}>
              <Plus size={14} />Nova categoria
            </Button>
          </div>
        )}

        {quickChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-muted">Sugestões:</span>
            {quickChips.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setSelectedCat(c.id)
                  amountWrapRef.current?.querySelector('input')?.focus()
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] transition',
                  effectiveCat === c.id
                    ? 'border-gold/50 bg-gold/15 text-gold'
                    : 'border-line bg-elevated text-muted hover:border-gold/40 hover:text-ink',
                )}
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: c.color }} />
                {c.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex-1">
        {activeIds.length === 0 ? (
          <div className="px-5 py-8 text-center">
            <div className="text-sm font-medium text-ink">Nenhuma estimativa variável cadastrada</div>
            <p className="mt-1 text-xs text-muted">
              Adicione apenas categorias de gastos variáveis do dia a dia (ex.: Alimentação, Transporte, Lazer). Contas recorrentes vão em <span className="font-medium text-ink">Despesas fixas</span>.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-line px-5">
            {activeIds.map((catId) => {
              const meta = categoryMeta(catId, categories)
              const fx = fixedByCat[catId]
              const isFixedNature = fixedByNatureSet.has(catId)
              return (
                <li key={catId} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: meta.color }} />
                      <span className="truncate font-medium text-ink">{meta.label}</span>
                    </div>
                    {fx ? (
                      <div className="mt-0.5 flex items-center gap-1 text-[11px] text-warn">
                        <AlertTriangle size={12} className="shrink-0" />
                        <span>
                          Já há <span className="money font-medium">{formatBRL(fx.total)}</span> em Despesas fixas ({fx.names.join(', ')}) — mantenha aqui só extras variáveis.
                        </span>
                      </div>
                    ) : isFixedNature ? (
                      <div className="mt-0.5 flex items-center gap-1 text-[11px] text-muted">
                        <AlertTriangle size={12} className="shrink-0 text-warn" />
                        <span>Categoria normalmente fixa — considere mover para Despesas fixas abaixo.</span>
                      </div>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <div
                      className={cn(
                        'flex h-9 w-28 items-center gap-1.5 rounded-xl border border-line bg-elevated px-2.5 transition sm:w-32',
                        'hover:border-muted/50 focus-within:border-gold/60 focus-within:ring-2 focus-within:ring-gold/60',
                      )}
                    >
                      <span className="shrink-0 select-none text-xs text-muted">R$</span>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        inputMode="decimal"
                        aria-label={`Estimativa mensal para ${meta.label}`}
                        value={draft.estimates[catId] || ''}
                        onChange={(e) => updateEstimate(catId, e.target.value)}
                        className="money min-w-0 flex-1 bg-transparent text-right text-sm text-ink outline-none placeholder:text-muted/70"
                      />
                    </div>
                    <button
                      type="button"
                      aria-label={`Remover estimativa de ${meta.label}`}
                      onClick={() => removeEstimate(catId)}
                      className="rounded-lg p-1.5 text-muted transition hover:bg-neg/15 hover:text-neg"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {varHistory.monthsCount > 0 && (
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line bg-elevated/30 px-5 py-3 text-xs">
          <span className="flex items-center gap-1.5 text-muted">
            <Sparkles size={13} className="shrink-0 text-gold" />
            Média real ({varHistory.monthsCount} {varHistory.monthsCount === 1 ? 'mês' : 'meses'}):
            <span className="money font-medium text-ink">{formatBRL(varHistory.avgTotal)}/mês</span>
          </span>
          <Button size="sm" variant="ghost" onClick={applyHistoryAverage}>
            Aplicar média real
          </Button>
        </div>
      )}
    </Card>
  )
}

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
