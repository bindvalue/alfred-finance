import { useMemo, useState } from 'react'
import { Bike, Car, Package, Wrench } from 'lucide-react'
import { Topbar } from '@/components/layout/Layout'
import { Badge } from '@/components/ui/Badge'
import { Card, CardHeader } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { MonthPicker } from '@/components/ui/MonthPicker'
import { ProjectionChart } from '@/components/charts/Charts'
import { useFinance } from '@/context/FinanceContext'
import { projectMonths, simulateWish } from '@/services/financeEngine'
import type { Verdict, WishInput } from '@/types'
import { addMonths, currentMonth, formatBRL, formatPct } from '@/utils/format'
import { cn } from '@/utils/cn'

const KINDS: { value: WishInput['kind']; label: string; icon: typeof Car }[] = [
  { value: 'car', label: 'Carro', icon: Car }, { value: 'moto', label: 'Moto', icon: Bike },
  { value: 'equipment', label: 'Equipamento', icon: Wrench }, { value: 'other', label: 'Outro', icon: Package },
]
const VERDICT: Record<Verdict, { label: string; tone: 'pos' | 'warn' | 'neg'; text: string }> = {
  go: { label: 'Pode comprar', tone: 'pos', text: 'O orçamento comporta a aquisição com folga.' },
  caution: { label: 'Com cautela', tone: 'warn', text: 'Cabe no orçamento, mas reduz bastante sua margem.' },
  no: { label: 'Não recomendado', tone: 'neg', text: 'O impacto compromete o equilíbrio mensal.' },
}

export function WishSimulator() {
  const { profile, transactions } = useFinance()
  const [w, setW] = useState<WishInput>({
    label: 'Carro novo', kind: 'car', price: 90000, downPayment: 20000, installments: 48,
    monthlyInterestPct: 1.5, insuranceMonthly: 250, maintenanceMonthly: 150, taxesYearly: 2800,
    startMonth: addMonths(currentMonth(), 1),
  })
  const set = <K extends keyof WishInput>(k: K, v: WishInput[K]) => setW((p) => ({ ...p, [k]: v }))
  const n = (v: string) => Math.max(Number(v) || 0, 0)

  const r = useMemo(() => simulateWish(w, transactions, profile), [w, transactions, profile])
  const v = VERDICT[r.verdict]
  const withWish = useMemo(
    () => projectMonths(transactions, profile, 12, r.monthlyImpact, w.startMonth),
    [transactions, profile, r.monthlyImpact, w.startMonth],
  )

  return (
    <>
      <Topbar title="Quero adquirir um novo brinquedo" subtitle="Simule o impacto antes de assinar qualquer contrato." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader title="O que você quer?" />
          <div className="space-y-4 p-5">
            <div className="grid grid-cols-4 gap-2">
              {KINDS.map((k) => (
                <button key={k.value} onClick={() => set('kind', k.value)}
                  className={cn('flex flex-col items-center gap-1 rounded-xl border py-2.5 text-xs transition',
                    w.kind === k.value ? 'border-gold/60 bg-gold/10 text-gold' : 'border-line text-muted hover:text-ink')}>
                  <k.icon size={18} />{k.label}
                </button>
              ))}
            </div>
            <Input label="Nome" value={w.label} onChange={(e) => set('label', e.target.value)} />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Valor do bem" money value={w.price || ''} onChange={(e) => set('price', n(e.target.value))} />
              <Input label="Entrada" money value={w.downPayment || ''} onChange={(e) => set('downPayment', Math.min(n(e.target.value), w.price))} />
              <Input label="Parcelas" type="number" min={1} max={120} value={w.installments} onChange={(e) => set('installments', Math.max(1, n(e.target.value)))} />
              <Input label="Juros (opcional)" type="number" step="0.01" min={0} suffix="% a.m." value={w.monthlyInterestPct} onChange={(e) => set('monthlyInterestPct', n(e.target.value))} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input label="Seguro / mês" money value={w.insuranceMonthly || ''} onChange={(e) => set('insuranceMonthly', n(e.target.value))} />
              <Input label="Manutenção / mês" money value={w.maintenanceMonthly || ''} onChange={(e) => set('maintenanceMonthly', n(e.target.value))} />
              <Input label="Impostos e docs / ano" money value={w.taxesYearly || ''} onChange={(e) => set('taxesYearly', n(e.target.value))} hint="IPVA, licenciamento…" />
              <MonthPicker variant="field" label="Data desejada" value={w.startMonth} onChange={(x) => set('startMonth', x)} />
            </div>
          </div>
        </Card>

        <div className="space-y-4 lg:col-span-3">
          <Card className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-muted">Veredito do Alfred</div>
                <div className="mt-1 font-display text-2xl">{v.label}</div>
              </div>
              <Badge tone={v.tone} className="px-3 py-1 text-sm">{formatPct(r.commitmentAfter)} comprometido</Badge>
            </div>
            <p className="mt-2 text-sm text-muted">{v.text}</p>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted">{r.reasons.map((x) => <li key={x}>{x}</li>)}</ul>
          </Card>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Metric label="Parcela" value={formatBRL(r.installmentValue)} />
            <Metric label="Impacto mensal" value={formatBRL(r.monthlyImpact)} tone="warn" />
            <Metric label="Sobra antes" value={formatBRL(r.leftoverBefore)} />
            <Metric label="Sobra depois" value={formatBRL(r.leftoverAfter)} tone={r.leftoverAfter >= 0 ? 'pos' : 'neg'} />
            <Metric label="Total pago" value={formatBRL(r.totalPaid)} />
            <Metric label="Juros totais" value={formatBRL(r.totalInterest)} />
            <Metric label="Financiado" value={formatBRL(r.financedAmount)} />
            <Metric label="Comprometimento" value={`${formatPct(r.commitmentBefore)} → ${formatPct(r.commitmentAfter)}`} />
          </div>

          <Card>
            <CardHeader title="Fluxo com a aquisição" subtitle="Próximos 12 meses incluindo o novo custo mensal" />
            <div className="p-3"><ProjectionChart data={withWish} /></div>
          </Card>
        </div>
      </div>

      <h2 className="mb-3 mt-6 font-display text-lg">Cenários alternativos</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {r.alternatives.map((a) => (
          <Card key={a.title} className="p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">{a.title}</span>
              <Badge tone={VERDICT[a.verdict].tone}>{VERDICT[a.verdict].label}</Badge>
            </div>
            <p className="mt-1 text-xs text-muted">{a.description}</p>
            <dl className="mt-3 space-y-1 text-sm">
              <Row k="Entrada" v={formatBRL(a.downPayment)} />
              <Row k="Parcelas" v={`${a.installments}×`} />
              <Row k="Impacto mensal" v={formatBRL(a.monthlyImpact)} />
              <Row k="Comprometimento" v={formatPct(a.commitmentAfter)} />
            </dl>
          </Card>
        ))}
      </div>
    </>
  )
}

const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="flex justify-between"><dt className="text-muted">{k}</dt><dd className="money">{v}</dd></div>
)

function Metric({ label, value, tone }: { label: string; value: string; tone?: 'pos' | 'neg' | 'warn' }) {
  const c = tone ? { pos: 'text-pos', neg: 'text-neg', warn: 'text-warn' }[tone] : ''
  return (
    <Card className="p-3">
      <div className="text-[11px] text-muted">{label}</div>
      <div className={cn('money mt-1 text-sm font-semibold', c)}>{value}</div>
    </Card>
  )
}
