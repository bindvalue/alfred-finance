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

/* ---------- Reservas & Pé de Meia ---------- */
export interface FixedCostItem {
  id: string
  name: string
  amount: number
  category: CategoryId
  origin: 'profile' | 'transaction'
}

export interface FixedOutflowsAnalysis {
  fixedItems: FixedCostItem[]
  fixedMonthlyTotal: number
  activeInstallments: number
  variableAvg: number
  totalMonthlyOutflow: number
  effectiveIncome: number
}

export function analyzeFixedOutflows(txs: Transaction[], profile: Profile): FixedOutflowsAnalysis {
  const cm = currentMonth()
  const monthlyExpenses = txs.filter((t) => t.type === 'expense' && t.recurrence === 'monthly')
  const inCur = monthlyExpenses.filter((t) => monthOf(t.date) === cm)
  const latestMonth = monthlyExpenses.reduce((max, t) => (monthOf(t.date) > max ? monthOf(t.date) : max), '')
  const txFixed = inCur.length ? inCur : monthlyExpenses.filter((t) => monthOf(t.date) === latestMonth)

  const byName = new Map<string, FixedCostItem>()
  profile.fixedExpenses.forEach((f) => {
    const key = f.name.trim().toLowerCase()
    if (!key) return
    byName.set(key, { id: f.id, name: f.name, amount: f.amount, category: f.category, origin: 'profile' })
  })
  txFixed.forEach((t) => {
    const key = t.description.trim().toLowerCase()
    if (!key) return
    byName.set(key, { id: t.id, name: t.description, amount: t.amount, category: t.category, origin: 'transaction' })
  })

  const fixedItems = [...byName.values()].sort((a, b) => b.amount - a.amount)
  const fixedMonthlyTotal = sum(fixedItems.map((i) => i.amount))

  const curInstallments = sum(
    txs.filter((t) => t.type === 'expense' && t.recurrence === 'installment' && monthOf(t.date) === cm).map((t) => t.amount),
  )
  const activeInstallments = curInstallments > 0 ? curInstallments : installmentsIn(txs, addMonths(cm, 1))
  const variableAvg = variableAverage(txs, profile, cm)
  const totalMonthlyOutflow = fixedMonthlyTotal + activeInstallments + variableAvg

  const curIncome = sum(txs.filter((t) => t.type === 'income' && monthOf(t.date) === cm).map((t) => t.amount))
  const effectiveIncome = profile.monthlyIncome > 0 ? profile.monthlyIncome : curIncome

  return { fixedItems, fixedMonthlyTotal, activeInstallments, variableAvg, totalMonthlyOutflow, effectiveIncome }
}

export type ReserveBasis = 'fixed' | 'fixed_installments' | 'full'

export interface ReserveOptions {
  basis: ReserveBasis
  targetMonths: number
  monthlyYieldPct: number
  customGoal?: number
  customCurrent?: number
}

export interface ReservePace {
  id: 'conservative' | 'safe' | 'accelerated'
  label: string
  description: string
  monthlyDeposit: number
  marginLeft: number
  monthsToGoal: number | null
  targetMonthLabel: string | null
  recommended?: boolean
}

export interface ReserveProjectionPoint {
  month: string
  label: string
  safeBalance: number
  targetBalance: number
  goal: number
}

export interface ReserveInsight {
  id: string
  level: 'positive' | 'info' | 'warning' | 'critical'
  title: string
  message: string
}

export interface ReserveAnalysis {
  outflows: FixedOutflowsAnalysis
  monthlyBaseCost: number
  goal: number
  current: number
  remaining: number
  progressPct: number
  monthsCovered: number
  freeCashflow: number
  safeDeposit: number
  safeMargin: number
  requiredMonthlyForTarget: number
  verdict: 'safe' | 'tight' | 'unrealistic'
  paces: ReservePace[]
  projection: ReserveProjectionPoint[]
  insights: ReserveInsight[]
}

function monthsToReachGoal(current: number, goal: number, monthlyDeposit: number, rate: number): number | null {
  if (goal <= current) return 0
  if (monthlyDeposit <= 0 && (current <= 0 || rate <= 0)) return null
  let bal = current
  for (let m = 1; m <= 120; m++) {
    bal = bal * (1 + rate) + monthlyDeposit
    if (bal >= goal) return m
  }
  return null
}

export function analyzeReserve(txs: Transaction[], profile: Profile, opts: ReserveOptions): ReserveAnalysis {
  const outflows = analyzeFixedOutflows(txs, profile)
  const monthlyBaseCost =
    opts.basis === 'fixed'
      ? outflows.fixedMonthlyTotal
      : opts.basis === 'fixed_installments'
        ? outflows.fixedMonthlyTotal + outflows.activeInstallments
        : outflows.totalMonthlyOutflow

  const goal = Math.max(opts.customGoal ?? profile.reserveGoal, 0)
  const current = Math.max(opts.customCurrent ?? profile.reserveCurrent, 0)
  const remaining = Math.max(goal - current, 0)
  const progressPct = goal > 0 ? Math.min((current / goal) * 100, 100) : 0
  const monthsCovered = monthlyBaseCost > 0 ? current / monthlyBaseCost : 0

  const freeCashflow = Math.max(outflows.effectiveIncome - outflows.totalMonthlyOutflow, 0)
  const rate = Math.max(opts.monthlyYieldPct, 0) / 100
  const cm = currentMonth()

  const buildPace = (
    id: ReservePace['id'],
    label: string,
    description: string,
    ratio: number,
    recommended = false,
  ): ReservePace => {
    const monthlyDeposit = Math.round(freeCashflow * ratio)
    const monthsToGoal = monthsToReachGoal(current, goal, monthlyDeposit, rate)
    return {
      id,
      label,
      description,
      monthlyDeposit,
      marginLeft: Math.max(freeCashflow - monthlyDeposit, 0),
      monthsToGoal,
      targetMonthLabel: monthsToGoal === null ? null : monthLabel(addMonths(cm, monthsToGoal), true),
      recommended,
    }
  }

  const paces: ReservePace[] = [
    buildPace('conservative', 'Conservador', 'Guarda 50% da sobra e preserva metade livre.', 0.5),
    buildPace('safe', 'Seguro · Recomendado', 'Guarda 70% da sobra mantendo 30% de colchão.', 0.7, true),
    buildPace('accelerated', 'Acelerado', 'Guarda 90% da sobra para bater a meta rápido.', 0.9),
  ]

  const safePace = paces[1]
  const safeDeposit = safePace.monthlyDeposit
  const safeMargin = safePace.marginLeft

  const n = Math.max(1, Math.round(opts.targetMonths))
  const fvCurrent = current * Math.pow(1 + rate, n)
  const gap = Math.max(goal - fvCurrent, 0)
  const requiredMonthlyForTarget =
    gap === 0 ? 0 : rate === 0 ? gap / n : (gap * rate) / (Math.pow(1 + rate, n) - 1)

  const verdict: ReserveAnalysis['verdict'] =
    remaining === 0 || requiredMonthlyForTarget <= safeDeposit
      ? 'safe'
      : requiredMonthlyForTarget <= freeCashflow
        ? 'tight'
        : 'unrealistic'

  // Série para gráfico: mostra entre 12 e 24 meses ou até bater a meta no ritmo seguro (limite 36)
  const horizon = Math.min(
    36,
    Math.max(12, n, safePace.monthsToGoal ? Math.min(safePace.monthsToGoal + 1, 36) : 18),
  )
  let safeBal = current
  let targetBal = current
  const projection: ReserveProjectionPoint[] = [
    { month: cm, label: 'Hoje', safeBalance: Math.round(safeBal), targetBalance: Math.round(targetBal), goal },
  ]
  for (let i = 1; i <= horizon; i++) {
    safeBal = safeBal * (1 + rate) + safeDeposit
    targetBal = targetBal * (1 + rate) + requiredMonthlyForTarget
    const m = addMonths(cm, i)
    projection.push({
      month: m,
      label: monthLabel(m),
      safeBalance: Math.round(safeBal),
      targetBalance: Math.round(targetBal),
      goal,
    })
  }

  // Insights objetivos baseados nas saídas fixas e sobra real
  const insights: ReserveInsight[] = []
  const fixedShare = outflows.effectiveIncome > 0 ? (outflows.fixedMonthlyTotal / outflows.effectiveIncome) * 100 : 0

  if (monthlyBaseCost > 0) {
    const coverStr = monthsCovered.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
    insights.push({
      id: 'coverage',
      level: monthsCovered >= 6 ? 'positive' : monthsCovered >= 3 ? 'info' : 'warning',
      title: `Você cobre ${coverStr} meses da base escolhida`,
      message:
        monthsCovered >= 6
          ? `Sua reserva de ${formatBRL(current)} já garante pelo menos 6 meses de tranquilidade (${formatBRL(monthlyBaseCost)}/mês).`
          : `Com ${formatBRL(monthlyBaseCost)}/mês nessa base, a referência ideal de 6 meses equivale a ${formatBRL(monthlyBaseCost * 6)}.`,
    })
  }

  if (freeCashflow <= 0) {
    insights.push({
      id: 'no-cashflow',
      level: 'critical',
      title: 'Sem sobra livre para novos aportes',
      message: 'Suas saídas mensais (fixas + parcelas + variáveis) estão consumindo toda a renda. Reduza gastos variáveis ou revise o Perfil antes de assumir aportes.',
    })
  } else {
    insights.push({
      id: 'safe-pace',
      level: 'positive',
      title: `Aporte seguro recomendado: ${formatBRL(safeDeposit)}/mês`,
      message:
        safePace.monthsToGoal === 0
          ? `Sua meta já foi atingida. Com ${formatBRL(safeMargin)}/mês de folga, você pode investir o excedente.`
          : `Guardando 70% da sua sobra livre, você ainda preserva ${formatBRL(safeMargin)}/mês para imprevistos${safePace.targetMonthLabel ? ` e atinge a meta em ${safePace.targetMonthLabel}` : ''}.`,
    })
  }

  if (remaining > 0) {
    if (verdict === 'unrealistic') {
      insights.push({
        id: 'target-check',
        level: 'warning',
        title: `Prazo de ${n} meses exige além da sobra atual`,
        message: `Para chegar em ${formatBRL(goal)} em ${n} meses seriam necessários ${formatBRL(requiredMonthlyForTarget)}/mês, acima da sua sobra livre de ${formatBRL(freeCashflow)}/mês. Considere ampliar o prazo.`,
      })
    } else if (verdict === 'tight') {
      insights.push({
        id: 'target-check',
        level: 'info',
        title: `Prazo de ${n} meses é possível, porém apertado`,
        message: `Exige ${formatBRL(requiredMonthlyForTarget)}/mês e deixa apenas ${formatBRL(Math.max(freeCashflow - requiredMonthlyForTarget, 0))}/mês de folga para imprevistos.`,
      })
    } else {
      insights.push({
        id: 'target-check',
        level: 'positive',
        title: `Meta em ${n} meses cabe com segurança`,
        message: `Apenas ${formatBRL(requiredMonthlyForTarget)}/mês já bastam para bater a meta no prazo desejado sem comprometer sua margem.`,
      })
    }
  }

  if (fixedShare > 60) {
    insights.push({
      id: 'heavy-fixed',
      level: 'warning',
      title: 'Saídas fixas acima de 60% da renda',
      message: `Suas contas fixas comprometem ${formatPct(fixedShare)} da renda. Manter o foco na reserva é ainda mais importante para evitar apertos.`,
    })
  } else if (opts.monthlyYieldPct > 0 && remaining > 0) {
    const noYieldMonths = monthsToReachGoal(current, goal, safeDeposit, 0)
    if (noYieldMonths && safePace.monthsToGoal && noYieldMonths > safePace.monthsToGoal) {
      insights.push({
        id: 'yield-boost',
        level: 'info',
        title: 'Rendimento acelera sua meta',
        message: `Com ${opts.monthlyYieldPct.toLocaleString('pt-BR')}% a.m., você alcança a meta ${noYieldMonths - safePace.monthsToGoal} ${noYieldMonths - safePace.monthsToGoal === 1 ? 'mês' : 'meses'} antes do que deixando parado sem rendimento.`,
      })
    }
  }

  return {
    outflows,
    monthlyBaseCost,
    goal,
    current,
    remaining,
    progressPct,
    monthsCovered,
    freeCashflow,
    safeDeposit,
    safeMargin,
    requiredMonthlyForTarget,
    verdict,
    paces,
    projection,
    insights,
  }
}
