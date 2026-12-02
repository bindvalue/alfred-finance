import { useEffect, useMemo, useState } from 'react'
import {
  AlertOctagon, AlertTriangle, ArrowDownLeft, ArrowUpRight, CheckCircle2,
  Info, Landmark, MoreHorizontal, Pencil, PiggyBank, Plus, ShieldCheck, SlidersHorizontal, Trash2,
} from 'lucide-react'
import { Topbar } from '@/components/layout/Layout'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { DatePicker } from '@/components/ui/DatePicker'
import { Dropdown } from '@/components/ui/Dropdown'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import { ReserveChart } from '@/components/charts/Charts'
import { categoryMeta } from '@/data/categories'
import { useFinance } from '@/context/FinanceContext'
import {
  analyzeReserve, RESERVE_LIQUID_MODALITIES, toSafeReserveModality, type ReserveBasis, type ReserveInsight,
} from '@/services/financeEngine'
import type { ReserveEntry, ReserveEntryType, ReserveLiquidityModality } from '@/types'
import { formatBRL, formatDate, formatPct, todayISO } from '@/utils/format'
import { cn } from '@/utils/cn'

const BASIS_OPTIONS: { value: ReserveBasis; label: string }[] = [
  { value: 'fixed', label: 'Fixas' },
  { value: 'fixed_installments', label: 'Fixas + Parc.' },
  { value: 'full', label: 'Completo' },
]

const INSIGHT_STYLE: Record<ReserveInsight['level'], { icon: typeof Info; color: string; bg: string }> = {
  critical: { icon: AlertOctagon, color: 'text-neg', bg: 'bg-neg/10 border-neg/25' },
  warning: { icon: AlertTriangle, color: 'text-warn', bg: 'bg-warn/10 border-warn/25' },
  info: { icon: Info, color: 'text-muted', bg: 'bg-elevated/70 border-line' },
  positive: { icon: CheckCircle2, color: 'text-pos', bg: 'bg-pos/10 border-pos/25' },
}

export function Reserves() {
  const {
    profile, setProfile, transactions, categories,
    reserveEntries, addReserveEntry, updateReserveEntry, removeReserveEntry, reconcileReserve,
  } = useFinance()

  // Filtros e parâmetros da projeção (inicializados do plano salvo no Perfil)
  const [ledgerFilter, setLedgerFilter] = useState<'all' | ReserveEntryType>('all')
  const [sideTab, setSideTab] = useState<'insights' | 'fixed'>('insights')
  const [basis, setBasis] = useState<ReserveBasis>('fixed')
  const [targetMonths, setTargetMonths] = useState(12)
  const [modality, setModality] = useState<ReserveLiquidityModality>(toSafeReserveModality(profile.reserveModality))
  const [monthlyYieldPct, setMonthlyYieldPct] = useState<number>(profile.reserveYieldPct ?? 0.88)
  const [monthlyContribution, setMonthlyContribution] = useState<number>(profile.reserveMonthlyContribution ?? 0)

  // Modal de Aporte / Resgate
  const [entryModal, setEntryModal] = useState(false)
  const [editingEntry, setEditingEntry] = useState<ReserveEntry | null>(null)
  const [entryType, setEntryType] = useState<ReserveEntryType>('deposit')
  const [entryModality, setEntryModality] = useState<ReserveLiquidityModality>(toSafeReserveModality(profile.reserveModality))
  const [entryAmount, setEntryAmount] = useState('')
  const [entryDate, setEntryDate] = useState(todayISO())
  const [entryNote, setEntryNote] = useState('')

  // Modal de Ajuste de Meta, Aporte Mensal & Modalidade
  const [goalModal, setGoalModal] = useState(false)
  const [draftGoal, setDraftGoal] = useState(profile.reserveGoal)
  const [draftCurrent, setDraftCurrent] = useState(profile.reserveCurrent)
  const [draftContribution, setDraftContribution] = useState(profile.reserveMonthlyContribution ?? 0)
  const [draftModality, setDraftModality] = useState<ReserveLiquidityModality>(toSafeReserveModality(profile.reserveModality))
  const [draftYieldPct, setDraftYieldPct] = useState<number>(profile.reserveYieldPct ?? 0.88)
  const [recordBalanceDiff, setRecordBalanceDiff] = useState(true)

  useEffect(() => {
    setModality(toSafeReserveModality(profile.reserveModality))
    setMonthlyYieldPct(profile.reserveYieldPct ?? 0.88)
    setMonthlyContribution(profile.reserveMonthlyContribution ?? 0)
  }, [profile.reserveModality, profile.reserveYieldPct, profile.reserveMonthlyContribution])

  const analysis = useMemo(
    () =>
      analyzeReserve(transactions, profile, {
        basis,
        targetMonths,
        monthlyYieldPct,
        monthlyContribution,
      }),
    [transactions, profile, basis, targetMonths, monthlyYieldPct, monthlyContribution],
  )

  const draftPreview = useMemo(
    () =>
      analyzeReserve(transactions, profile, {
        basis,
        targetMonths,
        monthlyYieldPct: draftYieldPct,
        monthlyContribution: draftContribution,
        customGoal: draftGoal,
        customCurrent: draftCurrent,
      }),
    [transactions, profile, basis, targetMonths, draftYieldPct, draftContribution, draftGoal, draftCurrent],
  )

  const filteredEntries = useMemo(
    () => (ledgerFilter === 'all' ? reserveEntries : reserveEntries.filter((e) => e.type === ledgerFilter)),
    [reserveEntries, ledgerFilter],
  )

  const totals = useMemo(() => {
    const deposited = reserveEntries.filter((e) => e.type === 'deposit').reduce((a, e) => a + e.amount, 0)
    const withdrawn = reserveEntries.filter((e) => e.type === 'withdraw').reduce((a, e) => a + e.amount, 0)
    return { deposited, withdrawn }
  }, [reserveEntries])
  const ledgerNet = Math.max(0, Math.round((totals.deposited - totals.withdrawn) * 100) / 100)
  const ledgerDiff = Math.round((profile.reserveCurrent - ledgerNet) * 100) / 100

  const modMeta = RESERVE_LIQUID_MODALITIES.find((m) => m.id === modality) ?? RESERVE_LIQUID_MODALITIES[0]
  const draftModMeta = RESERVE_LIQUID_MODALITIES.find((m) => m.id === draftModality) ?? RESERVE_LIQUID_MODALITIES[0]
  const entryModMeta = RESERVE_LIQUID_MODALITIES.find((m) => m.id === entryModality) ?? RESERVE_LIQUID_MODALITIES[0]
  const coverStr = analysis.monthsCovered.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const yieldStr = monthlyYieldPct.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  const simDirty =
    modality !== toSafeReserveModality(profile.reserveModality) ||
    Math.abs(monthlyYieldPct - (profile.reserveYieldPct ?? 0.88)) > 0.001 ||
    Math.abs(monthlyContribution - (profile.reserveMonthlyContribution ?? 0)) > 0.01

  const saveSimToProfile = () => {
    setProfile({
      ...profile,
      reserveModality: modality,
      reserveYieldPct: Math.max(0, monthlyYieldPct),
      reserveMonthlyContribution: Math.max(0, monthlyContribution),
    })
  }

  const openGoalModal = () => {
    setDraftGoal(profile.reserveGoal)
    setDraftCurrent(profile.reserveCurrent)
    setDraftContribution(profile.reserveMonthlyContribution ?? 0)
    setDraftModality(toSafeReserveModality(profile.reserveModality))
    setDraftYieldPct(profile.reserveYieldPct ?? 0.88)
    setRecordBalanceDiff(true)
    setGoalModal(true)
  }

  const saveGoalModal = () => {
    const prevCurrent = profile.reserveCurrent
    const nextGoal = Math.max(0, draftGoal)
    const nextCurrent = Math.max(0, draftCurrent)
    const nextContribution = Math.max(0, draftContribution)
    const nextYield = Math.max(0, draftYieldPct)
    setProfile({
      ...profile,
      reserveGoal: nextGoal,
      reserveCurrent: nextCurrent,
      reserveMonthlyContribution: nextContribution,
      reserveModality: draftModality,
      reserveYieldPct: nextYield,
    })
    const balanceDiff = Math.round((nextCurrent - prevCurrent) * 100) / 100
    if (recordBalanceDiff && Math.abs(balanceDiff) >= 0.01) {
      addReserveEntry(
        {
          type: balanceDiff > 0 ? 'deposit' : 'withdraw',
          amount: Math.abs(balanceDiff),
          date: todayISO(),
          note: 'Ajuste manual de saldo',
          source: 'manual',
        },
        { adjustBalance: false },
      )
    }
    setModality(draftModality)
    setMonthlyYieldPct(nextYield)
    setMonthlyContribution(nextContribution)
    setGoalModal(false)
  }

  const onSimModalityChange = (nextId: ReserveLiquidityModality) => {
    setModality(nextId)
    const found = RESERVE_LIQUID_MODALITIES.find((m) => m.id === nextId)
    if (found) setMonthlyYieldPct(found.defaultYieldPct)
  }

  const onDraftModalityChange = (nextId: ReserveLiquidityModality) => {
    setDraftModality(nextId)
    const found = RESERVE_LIQUID_MODALITIES.find((m) => m.id === nextId)
    if (found) setDraftYieldPct(found.defaultYieldPct)
  }

  const openNewEntry = (defaultType: ReserveEntryType = 'deposit') => {
    setEditingEntry(null)
    setEntryType(defaultType)
    setEntryModality(modality)
    setEntryAmount('')
    setEntryDate(todayISO())
    setEntryNote('')
    setEntryModal(true)
  }

  const openEditEntry = (entry: ReserveEntry) => {
    setEditingEntry(entry)
    setEntryType(entry.type)
    setEntryModality(entry.modality ?? modality)
    setEntryAmount(String(entry.amount))
    setEntryDate(entry.date)
    setEntryNote(entry.note)
    setEntryModal(true)
  }

  const submitEntry = () => {
    const amt = Number(entryAmount)
    if (!amt || amt <= 0 || !entryDate) return
    const nextModality = entryType === 'deposit' ? entryModality : editingEntry?.modality
    if (editingEntry) {
      updateReserveEntry({
        ...editingEntry,
        type: entryType,
        amount: amt,
        date: entryDate,
        note: entryNote,
        modality: nextModality,
      })
    } else {
      addReserveEntry({
        type: entryType,
        amount: amt,
        date: entryDate,
        note: entryNote,
        modality: nextModality,
      })
    }
    setEntryModal(false)
  }

  // Prévia do saldo resultante dentro do modal de aporte
  const availableForWithdraw = useMemo(
    () =>
      Math.max(
        0,
        Math.round(
          (profile.reserveCurrent +
            (editingEntry
              ? editingEntry.type === 'withdraw'
                ? editingEntry.amount
                : -editingEntry.amount
              : 0)) *
            100,
        ) / 100,
      ),
    [profile.reserveCurrent, editingEntry],
  )

  const previewBalance = useMemo(() => {
    const amt = Number(entryAmount) || 0
    const nextSigned = entryType === 'deposit' ? amt : -amt
    const prevSigned = editingEntry ? (editingEntry.type === 'deposit' ? editingEntry.amount : -editingEntry.amount) : 0
    return Math.max(0, Math.round((profile.reserveCurrent + nextSigned - prevSigned) * 100) / 100)
  }, [entryAmount, entryType, editingEntry, profile.reserveCurrent])

  const verdictBadge = {
    safe: { label: 'Confortável', tone: 'pos' as const },
    tight: { label: 'Apertado', tone: 'warn' as const },
    unrealistic: { label: 'Acima da sobra', tone: 'neg' as const },
  }[analysis.verdict]

  const marginWithPlan = analysis.freeCashflow - analysis.plannedContribution

  return (
    <>
      <Topbar
        title="Pé de meia"
        subtitle="Suas reservas, aportes mensais e projeção de juros organizados com clareza."
        actions={
          <>
            <Button variant="secondary" onClick={openGoalModal}>
              <SlidersHorizontal size={15} />Ajustar meta
            </Button>
            <Button variant="secondary" onClick={() => openNewEntry('withdraw')}>
              <ArrowDownLeft size={15} />Resgatar
            </Button>
            <Button onClick={() => openNewEntry('deposit')}>
              <Plus size={16} />Novo aporte
            </Button>
          </>
        }
      />

      {/* Bloco 1: Card Hero Apple Savings */}
      <Card className="p-6 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-muted">Saldo acumulado</div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="money font-display text-4xl font-semibold tracking-tight text-gold sm:text-5xl">
                {formatBRL(analysis.current)}
              </span>
              <button
                type="button"
                onClick={openGoalModal}
                title="Editar saldo ou meta"
                aria-label="Editar saldo ou meta"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-line/80 bg-elevated/70 text-muted transition hover:border-gold/50 hover:text-gold"
              >
                <Pencil size={14} />
              </button>
              <span className="text-sm text-muted">
                de <span className="money font-medium text-ink">{formatBRL(analysis.goal)}</span>
                {analysis.goal > 0 && ` · ${formatPct(analysis.progressPct, 0)}`}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              tone={profile.reserveSource === 'open-finance' ? 'pos' : 'neutral'}
              className="px-3 py-1 text-xs"
              title="Valores editáveis manualmente agora; estrutura pronta para preenchimento automático via Open Finance"
            >
              <Landmark size={12} />
              {profile.reserveSource === 'open-finance' ? 'Open Finance' : 'Manual · Open Finance pronto'}
            </Badge>
            <Badge tone="neutral" className="px-3 py-1 text-xs">
              {modMeta.shortLabel} · {yieldStr}% a.m.
            </Badge>
            <Badge tone={analysis.monthsCovered >= 6 ? 'pos' : analysis.monthsCovered >= 3 ? 'gold' : 'warn'} className="px-3 py-1 text-xs">
              {analysis.monthlyBaseCost > 0 ? `${coverStr} meses de ${BASIS_OPTIONS.find((b) => b.value === basis)?.label.toLowerCase()}` : 'Sem saídas fixas cadastradas'}
            </Badge>
          </div>
        </div>

        <div className="mt-5 h-2 overflow-hidden rounded-full bg-elevated">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-500 to-gold transition-all duration-500 ease-apple"
            style={{ width: `${Math.min(analysis.progressPct, 100)}%` }}
          />
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-line/70 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="text-xs text-muted">Saídas fixas mensais</div>
            <div className="money mt-0.5 text-lg font-semibold text-ink">{formatBRL(analysis.outflows.fixedMonthlyTotal)}</div>
            <div className="text-[11px] text-muted">{analysis.outflows.fixedItems.length} contas fixas consultadas</div>
          </div>
          <div>
            <div className="text-xs text-muted">
              {analysis.hasCustomContribution ? 'Aporte mensal planejado' : 'Aporte seguro sugerido'}
            </div>
            <div className="money mt-0.5 text-lg font-semibold text-pos">
              {formatBRL(analysis.plannedContribution)}<span className="text-xs font-normal text-muted">/mês</span>
            </div>
            <div className="text-[11px] text-muted">
              {marginWithPlan >= 0
                ? `Preserva ${formatBRL(marginWithPlan)}/mês de folga`
                : `Excede sobra em ${formatBRL(-marginWithPlan)}/mês`}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted">Previsão para atingir a meta</div>
            <div className="money mt-0.5 text-lg font-semibold text-ink">
              {analysis.plannedMonthsToGoal === 0
                ? 'Meta atingida'
                : analysis.plannedMonthsToGoal === null
                  ? 'Defina um aporte'
                  : `${analysis.plannedMonthsToGoal} ${analysis.plannedMonthsToGoal === 1 ? 'mês' : 'meses'}`}
            </div>
            <div className="text-[11px] capitalize text-muted">
              {analysis.plannedTargetMonthLabel ? `Estimado para ${analysis.plannedTargetMonthLabel}` : 'Ajuste o aporte ou meta'}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted">Juros acumulados ({analysis.growth.months}m)</div>
            <div className="money mt-0.5 text-lg font-semibold text-pos">
              + {formatBRL(analysis.growth.totalInterestEarned)}
            </div>
            <div className="text-[11px] text-muted">
              Rende ~{formatBRL(analysis.growth.nextMonthInterest)}/mês hoje · {formatPct(analysis.growth.annualYieldPct, 1)} a.a.
            </div>
          </div>
        </div>
      </Card>

      {/* Bloco 2: Extrato de Aportes (esquerda) + Projeção & Insights (direita) */}
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Extrato de Aportes */}
        <Card className="flex flex-col overflow-hidden lg:col-span-7">
          <CardHeader
            title="Histórico de aportes"
            subtitle={
              reserveEntries.length > 0
                ? `${reserveEntries.length} ${reserveEntries.length === 1 ? 'lançamento' : 'lançamentos'} · Aportado ${formatBRL(totals.deposited)}${totals.withdrawn > 0 ? ` · Resgatado ${formatBRL(totals.withdrawn)}` : ''}`
                : 'Acompanhe cada depósito e resgate com data'
            }
            action={
              <div className="flex h-8 rounded-lg border border-line bg-elevated p-0.5 text-xs">
                {([['all', 'Todos'], ['deposit', 'Aportes'], ['withdraw', 'Resgates']] as ['all' | ReserveEntryType, string][]).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setLedgerFilter(k)}
                    className={cn(
                      'rounded-md px-2.5 transition',
                      ledgerFilter === k ? 'bg-surface font-medium text-ink shadow-sm' : 'text-muted hover:text-ink',
                    )}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            }
          />

          <div className="mx-5 mt-3 flex items-start gap-2.5 rounded-2xl border border-gold/25 bg-gold/5 px-3.5 py-2.5 text-xs">
            <ShieldCheck size={16} className="mt-0.5 shrink-0 text-gold" />
            <p className="text-muted">
              <span className="font-semibold text-ink">Aportes focados em liquidez diária:</span>{' '}
              direcione o Pé de meia apenas para aplicações com resgate imediato (D+0/D+1), como CDB 100% CDI, Tesouro Selic ou Fundo DI/Caixinha, garantindo acesso rápido em imprevistos. Investimentos de longo prazo pertencem à Carteira.
            </p>
          </div>

          {reserveEntries.length > 0 && Math.abs(ledgerDiff) >= 0.01 && (
            <div className="mx-5 mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warn/30 bg-warn/10 p-3.5">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-ink">Saldo difere do extrato</div>
                <p className="mt-0.5 text-xs text-muted">
                  O saldo atual (<span className="money font-medium text-ink">{formatBRL(profile.reserveCurrent)}</span>) difere da soma dos lançamentos (<span className="money font-medium text-ink">{formatBRL(ledgerNet)}</span>). Escolha como recalcular:
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="secondary" onClick={() => reconcileReserve('sync_balance')}>
                  Usar extrato ({formatBRL(ledgerNet)})
                </Button>
                <Button size="sm" variant="ghost" onClick={() => reconcileReserve('record_adjustment')}>
                  Lançar ajuste no extrato
                </Button>
              </div>
            </div>
          )}

          <div className="mt-3 flex-1">
            {filteredEntries.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-elevated text-gold">
                  <PiggyBank size={22} />
                </div>
                <div className="text-sm font-medium text-ink">
                  {reserveEntries.length === 0 ? 'Nenhum aporte registrado ainda' : 'Nenhum movimento nesse filtro'}
                </div>
                <p className="mt-1 max-w-xs text-xs text-muted">
                  Registre seus depósitos no pé de meia para manter o histórico completo por data e atualizar o saldo automaticamente.
                </p>
                {reserveEntries.length === 0 && (
                  <Button size="sm" className="mt-4" onClick={() => openNewEntry('deposit')}>
                    <Plus size={14} />Registrar primeiro aporte
                  </Button>
                )}
              </div>
            ) : (
              <ul className="divide-y divide-line/60">
                {filteredEntries.map((entry) => {
                  const isDeposit = entry.type === 'deposit'
                  const entryModLabel = entry.modality
                    ? RESERVE_LIQUID_MODALITIES.find((m) => m.id === entry.modality)?.shortLabel
                    : undefined
                  return (
                    <li key={entry.id} className="flex items-center gap-3.5 px-5 py-3.5 transition hover:bg-elevated/40">
                      <div
                        className={cn(
                          'flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
                          isDeposit ? 'bg-pos/15 text-pos' : 'bg-neg/15 text-neg',
                        )}
                      >
                        {isDeposit ? <ArrowUpRight size={17} /> : <ArrowDownLeft size={17} />}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-ink">
                            {entry.note || (isDeposit ? 'Aporte na reserva' : 'Resgate da reserva')}
                          </span>
                          {entry.source === 'open-finance' && (
                            <Badge tone="pos" className="shrink-0 gap-1 px-2 py-0.5 text-[10px]">
                              <Landmark size={10} />Open Finance
                            </Badge>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-muted">
                          {formatDate(entry.date)} · {isDeposit ? 'Aporte' : 'Resgate'}
                          {entryModLabel ? ` · ${entryModLabel}` : ''}
                        </div>
                      </div>

                      <div className={cn('money shrink-0 text-right text-sm font-semibold', isDeposit ? 'text-pos' : 'text-ink')}>
                        {isDeposit ? '+' : '−'} {formatBRL(entry.amount)}
                      </div>

                      <button
                        type="button"
                        onClick={() => openEditEntry(entry)}
                        title="Editar valor ou data"
                        aria-label="Editar lançamento"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-elevated hover:text-ink"
                      >
                        <Pencil size={14} />
                      </button>

                      <Dropdown
                        trigger={<MoreHorizontal size={16} />}
                        items={[
                          { label: 'Editar', icon: <Pencil size={14} />, onClick: () => openEditEntry(entry) },
                          { label: 'Excluir', icon: <Trash2 size={14} />, danger: true, onClick: () => removeReserveEntry(entry.id) },
                        ]}
                      />
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </Card>

        {/* Coluna Direita: Projeção de Ganhos & Juros + Insights */}
        <div className="space-y-5 lg:col-span-5">
          <Card>
            <CardHeader
              title="Projeção de ganhos e juros"
              subtitle="Valor real aportado vs. juros compostos acumulados"
              action={
                <div className="flex items-center gap-1.5">
                  {simDirty && (
                    <button
                      type="button"
                      onClick={saveSimToProfile}
                      className="rounded-full bg-gold/15 px-2.5 py-0.5 text-xs font-medium text-gold transition hover:bg-gold/25"
                    >
                      Salvar na meta
                    </button>
                  )}
                  <Badge tone={verdictBadge.tone}>{verdictBadge.label}</Badge>
                </div>
              }
            />
            <div className="space-y-3.5 p-5 pt-3">
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-elevated p-0.5 text-xs font-medium">
                {BASIS_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setBasis(opt.value)}
                    className={cn(
                      'rounded-[10px] py-1.5 transition',
                      basis === opt.value ? 'bg-surface text-gold shadow-sm' : 'text-muted hover:text-ink',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Select
                  label="Modalidade (liquidez diária)"
                  value={modality}
                  onChange={(v) => onSimModalityChange(v as ReserveLiquidityModality)}
                  options={RESERVE_LIQUID_MODALITIES.map((m) => ({ value: m.id, label: m.label }))}
                />
                <Input
                  label="Juros ao mês"
                  type="number"
                  step="0.01"
                  min={0}
                  max={50}
                  suffix="% a.m."
                  value={monthlyYieldPct}
                  onChange={(e) => setMonthlyYieldPct(Math.max(0, Math.min(50, Number(e.target.value) || 0)))}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Aporte mensal"
                  money
                  value={monthlyContribution || ''}
                  placeholder={String(analysis.safeDeposit || 0)}
                  onChange={(e) => setMonthlyContribution(Math.max(0, Number(e.target.value) || 0))}
                />
                <Input
                  label="Horizonte"
                  type="number"
                  min={1}
                  max={120}
                  suffix="meses"
                  value={targetMonths}
                  onChange={(e) => setTargetMonths(Math.max(1, Math.min(120, Number(e.target.value) || 1)))}
                />
              </div>

              {/* Decomposição real aportado vs. juros acumulados */}
              <div className="grid grid-cols-3 gap-2 rounded-2xl border border-line/80 bg-elevated/50 p-3">
                <div>
                  <div className="text-[10px] font-medium text-muted">Total aportado</div>
                  <div className="money mt-0.5 text-xs font-semibold text-ink">
                    {formatBRL(analysis.growth.totalContributed)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-medium text-muted">Juros ganhos</div>
                  <div className="money mt-0.5 text-xs font-semibold text-pos">
                    + {formatBRL(analysis.growth.totalInterestEarned)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-medium text-muted">Saldo em {analysis.growth.months}m</div>
                  <div className="money mt-0.5 text-xs font-semibold text-gold">
                    {formatBRL(analysis.growth.finalBalance)}
                  </div>
                </div>
              </div>

              <ReserveChart data={analysis.projection} goal={analysis.goal} height={195} />

              <div className="grid grid-cols-3 gap-2 border-t border-line/70 pt-3 text-center">
                {analysis.paces.map((p) => {
                  const isActive = Math.abs(analysis.plannedContribution - p.monthlyDeposit) < 1 && p.monthlyDeposit > 0
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setMonthlyContribution(p.monthlyDeposit)}
                      title="Aplicar este ritmo como aporte mensal"
                      className={cn(
                        'rounded-xl border px-2 py-2 text-center transition hover:border-gold/60',
                        isActive
                          ? 'border-gold bg-gold/15'
                          : p.recommended
                            ? 'border-gold/40 bg-gold/5'
                            : 'border-line/70 bg-elevated/40',
                      )}
                    >
                      <div className="truncate text-[10px] font-medium text-muted">{p.id === 'safe' ? 'Seguro' : p.label}</div>
                      <div className="money mt-0.5 text-xs font-semibold text-ink">{formatBRL(p.monthlyDeposit)}</div>
                      <div className="text-[10px] text-muted">
                        {p.monthsToGoal === 0 ? 'Concluída' : p.monthsToGoal === null ? '—' : `${p.monthsToGoal}m`}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          </Card>

          <Card>
            <div className="flex items-center justify-between gap-2 border-b border-line/70 px-5 py-3.5">
              <div className="flex rounded-xl border border-line bg-elevated p-0.5 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setSideTab('insights')}
                  className={cn('rounded-[10px] px-3 py-1.5 transition', sideTab === 'insights' ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}
                >
                  Insights do Alfred
                </button>
                <button
                  type="button"
                  onClick={() => setSideTab('fixed')}
                  className={cn('rounded-[10px] px-3 py-1.5 transition', sideTab === 'fixed' ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}
                >
                  Saídas fixas ({analysis.outflows.fixedItems.length})
                </button>
              </div>
            </div>

            <div className="p-5">
              {sideTab === 'insights' ? (
                <div className="space-y-2.5">
                  {analysis.insights.map((ins) => {
                    const s = INSIGHT_STYLE[ins.level]
                    return (
                      <div key={ins.id} className={cn('flex gap-3 rounded-2xl border p-3.5', s.bg)}>
                        <s.icon size={17} className={cn('mt-0.5 shrink-0', s.color)} />
                        <div>
                          <div className="text-xs font-semibold text-ink">{ins.title}</div>
                          <p className="mt-0.5 text-xs text-muted">{ins.message}</p>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : analysis.outflows.fixedItems.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted">
                  Nenhuma conta fixa cadastrada no Perfil ou em Lançamentos.
                </p>
              ) : (
                <div className="space-y-3">
                  <ul className="space-y-2.5">
                    {analysis.outflows.fixedItems.map((item) => {
                      const cat = categoryMeta(item.category, categories)
                      const pct = analysis.outflows.fixedMonthlyTotal > 0 ? (item.amount / analysis.outflows.fixedMonthlyTotal) * 100 : 0
                      return (
                        <li key={`${item.origin}-${item.id}`} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="flex min-w-0 items-center gap-2">
                              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: cat.color }} />
                              <span className="truncate font-medium text-ink">{item.name}</span>
                              <span className="text-[10px] text-muted">{item.origin === 'transaction' ? 'Lançamento' : 'Perfil'}</span>
                            </span>
                            <span className="money shrink-0 font-medium text-ink">{formatBRL(item.amount)}</span>
                          </div>
                          <div className="h-1 overflow-hidden rounded-full bg-elevated">
                            <div className="h-full rounded-full" style={{ width: `${pct}%`, background: cat.color }} />
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                  <div className="space-y-1 border-t border-line pt-2.5 text-xs text-muted">
                    <div className="flex justify-between">
                      <span>Parcelas ativas</span>
                      <span className="money text-ink">{formatBRL(analysis.outflows.activeInstallments)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Média variável</span>
                      <span className="money text-ink">{formatBRL(analysis.outflows.variableAvg)}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* Modal: Novo / Editar Aporte */}
      <Modal
        open={entryModal}
        onClose={() => setEntryModal(false)}
        title={editingEntry ? 'Editar movimento' : entryType === 'withdraw' ? 'Resgatar da reserva' : 'Novo aporte na reserva'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEntryModal(false)}>Cancelar</Button>
            <Button disabled={!(Number(entryAmount) > 0) || !entryDate} onClick={submitEntry}>
              {editingEntry ? 'Salvar alterações' : entryType === 'deposit' ? 'Confirmar aporte' : 'Confirmar resgate'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex rounded-xl border border-line bg-elevated p-0.5 text-sm">
            {([['deposit', 'Aporte (guardar)'], ['withdraw', 'Resgate (retirar)']] as [ReserveEntryType, string][]).map(([t, lbl]) => (
              <button
                key={t}
                type="button"
                onClick={() => setEntryType(t)}
                className={cn(
                  'flex-1 rounded-[10px] py-2 font-medium transition',
                  entryType === t ? (t === 'deposit' ? 'bg-pos/20 text-pos' : 'bg-neg/20 text-neg') : 'text-muted',
                )}
              >
                {lbl}
              </button>
            ))}
          </div>

          {entryType === 'deposit' ? (
            <div className="space-y-3">
              <div className="space-y-2">
                <Select
                  label="Tipo de investimento (liquidez diária)"
                  value={entryModality}
                  onChange={(v) => setEntryModality(v as ReserveLiquidityModality)}
                  options={RESERVE_LIQUID_MODALITIES.map((m) => ({ value: m.id, label: m.label }))}
                />
                <div className="flex items-start gap-2 rounded-xl border border-pos/25 bg-pos/10 px-3 py-2 text-xs">
                  <ShieldCheck size={14} className="mt-0.5 shrink-0 text-pos" />
                  <span className="text-muted">
                    Somente opções de alta liquidez (<span className="font-medium text-ink">{entryModMeta.liquidity}</span>) são exibidas no Pé de meia para cobrir imprevistos. Para ações, FIIs ou longo prazo, use <span className="font-medium text-ink">Investimentos</span>.
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {analysis.plannedContribution > 0 && (
                  <button
                    type="button"
                    onClick={() => setEntryAmount(String(analysis.plannedContribution))}
                    className="money rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-xs font-medium text-gold transition hover:bg-gold/20"
                  >
                    Meta mensal: {formatBRL(analysis.plannedContribution)}
                  </button>
                )}
                {[200, 500, 1000].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setEntryAmount(String(v))}
                    className="money rounded-full border border-line bg-elevated px-3 py-1 text-xs text-ink transition hover:border-gold/50"
                  >
                    + {formatBRL(v)}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>Disponível na reserva</span>
                <span className="money font-medium text-ink">{formatBRL(availableForWithdraw)}</span>
              </div>
              {availableForWithdraw > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: '25%', amount: Math.round(availableForWithdraw * 0.25 * 100) / 100 },
                    { label: '50%', amount: Math.round(availableForWithdraw * 0.5 * 100) / 100 },
                    { label: 'Resgatar tudo', amount: availableForWithdraw },
                  ].map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => setEntryAmount(String(chip.amount))}
                      className="money rounded-full border border-line bg-elevated px-3 py-1 text-xs text-ink transition hover:border-neg/50"
                    >
                      {chip.label} · {formatBRL(chip.amount)}
                    </button>
                  ))}
                </div>
              )}
              {Number(entryAmount) > availableForWithdraw && (
                <p className="text-xs text-warn">
                  Valor acima do saldo disponível — a reserva ficará zerada (R$ 0,00).
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Valor"
              money
              autoFocus
              value={entryAmount}
              onChange={(e) => setEntryAmount(e.target.value)}
            />
            <DatePicker label="Data do lançamento" value={entryDate} onChange={setEntryDate} />
          </div>

          <Input
            label="Descrição (opcional)"
            value={entryNote}
            onChange={(e) => setEntryNote(e.target.value)}
            placeholder={entryType === 'withdraw' ? 'Ex.: Imprevisto, revisão do carro…' : `Ex.: Aporte ${entryModMeta.shortLabel}, 13º, rendimento…`}
          />

          <div className="flex items-center justify-between rounded-xl border border-line bg-elevated/60 px-3.5 py-2.5 text-xs">
            <span className="text-muted">Novo saldo da reserva</span>
            <span className="money flex items-center gap-2 text-xs text-muted">
              <span>{formatBRL(profile.reserveCurrent)}</span>
              <span>→</span>
              <span className="text-sm font-semibold text-gold">{formatBRL(previewBalance)}</span>
            </span>
          </div>
        </div>
      </Modal>

      {/* Modal: Ajustar Meta, Aporte Mensal & Modalidade */}
      <Modal
        open={goalModal}
        onClose={() => setGoalModal(false)}
        title="Ajustar meta e investimento"
        footer={
          <>
            <Button variant="ghost" onClick={() => setGoalModal(false)}>Cancelar</Button>
            <Button onClick={saveGoalModal}>Salvar plano</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Meta desejada"
            money
            autoFocus
            value={draftGoal || ''}
            onChange={(e) => setDraftGoal(Math.max(0, Number(e.target.value) || 0))}
          />

          {analysis.monthlyBaseCost > 0 && (
            <div>
              <span className="mb-1.5 block text-xs text-muted">Calcular meta pela base ({formatBRL(analysis.monthlyBaseCost)}/mês):</span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { m: 3, lbl: '3 meses' },
                  { m: 6, lbl: '6 meses (ideal)' },
                  { m: 12, lbl: '12 meses' },
                ].map((opt) => {
                  const val = Math.round(analysis.monthlyBaseCost * opt.m)
                  const active = Math.abs(draftGoal - val) < 1
                  return (
                    <button
                      key={opt.m}
                      type="button"
                      onClick={() => setDraftGoal(val)}
                      className={cn(
                        'rounded-full border px-3 py-1 text-xs transition',
                        active ? 'border-gold bg-gold/15 text-gold' : 'border-line bg-elevated text-muted hover:text-ink',
                      )}
                    >
                      {opt.lbl} · <span className="money">{formatBRL(val)}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <div>
            <Input
              label="Aporte mensal que você pretende fazer"
              money
              value={draftContribution || ''}
              placeholder={String(analysis.safeDeposit || 0)}
              onChange={(e) => setDraftContribution(Math.max(0, Number(e.target.value) || 0))}
              hint={
                draftContribution === 0
                  ? `Em branco usa o ritmo seguro sugerido (${formatBRL(analysis.safeDeposit)}/mês).`
                  : undefined
              }
            />
            {analysis.safeDeposit > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setDraftContribution(analysis.safeDeposit)}
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 text-[11px] transition',
                    draftContribution === analysis.safeDeposit
                      ? 'border-gold bg-gold/15 text-gold'
                      : 'border-line bg-elevated text-muted hover:text-ink',
                  )}
                >
                  Ritmo seguro · <span className="money">{formatBRL(analysis.safeDeposit)}/mês</span>
                </button>
                {draftContribution > 0 && (
                  <button
                    type="button"
                    onClick={() => setDraftContribution(0)}
                    className="rounded-full border border-line bg-elevated px-2.5 py-0.5 text-[11px] text-muted transition hover:text-ink"
                  >
                    Automático (70% da sobra)
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Modalidade de liquidez diária"
              value={draftModality}
              onChange={(v) => onDraftModalityChange(v as ReserveLiquidityModality)}
              options={RESERVE_LIQUID_MODALITIES.map((m) => ({ value: m.id, label: m.label }))}
            />
            <Input
              label="Rendimento mensal"
              type="number"
              step="0.01"
              min={0}
              max={50}
              suffix="% a.m."
              value={draftYieldPct}
              onChange={(e) => setDraftYieldPct(Math.max(0, Math.min(50, Number(e.target.value) || 0)))}
              hint={`${draftModMeta.liquidity} · ${draftModMeta.note} · ~${formatPct(draftPreview.growth.annualYieldPct, 1)} a.a.`}
            />
          </div>

          <div>
            <Input
              label="Saldo atual acumulado"
              money
              value={draftCurrent || ''}
              onChange={(e) => setDraftCurrent(Math.max(0, Number(e.target.value) || 0))}
              hint="Edite diretamente para corrigir ou conciliar o saldo atual do pé de meia."
            />
            {Math.abs(draftCurrent - profile.reserveCurrent) >= 0.01 && (
              <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-muted">
                <input
                  type="checkbox"
                  checked={recordBalanceDiff}
                  onChange={(e) => setRecordBalanceDiff(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-line accent-gold"
                />
                <span>
                  Registrar diferença (
                  <span className="money font-medium text-ink">
                    {draftCurrent - profile.reserveCurrent > 0 ? '+' : '−'}{' '}
                    {formatBRL(Math.abs(draftCurrent - profile.reserveCurrent))}
                  </span>
                  ) no histórico de aportes
                </span>
              </label>
            )}
          </div>

          {/* Prévia ao vivo do plano */}
          <div className="rounded-2xl border border-gold/25 bg-gold/5 p-3.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-ink">Previsão com esse plano</span>
              <span className="money font-semibold text-gold">
                {draftPreview.plannedMonthsToGoal === 0
                  ? 'Meta já atingida'
                  : draftPreview.plannedMonthsToGoal === null
                    ? 'Informe um aporte'
                    : `${draftPreview.plannedMonthsToGoal} ${draftPreview.plannedMonthsToGoal === 1 ? 'mês' : 'meses'}${draftPreview.plannedTargetMonthLabel ? ` (${draftPreview.plannedTargetMonthLabel})` : ''}`}
              </span>
            </div>
            <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-gold/20 pt-2.5 text-xs">
              <div>
                <div className="text-[10px] text-muted">Total aportado</div>
                <div className="money font-semibold text-ink">{formatBRL(draftPreview.growth.totalContributed)}</div>
              </div>
              <div>
                <div className="text-[10px] text-muted">Juros acumulados</div>
                <div className="money font-semibold text-pos">+ {formatBRL(draftPreview.growth.totalInterestEarned)}</div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-muted">Saldo final</div>
                <div className="money font-semibold text-ink">{formatBRL(draftPreview.growth.finalBalance)}</div>
              </div>
            </div>
          </div>
        </div>
      </Modal>
    </>
  )
}
