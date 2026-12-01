import { useEffect, useMemo, useState } from 'react'
import {
  AlertOctagon, AlertTriangle, ArrowDownLeft, ArrowUpRight, CheckCircle2,
  Info, MoreHorizontal, Pencil, PiggyBank, Plus, SlidersHorizontal, Trash2,
} from 'lucide-react'
import { Topbar } from '@/components/layout/Layout'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { DatePicker } from '@/components/ui/DatePicker'
import { Dropdown } from '@/components/ui/Dropdown'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { ReserveChart } from '@/components/charts/Charts'
import { categoryMeta } from '@/data/categories'
import { useFinance } from '@/context/FinanceContext'
import { analyzeReserve, type ReserveBasis, type ReserveInsight } from '@/services/financeEngine'
import type { ReserveEntry, ReserveEntryType } from '@/types'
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
    reserveEntries, addReserveEntry, updateReserveEntry, removeReserveEntry,
  } = useFinance()

  // Filtros e parâmetros da projeção
  const [ledgerFilter, setLedgerFilter] = useState<'all' | ReserveEntryType>('all')
  const [sideTab, setSideTab] = useState<'insights' | 'fixed'>('insights')
  const [basis, setBasis] = useState<ReserveBasis>('fixed')
  const [targetMonths, setTargetMonths] = useState(12)
  const [monthlyYieldPct, setMonthlyYieldPct] = useState(0.85)

  // Modal de Aporte / Resgate
  const [entryModal, setEntryModal] = useState(false)
  const [editingEntry, setEditingEntry] = useState<ReserveEntry | null>(null)
  const [entryType, setEntryType] = useState<ReserveEntryType>('deposit')
  const [entryAmount, setEntryAmount] = useState('')
  const [entryDate, setEntryDate] = useState(todayISO())
  const [entryNote, setEntryNote] = useState('')

  // Modal de Meta & Saldo inicial
  const [goalModal, setGoalModal] = useState(false)
  const [draftGoal, setDraftGoal] = useState(profile.reserveGoal)
  const [draftCurrent, setDraftCurrent] = useState(profile.reserveCurrent)

  useEffect(() => {
    setDraftGoal(profile.reserveGoal)
    setDraftCurrent(profile.reserveCurrent)
  }, [profile.reserveGoal, profile.reserveCurrent])

  const analysis = useMemo(
    () => analyzeReserve(transactions, profile, { basis, targetMonths, monthlyYieldPct }),
    [transactions, profile, basis, targetMonths, monthlyYieldPct],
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

  const safePace = analysis.paces.find((p) => p.recommended) ?? analysis.paces[1]
  const coverStr = analysis.monthsCovered.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

  const openNewEntry = (defaultType: ReserveEntryType = 'deposit') => {
    setEditingEntry(null)
    setEntryType(defaultType)
    setEntryAmount('')
    setEntryDate(todayISO())
    setEntryNote('')
    setEntryModal(true)
  }

  const openEditEntry = (entry: ReserveEntry) => {
    setEditingEntry(entry)
    setEntryType(entry.type)
    setEntryAmount(String(entry.amount))
    setEntryDate(entry.date)
    setEntryNote(entry.note)
    setEntryModal(true)
  }

  const submitEntry = () => {
    const amt = Number(entryAmount)
    if (!amt || amt <= 0 || !entryDate) return
    if (editingEntry) {
      updateReserveEntry({ ...editingEntry, type: entryType, amount: amt, date: entryDate, note: entryNote })
    } else {
      addReserveEntry({ type: entryType, amount: amt, date: entryDate, note: entryNote })
    }
    setEntryModal(false)
  }

  const saveGoalModal = () => {
    setProfile({
      ...profile,
      reserveGoal: Math.max(0, draftGoal),
      reserveCurrent: Math.max(0, draftCurrent),
    })
    setGoalModal(false)
  }

  // Prévia do saldo resultante dentro do modal de aporte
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

  return (
    <>
      <Topbar
        title="Pé de meia"
        subtitle="Suas reservas e aportes organizados com clareza."
        actions={
          <>
            <Button variant="secondary" onClick={() => { setDraftGoal(profile.reserveGoal); setDraftCurrent(profile.reserveCurrent); setGoalModal(true) }}>
              <SlidersHorizontal size={15} />Ajustar meta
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
              <span className="text-sm text-muted">
                de <span className="money font-medium text-ink">{formatBRL(analysis.goal)}</span>
                {analysis.goal > 0 && ` · ${formatPct(analysis.progressPct, 0)}`}
              </span>
            </div>
          </div>

          <Badge tone={analysis.monthsCovered >= 6 ? 'pos' : analysis.monthsCovered >= 3 ? 'gold' : 'warn'} className="px-3 py-1 text-xs">
            {analysis.monthlyBaseCost > 0 ? `${coverStr} meses de ${BASIS_OPTIONS.find((b) => b.value === basis)?.label.toLowerCase()}` : 'Sem saídas fixas cadastradas'}
          </Badge>
        </div>

        <div className="mt-5 h-2 overflow-hidden rounded-full bg-elevated">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-500 to-gold transition-all duration-500 ease-apple"
            style={{ width: `${Math.min(analysis.progressPct, 100)}%` }}
          />
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-line/70 pt-4 sm:grid-cols-3">
          <div>
            <div className="text-xs text-muted">Saídas fixas mensais</div>
            <div className="money mt-0.5 text-lg font-semibold text-ink">{formatBRL(analysis.outflows.fixedMonthlyTotal)}</div>
            <div className="text-[11px] text-muted">{analysis.outflows.fixedItems.length} contas fixas consultadas</div>
          </div>
          <div>
            <div className="text-xs text-muted">Aporte seguro recomendado</div>
            <div className="money mt-0.5 text-lg font-semibold text-pos">
              {formatBRL(analysis.safeDeposit)}<span className="text-xs font-normal text-muted">/mês</span>
            </div>
            <div className="text-[11px] text-muted">Preserva {formatBRL(analysis.safeMargin)}/mês de folga</div>
          </div>
          <div>
            <div className="text-xs text-muted">Previsão no ritmo seguro</div>
            <div className="money mt-0.5 text-lg font-semibold text-ink">
              {safePace.monthsToGoal === 0
                ? 'Meta atingida'
                : safePace.monthsToGoal === null
                  ? 'Sem sobra livre'
                  : `${safePace.monthsToGoal} ${safePace.monthsToGoal === 1 ? 'mês' : 'meses'}`}
            </div>
            <div className="text-[11px] capitalize text-muted">
              {safePace.targetMonthLabel ? `Estimado para ${safePace.targetMonthLabel}` : 'Ajuste saídas ou meta'}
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
                ? `${reserveEntries.length} ${reserveEntries.length === 1 ? 'lançamento' : 'lançamentos'} · Aportado ${formatBRL(totals.deposited)}`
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
                        <div className="truncate text-sm font-medium text-ink">
                          {entry.note || (isDeposit ? 'Aporte na reserva' : 'Resgate da reserva')}
                        </div>
                        <div className="mt-0.5 text-xs text-muted">
                          {formatDate(entry.date)} · {isDeposit ? 'Aporte' : 'Resgate'}
                        </div>
                      </div>

                      <div className={cn('money shrink-0 text-right text-sm font-semibold', isDeposit ? 'text-pos' : 'text-ink')}>
                        {isDeposit ? '+' : '−'} {formatBRL(entry.amount)}
                      </div>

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

        {/* Coluna Direita: Projeção + Insights / Saídas Fixas */}
        <div className="space-y-5 lg:col-span-5">
          <Card>
            <CardHeader
              title="Projeção de crescimento"
              subtitle="Simule base, prazo e rendimento"
              action={<Badge tone={verdictBadge.tone}>{verdictBadge.label}</Badge>}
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

              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Prazo desejado"
                  type="number"
                  min={1}
                  max={120}
                  suffix="meses"
                  value={targetMonths}
                  onChange={(e) => setTargetMonths(Math.max(1, Math.min(120, Number(e.target.value) || 1)))}
                />
                <Input
                  label="Rendimento"
                  type="number"
                  step="0.05"
                  min={0}
                  max={5}
                  suffix="% a.m."
                  value={monthlyYieldPct}
                  onChange={(e) => setMonthlyYieldPct(Math.max(0, Number(e.target.value) || 0))}
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-line bg-elevated/60 px-3.5 py-2.5 text-xs">
                <span className="text-muted">Para bater em {targetMonths} {targetMonths === 1 ? 'mês' : 'meses'}</span>
                <span className="money text-sm font-semibold text-ink">{formatBRL(analysis.requiredMonthlyForTarget)}/mês</span>
              </div>

              <ReserveChart data={analysis.projection} goal={analysis.goal} height={195} />

              <div className="grid grid-cols-3 gap-2 border-t border-line/70 pt-3 text-center">
                {analysis.paces.map((p) => (
                  <div
                    key={p.id}
                    className={cn(
                      'rounded-xl border px-2 py-2',
                      p.recommended ? 'border-gold/50 bg-gold/10' : 'border-line/70 bg-elevated/40',
                    )}
                  >
                    <div className="truncate text-[10px] font-medium text-muted">{p.id === 'safe' ? 'Seguro' : p.label}</div>
                    <div className="money mt-0.5 text-xs font-semibold text-ink">{formatBRL(p.monthlyDeposit)}</div>
                    <div className="text-[10px] text-muted">
                      {p.monthsToGoal === 0 ? 'Concluída' : p.monthsToGoal === null ? '—' : `${p.monthsToGoal}m`}
                    </div>
                  </div>
                ))}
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
        title={editingEntry ? 'Editar movimento' : 'Novo movimento na reserva'}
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

          {entryType === 'deposit' && (
            <div className="flex flex-wrap gap-1.5">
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
              {analysis.safeDeposit > 0 && (
                <button
                  type="button"
                  onClick={() => setEntryAmount(String(analysis.safeDeposit))}
                  className="money rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-xs font-medium text-gold transition hover:bg-gold/20"
                >
                  Seguro: {formatBRL(analysis.safeDeposit)}
                </button>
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
            placeholder="Ex.: Aporte do salário, 13º, CDB liquidez diária…"
          />

          <div className="flex items-center justify-between rounded-xl border border-line bg-elevated/60 px-3.5 py-2.5 text-xs">
            <span className="text-muted">Novo saldo da reserva</span>
            <span className="money text-sm font-semibold text-gold">{formatBRL(previewBalance)}</span>
          </div>
        </div>
      </Modal>

      {/* Modal: Ajustar Meta & Saldo */}
      <Modal
        open={goalModal}
        onClose={() => setGoalModal(false)}
        title="Ajustar meta da reserva"
        footer={
          <>
            <Button variant="ghost" onClick={() => setGoalModal(false)}>Cancelar</Button>
            <Button onClick={saveGoalModal}>Salvar</Button>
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
              <span className="mb-1.5 block text-xs text-muted">Calcular automaticamente pela base ({formatBRL(analysis.monthlyBaseCost)}/mês):</span>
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

          <Input
            label="Saldo atual acumulado"
            money
            value={draftCurrent || ''}
            onChange={(e) => setDraftCurrent(Math.max(0, Number(e.target.value) || 0))}
            hint="Use para conciliar seu saldo inicial antes dos próximos aportes."
          />
        </div>
      </Modal>
    </>
  )
}
