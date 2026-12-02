import { ArrowDownRight, ArrowUpRight, HeartPulse, PiggyBank, Wallet } from 'lucide-react'
import { Topbar } from '@/components/layout/Layout'
import { Badge } from '@/components/ui/Badge'
import { Card, CardHeader, Stat } from '@/components/ui/Card'
import { MonthPicker } from '@/components/ui/MonthPicker'
import { BalanceChart, CashflowChart, CategoryDonut } from '@/components/charts/Charts'
import { useFinance } from '@/context/FinanceContext'
import { useFinanceSummary } from '@/hooks/useFinanceSummary'
import { formatBRL, formatPct, monthLabel } from '@/utils/format'

function delta(cur: number, prev: number) {
  if (!prev) return null
  return ((cur - prev) / prev) * 100
}

export function Overview() {
  const { profile, filters, setFilters, categories } = useFinance()
  const { summary, prev, metrics, health, series, balance, advice } = useFinanceSummary()
  const dExp = delta(summary.expense, prev.expense)
  const tone = { pos: 'text-pos', warn: 'text-warn', neg: 'text-neg' }[health.tone]
  const top = advice.filter((a) => a.level === 'critical' || a.level === 'warning').slice(0, 2)

  return (
    <>
      <Topbar title={`Boa tarde, ${profile.name || 'bem-vindo'}`} subtitle="Eis o panorama das suas finanças."
        actions={<MonthPicker value={filters.month} onChange={(month) => setFilters({ month })} />} />

      {top.length > 0 && (
        <div className="mb-4 space-y-2">
          {top.map((a) => (
            <div key={a.id} className="flex items-start gap-3 rounded-xl border border-warn/30 bg-warn/10 px-4 py-3 text-sm">
              <HeartPulse size={18} className="mt-0.5 shrink-0 text-warn" />
              <div><span className="font-medium">{a.title}.</span> <span className="text-muted">{a.message}</span></div>
            </div>
          ))}
        </div>
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Receitas" value={formatBRL(summary.income)} tone="pos" icon={<ArrowUpRight size={16} className="text-pos" />}
          sub={
            summary.profileIncome > 0 && summary.txIncome > 0
              ? `Perfil + ${formatBRL(summary.txIncome)} lançadas`
              : summary.profileIncome > 0
                ? 'Renda mensal do Perfil'
                : `Renda esperada ${formatBRL(profile.monthlyIncome)}`
          } />
        <Stat label="Despesas" value={formatBRL(summary.expense)} tone="neg" icon={<ArrowDownRight size={16} className="text-neg" />}
          sub={dExp === null ? 'Sem mês anterior' : `${dExp >= 0 ? '+' : ''}${formatPct(dExp, 1)} vs mês anterior`} />
        <Stat label="Resultado do mês" value={formatBRL(summary.net)} tone={summary.net >= 0 ? 'pos' : 'neg'} icon={<Wallet size={16} />}
          sub={`A pagar: ${formatBRL(summary.pendingExpense)}`} />
        <Stat label="Sobra planejada" value={formatBRL(metrics.leftover)} tone="gold" icon={<PiggyBank size={16} />}
          sub={`${formatPct(metrics.commitmentPct)} da renda comprometida`} />
      </section>

      <section className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Receitas vs. despesas" subtitle="Últimos 6 meses" />
          <div className="p-3"><CashflowChart data={series} /></div>
        </Card>
        <Card>
          <CardHeader title="Saúde financeira" subtitle="Índice Alfred" action={<Badge tone={health.tone}>{health.label}</Badge>} />
          <div className="flex flex-col items-center px-5 py-6">
            <div className={`money text-6xl font-semibold ${tone}`}>{health.score}</div>
            <div className="mt-1 text-xs text-muted">de 100</div>
            <div className="mt-5 w-full space-y-3 text-sm">
              <Bar label="Renda comprometida" pct={metrics.commitmentPct} warnAt={70} />
              <Bar label="Reserva de emergência" pct={metrics.reserveProgressPct} good />
            </div>
          </div>
        </Card>
      </section>

      <section className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Despesas por categoria" subtitle={monthLabel(filters.month, true)} />
          <div className="p-5"><CategoryDonut data={summary.byCategory} categories={categories} /></div>
        </Card>
        <Card>
          <CardHeader title="Evolução do saldo" subtitle="Saldo em conta ao fim de cada mês" />
          <div className="p-3"><BalanceChart data={balance} /></div>
        </Card>
      </section>
    </>
  )
}

function Bar({ label, pct, warnAt, good }: { label: string; pct: number; warnAt?: number; good?: boolean }) {
  const color = good ? 'bg-pos' : warnAt && pct > warnAt ? 'bg-warn' : 'bg-gold'
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-muted">
        <span>{label}</span><span className="money text-ink">{formatPct(pct)}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-elevated">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
    </div>
  )
}
