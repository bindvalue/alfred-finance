import { useEffect, useMemo, useState } from 'react'
import {
  AlertOctagon, AlertTriangle, CalendarClock, Check, CheckCircle2, Info,
  Minus, PiggyBank, Plus, Receipt, Save, ShieldCheck, Wallet,
} from 'lucide-react'
import { Topbar } from '@/components/layout/Layout'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader, Stat } from '@/components/ui/Card'
import { Input, fieldClass } from '@/components/ui/Input'
import { ReserveChart } from '@/components/charts/Charts'
import { categoryMeta } from '@/data/categories'
import { useFinance } from '@/context/FinanceContext'
import { analyzeReserve, type ReserveBasis, type ReserveInsight } from '@/services/financeEngine'
import { formatBRL, formatPct } from '@/utils/format'
import { cn } from '@/utils/cn'

const BASIS_OPTIONS: { value: ReserveBasis; label: string; hint: string }[] = [
  { value: 'fixed', label: 'Saídas fixas', hint: 'Apenas contas fixas mensais' },
  { value: 'fixed_installments', label: 'Fixas + Parcelas', hint: 'Fixas e parcelas ativas' },
  { value: 'full', label: 'Custo completo', hint: 'Fixas, parcelas e variáveis' },
]

const INSIGHT_STYLE: Record<ReserveInsight['level'], { icon: typeof Info; box: string; color: string }> = {
  critical: { icon: AlertOctagon, box: 'border-neg/30 bg-neg/10', color: 'text-neg' },
  warning: { icon: AlertTriangle, box: 'border-warn/30 bg-warn/10', color: 'text-warn' },
  info: { icon: Info, box: 'border-line bg-elevated', color: 'text-muted' },
  positive: { icon: CheckCircle2, box: 'border-pos/30 bg-pos/10', color: 'text-pos' },
}

export function Reserves() {
  const { profile, setProfile, transactions, categories } = useFinance()

  const [reserveCurrent, setReserveCurrent] = useState(profile.reserveCurrent)
  const [reserveGoal, setReserveGoal] = useState(profile.reserveGoal)
  const [basis, setBasis] = useState<ReserveBasis>('fixed')
  const [targetMonths, setTargetMonths] = useState(12)
  const [monthlyYieldPct, setMonthlyYieldPct] = useState(0.85)
  const [quickAmount, setQuickAmount] = useState('')
  const [savedFlash, setSavedFlash] = useState(false)

  useEffect(() => {
    setReserveCurrent(profile.reserveCurrent)
    setReserveGoal(profile.reserveGoal)
  }, [profile.reserveCurrent, profile.reserveGoal])

  const dirty = reserveCurrent !== profile.reserveCurrent || reserveGoal !== profile.reserveGoal

  const analysis = useMemo(
    () =>
      analyzeReserve(transactions, profile, {
        basis,
        targetMonths,
        monthlyYieldPct,
        customCurrent: reserveCurrent,
        customGoal: reserveGoal,
      }),
    [transactions, profile, basis, targetMonths, monthlyYieldPct, reserveCurrent, reserveGoal],
  )

  const saveGoals = () => {
    setProfile({ ...profile, reserveCurrent, reserveGoal })
    setSavedFlash(true)
  }

  const applyDelta = (delta: number) => {
    const next = Math.max(0, Math.round((reserveCurrent + delta) * 100) / 100)
    setReserveCurrent(next)
    setProfile({ ...profile, reserveCurrent: next, reserveGoal })
    setSavedFlash(true)
  }

  const handleQuickInput = (sign: 1 | -1) => {
    const val = Number(quickAmount)
    if (!val || val <= 0) return
    applyDelta(sign * val)
    setQuickAmount('')
  }

  const num = (v: string) => Math.max(Number(v) || 0, 0)
  const coverLabel = analysis.monthsCovered.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const safePace = analysis.paces.find((p) => p.recommended) ?? analysis.paces[1]

  const verdictBadge = {
    safe: { label: 'Prazo confortável', tone: 'pos' as const },
    tight: { label: 'Prazo apertado', tone: 'warn' as const },
    unrealistic: { label: 'Acima da sobra livre', tone: 'neg' as const },
  }[analysis.verdict]

  return (
    <>
      <Topbar
        title="Pé de meia & Reservas"
        subtitle="Planeje sua reserva com base nas suas saídas fixas mensais."
        actions={
          <Button disabled={!dirty} onClick={saveGoals}>
            {savedFlash && !dirty ? <Check size={16} /> : <Save size={16} />}
            {savedFlash && !dirty ? 'Salvo ✓' : 'Salvar meta e saldo'}
          </Button>
        }
      />

      {/* Card Hero de Progresso + Aporte Rápido */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-muted">
              <PiggyBank size={15} className="text-gold" />
              <span>Saldo acumulado no pé de meia</span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
              <span className="money font-display text-3xl font-semibold text-gold sm:text-4xl">
                {formatBRL(analysis.current)}
              </span>
              <span className="text-sm text-muted">
                de <b className="money text-ink">{formatBRL(analysis.goal)}</b>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={analysis.monthsCovered >= 6 ? 'pos' : analysis.monthsCovered >= 3 ? 'gold' : 'warn'} className="px-3 py-1 text-xs">
              {analysis.monthlyBaseCost > 0 ? `${coverLabel} meses cobertos` : 'Defina suas saídas fixas'}
            </Badge>
            <Badge tone="neutral" className="money px-3 py-1 text-xs">
              {formatPct(analysis.progressPct, 0)} da meta
            </Badge>
          </div>
        </div>

        <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-elevated">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-500 to-gold transition-all duration-500 ease-apple"
            style={{ width: `${Math.min(analysis.progressPct, 100)}%` }}
          />
        </div>

        <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-muted">
          <span>
            {analysis.remaining === 0
              ? 'Meta atingida! Sua reserva está completa.'
              : `Faltam ${formatBRL(analysis.remaining)} para atingir a meta.`}
          </span>
          <span>Base atual: {formatBRL(analysis.monthlyBaseCost)}/mês</span>
        </div>

        {/* Barra de aporte / resgate rápido */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line/80 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted">Movimento rápido:</span>
            {[200, 500, 1000].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => applyDelta(val)}
                className="money rounded-xl border border-line bg-elevated px-3 py-1.5 text-xs font-medium text-pos transition hover:border-pos/40 hover:bg-pos/10"
              >
                + {formatBRL(val)}
              </button>
            ))}
          </div>

          <div className="flex w-full items-center gap-1.5 sm:w-auto">
            <div className="relative flex-1 sm:w-32">
              <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted">R$</span>
              <input
                type="number"
                step="0.01"
                min={0}
                placeholder="Outro valor"
                value={quickAmount}
                onChange={(e) => setQuickAmount(e.target.value)}
                className={cn(fieldClass, 'money h-8 rounded-lg pl-7 pr-2 text-right text-xs')}
              />
            </div>
            <Button size="sm" variant="secondary" disabled={!(Number(quickAmount) > 0)} onClick={() => handleQuickInput(1)}>
              <Plus size={14} />Aportar
            </Button>
            <Button size="sm" variant="ghost" disabled={!(Number(quickAmount) > 0) || reserveCurrent <= 0} onClick={() => handleQuickInput(-1)}>
              <Minus size={14} />Retirar
            </Button>
          </div>
        </div>
      </Card>

      {/* 4 KPIs principais */}
      <section className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Saídas fixas mensais"
          value={formatBRL(analysis.outflows.fixedMonthlyTotal)}
          icon={<Receipt size={16} className="text-muted" />}
          sub={`${analysis.outflows.fixedItems.length} contas recorrentes identificadas`}
        />
        <Stat
          label="Aporte seguro / mês"
          value={formatBRL(analysis.safeDeposit)}
          tone="gold"
          icon={<ShieldCheck size={16} className="text-gold" />}
          sub="70% da sua sobra livre mensal"
        />
        <Stat
          label="Prazo no ritmo seguro"
          value={
            safePace.monthsToGoal === 0
              ? 'Atingida'
              : safePace.monthsToGoal === null
                ? 'Sem sobra'
                : `${safePace.monthsToGoal} ${safePace.monthsToGoal === 1 ? 'mês' : 'meses'}`
          }
          tone={safePace.monthsToGoal === null ? 'neg' : 'pos'}
          icon={<CalendarClock size={16} />}
          sub={safePace.targetMonthLabel ? `Previsão: ${safePace.targetMonthLabel}` : 'Ajuste saídas ou renda'}
        />
        <Stat
          label="Folga preservada"
          value={formatBRL(analysis.safeMargin)}
          tone={analysis.safeMargin > 0 ? 'pos' : 'warn'}
          icon={<Wallet size={16} />}
          sub={`Sobra livre total: ${formatBRL(analysis.freeCashflow)}/mês`}
        />
      </section>

      {/* Simulador de Meta & Gráfico */}
      <section className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader title="Configurar meta e prazo" subtitle="Calcule quanto juntar sem sufocar seu mês" />
          <div className="space-y-4 p-5">
            <div>
              <span className="mb-1.5 block text-xs font-medium text-muted">Base da consulta</span>
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-elevated p-0.5 text-xs font-medium">
                {BASIS_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    title={opt.hint}
                    onClick={() => setBasis(opt.value)}
                    className={cn(
                      'rounded-[10px] px-2 py-1.5 transition',
                      basis === opt.value ? 'bg-surface text-gold shadow-sm' : 'text-muted hover:text-ink',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[11px] text-muted">
                {BASIS_OPTIONS.find((o) => o.value === basis)?.hint}: <b className="money text-ink">{formatBRL(analysis.monthlyBaseCost)}/mês</b>
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Reserva atual"
                money
                value={reserveCurrent || ''}
                onChange={(e) => { setSavedFlash(false); setReserveCurrent(num(e.target.value)) }}
              />
              <Input
                label="Meta desejada"
                money
                value={reserveGoal || ''}
                onChange={(e) => { setSavedFlash(false); setReserveGoal(num(e.target.value)) }}
              />
            </div>

            {analysis.monthlyBaseCost > 0 && (
              <div>
                <span className="mb-1.5 block text-[11px] text-muted">Sugestões rápidas sobre a base mensal:</span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { m: 3, label: '3 meses' },
                    { m: 6, label: '6 meses (ideal)' },
                    { m: 12, label: '12 meses' },
                  ].map((s) => {
                    const suggested = Math.round(analysis.monthlyBaseCost * s.m)
                    const active = Math.abs(reserveGoal - suggested) < 1
                    return (
                      <button
                        key={s.m}
                        type="button"
                        onClick={() => { setSavedFlash(false); setReserveGoal(suggested) }}
                        className={cn(
                          'rounded-full border px-2.5 py-1 text-xs transition',
                          active ? 'border-gold bg-gold/15 text-gold' : 'border-line bg-elevated text-muted hover:text-ink',
                        )}
                      >
                        {s.label} · <span className="money">{formatBRL(suggested)}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Prazo desejado"
                type="number"
                min={1}
                max={120}
                suffix="meses"
                value={targetMonths}
                onChange={(e) => setTargetMonths(Math.max(1, Math.min(120, num(e.target.value) || 1)))}
              />
              <Input
                label="Rendimento estimado"
                type="number"
                step="0.05"
                min={0}
                max={5}
                suffix="% a.m."
                value={monthlyYieldPct}
                onChange={(e) => setMonthlyYieldPct(num(e.target.value))}
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Sem rendimento (0%)', val: 0 },
                { label: 'CDI líquido (0,85%)', val: 0.85 },
                { label: '1,0% a.m.', val: 1 },
              ].map((y) => (
                <button
                  key={y.label}
                  type="button"
                  onClick={() => setMonthlyYieldPct(y.val)}
                  className={cn(
                    'rounded-full border px-2.5 py-1 text-[11px] transition',
                    monthlyYieldPct === y.val ? 'border-gold/60 bg-gold/10 text-gold' : 'border-line text-muted hover:text-ink',
                  )}
                >
                  {y.label}
                </button>
              ))}
            </div>

            <div className="rounded-2xl border border-line bg-elevated/70 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted">Para bater em {targetMonths} {targetMonths === 1 ? 'mês' : 'meses'}</span>
                <Badge tone={verdictBadge.tone}>{verdictBadge.label}</Badge>
              </div>
              <div className="money mt-1.5 text-xl font-semibold text-ink">
                {formatBRL(analysis.requiredMonthlyForTarget)}<span className="text-xs font-normal text-muted">/mês</span>
              </div>
              <p className="mt-1 text-xs text-muted">
                Limite seguro recomendado: <b className="money text-gold">{formatBRL(analysis.safeDeposit)}/mês</b>
              </p>
            </div>
          </div>
        </Card>

        <div className="space-y-4 lg:col-span-3">
          <Card>
            <CardHeader title="Projeção do pé de meia" subtitle="Ritmo seguro (70% da sobra) vs. ritmo para o prazo desejado" />
            <div className="p-3">
              <ReserveChart data={analysis.projection} goal={analysis.goal} />
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {analysis.paces.map((p) => (
              <Card
                key={p.id}
                className={cn('p-4', p.recommended && 'border-gold/60 bg-elevated/50 ring-1 ring-gold/25')}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">{p.label}</span>
                  {p.recommended && <Badge tone="gold">Ideal</Badge>}
                </div>
                <div className="money mt-2 text-lg font-semibold text-ink">
                  {formatBRL(p.monthlyDeposit)}<span className="text-xs font-normal text-muted">/mês</span>
                </div>
                <p className="mt-1 text-[11px] text-muted">{p.description}</p>
                <div className="mt-3 space-y-1 border-t border-line/70 pt-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted">Folga livre</span>
                    <span className="money text-pos">{formatBRL(p.marginLeft)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">Prazo</span>
                    <span className="money text-ink">
                      {p.monthsToGoal === 0 ? 'Concluída' : p.monthsToGoal === null ? '—' : `${p.monthsToGoal} meses`}
                    </span>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Raio-X das Saídas Fixas + Insights do Alfred */}
      <section className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Saídas fixas consultadas"
            subtitle="Origem automática do seu Perfil e lançamentos mensais"
            action={<Badge tone="gold" className="money">{formatBRL(analysis.outflows.fixedMonthlyTotal)}/mês</Badge>}
          />
          <div className="p-5">
            {analysis.outflows.fixedItems.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted">
                Nenhuma despesa fixa encontrada. Cadastre suas contas fixas no Perfil ou marque lançamentos como Fixa.
              </p>
            ) : (
              <ul className="space-y-3">
                {analysis.outflows.fixedItems.map((item) => {
                  const cat = categoryMeta(item.category, categories)
                  const pct = analysis.outflows.fixedMonthlyTotal > 0 ? (item.amount / analysis.outflows.fixedMonthlyTotal) * 100 : 0
                  return (
                    <li key={`${item.origin}-${item.id}`} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: cat.color }} />
                          <span className="truncate font-medium">{item.name}</span>
                          <Badge>{item.origin === 'transaction' ? 'Lançamento' : 'Perfil'}</Badge>
                        </span>
                        <span className="money shrink-0 font-medium">{formatBRL(item.amount)}</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-elevated">
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: cat.color }} />
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}

            <div className="mt-4 space-y-1 border-t border-line pt-3 text-xs text-muted">
              <div className="flex justify-between">
                <span>Parcelas ativas no mês</span>
                <span className="money text-ink">{formatBRL(analysis.outflows.activeInstallments)}</span>
              </div>
              <div className="flex justify-between">
                <span>Média de gastos variáveis</span>
                <span className="money text-ink">{formatBRL(analysis.outflows.variableAvg)}</span>
              </div>
              <div className="flex justify-between font-medium text-ink">
                <span>Renda considerada</span>
                <span className="money">{formatBRL(analysis.outflows.effectiveIncome)}</span>
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Insights do Alfred" subtitle="Recomendações para juntar com segurança" />
          <div className="space-y-3 p-5">
            {analysis.insights.map((ins) => {
              const s = INSIGHT_STYLE[ins.level]
              return (
                <div key={ins.id} className={cn('flex gap-3 rounded-2xl border p-4', s.box)}>
                  <s.icon size={19} className={cn('mt-0.5 shrink-0', s.color)} />
                  <div>
                    <div className="text-sm font-semibold">{ins.title}</div>
                    <p className="mt-1 text-sm text-muted">{ins.message}</p>
                  </div>
                </div>
              )
            })}
          </div>
        </Card>
      </section>
    </>
  )
}
