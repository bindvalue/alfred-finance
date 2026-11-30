import type {
  Advice, CategoryId, Filters, Profile, ProjectionPoint, Transaction, Verdict,
  WishAlternative, WishInput, WishResult,
} from '@/types'
import { addMonths, currentMonth, formatBRL, formatPct, monthDiff, monthLabel, monthOf } from '@/utils/format'

/* =====================================================================
 * financeEngine — funções puras (sem React, sem I/O). Podem ser movidas
 * para o backend sem alteração quando houver API.
 * ===================================================================== */

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

/* ---------- Lançamentos ---------- */
export function filterTransactions(txs: Transaction[], f: Filters): Transaction[] {
  const q = f.search.trim().toLowerCase()
  const useRange = f.dateMode === 'range' && f.dateRange?.start && f.dateRange?.end
  return txs
    .filter((t) =>
      useRange
        ? t.date >= f.dateRange!.start && t.date <= f.dateRange!.end
        : monthOf(t.date) === f.month,
    )
    .filter((t) => f.category === 'all' || t.category === f.category)
    .filter((t) => f.type === 'all' || t.type === f.type)
    .filter((t) => f.recurrence === 'all' || t.recurrence === f.recurrence)
    .filter((t) => !q || t.description.toLowerCase().includes(q))
    .sort((a, b) => (a.date < b.date ? 1 : -1))
}

export interface MonthSummary {
  month: string
  income: number
  expense: number
  net: number
  pendingExpense: number
  byCategory: { category: CategoryId; value: number }[]
}

export function summarizeMonth(txs: Transaction[], month: string): MonthSummary {
  const list = txs.filter((t) => monthOf(t.date) === month)
  const income = sum(list.filter((t) => t.type === 'income').map((t) => t.amount))
  const expenses = list.filter((t) => t.type === 'expense')
  const expense = sum(expenses.map((t) => t.amount))
  const pendingExpense = sum(expenses.filter((t) => t.status === 'pending').map((t) => t.amount))
  const map = new Map<CategoryId, number>()
  expenses.forEach((t) => map.set(t.category, (map.get(t.category) ?? 0) + t.amount))
  const byCategory = [...map.entries()]
    .map(([category, value]) => ({ category, value }))
    .sort((a, b) => b.value - a.value)
  return { month, income, expense, net: income - expense, pendingExpense, byCategory }
}

export function monthlySeries(txs: Transaction[], endMonth: string, count = 6) {
  return Array.from({ length: count }, (_, i) => {
    const m = addMonths(endMonth, i - (count - 1))
    const s = summarizeMonth(txs, m)
    return { month: m, label: monthLabel(m), income: s.income, expense: s.expense, net: s.net }
  })
}

/** Evolução do saldo: parte do saldo atual e desfaz os meses para trás. */
export function balanceEvolution(txs: Transaction[], profile: Profile, endMonth: string, count = 6) {
  const series = monthlySeries(txs, endMonth, count)
  let balance = profile.currentBalance
  const out = [...series].reverse().map((p) => {
    const point = { label: p.label, balance }
    balance -= p.net
    return point
  })
  return out.reverse()
}

/* ---------- Perfil ---------- */
export interface ProfileMetrics {
  fixedTotal: number
  variableTotal: number
  committed: number
  leftover: number
  commitmentPct: number
  reserveProgressPct: number
  monthsToReserve: number | null
}

export function profileMetrics(p: Profile): ProfileMetrics {
  const fixedTotal = sum(p.fixedExpenses.map((f) => f.amount))
  const variableTotal = sum(Object.values(p.estimates).map((v) => v ?? 0))
  const committed = fixedTotal + variableTotal
  const leftover = p.monthlyIncome - committed
  const commitmentPct = p.monthlyIncome > 0 ? (committed / p.monthlyIncome) * 100 : 0
  const remaining = Math.max(p.reserveGoal - p.reserveCurrent, 0)
  return {
    fixedTotal, variableTotal, committed, leftover, commitmentPct,
    reserveProgressPct: p.reserveGoal > 0 ? Math.min((p.reserveCurrent / p.reserveGoal) * 100, 100) : 0,
    monthsToReserve: remaining === 0 ? 0 : leftover > 0 ? Math.ceil(remaining / leftover) : null,
  }
}

/** 0–100. Combina comprometimento, sobra e progresso da reserva. */
export function healthScore(m: ProfileMetrics): { score: number; label: string; tone: 'pos' | 'warn' | 'neg' } {
  let score = 100
  if (m.commitmentPct > 50) score -= Math.min((m.commitmentPct - 50) * 1.4, 50)
  if (m.leftover <= 0) score -= 25
  score -= (100 - m.reserveProgressPct) * 0.2
  score = Math.max(0, Math.min(100, Math.round(score)))
  return score >= 70
    ? { score, label: 'Saudável', tone: 'pos' }
    : score >= 45
      ? { score, label: 'Atenção', tone: 'warn' }
      : { score, label: 'Crítica', tone: 'neg' }
}

/* ---------- Projeção ---------- */

/** Média mensal de gastos variáveis (não fixos / não parcelados) dos últimos meses fechados. */
export function variableAverage(txs: Transaction[], profile: Profile, refMonth = currentMonth()) {
  const months = [-3, -2, -1].map((i) => addMonths(refMonth, i))
  const totals = months
    .map((m) =>
      sum(txs.filter((t) => t.type === 'expense' && t.recurrence === 'none' && monthOf(t.date) === m).map((t) => t.amount)),
    )
    .filter((v) => v > 0)
  return totals.length ? sum(totals) / totals.length : profileMetrics(profile).variableTotal
}

/** Parcelas previstas em `month`: usa parcelas já lançadas para o mês ou extrapola até o total. */
export function installmentsIn(txs: Transaction[], month: string) {
  const groups = new Map<string, Transaction[]>()
  txs
    .filter((t) => t.type === 'expense' && t.recurrence === 'installment' && t.installment)
    .forEach((t) => {
      const key = t.installmentGroupId ?? `${t.description}|${t.amount}|${t.installment!.total}`
      const list = groups.get(key)
      if (list) list.push(t)
      else groups.set(key, [t])
    })

  let total = 0
  groups.forEach((list) => {
    const inMonth = list.filter((t) => monthOf(t.date) === month)
    if (inMonth.length) {
      total += sum(inMonth.map((t) => t.amount))
      return
    }
    const last = list.reduce((a, b) => (a.date >= b.date ? a : b))
    const diff = monthDiff(monthOf(last.date), month)
    if (diff > 0 && last.installment!.current + diff <= last.installment!.total) {
      total += last.amount
    }
  })
  return total
}

export function baselineExpense(txs: Transaction[], profile: Profile, month: string) {
  return (
    profileMetrics(profile).fixedTotal + variableAverage(txs, profile) + installmentsIn(txs, month)
  )
}

export function projectMonths(
  txs: Transaction[], profile: Profile, count = 6, extraMonthly = 0, extraFrom?: string,
): ProjectionPoint[] {
  const start = currentMonth()
  let balance = profile.currentBalance
  return Array.from({ length: count }, (_, i) => {
    const month = addMonths(start, i + 1)
    const extra = extraFrom && month >= extraFrom ? extraMonthly : 0
    const income = profile.monthlyIncome
    const expense = baselineExpense(txs, profile, month) + extra
    balance += income - expense
    return { month, income, expense, net: income - expense, balance }
  })
}

/* ---------- Agente Alfred: avisos e conselhos ---------- */
export function buildAdvice(txs: Transaction[], profile: Profile): Advice[] {
  const out: Advice[] = []
  const m = profileMetrics(profile)
  const cm = currentMonth()
  const proj = projectMonths(txs, profile, 6)
  const cur = summarizeMonth(txs, cm)
  const prev = summarizeMonth(txs, addMonths(cm, -1))

  if (m.commitmentPct > 80)
    out.push({ id: 'commit', level: 'critical', title: 'Comprometimento de renda elevado',
      message: `${formatPct(m.commitmentPct)} da sua renda já está comprometida. Meta saudável: até 70%. Reduza despesas variáveis em ${formatBRL(m.committed - profile.monthlyIncome * 0.7)}/mês.` })
  else if (m.commitmentPct > 70)
    out.push({ id: 'commit', level: 'warning', title: 'Comprometimento no limite',
      message: `${formatPct(m.commitmentPct)} da renda comprometida. Evite assumir novas parcelas.` })
  else
    out.push({ id: 'commit', level: 'positive', title: 'Renda bem distribuída',
      message: `Apenas ${formatPct(m.commitmentPct)} da renda está comprometida. Boa margem de manobra.` })

  const negative = proj.find((p) => p.balance < 0)
  if (negative)
    out.push({ id: 'neg-balance', level: 'critical', title: `Saldo negativo previsto em ${monthLabel(negative.month, true)}`,
      message: 'Se o ritmo atual se mantiver, o saldo ficará negativo. Antecipe cortes ou renda extra.' })

  if (m.leftover <= 0)
    out.push({ id: 'no-leftover', level: 'critical', title: 'Sem sobra mensal',
      message: 'Suas despesas estimadas igualam ou superam a renda. Revise as estimativas do perfil.' })

  if (prev.expense > 0 && cur.expense > prev.expense * 1.15)
    out.push({ id: 'spike', level: 'warning', title: 'Gastos acima do mês anterior',
      message: `Despesas do mês estão ${formatPct(((cur.expense - prev.expense) / prev.expense) * 100)} acima do mês passado.` })

  if (cur.pendingExpense > 0)
    out.push({ id: 'pending', level: 'info', title: 'Contas a pagar este mês',
      message: `Você tem ${formatBRL(cur.pendingExpense)} em lançamentos pendentes.` })

  const endingSoon = installmentsIn(txs, addMonths(cm, 1)) - installmentsIn(txs, addMonths(cm, 4))
  if (endingSoon > 0)
    out.push({ id: 'installments', level: 'positive', title: 'Parcelas terminando em breve',
      message: `Até ${formatBRL(endingSoon)}/mês serão liberados nos próximos 4 meses. Direcione para a reserva.` })

  if (m.reserveProgressPct < 100)
    out.push({ id: 'reserve', level: m.reserveProgressPct < 30 ? 'warning' : 'info', title: 'Meta de reserva',
      message: m.monthsToReserve === null
        ? 'Sem sobra mensal não há como alcançar a meta de reserva.'
        : `Você está em ${formatPct(m.reserveProgressPct)}. Com a sobra atual, a meta é atingida em ~${m.monthsToReserve} meses.` })
  else
    out.push({ id: 'reserve', level: 'positive', title: 'Reserva completa', message: 'Meta de reserva atingida. Considere investir o excedente.' })

  return out
}

/* ---------- Simulador "Novo Brinquedo" ---------- */
export function installmentPayment(financed: number, n: number, ratePct: number) {
  if (n <= 0 || financed <= 0) return 0
  const i = ratePct / 100
  return i === 0 ? financed / n : (financed * i) / (1 - Math.pow(1 + i, -n))
}

function monthlyBase(input: WishInput, down: number, n: number) {
  const financed = Math.max(input.price - down, 0)
  const pmt = installmentPayment(financed, n, input.monthlyInterestPct)
  const extras = input.insuranceMonthly + input.maintenanceMonthly + input.taxesYearly / 12
  return { financed, pmt, impact: pmt + extras }
}

function verdictFor(commitmentAfter: number, leftoverAfter: number): Verdict {
  if (leftoverAfter < 0 || commitmentAfter > 85) return 'no'
  if (commitmentAfter > 70 || leftoverAfter < 500) return 'caution'
  return 'go'
}

export function simulateWish(input: WishInput, txs: Transaction[], profile: Profile): WishResult {
  const base = baselineExpense(txs, profile, input.startMonth)
  const income = profile.monthlyIncome
  const leftoverBefore = income - base
  const commitmentBefore = income > 0 ? (base / income) * 100 : 0

  const calc = monthlyBase(input, input.downPayment, input.installments)
  const leftoverAfter = leftoverBefore - calc.impact
  const commitmentAfter = income > 0 ? ((base + calc.impact) / income) * 100 : 0
  const totalPaid = input.downPayment + calc.pmt * input.installments
  const verdict = verdictFor(commitmentAfter, leftoverAfter)

  const reasons: string[] = []
  reasons.push(`Impacto mensal de ${formatBRL(calc.impact)} (parcela ${formatBRL(calc.pmt)} + custos extras).`)
  reasons.push(`Comprometimento vai de ${formatPct(commitmentBefore)} para ${formatPct(commitmentAfter)}.`)
  if (leftoverAfter < 0) reasons.push(`Faltariam ${formatBRL(-leftoverAfter)} por mês.`)
  else reasons.push(`Sobra mensal passaria a ${formatBRL(leftoverAfter)}.`)
  if (input.downPayment > profile.reserveCurrent * 0.5 && input.downPayment > 0)
    reasons.push('A entrada consome mais da metade da sua reserva atual.')
  if (calc.financed > 0 && input.monthlyInterestPct > 0)
    reasons.push(`Juros totais de ${formatBRL(calc.pmt * input.installments - calc.financed)}.`)

  // Cenários alternativos
  const alt = (title: string, description: string, down: number, n: number): WishAlternative => {
    const c = monthlyBase(input, down, n)
    const after = leftoverBefore - c.impact
    const commit = income > 0 ? ((base + c.impact) / income) * 100 : 0
    return { title, description, installments: n, downPayment: down, monthlyImpact: c.impact, commitmentAfter: commit, verdict: verdictFor(commit, after) }
  }
  const alternatives: WishAlternative[] = [
    alt('Entrada maior', 'Entrada 30% maior reduz parcela e juros.', Math.min(input.downPayment * 1.3 + input.price * 0.05, input.price), input.installments),
    alt('Prazo mais longo', 'Mais parcelas aliviam o fluxo mensal, mas aumentam juros.', input.downPayment, Math.min(input.installments + 12, 84)),
    alt('Esperar 6 meses', 'Juntando a sobra mensal, a entrada cresce.', Math.min(input.downPayment + Math.max(leftoverBefore, 0) * 6, input.price), input.installments),
    alt('Bem 20% mais barato', 'Mirar num modelo mais acessível.', input.downPayment, input.installments),
  ]
  // "mais barato": recalcula com preço reduzido
  const cheaper = { ...input, price: input.price * 0.8 }
  const cc = monthlyBase(cheaper, Math.min(input.downPayment, cheaper.price), input.installments)
  const cCommit = income > 0 ? ((base + cc.impact) / income) * 100 : 0
  alternatives[3] = { ...alternatives[3], monthlyImpact: cc.impact, commitmentAfter: cCommit, verdict: verdictFor(cCommit, leftoverBefore - cc.impact) }

  return {
    financedAmount: calc.financed, installmentValue: calc.pmt, totalPaid,
    totalInterest: Math.max(calc.pmt * input.installments - calc.financed, 0),
    monthlyImpact: calc.impact, commitmentBefore, commitmentAfter, leftoverBefore, leftoverAfter,
    verdict, reasons, alternatives,
  }
}
