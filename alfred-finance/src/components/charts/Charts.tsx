import { useState } from 'react'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, Pie, PieChart,
  ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, ComposedChart,
} from 'recharts'
import { formatBRL, formatBRLCompact, formatPct, monthLabel } from '@/utils/format'
import { categoryMeta } from '@/data/categories'
import type { AllocationSlice } from '@/services/financeEngine'
import type { CategoryId, CategoryMeta, ProjectionPoint } from '@/types'

const axis = { stroke: 'rgb(var(--muted))', fontSize: 12, tickLine: false, axisLine: false } as const
const POS = 'rgb(var(--pos))', NEG = 'rgb(var(--neg))', GOLD = 'rgb(var(--gold))'

function MoneyTooltip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color?: string }[]; label?: string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-line bg-elevated px-3 py-2 text-xs shadow-card">
      {label && <div className="mb-1 font-medium capitalize text-ink">{label}</div>}
      {payload.map((p) => (
        <div key={p.name} className="flex items-center justify-between gap-4">
          <span className="text-muted">{p.name}</span>
          <span className="money font-medium text-ink">{formatBRL(p.value)}</span>
        </div>
      ))}
    </div>
  )
}

export function CashflowChart({ data }: { data: { label: string; income: number; expense: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} barGap={4}>
        <CartesianGrid vertical={false} stroke="rgb(var(--line))" strokeDasharray="3 3" />
        <XAxis dataKey="label" {...axis} />
        <YAxis {...axis} tickFormatter={formatBRLCompact} width={64} />
        <Tooltip content={<MoneyTooltip />} cursor={{ fill: 'rgb(var(--line) / 0.3)' }} />
        <Bar dataKey="income" name="Receitas" fill={POS} radius={[6, 6, 0, 0]} maxBarSize={22} />
        <Bar dataKey="expense" name="Despesas" fill={NEG} radius={[6, 6, 0, 0]} maxBarSize={22} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function CategoryDonut({ data, categories }: { data: { category: CategoryId; value: number }[]; categories?: CategoryMeta[] }) {
  const rows = data.map((d) => {
    const meta = categoryMeta(d.category, categories)
    return { name: meta.label, value: d.value, color: meta.color }
  })
  const total = rows.reduce((a, b) => a + b.value, 0)
  if (!rows.length) return <p className="py-16 text-center text-sm text-muted">Sem despesas neste mês.</p>
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative h-48 w-48 shrink-0">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={rows} dataKey="value" innerRadius={60} outerRadius={88} paddingAngle={2} stroke="none">
              {rows.map((r) => <Cell key={r.name} fill={r.color} />)}
            </Pie>
            <Tooltip content={<MoneyTooltip />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xs text-muted">Total</span>
          <span className="money text-sm font-semibold">{formatBRL(total)}</span>
        </div>
      </div>
      <ul className="w-full space-y-1.5 text-sm">
        {rows.slice(0, 6).map((r) => (
          <li key={r.name} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-muted">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: r.color }} />{r.name}
            </span>
            <span className="money">{formatBRL(r.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function BalanceChart({ data }: { data: { label: string; balance: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <AreaChart data={data}>
        <defs>
          <linearGradient id="bal" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={GOLD} stopOpacity={0.35} />
            <stop offset="100%" stopColor={GOLD} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="rgb(var(--line))" strokeDasharray="3 3" />
        <XAxis dataKey="label" {...axis} />
        <YAxis {...axis} tickFormatter={formatBRLCompact} width={64} />
        <Tooltip content={<MoneyTooltip />} />
        <Area dataKey="balance" name="Saldo" stroke={GOLD} strokeWidth={2} fill="url(#bal)" />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function ProjectionChart({ data }: { data: ProjectionPoint[] }) {
  const rows = data.map((p) => ({ ...p, label: monthLabel(p.month) }))
  return (
    <ResponsiveContainer width="100%" height={280}>
      <ComposedChart data={rows}>
        <CartesianGrid vertical={false} stroke="rgb(var(--line))" strokeDasharray="3 3" />
        <XAxis dataKey="label" {...axis} />
        <YAxis {...axis} tickFormatter={formatBRLCompact} width={64} />
        <Tooltip content={<MoneyTooltip />} cursor={{ fill: 'rgb(var(--line) / 0.3)' }} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="income" name="Receita" fill={POS} radius={[6, 6, 0, 0]} maxBarSize={20} />
        <Bar dataKey="expense" name="Despesa" fill={NEG} radius={[6, 6, 0, 0]} maxBarSize={20} />
        <Line dataKey="balance" name="Saldo projetado" stroke={GOLD} strokeWidth={2.5} dot={{ r: 3 }} />
      </ComposedChart>
    </ResponsiveContainer>
  )
}

function ReserveTooltip({
  active, payload, label,
}: {
  active?: boolean
  payload?: { payload?: { totalBalance: number; investedPrincipal: number; interestEarned: number } }[]
  label?: string
}) {
  if (!active || !payload?.length) return null
  const pt = payload[0]?.payload
  if (!pt) return null
  return (
    <div className="rounded-xl border border-line bg-elevated px-3 py-2 text-xs shadow-card">
      {label && <div className="mb-1.5 font-medium capitalize text-ink">{label}</div>}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="text-muted">Saldo com juros</span>
          <span className="money font-semibold text-ink">{formatBRL(pt.totalBalance)}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-muted">Total aportado</span>
          <span className="money text-ink">{formatBRL(pt.investedPrincipal)}</span>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-line/60 pt-1">
          <span className="text-muted">Juros acumulados</span>
          <span className="money font-medium text-pos">+ {formatBRL(pt.interestEarned)}</span>
        </div>
      </div>
    </div>
  )
}

export function ReserveChart({
  data, goal, height = 220,
}: {
  data: { label: string; totalBalance: number; investedPrincipal: number; interestEarned: number }[]
  goal: number
  height?: number
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={data}>
        <defs>
          <linearGradient id="reserveGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={GOLD} stopOpacity={0.35} />
            <stop offset="100%" stopColor={GOLD} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="rgb(var(--line))" strokeDasharray="3 3" />
        <XAxis dataKey="label" {...axis} />
        <YAxis {...axis} tickFormatter={formatBRLCompact} width={64} />
        <Tooltip content={<ReserveTooltip />} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        {goal > 0 && (
          <ReferenceLine y={goal} stroke={GOLD} strokeDasharray="4 4" strokeOpacity={0.7} />
        )}
        <Area dataKey="totalBalance" name="Saldo com juros" stroke={GOLD} strokeWidth={2.5} fill="url(#reserveGrad)" />
        <Line dataKey="investedPrincipal" name="Total aportado" stroke={POS} strokeWidth={2} strokeDasharray="5 4" dot={false} />
      </ComposedChart>
    </ResponsiveContainer>
  )
}

export function PortfolioAllocationChart({
  slices, total, centerLabel = 'Total investido', layout = 'row',
}: {
  slices: AllocationSlice[]
  total: number
  centerLabel?: string
  layout?: 'row' | 'column'
}) {
  const [activeId, setActiveId] = useState<string | null>(null)
  const hovered = slices.find((s) => s.id === activeId) ?? null
  const isCol = layout === 'column'

  if (!slices.length || total <= 0) {
    return <p className="py-16 text-center text-sm text-muted">Nenhum valor investido registrado ainda.</p>
  }

  return (
    <div className={isCol ? 'flex flex-col items-center gap-4' : 'flex flex-col items-center gap-5 sm:flex-row'}>
      <div className={isCol ? 'relative h-48 w-48 shrink-0' : 'relative h-44 w-44 shrink-0'}>
        <ResponsiveContainer>
          <PieChart>
            <Pie
              data={slices}
              dataKey="value"
              nameKey="label"
              innerRadius={isCol ? 62 : 56}
              outerRadius={isCol ? 88 : 80}
              paddingAngle={slices.length > 1 ? 3 : 0}
              cornerRadius={6}
              stroke="none"
              onMouseEnter={(_, idx) => setActiveId(slices[idx]?.id ?? null)}
              onMouseLeave={() => setActiveId(null)}
            >
              {slices.map((s) => (
                <Cell
                  key={s.id}
                  fill={s.color}
                  fillOpacity={activeId && activeId !== s.id ? 0.3 : 1}
                  style={{ transition: 'fill-opacity 180ms ease' }}
                />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
          <span className="truncate max-w-[104px] text-[11px] font-medium text-muted">
            {hovered ? hovered.label : centerLabel}
          </span>
          <span className="money mt-0.5 text-sm font-semibold text-ink">
            {formatBRL(hovered ? hovered.value : total)}
          </span>
          {hovered && (
            <span className="money mt-0.5 text-[11px] font-medium text-gold">
              {formatPct(hovered.sharePct, 1)}
            </span>
          )}
        </div>
      </div>

      <ul className="w-full min-w-0 flex-1 space-y-2.5 text-xs">
        {slices.map((s) => {
          const isHot = activeId === s.id
          return (
            <li
              key={s.id}
              onMouseEnter={() => setActiveId(s.id)}
              onMouseLeave={() => setActiveId(null)}
              className={`rounded-xl px-2 py-1 transition ${isHot ? 'bg-elevated/80' : ''}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                  <span className="truncate font-medium text-ink">{s.label}</span>
                  {s.id !== 'reserve' && (
                    <span className="text-[10px] text-muted">({s.count})</span>
                  )}
                </span>
                <span className="flex shrink-0 items-baseline gap-2">
                  <span className="money font-semibold text-ink">{formatBRL(s.value)}</span>
                  <span className="money w-10 text-right text-[11px] text-muted">{formatPct(s.sharePct, 1)}</span>
                </span>
              </div>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-elevated">
                <div
                  className="h-full rounded-full transition-all duration-300 ease-apple"
                  style={{ width: `${Math.min(s.sharePct, 100)}%`, background: s.color }}
                />
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
