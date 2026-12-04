import { useMemo, useRef, useState } from 'react'
import {
  AlertCircle, Archive, Bike, BookmarkCheck, Car, Check, CheckCircle2,
  ChevronDown, Copy, Home, Landmark, Laptop, Link2, ListChecks, MoreHorizontal,
  Package, Pencil, PiggyBank, Plus, Save, Search, Sparkles, Trash2, Unlink,
} from 'lucide-react'
import { Topbar } from '@/components/layout/Layout'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { Dropdown } from '@/components/ui/Dropdown'
import { Field, Input, fieldClass } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { MonthPicker } from '@/components/ui/MonthPicker'
import { Select } from '@/components/ui/Select'
import { ProjectionChart } from '@/components/charts/Charts'
import { categoryMeta } from '@/data/categories'
import { useFinance } from '@/context/FinanceContext'
import {
  normalizeWishInput, projectWishCashflow, simulateWish, summarizeWishRealized,
} from '@/services/financeEngine'
import type {
  Transaction, TxSource, Verdict, WishAlternative, WishInput, WishItem, WishKind,
  WishPaymentMode, WishSimulation, WishStatus,
} from '@/types'
import { addMonths, currentMonth, formatBRL, formatDate, formatPct, monthLabel, uid } from '@/utils/format'
import { cn } from '@/utils/cn'

const OTHER_ITEM_PRESETS = ['Passagem', 'Hospedagem', 'Alimentação', 'Combustível', 'Aluguel de carro', 'Passeios']

const KINDS: { value: WishKind; label: string; icon: typeof Laptop }[] = [
  { value: 'equipment', label: 'Equipamento', icon: Laptop },
  { value: 'home', label: 'Casa', icon: Home },
  { value: 'car', label: 'Carro', icon: Car },
  { value: 'moto', label: 'Moto', icon: Bike },
  { value: 'other', label: 'Outro', icon: Package },
]

const PAYMENT_MODES: { value: WishPaymentMode; label: string }[] = [
  { value: 'cash', label: 'À vista' },
  { value: 'installment', label: 'Sem juros' },
  { value: 'financed', label: 'Financiado' },
]

const VERDICT: Record<Verdict, { label: string; tone: 'pos' | 'warn' | 'neg'; text: string }> = {
  go: { label: 'Pode comprar', tone: 'pos', text: 'Cabe no orçamento mantendo reserva e margem saudável.' },
  caution: { label: 'Com cautela', tone: 'warn', text: 'Viável, mas exige atenção ao caixa, reserva ou margem mensal.' },
  no: { label: 'Não recomendado', tone: 'neg', text: 'Compromete a liquidez imediata ou desequilibra o mês.' },
}

const STATUS_META: Record<WishStatus, { label: string; tone: 'neutral' | 'gold' | 'pos' | 'warn' }> = {
  planning: { label: 'Planejando', tone: 'gold' },
  approved: { label: 'Aprovado', tone: 'pos' },
  acquired: { label: 'Adquirido', tone: 'pos' },
  archived: { label: 'Arquivado', tone: 'neutral' },
}

const STATUS_OPTIONS: { value: WishStatus; label: string }[] = [
  { value: 'planning', label: 'Planejando' },
  { value: 'approved', label: 'Aprovado' },
  { value: 'acquired', label: 'Adquirido' },
  { value: 'archived', label: 'Arquivado' },
]

const STATUS_FILTERS: { value: 'all' | WishStatus; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'planning', label: 'Planejando' },
  { value: 'approved', label: 'Aprovados' },
  { value: 'acquired', label: 'Adquiridos' },
  { value: 'archived', label: 'Arquivados' },
]

const emptyInput = (): WishInput => ({
  label: '',
  kind: 'equipment',
  paymentMode: 'installment',
  price: 0,
  items: [],
  cashDiscountPct: 0,
  oneTimeExtras: 0,
  downPayment: 0,
  installments: 10,
  monthlyInterestPct: 0,
  insuranceMonthly: 0,
  maintenanceMonthly: 0,
  taxesYearly: 0,
  startMonth: addMonths(currentMonth(), 1),
})

const hasExtras = (input: WishInput) =>
  (input.oneTimeExtras ?? 0) > 0 ||
  input.insuranceMonthly > 0 ||
  input.maintenanceMonthly > 0 ||
  input.taxesYearly > 0

const formatModeShort = (mode: WishPaymentMode, installments: number) => {
  if (mode === 'cash') return 'À vista'
  if (mode === 'installment') return `${installments}× sem juros`
  return `${installments}× financ.`
}

export function WishSimulator() {
  const { profile, transactions, categories, wishes, saveWish, removeWish, updateTransaction } = useFinance()

  const [activeId, setActiveId] = useState<string | null>(() => wishes[0]?.id ?? null)
  const [w, setW] = useState<WishInput>(() =>
    wishes[0] ? normalizeWishInput(wishes[0].input) : emptyInput(),
  )
  const [status, setStatus] = useState<WishStatus>(() => wishes[0]?.status ?? 'planning')
  const [notes, setNotes] = useState<string>(() => wishes[0]?.notes ?? '')
  const [statusFilter, setStatusFilter] = useState<'all' | WishStatus>('all')
  const [extrasOpen, setExtrasOpen] = useState<boolean>(() => {
    const initial = wishes[0]?.input
    if (!initial) return false
    return initial.kind === 'car' || initial.kind === 'moto' || hasExtras(initial)
  })
  const [savedFlash, setSavedFlash] = useState(false)

  // Itens customizados (modalidade "Outro")
  const [newItemLabel, setNewItemLabel] = useState('')
  const [newItemAmount, setNewItemAmount] = useState('')
  const itemAmountWrapRef = useRef<HTMLDivElement>(null)

  // Modal de vínculo com lançamentos / Open Finance
  const [linkModalOpen, setLinkModalOpen] = useState(false)
  const [linkSourceFilter, setLinkSourceFilter] = useState<'all' | TxSource>('all')
  const [linkSearch, setLinkSearch] = useState('')
  const [linkTargetItemId, setLinkTargetItemId] = useState('')

  const activeWish = useMemo(() => wishes.find((item) => item.id === activeId) ?? null, [wishes, activeId])

  const dirty = useMemo(() => {
    if (!activeWish) return Boolean(w.label.trim() || w.price > 0 || (w.oneTimeExtras ?? 0) > 0 || (w.items?.length ?? 0) > 0)
    return (
      JSON.stringify({ input: normalizeWishInput(w), status, notes }) !==
      JSON.stringify({ input: normalizeWishInput(activeWish.input), status: activeWish.status, notes: activeWish.notes })
    )
  }, [activeWish, w, status, notes])

  const set = <K extends keyof WishInput>(k: K, v: WishInput[K]) => {
    setSavedFlash(false)
    setW((p) => ({ ...p, [k]: v }))
  }
  const num = (v: string) => Math.max(Number(v) || 0, 0)

  const normW = useMemo(() => normalizeWishInput(w), [w])
  const r = useMemo(() => simulateWish(normW, transactions, profile), [normW, transactions, profile])
  const withWish = useMemo(
    () => projectWishCashflow(transactions, profile, normW, r, 12),
    [transactions, profile, normW, r],
  )
  const activeRealized = useMemo(
    () => (activeWish ? summarizeWishRealized(activeWish, transactions) : null),
    [activeWish, transactions],
  )
  const linkableExpenses = useMemo(() => {
    const q = linkSearch.trim().toLowerCase()
    return transactions
      .filter((t) => t.type === 'expense')
      .filter((t) => linkSourceFilter === 'all' || t.source === linkSourceFilter)
      .filter((t) => !q || t.description.toLowerCase().includes(q))
      .sort((a, b) => (a.date < b.date ? 1 : -1))
  }, [transactions, linkSourceFilter, linkSearch])

  const visibleWishes = useMemo(
    () => (statusFilter === 'all' ? wishes : wishes.filter((item) => item.status === statusFilter)),
    [wishes, statusFilter],
  )

  const selectKind = (kind: WishKind) => {
    set('kind', kind)
    const isVeh = kind === 'car' || kind === 'moto'
    if (isVeh || hasExtras(normW)) setExtrasOpen(true)
    else setExtrasOpen(false)
  }

  const selectPaymentMode = (mode: WishPaymentMode) => {
    setSavedFlash(false)
    setW((prev) => {
      const cur = normalizeWishInput(prev)
      if (mode === 'cash') return { ...cur, paymentMode: 'cash' }
      if (mode === 'installment') {
        return {
          ...cur,
          paymentMode: 'installment',
          installments: cur.installments > 1 ? cur.installments : 10,
          monthlyInterestPct: 0,
        }
      }
      return {
        ...cur,
        paymentMode: 'financed',
        installments: cur.installments > 1 ? cur.installments : 24,
        monthlyInterestPct: cur.monthlyInterestPct > 0 ? cur.monthlyInterestPct : 1.49,
      }
    })
  }

  const loadWish = (item: WishSimulation) => {
    const normalized = normalizeWishInput(item.input)
    setActiveId(item.id)
    setW(normalized)
    setStatus(item.status)
    setNotes(item.notes)
    setExtrasOpen(normalized.kind === 'car' || normalized.kind === 'moto' || hasExtras(normalized))
    setNewItemLabel('')
    setNewItemAmount('')
    setSavedFlash(false)
  }

  const startNew = () => {
    setActiveId(null)
    setW(emptyInput())
    setStatus('planning')
    setNotes('')
    setExtrasOpen(false)
    setNewItemLabel('')
    setNewItemAmount('')
    setSavedFlash(false)
  }

  const handleSave = () => {
    if (!normW.label.trim()) return
    const cleanInput: WishInput = { ...normW, label: normW.label.trim() }
    const saved = saveWish({
      id: activeWish?.id,
      createdAt: activeWish?.createdAt,
      label: cleanInput.label,
      kind: cleanInput.kind,
      input: cleanInput,
      result: r,
      verdict: r.verdict,
      status,
      notes,
    })
    setActiveId(saved.id)
    setW(normalizeWishInput(saved.input))
    setSavedFlash(true)
  }

  const duplicateWish = (item: WishSimulation) => {
    const copyLabel = `${item.label} (cópia)`
    const copyInput = normalizeWishInput({ ...item.input, label: copyLabel })
    const copyRes = simulateWish(copyInput, transactions, profile)
    const created = saveWish({
      label: copyLabel,
      kind: item.kind,
      input: copyInput,
      result: copyRes,
      verdict: copyRes.verdict,
      status: 'planning',
      notes: item.notes,
    })
    loadWish(created)
  }

  const quickStatus = (item: WishSimulation, nextStatus: WishStatus) => {
    const fresh = simulateWish(item.input, transactions, profile)
    saveWish({
      id: item.id,
      createdAt: item.createdAt,
      label: item.label,
      kind: item.kind,
      input: item.input,
      result: fresh,
      verdict: fresh.verdict,
      status: nextStatus,
      notes: item.notes,
    })
    if (item.id === activeId) setStatus(nextStatus)
  }

  const handleDelete = (id: string) => {
    const remaining = wishes.filter((x) => x.id !== id)
    removeWish(id)
    if (id === activeId) {
      if (remaining[0]) loadWish(remaining[0])
      else startNew()
    }
  }

  const applyAlternative = (alt: WishAlternative) => {
    setSavedFlash(false)
    setW((prev) => {
      let nextItems = prev.items
      if (alt.patch.price !== undefined && prev.items?.length && prev.price > 0) {
        const ratio = alt.patch.price / prev.price
        nextItems = prev.items.map((i) => ({ ...i, amount: Math.round(i.amount * ratio * 100) / 100 }))
      }
      return normalizeWishInput({ ...prev, ...alt.patch, items: nextItems })
    })
  }

  const addWishItem = () => {
    const lbl = newItemLabel.trim()
    const amt = Math.round((Number(newItemAmount) || 0) * 100) / 100
    if (!lbl || !(amt > 0)) return
    setSavedFlash(false)
    setW((prev) => {
      const items: WishItem[] = [...(prev.items ?? []), { id: uid(), label: lbl, amount: amt }]
      const sumPrice = Math.round(items.reduce((a, i) => a + i.amount, 0) * 100) / 100
      return { ...prev, items, price: sumPrice }
    })
    setNewItemLabel('')
    setNewItemAmount('')
  }

  const updateWishItemAmount = (itemId: string, raw: string) => {
    const amt = Math.round(Math.max(Number(raw) || 0, 0) * 100) / 100
    setSavedFlash(false)
    setW((prev) => {
      const items = (prev.items ?? []).map((i) => (i.id === itemId ? { ...i, amount: amt } : i))
      const sumPrice = Math.round(items.reduce((a, i) => a + i.amount, 0) * 100) / 100
      return { ...prev, items, price: sumPrice }
    })
  }

  const updateWishItemLabel = (itemId: string, label: string) => {
    setSavedFlash(false)
    setW((prev) => ({
      ...prev,
      items: (prev.items ?? []).map((i) => (i.id === itemId ? { ...i, label } : i)),
    }))
  }

  const removeWishItem = (itemId: string) => {
    setSavedFlash(false)
    setW((prev) => {
      const items = (prev.items ?? []).filter((i) => i.id !== itemId)
      const sumPrice = items.length > 0 ? Math.round(items.reduce((a, i) => a + i.amount, 0) * 100) / 100 : prev.price
      return { ...prev, items, price: sumPrice }
    })
  }

  const openLinkModal = (defaultItemId = '') => {
    setLinkTargetItemId(defaultItemId)
    setLinkSourceFilter('all')
    setLinkSearch('')
    setLinkModalOpen(true)
  }

  const toggleLinkTx = (tx: Transaction) => {
    if (!activeWish) return
    const alreadyOnTarget = tx.wishId === activeWish.id && (tx.wishItemId ?? '') === linkTargetItemId
    if (alreadyOnTarget) {
      updateTransaction({ ...tx, wishId: undefined, wishItemId: undefined })
    } else {
      updateTransaction({ ...tx, wishId: activeWish.id, wishItemId: linkTargetItemId || undefined })
    }
  }

  const isVehicle = normW.kind === 'car' || normW.kind === 'moto'
  const isHome = normW.kind === 'home'
  const hasValue = normW.price > 0 || normW.oneTimeExtras > 0

  const verdictHeadline = (() => {
    if (r.upfrontShortfall > 0.5) return 'Saldo e reserva atuais não cobrem a saída inicial.'
    if (r.verdict === 'no' && r.leftoverAfter < 0) return 'O impacto mensal ultrapassa sua sobra disponível.'
    if (r.verdict === 'no') return 'Consome parcela crítica da reserva ou compromete a renda.'
    if (r.verdict === 'caution' && r.reserveUsed > 0) return 'Cabe no mês, mas exige atenção ao uso da reserva.'
    return VERDICT[r.verdict].text
  })()

  const oneTimeLabel = isHome
    ? 'Imprevistos / mão de obra'
    : isVehicle
      ? 'Documentação / transferência'
      : 'Frete, instalação ou acessórios'

  const namePlaceholder = isHome
    ? 'Ex.: Reforma da cozinha, móveis planejados…'
    : isVehicle
      ? 'Ex.: Civic 2024, CB 500…'
      : normW.kind === 'equipment'
        ? 'Ex.: Notebook, Smart TV, console…'
        : 'Ex.: Viagem, curso, equipamento…'

  const commitBasePct = Math.min(r.commitmentBefore, 100)
  const commitWishPct = Math.min(Math.max(r.commitmentAfter - r.commitmentBefore, 0), 100 - commitBasePct)
  const wishBarTone = r.verdict === 'go' ? 'bg-pos' : r.verdict === 'caution' ? 'bg-warn' : 'bg-neg'

  return (
    <>
      <Topbar
        title="Novo brinquedo"
        subtitle="Simule compras à vista, parceladas ou projetos do dia a dia antes de decidir."
        actions={
          <>
            <Button variant="secondary" onClick={startNew}>
              <Plus size={16} />Novo orçamento
            </Button>
            <Button
              disabled={!normW.label.trim() || (Boolean(activeWish) && !dirty)}
              onClick={handleSave}
            >
              {savedFlash && !dirty ? <Check size={16} /> : <Save size={16} />}
              {savedFlash && !dirty ? 'Salvo ✓' : activeWish ? 'Salvar alterações' : 'Salvar orçamento'}
            </Button>
          </>
        }
      />

      {/* Orçamentos salvos */}
      <section className="mb-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
            <BookmarkCheck size={14} className="text-gold" />
            Meus orçamentos ({wishes.length})
          </h2>
          {wishes.length > 3 && (
            <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-surface/70 p-1">
              {STATUS_FILTERS.map((sf) => (
                <button
                  key={sf.value}
                  type="button"
                  onClick={() => setStatusFilter(sf.value)}
                  className={cn(
                    'rounded-lg px-2.5 py-1 text-xs font-medium transition',
                    statusFilter === sf.value
                      ? 'bg-elevated text-ink shadow-sm'
                      : 'text-muted hover:text-ink',
                  )}
                >
                  {sf.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {wishes.length === 0 ? (
          <Card className="border-dashed p-5 text-center text-sm text-muted">
            Nenhum orçamento salvo ainda. Preencha uma simulação abaixo e clique em{' '}
            <b className="text-ink">Salvar orçamento</b> para acompanhar e comparar depois.
          </Card>
        ) : visibleWishes.length === 0 ? (
          <Card className="border-dashed p-4 text-center text-sm text-muted">
            Nenhum orçamento neste status.
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleWishes.map((item) => {
              const selected = item.id === activeId
              const KindIcon = KINDS.find((k) => k.value === item.kind)?.icon ?? Package
              const normItem = normalizeWishInput(item.input)
              const live = simulateWish(normItem, transactions, profile)
              const realized = summarizeWishRealized(item, transactions)
              const realizedPct = live.totalPaid > 0 ? Math.min((realized.totalRealized / live.totalPaid) * 100, 100) : 0
              const verdictMeta = VERDICT[live.verdict]
              const stMeta = STATUS_META[item.status]
              return (
                <Card
                  key={item.id}
                  onClick={() => loadWish(item)}
                  className={cn(
                    'cursor-pointer p-4 transition-all hover:border-gold/50',
                    selected && 'border-gold/70 bg-elevated/50 ring-1 ring-gold/30',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div
                        className={cn(
                          'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                          selected ? 'bg-gold/15 text-gold' : 'bg-elevated text-muted',
                        )}
                      >
                        <KindIcon size={18} />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold">{item.label}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <Badge tone={stMeta.tone}>{stMeta.label}</Badge>
                          <Badge tone={verdictMeta.tone}>{verdictMeta.label}</Badge>
                          {normItem.items.length > 0 && (
                            <Badge tone="neutral">{normItem.items.length} {normItem.items.length === 1 ? 'item' : 'itens'}</Badge>
                          )}
                        </div>
                      </div>
                    </div>

                    <div onClick={(e) => e.stopPropagation()}>
                      <Dropdown
                        trigger={<MoreHorizontal size={16} />}
                        items={[
                          { label: 'Editar', icon: <Pencil size={14} />, onClick: () => loadWish(item) },
                          { label: 'Duplicar', icon: <Copy size={14} />, onClick: () => duplicateWish(item) },
                          { label: 'Marcar como aprovado', icon: <CheckCircle2 size={14} />, onClick: () => quickStatus(item, 'approved') },
                          { label: 'Marcar como adquirido', icon: <Check size={14} />, onClick: () => quickStatus(item, 'acquired') },
                          { label: 'Arquivar', icon: <Archive size={14} />, onClick: () => quickStatus(item, 'archived') },
                          { label: 'Excluir', icon: <Trash2 size={14} />, danger: true, onClick: () => handleDelete(item.id) },
                        ]}
                      />
                    </div>
                  </div>

                  {normItem.items.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                      {normItem.items.slice(0, 3).map((sub) => (
                        <span key={sub.id} className="truncate rounded-md bg-elevated px-2 py-0.5">
                          {sub.label || 'Item'} · <span className="money text-ink">{formatBRL(sub.amount)}</span>
                        </span>
                      ))}
                      {normItem.items.length > 3 && (
                        <span className="rounded-md bg-elevated px-2 py-0.5 text-muted">
                          +{normItem.items.length - 3}
                        </span>
                      )}
                    </div>
                  )}

                  <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-line/70 pt-2.5 text-xs">
                    <div>
                      <dt className="text-muted">Total</dt>
                      <dd className="money mt-0.5 font-semibold text-ink">{formatBRL(live.totalPaid)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">Formato</dt>
                      <dd className="mt-0.5 truncate text-ink">
                        {formatModeShort(live.paymentMode, live.effectiveInstallments)}
                      </dd>
                    </div>
                    <div className="text-right">
                      <dt className="text-muted">{live.monthlyImpact > 0 ? 'Por mês' : 'Previsão'}</dt>
                      <dd className={cn('money mt-0.5 font-semibold', live.monthlyImpact > 0 ? 'text-warn' : 'text-ink')}>
                        {live.monthlyImpact > 0 ? formatBRL(live.monthlyImpact) : monthLabel(normItem.startMonth, true)}
                      </dd>
                    </div>
                  </dl>

                  {realized.totalRealized > 0 && (
                    <div className="mt-2.5 border-t border-line/60 pt-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-muted">
                          Realizado ({realized.txs.length} {realized.txs.length === 1 ? 'gasto' : 'gastos'})
                        </span>
                        <span className={cn('money font-medium', realized.totalRealized > live.totalPaid ? 'text-neg' : 'text-pos')}>
                          {formatBRL(realized.totalRealized)}
                        </span>
                      </div>
                      <div className="mt-1 h-1 overflow-hidden rounded-full bg-elevated">
                        <div
                          className={cn('h-full rounded-full transition-all', realized.totalRealized > live.totalPaid ? 'bg-neg' : 'bg-pos')}
                          style={{ width: `${realizedPct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </Card>
              )
            })}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Editor */}
        <Card className="lg:col-span-5">
          <CardHeader
            title={activeWish ? 'Editando orçamento' : 'Novo orçamento'}
            subtitle={
              activeWish
                ? `Atualizado em ${new Date(activeWish.updatedAt).toLocaleDateString('pt-BR')}`
                : 'Configure valor, forma de pagamento e prazo'
            }
            action={activeWish && dirty ? <Badge tone="warn">Alterado</Badge> : undefined}
          />
          <div className="space-y-4 p-5">
            {/* Categoria */}
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
              {KINDS.map((k) => (
                <button
                  key={k.value}
                  type="button"
                  onClick={() => selectKind(k.value)}
                  className={cn(
                    'flex flex-col items-center gap-1 rounded-xl border px-1.5 py-2.5 text-[11px] font-medium transition',
                    normW.kind === k.value
                      ? 'border-gold/60 bg-gold/10 text-gold'
                      : 'border-line text-muted hover:text-ink',
                  )}
                >
                  <k.icon size={17} />
                  <span className="truncate">{k.label}</span>
                </button>
              ))}
            </div>

            <Input
              label="Nome do orçamento"
              value={w.label}
              onChange={(e) => set('label', e.target.value)}
              placeholder={namePlaceholder}
            />

            {normW.kind === 'other' && (
              <div className="space-y-3 rounded-2xl border border-line/80 bg-elevated/35 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                      <ListChecks size={14} className="text-gold" />
                      Itens do orçamento
                    </div>
                    <p className="text-[11px] text-muted">
                      Discrimine cada gasto previsto; a soma atualiza o valor total.
                    </p>
                  </div>
                  {normW.items.length > 0 && (
                    <Badge tone="gold" className="money shrink-0">
                      {normW.items.length} {normW.items.length === 1 ? 'item' : 'itens'} · {formatBRL(normW.price)}
                    </Badge>
                  )}
                </div>

                <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[1fr_112px_auto]">
                  <Input
                    label="Item"
                    value={newItemLabel}
                    onChange={(e) => setNewItemLabel(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && addWishItem()}
                    placeholder="Ex.: Passagem, Hospedagem…"
                  />
                  <div ref={itemAmountWrapRef}>
                    <Input
                      label="Valor"
                      money
                      value={newItemAmount}
                      onChange={(e) => setNewItemAmount(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && addWishItem()}
                      placeholder="0,00"
                    />
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="h-10"
                    disabled={!newItemLabel.trim() || !(Number(newItemAmount) > 0)}
                    onClick={addWishItem}
                  >
                    <Plus size={15} />Adicionar
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-muted">Atalhos:</span>
                  {OTHER_ITEM_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setNewItemLabel(preset)
                        itemAmountWrapRef.current?.querySelector('input')?.focus()
                      }}
                      className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-[11px] text-muted transition hover:border-gold/50 hover:text-ink"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>

                {normW.items.length > 0 && (
                  <ul className="divide-y divide-line/60 rounded-xl border border-line/70 bg-surface/70 px-3">
                    {normW.items.map((item) => {
                      const sharePct = normW.price > 0 ? Math.round((item.amount / normW.price) * 100) : 0
                      return (
                        <li key={item.id} className="flex items-center gap-2 py-2 text-xs">
                          <input
                            value={item.label}
                            onChange={(e) => updateWishItemLabel(item.id, e.target.value)}
                            aria-label="Nome do item"
                            className="min-w-0 flex-1 bg-transparent text-xs font-medium text-ink outline-none focus:text-gold"
                          />
                          <span className="money shrink-0 text-[11px] text-muted">{sharePct}%</span>
                          <div className="flex h-8 w-24 shrink-0 items-center gap-1 rounded-lg border border-line bg-elevated px-2 focus-within:border-gold/60">
                            <span className="select-none text-[11px] text-muted">R$</span>
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              inputMode="decimal"
                              aria-label={`Valor para ${item.label}`}
                              value={item.amount || ''}
                              onChange={(e) => updateWishItemAmount(item.id, e.target.value)}
                              className="money min-w-0 flex-1 bg-transparent text-right text-xs text-ink outline-none"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => removeWishItem(item.id)}
                            aria-label={`Remover item ${item.label}`}
                            className="rounded-md p-1 text-muted transition hover:bg-neg/15 hover:text-neg"
                          >
                            <Trash2 size={13} />
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label={normW.kind === 'other' && normW.items.length > 0 ? 'Valor previsto (soma dos itens)' : 'Valor previsto'}
                money
                readOnly={normW.kind === 'other' && normW.items.length > 0}
                value={normW.kind === 'other' && normW.items.length > 0 ? normW.price || '' : w.price || ''}
                onChange={(e) => set('price', num(e.target.value))}
                placeholder="0,00"
                hint={
                  normW.kind === 'other' && normW.items.length > 0
                    ? `Calculado pela soma dos ${normW.items.length} ${normW.items.length === 1 ? 'item' : 'itens'} acima.`
                    : undefined
                }
              />
              <MonthPicker
                variant="field"
                label="Mês previsto"
                value={normW.startMonth}
                onChange={(x) => set('startMonth', x)}
              />
            </div>

            {/* Segmented Control Apple HIG para Forma de Pagamento */}
            <div>
              <div className="mb-1.5 text-xs font-medium text-muted">Forma de pagamento</div>
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-elevated/70 p-1">
                {PAYMENT_MODES.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => selectPaymentMode(m.value)}
                    className={cn(
                      'rounded-lg py-1.5 text-xs font-medium transition-all',
                      normW.paymentMode === m.value
                        ? 'bg-card text-ink shadow-sm ring-1 ring-line/80'
                        : 'text-muted hover:text-ink',
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Campos contextuais por modalidade */}
            {normW.paymentMode === 'cash' && (
              <div className="space-y-2 rounded-2xl border border-line/80 bg-elevated/35 p-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    label="Desconto à vista"
                    type="number"
                    step="0.5"
                    min={0}
                    max={90}
                    suffix="%"
                    value={w.cashDiscountPct || ''}
                    onChange={(e) => set('cashDiscountPct', Math.min(num(e.target.value), 90))}
                    placeholder="0"
                  />
                  <div className="flex flex-col justify-center rounded-xl bg-surface/70 px-3 py-2">
                    <span className="text-[11px] text-muted">Valor com desconto</span>
                    <span className="money mt-0.5 text-sm font-semibold text-ink">
                      {formatBRL(r.effectivePrice)}
                    </span>
                  </div>
                </div>
                {r.cashDiscountAmount > 0 && (
                  <p className="text-xs text-pos">
                    Economia imediata de <span className="money font-medium">{formatBRL(r.cashDiscountAmount)}</span> no valor do bem.
                  </p>
                )}
              </div>
            )}

            {normW.paymentMode === 'installment' && (
              <div className="space-y-3 rounded-2xl border border-line/80 bg-elevated/35 p-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <Input
                      label="Parcelas sem juros"
                      type="number"
                      min={1}
                      max={60}
                      suffix="×"
                      value={normW.installments}
                      onChange={(e) => set('installments', Math.max(1, Math.round(num(e.target.value))))}
                    />
                    <div className="mt-1.5 flex gap-1">
                      {[3, 6, 10, 12].map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => set('installments', q)}
                          className={cn(
                            'rounded-md border px-2 py-0.5 text-[11px] transition',
                            normW.installments === q
                              ? 'border-gold/60 bg-gold/15 text-gold'
                              : 'border-line text-muted hover:text-ink',
                          )}
                        >
                          {q}×
                        </button>
                      ))}
                    </div>
                  </div>
                  <Input
                    label="Entrada (opcional)"
                    money
                    value={w.downPayment || ''}
                    onChange={(e) => set('downPayment', Math.min(num(e.target.value), normW.price))}
                    placeholder="0,00"
                  />
                </div>
                {r.financedAmount > 0 && (
                  <div className="flex items-center justify-between border-t border-line/60 pt-2 text-xs text-muted">
                    <span>
                      <span className="money font-semibold text-ink">
                        {r.effectiveInstallments}× de {formatBRL(r.installmentValue)}
                      </span>
                    </span>
                    {r.payoffMonthLabel && <span className="capitalize">Quita em {r.payoffMonthLabel}</span>}
                  </div>
                )}
              </div>
            )}

            {normW.paymentMode === 'financed' && (
              <div className="space-y-3 rounded-2xl border border-line/80 bg-elevated/35 p-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Input
                    label="Entrada"
                    money
                    value={w.downPayment || ''}
                    onChange={(e) => set('downPayment', Math.min(num(e.target.value), normW.price))}
                    placeholder="0,00"
                  />
                  <Input
                    label="Parcelas"
                    type="number"
                    min={1}
                    max={120}
                    suffix="×"
                    value={normW.installments}
                    onChange={(e) => set('installments', Math.max(1, Math.round(num(e.target.value))))}
                  />
                  <Input
                    label="Juros"
                    type="number"
                    step="0.05"
                    min={0}
                    suffix="% a.m."
                    className="pr-14"
                    value={w.monthlyInterestPct || ''}
                    onChange={(e) => set('monthlyInterestPct', num(e.target.value))}
                    placeholder="0"
                  />
                </div>
                {r.financedAmount > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/60 pt-2 text-xs text-muted">
                    <span>
                      Parcela:{' '}
                      <span className="money font-semibold text-ink">{formatBRL(r.installmentValue)}</span>
                      {r.payoffMonthLabel ? ` · até ${r.payoffMonthLabel}` : ''}
                    </span>
                    {r.effectiveAnnualRatePct > 0 && (
                      <span className="money">CET ~{formatPct(r.effectiveAnnualRatePct)} a.a.</span>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Divulgação progressiva: custos extras únicos e recorrentes */}
            <div className="rounded-2xl border border-line/80 bg-surface/60">
              <button
                type="button"
                onClick={() => setExtrasOpen((o) => !o)}
                className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-medium text-ink transition hover:bg-elevated/40"
              >
                <span className="flex items-center gap-2">
                  Custos extras e recorrentes
                  {hasExtras(normW) && (
                    <Badge tone="gold" className="text-[10px]">
                      {formatBRL(normW.oneTimeExtras + r.ongoingMonthlyCost)}
                    </Badge>
                  )}
                </span>
                <ChevronDown
                  size={15}
                  className={cn('text-muted transition-transform duration-200', extrasOpen && 'rotate-180')}
                />
              </button>

              {extrasOpen && (
                <div className="space-y-3 border-t border-line/70 p-3.5">
                  <div>
                    <Input
                      label={oneTimeLabel}
                      money
                      value={w.oneTimeExtras || ''}
                      onChange={(e) => set('oneTimeExtras', num(e.target.value))}
                      placeholder="0,00"
                      hint="Somado à saída inicial (não entra nas parcelas)."
                    />
                    {isHome && normW.price > 0 && (
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <span className="text-[11px] text-muted">Margem rápida:</span>
                        {[10, 15, 20].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => set('oneTimeExtras', Math.round(normW.price * (pct / 100)))}
                            className="rounded-md border border-line px-2 py-0.5 text-[11px] text-muted transition hover:border-gold/50 hover:text-ink"
                          >
                            +{pct}%
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Input
                      label={isVehicle ? 'Seguro / mês' : 'Garantia / assinatura / mês'}
                      money
                      value={w.insuranceMonthly || ''}
                      onChange={(e) => set('insuranceMonthly', num(e.target.value))}
                      placeholder="0,00"
                    />
                    <Input
                      label="Manutenção / mês"
                      money
                      value={w.maintenanceMonthly || ''}
                      onChange={(e) => set('maintenanceMonthly', num(e.target.value))}
                      placeholder="0,00"
                    />
                  </div>

                  {(isVehicle || normW.taxesYearly > 0) && (
                    <Input
                      label={isVehicle ? 'IPVA e licenciamento / ano' : 'Taxas ou anuidade / ano'}
                      money
                      value={w.taxesYearly || ''}
                      onChange={(e) => set('taxesYearly', num(e.target.value))}
                      placeholder="0,00"
                      hint="Rateado por 12 meses no impacto mensal."
                    />
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3">
              <Select
                label="Status do orçamento"
                value={status}
                onChange={(val) => {
                  setSavedFlash(false)
                  setStatus(val as WishStatus)
                }}
                options={STATUS_OPTIONS}
              />
              <Field label="Observações">
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => {
                    setSavedFlash(false)
                    setNotes(e.target.value)
                  }}
                  placeholder="Loja, link do orçamento, condições combinadas…"
                  className={cn(fieldClass, 'h-auto resize-y py-2')}
                />
              </Field>
            </div>
          </div>
        </Card>

        {/* Painel de decisão */}
        <div className="space-y-4 lg:col-span-7">
          {!hasValue ? (
            <Card className="flex flex-col items-center justify-center border-dashed p-10 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gold/10 text-gold">
                <Sparkles size={22} />
              </div>
              <h3 className="mt-3 font-display text-lg">Pronto para simular</h3>
              <p className="mt-1 max-w-md text-sm text-muted">
                Informe o valor previsto e escolha entre <b className="text-ink">À vista</b>,{' '}
                <b className="text-ink">Sem juros</b> ou <b className="text-ink">Financiado</b> para o Alfred
                validar seu saldo, reserva e fluxo mensal.
              </p>
            </Card>
          ) : (
            <>
              {/* Hero Verdict */}
              <Card className="overflow-hidden">
                <div className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-medium text-muted">Veredito do Alfred</div>
                      <div className="mt-1 flex items-center gap-2.5">
                        <h2 className="font-display text-2xl">{VERDICT[r.verdict].label}</h2>
                        <Badge tone={VERDICT[r.verdict].tone}>
                          {formatModeShort(r.paymentMode, r.effectiveInstallments)}
                        </Badge>
                      </div>
                      <p className="mt-1.5 text-sm text-muted">{verdictHeadline}</p>
                    </div>
                    {r.incomeUsed > 0 && (
                      <Badge tone={VERDICT[r.verdict].tone} className="px-3 py-1 text-xs">
                        {formatPct(r.commitmentAfter)} da renda
                      </Badge>
                    )}
                  </div>

                  {/* Faixa limpa com 4 indicadores essenciais */}
                  <div className="mt-5 grid grid-cols-2 divide-y divide-line/60 overflow-hidden rounded-2xl border border-line/80 bg-elevated/35 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                    <KeyStat
                      label="Saída inicial"
                      value={formatBRL(r.upfrontNeeded)}
                      sub={
                        r.upfrontNeeded === 0
                          ? 'Sem entrada'
                          : r.upfrontShortfall > 0.5
                            ? `Faltam ${formatBRL(r.upfrontShortfall)}`
                            : r.reserveUsed > 0
                              ? `Usa ${formatBRL(r.reserveUsed)} da reserva`
                              : 'Cabe no saldo'
                      }
                      tone={
                        r.upfrontShortfall > 0.5
                          ? 'neg'
                          : r.reserveUsed > 0
                            ? 'warn'
                            : 'pos'
                      }
                    />
                    <KeyStat
                      label="Impacto mensal"
                      value={formatBRL(r.monthlyImpact)}
                      sub={
                        r.effectiveInstallments > 0
                          ? `${r.effectiveInstallments}× de ${formatBRL(r.installmentValue)}`
                          : r.ongoingMonthlyCost > 0
                            ? 'Apenas recorrentes'
                            : 'Pagamento único'
                      }
                      tone={r.monthlyImpact > 0 ? 'warn' : undefined}
                    />
                    <KeyStat
                      label="Sobra mensal"
                      value={formatBRL(r.leftoverAfter)}
                      sub={`Antes: ${formatBRL(r.leftoverBefore)}`}
                      tone={r.leftoverAfter >= 0 ? 'pos' : 'neg'}
                    />
                    <KeyStat
                      label="Custo total"
                      value={formatBRL(r.totalPaid)}
                      sub={
                        r.paymentMode === 'cash' && r.cashDiscountAmount > 0
                          ? `Economiza ${formatBRL(r.cashDiscountAmount)}`
                          : r.totalInterest > 0
                            ? `Juros: ${formatBRL(r.totalInterest)}`
                            : r.paymentMode === 'cash'
                              ? 'À vista'
                              : 'Sem juros'
                      }
                      tone={r.cashDiscountAmount > 0 ? 'pos' : undefined}
                    />
                  </div>

                  {/* Barra de comprometimento da renda */}
                  {r.incomeUsed > 0 && (
                    <div className="mt-4">
                      <div className="mb-1.5 flex items-center justify-between text-xs text-muted">
                        <span>Comprometimento da renda ({formatBRL(r.incomeUsed)}/mês)</span>
                        <span className="money font-medium text-ink">
                          {formatPct(r.commitmentBefore)} → {formatPct(r.commitmentAfter)}
                        </span>
                      </div>
                      <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-elevated">
                        <div
                          className="absolute inset-y-0 left-0 bg-muted/45 transition-all duration-300"
                          style={{ width: `${commitBasePct}%` }}
                        />
                        {commitWishPct > 0 && (
                          <div
                            className={cn('absolute inset-y-0 transition-all duration-300', wishBarTone)}
                            style={{ left: `${commitBasePct}%`, width: `${commitWishPct}%` }}
                          />
                        )}
                        <div
                          title="Limite saudável recomendado: 70%"
                          className="absolute inset-y-0 w-px bg-ink/40"
                          style={{ left: '70%' }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Motivos objetivos */}
                  {r.reasons.length > 0 && (
                    <ul className="mt-4 space-y-1.5 text-sm text-muted">
                      {r.reasons.map((reason) => (
                        <li key={reason} className="flex items-start gap-2">
                          <AlertCircle
                            size={15}
                            className={cn(
                              'mt-0.5 shrink-0',
                              r.verdict === 'go' ? 'text-pos' : r.verdict === 'caution' ? 'text-warn' : 'text-neg',
                            )}
                          />
                          <span>{reason}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Insight de planejamento à vista */}
                {(r.paymentMode !== 'cash' || r.upfrontShortfall > 0.5 || r.reserveUsed > 0) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 bg-elevated/35 px-5 py-3 text-xs">
                    <span className="flex items-center gap-2 text-muted">
                      <PiggyBank size={15} className="shrink-0 text-gold" />
                      {r.monthsToBuyCash === 0 ? (
                        <span>
                          Você já possui saldo disponível em conta para pagar{' '}
                          <b className="text-ink">à vista</b> sem tocar na reserva.
                        </span>
                      ) : r.monthsToBuyCash !== null ? (
                        <span>
                          Juntando <b className="money text-ink">{formatBRL(r.safeMonthlySaving)}/mês</b> (70% da sobra),
                          você compra à vista em <b className="text-ink">~{r.monthsToBuyCash} {r.monthsToBuyCash === 1 ? 'mês' : 'meses'}</b> sem mexer na reserva.
                        </span>
                      ) : (
                        <span>Sem sobra livre no momento para juntar antes da compra.</span>
                      )}
                    </span>
                  </div>
                )}
              </Card>

              {/* Fluxo projetado */}
              <Card>
                <CardHeader
                  title="Fluxo projetado (12 meses)"
                  subtitle={
                    `Inclui ${r.upfrontNeeded > 0 ? `saída inicial em ${monthLabel(normW.startMonth, true)}` : 'início previsto'}` +
                    `${r.effectiveInstallments > 0 ? `, parcelas por ${r.effectiveInstallments} ${r.effectiveInstallments === 1 ? 'mês' : 'meses'}` : ''}` +
                    `${r.ongoingMonthlyCost > 0 ? ' e custos recorrentes' : ''}`
                  }
                />
                <div className="p-3">
                  <ProjectionChart data={withWish} />
                </div>
              </Card>

              {/* Detalhamento por item + Gastos vinculados (Open Finance / Planilha) */}
              {(normW.items.length > 0 || (activeWish && (Boolean(activeRealized?.txs.length) || status === 'approved' || status === 'acquired'))) && (
                <Card>
                  <CardHeader
                    title="Detalhamento do orçamento e gastos vinculados"
                    subtitle={
                      activeWish
                        ? `${normW.items.length} ${normW.items.length === 1 ? 'item previsto' : 'itens previstos'} · ${activeRealized?.txs.length ?? 0} ${(activeRealized?.txs.length ?? 0) === 1 ? 'gasto vinculado' : 'gastos vinculados'}`
                        : 'Salve o orçamento para vincular lançamentos ou extratos Open Finance'
                    }
                    action={
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={!activeWish}
                        onClick={() => openLinkModal()}
                      >
                        <Link2 size={14} />Vincular gasto
                      </Button>
                    }
                  />
                  <div className="space-y-4 p-5 pt-2">
                    <div className="grid grid-cols-3 gap-2 rounded-2xl border border-line/80 bg-elevated/40 p-3 text-xs">
                      <div>
                        <div className="text-[11px] text-muted">Previsto</div>
                        <div className="money mt-0.5 text-sm font-semibold text-ink">{formatBRL(r.totalPaid)}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-muted">Realizado vinculado</div>
                        <div className="money mt-0.5 text-sm font-semibold text-gold">
                          {formatBRL(activeRealized?.totalRealized ?? 0)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] text-muted">Saldo do orçamento</div>
                        <div
                          className={cn(
                            'money mt-0.5 text-sm font-semibold',
                            r.totalPaid - (activeRealized?.totalRealized ?? 0) >= 0 ? 'text-pos' : 'text-neg',
                          )}
                        >
                          {formatBRL(r.totalPaid - (activeRealized?.totalRealized ?? 0))}
                        </div>
                      </div>
                    </div>

                    {normW.items.length > 0 && (
                      <ul className="space-y-3">
                        {normW.items.map((item) => {
                          const bucket = activeRealized?.byItemId[item.id] ?? { total: 0, txs: [] }
                          const pct = item.amount > 0 ? Math.min((bucket.total / item.amount) * 100, 100) : 0
                          const over = item.amount > 0 && bucket.total > item.amount
                          return (
                            <li key={item.id} className="rounded-2xl border border-line/70 bg-elevated/25 p-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-sm font-medium text-ink">{item.label || 'Item'}</div>
                                  <div className="mt-0.5 text-xs text-muted">
                                    Previsto <span className="money text-ink">{formatBRL(item.amount)}</span>
                                    {bucket.total > 0 && (
                                      <>
                                        {' · '}Realizado{' '}
                                        <span className={cn('money font-medium', over ? 'text-neg' : 'text-pos')}>
                                          {formatBRL(bucket.total)}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>
                                {activeWish && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => openLinkModal(item.id)}
                                  >
                                    <Link2 size={13} />Vincular
                                  </Button>
                                )}
                              </div>

                              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-elevated">
                                <div
                                  className={cn('h-full rounded-full transition-all', over ? 'bg-neg' : 'bg-pos')}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>

                              {bucket.txs.length > 0 && (
                                <ul className="mt-2.5 divide-y divide-line/50 border-t border-line/50 pt-1.5">
                                  {bucket.txs.map((tx) => (
                                    <li key={tx.id} className="flex items-center justify-between gap-2 py-1.5 text-xs">
                                      <div className="flex min-w-0 items-center gap-2">
                                        <span className="truncate font-medium text-ink">{tx.description}</span>
                                        {tx.source === 'open-finance' && (
                                          <Badge tone="gold" className="shrink-0 gap-1 px-1.5 py-0 text-[10px]">
                                            <Landmark size={10} />Open Finance
                                          </Badge>
                                        )}
                                        <span className="shrink-0 text-[11px] text-muted">{formatDate(tx.date)}</span>
                                      </div>
                                      <div className="flex shrink-0 items-center gap-2">
                                        <span className="money font-medium text-ink">{formatBRL(tx.amount)}</span>
                                        <button
                                          type="button"
                                          title="Desvincular gasto"
                                          aria-label={`Desvincular ${tx.description}`}
                                          onClick={() => updateTransaction({ ...tx, wishId: undefined, wishItemId: undefined })}
                                          className="rounded p-1 text-muted transition hover:bg-neg/15 hover:text-neg"
                                        >
                                          <Unlink size={12} />
                                        </button>
                                      </div>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </li>
                          )
                        })}
                      </ul>
                    )}

                    {activeRealized && activeRealized.unassignedTxs.length > 0 && (
                      <div className="rounded-2xl border border-line/70 bg-elevated/25 p-3">
                        <div className="mb-2 flex items-center justify-between text-xs">
                          <span className="font-medium text-ink">
                            {normW.items.length > 0 ? 'Gastos no orçamento geral (sem item específico)' : 'Gastos vinculados'}
                          </span>
                          <span className="money font-semibold text-ink">{formatBRL(activeRealized.unassignedTotal)}</span>
                        </div>
                        <ul className="divide-y divide-line/50">
                          {activeRealized.unassignedTxs.map((tx) => (
                            <li key={tx.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                              <div className="flex min-w-0 flex-1 items-center gap-2">
                                <span className="truncate font-medium text-ink">{tx.description}</span>
                                {tx.source === 'open-finance' && (
                                  <Badge tone="gold" className="shrink-0 gap-1 px-1.5 py-0 text-[10px]">
                                    <Landmark size={10} />Open Finance
                                  </Badge>
                                )}
                                <span className="shrink-0 text-[11px] text-muted">{formatDate(tx.date)}</span>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                {normW.items.length > 0 && (
                                  <div className="w-36">
                                    <Select
                                      compact
                                      aria-label="Atribuir a item"
                                      value={tx.wishItemId ?? ''}
                                      onChange={(v) => updateTransaction({ ...tx, wishItemId: v || undefined })}
                                      options={[
                                        { value: '', label: 'Geral' },
                                        ...normW.items.map((it) => ({ value: it.id, label: it.label || 'Item' })),
                                      ]}
                                    />
                                  </div>
                                )}
                                <span className="money font-medium text-ink">{formatBRL(tx.amount)}</span>
                                <button
                                  type="button"
                                  title="Desvincular gasto"
                                  aria-label={`Desvincular ${tx.description}`}
                                  onClick={() => updateTransaction({ ...tx, wishId: undefined, wishItemId: undefined })}
                                  className="rounded p-1 text-muted transition hover:bg-neg/15 hover:text-neg"
                                >
                                  <Unlink size={12} />
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </Card>
              )}
            </>
          )}
        </div>
      </div>

      {/* Cenários alternativos */}
      {hasValue && (
        <>
          <h2 className="mb-3 mt-6 font-display text-lg">Cenários alternativos</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {r.alternatives.map((a) => (
              <Card key={a.title} className="flex flex-col p-4">
                <Badge tone={VERDICT[a.verdict].tone} className="self-start">
                  {VERDICT[a.verdict].label}
                </Badge>
                <div className="mt-2 text-sm font-semibold leading-snug text-ink">{a.title}</div>
                <p className="mt-1 text-xs leading-relaxed text-muted">{a.description}</p>
                <dl className="mt-3 flex-1 space-y-1.5 border-t border-line/60 pt-2.5 text-xs">
                  <Row k="Saída inicial" v={formatBRL(a.upfrontNeeded)} />
                  <Row
                    k="Condição"
                    v={a.paymentMode === 'cash' ? 'À vista' : `${a.installments}× de ${formatBRL(a.installmentValue)}`}
                  />
                  <Row k="Total" v={formatBRL(a.totalPaid)} />
                  {Math.abs(a.savingsVsCurrent) >= 1 && (
                    <div className="flex items-baseline justify-between gap-2">
                      <dt className="shrink-0 whitespace-nowrap text-muted">Diferença</dt>
                      <dd className={cn('money whitespace-nowrap text-right font-medium', a.savingsVsCurrent > 0 ? 'text-pos' : 'text-warn')}>
                        {a.savingsVsCurrent > 0
                          ? `-${formatBRL(a.savingsVsCurrent)}`
                          : `+${formatBRL(-a.savingsVsCurrent)}`}
                      </dd>
                    </div>
                  )}
                </dl>
                <Button
                  size="sm"
                  variant="secondary"
                  className="mt-3 w-full"
                  onClick={() => applyAlternative(a)}
                >
                  Aplicar cenário
                </Button>
              </Card>
            ))}
          </div>
        </>
      )}

      {/* Modal: Vincular gastos (Open Finance / Planilha) ao orçamento */}
      <Modal
        open={linkModalOpen}
        onClose={() => setLinkModalOpen(false)}
        title={`Vincular gastos · ${activeWish?.label ?? 'Orçamento'}`}
        footer={<Button variant="secondary" onClick={() => setLinkModalOpen(false)}>Concluir</Button>}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <span className="mb-1.5 block text-xs font-medium text-muted">Origem dos gastos</span>
              <div className="flex h-10 rounded-xl border border-line bg-elevated p-0.5 text-xs">
                {([['all', 'Todos'], ['open-finance', 'Open Finance'], ['manual', 'Manuais']] as ['all' | TxSource, string][]).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setLinkSourceFilter(k)}
                    className={cn(
                      'flex-1 rounded-[10px] px-2 transition',
                      linkSourceFilter === k ? 'bg-surface font-medium text-ink shadow-sm' : 'text-muted hover:text-ink',
                    )}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {normW.items.length > 0 && (
              <Select
                label="Vincular ao item"
                value={linkTargetItemId}
                onChange={setLinkTargetItemId}
                options={[
                  { value: '', label: 'Orçamento geral' },
                  ...normW.items.map((it) => ({ value: it.id, label: `${it.label} (${formatBRL(it.amount)})` })),
                ]}
              />
            )}
          </div>

          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              value={linkSearch}
              onChange={(e) => setLinkSearch(e.target.value)}
              placeholder="Filtrar por descrição do gasto…"
              className={cn(fieldClass, 'pl-9')}
            />
          </div>

          {linkableExpenses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line py-10 text-center text-xs text-muted">
              Nenhuma saída encontrada para esse filtro. Importe movimentações no Open Finance ou lance despesas na planilha.
            </div>
          ) : (
            <ul className="divide-y divide-line rounded-2xl border border-line bg-elevated/30">
              {linkableExpenses.slice(0, 40).map((tx) => {
                const cat = categoryMeta(tx.category, categories)
                const linkedHere = activeWish && tx.wishId === activeWish.id
                const sameTarget = linkedHere && (tx.wishItemId ?? '') === linkTargetItemId
                const otherWish = tx.wishId && tx.wishId !== activeWish?.id
                  ? wishes.find((wItem) => wItem.id === tx.wishId)?.label
                  : undefined
                const linkedItemName = linkedHere && tx.wishItemId
                  ? normW.items.find((it) => it.id === tx.wishItemId)?.label
                  : undefined
                return (
                  <li key={tx.id} className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: cat.color }} />
                        <span className="truncate text-sm font-medium text-ink">{tx.description}</span>
                        {tx.source === 'open-finance' && (
                          <Badge tone="gold" className="shrink-0 gap-1 px-1.5 py-0 text-[10px]">
                            <Landmark size={10} />Open Finance
                          </Badge>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted">
                        {formatDate(tx.date)} · {cat.label}
                        {linkedItemName ? ` · Item: ${linkedItemName}` : linkedHere ? ' · Orçamento geral' : ''}
                        {otherWish ? ` · Em "${otherWish}"` : ''}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <span className="money text-sm font-semibold text-ink">{formatBRL(tx.amount)}</span>
                      <Button
                        size="sm"
                        variant={sameTarget ? 'primary' : 'secondary'}
                        onClick={() => toggleLinkTx(tx)}
                      >
                        {sameTarget ? (
                          <>
                            <Check size={13} />Vinculado
                          </>
                        ) : linkedHere ? (
                          'Mover p/ item'
                        ) : (
                          <>
                            <Link2 size={13} />Vincular
                          </>
                        )}
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </Modal>
    </>
  )
}

const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="flex items-baseline justify-between gap-2">
    <dt className="shrink-0 whitespace-nowrap text-muted">{k}</dt>
    <dd className="money whitespace-nowrap text-right text-ink">{v}</dd>
  </div>
)

function KeyStat({
  label, value, sub, tone,
}: { label: string; value: string; sub: string; tone?: 'pos' | 'neg' | 'warn' }) {
  const c = tone ? { pos: 'text-pos', neg: 'text-neg', warn: 'text-warn' }[tone] : 'text-ink'
  return (
    <div className="p-3.5">
      <div className="text-[11px] font-medium text-muted">{label}</div>
      <div className={cn('money mt-1 text-base font-semibold', c)}>{value}</div>
      <div className="mt-0.5 truncate text-[11px] text-muted">{sub}</div>
    </div>
  )
}
