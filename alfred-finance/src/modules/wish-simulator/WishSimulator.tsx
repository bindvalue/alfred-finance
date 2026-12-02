import { useMemo, useState } from 'react'
import {
  AlertCircle, Archive, Bike, BookmarkCheck, Car, Check, CheckCircle2,
  ChevronDown, Copy, Home, Laptop, MoreHorizontal, Package, Pencil,
  PiggyBank, Plus, Save, Sparkles, Trash2,
} from 'lucide-react'
import { Topbar } from '@/components/layout/Layout'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { Dropdown } from '@/components/ui/Dropdown'
import { Field, Input, fieldClass } from '@/components/ui/Input'
import { MonthPicker } from '@/components/ui/MonthPicker'
import { Select } from '@/components/ui/Select'
import { ProjectionChart } from '@/components/charts/Charts'
import { useFinance } from '@/context/FinanceContext'
import {
  normalizeWishInput, projectWishCashflow, simulateWish,
} from '@/services/financeEngine'
import type {
  Verdict, WishAlternative, WishInput, WishKind, WishPaymentMode,
  WishSimulation, WishStatus,
} from '@/types'
import { addMonths, currentMonth, formatBRL, formatPct, monthLabel } from '@/utils/format'
import { cn } from '@/utils/cn'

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
  const { profile, transactions, wishes, saveWish, removeWish } = useFinance()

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

  const activeWish = useMemo(() => wishes.find((item) => item.id === activeId) ?? null, [wishes, activeId])

  const dirty = useMemo(() => {
    if (!activeWish) return Boolean(w.label.trim() || w.price > 0 || (w.oneTimeExtras ?? 0) > 0)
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
    setSavedFlash(false)
  }

  const startNew = () => {
    setActiveId(null)
    setW(emptyInput())
    setStatus('planning')
    setNotes('')
    setExtrasOpen(false)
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
    setW((prev) => normalizeWishInput({ ...prev, ...alt.patch }))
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

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Valor previsto"
                money
                value={w.price || ''}
                onChange={(e) => set('price', num(e.target.value))}
                placeholder="0,00"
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
