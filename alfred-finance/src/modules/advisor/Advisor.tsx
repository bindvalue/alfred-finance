import { AlertOctagon, AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import { Topbar } from '@/components/layout/Layout'
import { Card, CardHeader } from '@/components/ui/Card'
import { ProjectionChart } from '@/components/charts/Charts'
import { useFinanceSummary } from '@/hooks/useFinanceSummary'
import { formatBRL, monthLabel } from '@/utils/format'
import type { Advice } from '@/types'

const style: Record<Advice['level'], { icon: typeof Info; box: string; color: string }> = {
  critical: { icon: AlertOctagon, box: 'border-neg/30 bg-neg/10', color: 'text-neg' },
  warning: { icon: AlertTriangle, box: 'border-warn/30 bg-warn/10', color: 'text-warn' },
  info: { icon: Info, box: 'border-line bg-elevated', color: 'text-muted' },
  positive: { icon: CheckCircle2, box: 'border-pos/30 bg-pos/10', color: 'text-pos' },
}
const order: Advice['level'][] = ['critical', 'warning', 'info', 'positive']

export function Advisor() {
  const { projection, advice } = useFinanceSummary()
  const sorted = [...advice].sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level))

  return (
    <>
      <Topbar title="Agente Alfred" subtitle="Projeções, avisos e recomendações objetivas." />
      <Card>
        <CardHeader title="Projeção dos próximos 6 meses" subtitle="Considera despesas fixas, parcelas em andamento e média dos gastos variáveis." />
        <div className="p-3"><ProjectionChart data={projection} /></div>
        <div className="overflow-x-auto px-5 pb-5">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="text-left text-xs text-muted">
              <tr><th className="py-2 font-medium">Mês</th><th className="text-right font-medium">Receita</th><th className="text-right font-medium">Despesa</th><th className="text-right font-medium">Resultado</th><th className="text-right font-medium">Saldo</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {projection.map((p) => (
                <tr key={p.month}>
                  <td className="py-2 capitalize">{monthLabel(p.month, true)}</td>
                  <td className="money text-right">{formatBRL(p.income)}</td>
                  <td className="money text-right">{formatBRL(p.expense)}</td>
                  <td className={`money text-right ${p.net >= 0 ? 'text-pos' : 'text-neg'}`}>{formatBRL(p.net)}</td>
                  <td className={`money text-right font-medium ${p.balance >= 0 ? '' : 'text-neg'}`}>{formatBRL(p.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <h2 className="mb-3 mt-6 font-display text-lg">Avisos e conselhos</h2>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {sorted.map((a) => {
          const s = style[a.level]
          return (
            <div key={a.id} className={`flex gap-3 rounded-2xl border p-4 ${s.box}`}>
              <s.icon size={20} className={`mt-0.5 shrink-0 ${s.color}`} />
              <div>
                <div className="text-sm font-semibold">{a.title}</div>
                <p className="mt-1 text-sm text-muted">{a.message}</p>
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}
