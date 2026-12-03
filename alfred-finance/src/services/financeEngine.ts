import type {
  Advice, AssetClass, CategoryId, Filters, FixedExpense, InvestmentAsset, InvestmentModality,
  Profile, ProjectionPoint, ReserveLiquidityModality, Transaction, Verdict, WishAlternative,
  WishInput, WishPaymentMode, WishResult,
} from '@/types'
import { addMonths, currentMonth, dateInMonth, formatBRL, formatPct, monthDiff, monthLabel, monthOf, todayISO, uid } from '@/utils/format'

/* =====================================================================
 * financeEngine — funções puras (sem React, sem I/O). Podem ser movidas
 * para o backend sem alteração quando houver API.
 * ===================================================================== */

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

/* ---------- Lançamentos ---------- */
export type TxVisualState = 'paid' | 'early' | 'overdue' | 'due_today' | 'scheduled'

export function getTxVisualState(tx: Transaction, today = todayISO()): TxVisualState {
  if (tx.status === 'paid') {
    if ((tx.paidAt && tx.paidAt < tx.date) || tx.date > today) return 'early'
    return 'paid'
  }
  if (tx.date < today) return 'overdue'
  if (tx.date === today) return 'due_today'
  return 'scheduled'
}

export function filterTransactions(txs: Transaction[], f: Filters): Transaction[] {
  const q = f.search.trim().toLowerCase()
  const useRange = f.dateMode === 'range' && f.dateRange?.start && f.dateRange?.end
  const today = todayISO()
  return txs
    .filter((t) =>
      useRange
        ? t.date >= f.dateRange!.start && t.date <= f.dateRange!.end
        : monthOf(t.date) === f.month,
    )
    .filter((t) => f.category === 'all' || t.category === f.category)
    .filter((t) => f.type === 'all' || t.type === f.type)
    .filter((t) => f.recurrence === 'all' || t.recurrence === f.recurrence)
    .filter((t) => {
      if (f.status === 'all') return true
      if (f.status === 'paid') return t.status === 'paid'
      if (f.status === 'pending') return t.status === 'pending'
      if (f.status === 'overdue') return t.status === 'pending' && t.date < today
      if (f.status === 'future') return t.status === 'pending' && t.date > today
      return true
    })
    .filter((t) => !q || t.description.toLowerCase().includes(q))
    .sort((a, b) => (a.date < b.date ? 1 : -1))
}

export interface MonthSummary {
  month: string
  income: number
  txIncome: number
  profileIncome: number
  expense: number
  net: number
  pendingExpense: number
  byCategory: { category: CategoryId; value: number }[]
}

export function effectiveMonthIncome(txs: Transaction[], month: string, profile?: Profile) {
  const list = txs.filter((t) => monthOf(t.date) === month)
  const txIncome = sum(list.filter((t) => t.type === 'income').map((t) => t.amount))
  const hasSalaryTx = list.some(
    (t) => t.type === 'income' && !t.fixedExpenseId && (t.category === 'salary' || t.recurrence === 'monthly'),
  )
  const qualifies = Boolean(profile && profile.monthlyIncome > 0 && !hasSalaryTx && (month >= currentMonth() || list.length > 0))
  const profileIncome = qualifies && profile ? profile.monthlyIncome : 0
  return { total: txIncome + profileIncome, txIncome, profileIncome, hasSalaryTx }
}

export interface EffectivePeriodBalance {
  txIncome: number
  profileIncome: number
  totalIncome: number
  paidIncome: number
  pendingIncome: number
  totalExpense: number
  paidExpense: number
  pendingExpense: number
  monthlyBalance: number
  commitmentPct: number
  balanceAfterPending: number
}

export function effectivePeriodBalance(
  txs: Transaction[],
  f: Filters,
  profile: Profile,
): EffectivePeriodBalance {
  const cm = currentMonth()
  const useRange = f.dateMode === 'range' && f.dateRange?.start && f.dateRange?.end
  const inPeriod = txs.filter((t) =>
    useRange ? t.date >= f.dateRange!.start && t.date <= f.dateRange!.end : monthOf(t.date) === f.month,
  )

  const months = useRange
    ? (() => {
        const startM = monthOf(f.dateRange!.start)
        const endM = monthOf(f.dateRange!.end)
        const count = Math.max(1, Math.min(monthDiff(startM, endM) + 1, 60))
        return Array.from({ length: count }, (_, i) => addMonths(startM, i))
      })()
    : [f.month]

  let profileIncome = 0
  if (profile.monthlyIncome > 0) {
    for (const m of months) {
      const inMonth = txs.filter((t) => monthOf(t.date) === m)
      const hasSalaryTx = inMonth.some(
        (t) => t.type === 'income' && !t.fixedExpenseId && (t.category === 'salary' || t.recurrence === 'monthly'),
      )
      const hasTxInRange = inPeriod.some((t) => monthOf(t.date) === m)
      if (!hasSalaryTx && (m >= cm || hasTxInRange)) {
        profileIncome += profile.monthlyIncome
      }
    }
  }

  const incomes = inPeriod.filter((t) => t.type === 'income')
  const expenses = inPeriod.filter((t) => t.type === 'expense')
  const txIncome = sum(incomes.map((t) => t.amount))
  const paidIncome = sum(incomes.filter((t) => t.status === 'paid').map((t) => t.amount))
  const pendingIncome = sum(incomes.filter((t) => t.status === 'pending').map((t) => t.amount))
  const totalExpense = sum(expenses.map((t) => t.amount))
  const paidExpense = sum(expenses.filter((t) => t.status === 'paid').map((t) => t.amount))
  const pendingExpense = sum(expenses.filter((t) => t.status === 'pending').map((t) => t.amount))
  const totalIncome = txIncome + profileIncome
  const monthlyBalance = totalIncome - totalExpense
  const commitmentPct = totalIncome > 0 ? (totalExpense / totalIncome) * 100 : 0
  const balanceAfterPending = profile.currentBalance + pendingIncome - pendingExpense

  return {
    txIncome,
    profileIncome,
    totalIncome,
    paidIncome,
    pendingIncome,
    totalExpense,
    paidExpense,
    pendingExpense,
    monthlyBalance,
    commitmentPct,
    balanceAfterPending,
  }
}

export function summarizeMonth(txs: Transaction[], month: string, profile?: Profile): MonthSummary {
  const list = txs.filter((t) => monthOf(t.date) === month)
  const { total: income, txIncome, profileIncome } = effectiveMonthIncome(txs, month, profile)
  const expenses = list.filter((t) => t.type === 'expense')
  const expense = sum(expenses.map((t) => t.amount))
  const pendingExpense = sum(expenses.filter((t) => t.status === 'pending').map((t) => t.amount))
  const map = new Map<CategoryId, number>()
  expenses.forEach((t) => map.set(t.category, (map.get(t.category) ?? 0) + t.amount))
  const byCategory = [...map.entries()]
    .map(([category, value]) => ({ category, value }))
    .sort((a, b) => b.value - a.value)
  return { month, income, txIncome, profileIncome, expense, net: income - expense, pendingExpense, byCategory }
}

export function monthlySeries(txs: Transaction[], endMonth: string, count = 6, profile?: Profile) {
  return Array.from({ length: count }, (_, i) => {
    const m = addMonths(endMonth, i - (count - 1))
    const s = summarizeMonth(txs, m, profile)
    return { month: m, label: monthLabel(m), income: s.income, expense: s.expense, net: s.net }
  })
}

/** Evolução do saldo: parte do saldo atual e desfaz os meses para trás. */
export function balanceEvolution(txs: Transaction[], profile: Profile, endMonth: string, count = 6) {
  const series = monthlySeries(txs, endMonth, count, profile)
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
  fixedIncomeTotal: number
  totalIncome: number
  variableTotal: number
  committed: number
  leftover: number
  commitmentPct: number
  reserveProgressPct: number
  monthsToReserve: number | null
}

export function sanitizeEstimates(estimates: Profile['estimates']): Profile['estimates'] {
  const clean: Profile['estimates'] = {}
  for (const [k, raw] of Object.entries(estimates ?? {})) {
    const v = Number(raw)
    if (Number.isFinite(v) && v > 0) clean[k] = Math.round(v * 100) / 100
  }
  return clean
}

export function fixedExpensesByCategory(p: Profile): Record<CategoryId, { total: number; names: string[] }> {
  const map: Record<CategoryId, { total: number; names: string[] }> = {}
  for (const f of p.fixedExpenses) {
    if ((f.type ?? 'expense') !== 'expense' || !(f.amount > 0)) continue
    const entry = map[f.category] ?? { total: 0, names: [] }
    entry.total = Math.round((entry.total + f.amount) * 100) / 100
    if (f.name.trim()) entry.names.push(f.name.trim())
    map[f.category] = entry
  }
  return map
}

export function profileMetrics(p: Profile): ProfileMetrics {
  const fixedTotal = sum(p.fixedExpenses.filter((f) => (f.type ?? 'expense') === 'expense').map((f) => f.amount))
  const fixedIncomeTotal = sum(p.fixedExpenses.filter((f) => f.type === 'income').map((f) => f.amount))
  const totalIncome = p.monthlyIncome + fixedIncomeTotal
  const variableTotal = sum(Object.values(p.estimates).map((v) => (Number.isFinite(v) && (v ?? 0) > 0 ? (v ?? 0) : 0)))
  const committed = fixedTotal + variableTotal
  const leftover = totalIncome - committed
  const commitmentPct = totalIncome > 0 ? (committed / totalIncome) * 100 : 0
  const remaining = Math.max(p.reserveGoal - p.reserveCurrent, 0)
  return {
    fixedTotal, fixedIncomeTotal, totalIncome, variableTotal, committed, leftover, commitmentPct,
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

/** Resumo de gastos variáveis reais por categoria nos últimos 3 meses fechados. */
export function variableHistorySummary(txs: Transaction[], refMonth = currentMonth()): {
  monthsCount: number
  avgTotal: number
  byCategory: Partial<Record<CategoryId, number>>
} {
  const months = [-3, -2, -1].map((i) => addMonths(refMonth, i))
  const activeMonths = months.filter((m) =>
    txs.some((t) => t.type === 'expense' && t.recurrence === 'none' && monthOf(t.date) === m),
  )
  if (!activeMonths.length) return { monthsCount: 0, avgTotal: 0, byCategory: {} }

  const activeSet = new Set(activeMonths)
  const totalsByCat: Partial<Record<CategoryId, number>> = {}
  let grandTotal = 0
  for (const t of txs) {
    if (t.type !== 'expense' || t.recurrence !== 'none' || !activeSet.has(monthOf(t.date))) continue
    grandTotal += t.amount
    totalsByCat[t.category] = (totalsByCat[t.category] ?? 0) + t.amount
  }

  const byCategory: Partial<Record<CategoryId, number>> = {}
  for (const [cat, total] of Object.entries(totalsByCat)) {
    if (total && total > 0) byCategory[cat] = Math.round((total / activeMonths.length) * 100) / 100
  }
  return {
    monthsCount: activeMonths.length,
    avgTotal: Math.round((grandTotal / activeMonths.length) * 100) / 100,
    byCategory,
  }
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
  const income = profileMetrics(profile).totalIncome
  let balance = profile.currentBalance
  return Array.from({ length: count }, (_, i) => {
    const month = addMonths(start, i + 1)
    const extra = extraFrom && month >= extraFrom ? extraMonthly : 0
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
  const cur = summarizeMonth(txs, cm, profile)
  const prev = summarizeMonth(txs, addMonths(cm, -1), profile)

  if (m.commitmentPct > 80)
    out.push({ id: 'commit', level: 'critical', title: 'Comprometimento de renda elevado',
      message: `${formatPct(m.commitmentPct)} da sua renda já está comprometida. Meta saudável: até 70%. Reduza despesas variáveis em ${formatBRL(m.committed - m.totalIncome * 0.7)}/mês.` })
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

  const fixedByCat = fixedExpensesByCategory(profile)
  const overlappingRefs = Object.entries(sanitizeEstimates(profile.estimates))
    .filter(([catId, est]) => {
      const fx = fixedByCat[catId]
      return fx && (est ?? 0) >= fx.total * 0.75
    })
    .map(([catId]) => fixedByCat[catId].names.join(', ') || catId)
  if (overlappingRefs.length > 0) {
    out.push({
      id: 'estimate-fixed-overlap',
      level: 'warning',
      title: 'Possível dupla contagem no perfil',
      message: `Há estimativas variáveis na mesma categoria de contas já lançadas em Despesas fixas (${overlappingRefs.join('; ')}). Revise o Perfil financeiro para manter em estimativas apenas gastos extras.`,
    })
  }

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

export function inferPaymentMode(input: WishInput): WishPaymentMode {
  if (input.paymentMode) return input.paymentMode
  if (input.price > 0 && input.downPayment >= input.price) return 'cash'
  if (input.installments <= 1 && input.monthlyInterestPct <= 0) return 'cash'
  if (input.monthlyInterestPct > 0) return 'financed'
  return 'installment'
}

export function normalizeWishInput(raw: WishInput): Required<WishInput> {
  const paymentMode = inferPaymentMode(raw)
  const price = Math.max(Number(raw.price) || 0, 0)
  return {
    label: raw.label ?? '',
    kind: raw.kind ?? 'equipment',
    paymentMode,
    price,
    cashDiscountPct: Math.min(Math.max(Number(raw.cashDiscountPct) || 0, 0), 90),
    oneTimeExtras: Math.max(Number(raw.oneTimeExtras) || 0, 0),
    downPayment: Math.min(Math.max(Number(raw.downPayment) || 0, 0), price),
    installments: Math.max(1, Math.round(Number(raw.installments) || 1)),
    monthlyInterestPct: Math.max(Number(raw.monthlyInterestPct) || 0, 0),
    insuranceMonthly: Math.max(Number(raw.insuranceMonthly) || 0, 0),
    maintenanceMonthly: Math.max(Number(raw.maintenanceMonthly) || 0, 0),
    taxesYearly: Math.max(Number(raw.taxesYearly) || 0, 0),
    startMonth: raw.startMonth || addMonths(currentMonth(), 1),
  }
}

interface CoreCalc {
  paymentMode: WishPaymentMode
  effectivePrice: number
  cashDiscountAmount: number
  upfrontNeeded: number
  effectiveInstallments: number
  financedAmount: number
  installmentValue: number
  totalPaid: number
  totalInterest: number
  ongoingMonthlyCost: number
  monthlyImpact: number
  effectiveAnnualRatePct: number
}

function evaluateCore(n: Required<WishInput>): CoreCalc {
  const ongoingMonthlyCost = n.insuranceMonthly + n.maintenanceMonthly + n.taxesYearly / 12
  if (n.paymentMode === 'cash') {
    const cashDiscountAmount = n.price * (n.cashDiscountPct / 100)
    const effectivePrice = Math.max(n.price - cashDiscountAmount, 0)
    const upfrontNeeded = effectivePrice + n.oneTimeExtras
    return {
      paymentMode: 'cash',
      effectivePrice,
      cashDiscountAmount,
      upfrontNeeded,
      effectiveInstallments: 0,
      financedAmount: 0,
      installmentValue: 0,
      totalPaid: upfrontNeeded,
      totalInterest: 0,
      ongoingMonthlyCost,
      monthlyImpact: ongoingMonthlyCost,
      effectiveAnnualRatePct: 0,
    }
  }

  const effectiveInstallments = Math.max(1, Math.round(n.installments))
  const down = Math.min(n.downPayment, n.price)
  const financedAmount = Math.max(n.price - down, 0)
  const upfrontNeeded = down + n.oneTimeExtras
  const ratePct = n.paymentMode === 'financed' ? n.monthlyInterestPct : 0
  const installmentValue = installmentPayment(financedAmount, effectiveInstallments, ratePct)
  const totalInstallmentsPaid = installmentValue * effectiveInstallments
  const totalInterest = Math.max(totalInstallmentsPaid - financedAmount, 0)

  return {
    paymentMode: n.paymentMode,
    effectivePrice: n.price,
    cashDiscountAmount: 0,
    upfrontNeeded,
    effectiveInstallments,
    financedAmount,
    installmentValue,
    totalPaid: upfrontNeeded + totalInstallmentsPaid,
    totalInterest,
    ongoingMonthlyCost,
    monthlyImpact: installmentValue + ongoingMonthlyCost,
    effectiveAnnualRatePct: ratePct > 0 ? (Math.pow(1 + ratePct / 100, 12) - 1) * 100 : 0,
  }
}

interface LiquidityState {
  projectedCashAtStart: number
  reserveUsed: number
  reserveUsedPct: number
  reserveAfterUpfront: number
  upfrontShortfall: number
}

function evaluateLiquidity(
  upfrontNeeded: number,
  startMonth: string,
  leftoverBefore: number,
  profile: Profile,
): LiquidityState {
  const monthsUntilStart = Math.max(monthDiff(currentMonth(), startMonth), 0)
  const accumulatedUntilStart = monthsUntilStart > 0 ? Math.max(leftoverBefore, 0) * monthsUntilStart : 0
  const projectedCashAtStart = Math.max(profile.currentBalance + accumulatedUntilStart, 0)
  const shortfallFromChecking = Math.max(upfrontNeeded - projectedCashAtStart, 0)
  const reserveOnHand = Math.max(profile.reserveCurrent, 0)
  const reserveUsed = Math.min(shortfallFromChecking, reserveOnHand)
  const upfrontShortfall = Math.max(shortfallFromChecking - reserveOnHand, 0)
  const reserveAfterUpfront = Math.max(reserveOnHand - reserveUsed, 0)
  const reserveUsedPct =
    reserveOnHand > 0
      ? (reserveUsed / reserveOnHand) * 100
      : shortfallFromChecking > 0
        ? 100
        : 0

  return {
    projectedCashAtStart,
    reserveUsed,
    reserveUsedPct,
    reserveAfterUpfront,
    upfrontShortfall,
  }
}

function evaluateVerdict(
  calc: CoreCalc,
  liq: LiquidityState,
  income: number,
  commitmentAfter: number,
  leftoverAfter: number,
  safetyFloor: number,
): Verdict {
  if (liq.upfrontShortfall > 0.5) return 'no'
  if (calc.monthlyImpact > 0 && leftoverAfter < 0) return 'no'
  if (income > 0 && calc.monthlyImpact > 0 && commitmentAfter > 85) return 'no'
  if (liq.reserveUsed > 0 && liq.reserveUsedPct >= 80) return 'no'

  const minCushion = income > 0 ? Math.min(Math.max(income * 0.08, 300), 1000) : 300
  if (calc.monthlyImpact > 0 && income > 0 && commitmentAfter > 70) return 'caution'
  if (calc.monthlyImpact > 0 && leftoverAfter < minCushion) return 'caution'
  if (liq.reserveUsed > 0 && (liq.reserveUsedPct > 40 || (safetyFloor > 0 && liq.reserveAfterUpfront < safetyFloor))) {
    return 'caution'
  }
  if (calc.financedAmount > 0 && calc.totalInterest / calc.financedAmount > 0.35) return 'caution'
  if (income <= 0 && calc.monthlyImpact > 0) return 'caution'
  return 'go'
}

export function simulateWish(rawInput: WishInput, txs: Transaction[], profile: Profile): WishResult {
  const n = normalizeWishInput(rawInput)
  const cm = currentMonth()
  const outflows = analyzeFixedOutflows(txs, profile)
  const income = outflows.effectiveIncome
  const monthInstallments = n.startMonth === cm ? outflows.activeInstallments : installmentsIn(txs, n.startMonth)
  const baseline = outflows.fixedMonthlyTotal + outflows.variableAvg + monthInstallments
  const safetyFloor = outflows.fixedMonthlyTotal * 3

  const leftoverBefore = income - baseline
  const commitmentBefore = income > 0 ? (baseline / income) * 100 : 0

  const calc = evaluateCore(n)
  const leftoverAfter = leftoverBefore - calc.monthlyImpact
  const commitmentAfter = income > 0 ? ((baseline + calc.monthlyImpact) / income) * 100 : 0
  const liq = evaluateLiquidity(calc.upfrontNeeded, n.startMonth, leftoverBefore, profile)
  const verdict = evaluateVerdict(calc, liq, income, commitmentAfter, leftoverAfter, safetyFloor)

  const payoffMonthLabel =
    calc.effectiveInstallments > 0
      ? monthLabel(addMonths(n.startMonth, calc.effectiveInstallments - 1), true)
      : null

  const safeMonthlySaving = Math.round(Math.max(leftoverBefore, 0) * 0.7)
  const cashTarget = n.price * (1 - n.cashDiscountPct / 100) + n.oneTimeExtras
  const neededForCash = Math.max(cashTarget - Math.max(profile.currentBalance, 0), 0)
  const monthsToBuyCash =
    neededForCash <= 0 ? 0 : safeMonthlySaving > 0 ? Math.ceil(neededForCash / safeMonthlySaving) : null

  const reasons: string[] = []
  if (calc.upfrontNeeded > 0) {
    if (liq.upfrontShortfall > 0.5) {
      reasons.push(
        `Faltam ${formatBRL(liq.upfrontShortfall)} na saída inicial (${formatBRL(calc.upfrontNeeded)}), mesmo somando saldo projetado (${formatBRL(liq.projectedCashAtStart)}) e reserva (${formatBRL(profile.reserveCurrent)}).`,
      )
    } else if (liq.reserveUsed > 0) {
      reasons.push(
        `A saída inicial de ${formatBRL(calc.upfrontNeeded)} exigirá ${formatBRL(liq.reserveUsed)} da sua reserva (${formatPct(liq.reserveUsedPct)} do total).`,
      )
    } else {
      reasons.push(
        `A saída inicial de ${formatBRL(calc.upfrontNeeded)} cabe no saldo projetado até ${monthLabel(n.startMonth, true)} sem mexer na reserva.`,
      )
    }
  }

  if (calc.monthlyImpact > 0) {
    const parcelDesc =
      calc.installmentValue > 0
        ? `${calc.effectiveInstallments}× de ${formatBRL(calc.installmentValue)}${payoffMonthLabel ? ` até ${payoffMonthLabel}` : ''}`
        : 'custos recorrentes'
    const ongoingSuffix =
      calc.installmentValue > 0 && calc.ongoingMonthlyCost > 0
        ? ` + ${formatBRL(calc.ongoingMonthlyCost)}/mês recorrentes`
        : ''
    reasons.push(`Impacto mensal de ${formatBRL(calc.monthlyImpact)} (${parcelDesc}${ongoingSuffix}).`)
  }

  if (calc.paymentMode === 'cash' && calc.cashDiscountAmount > 0) {
    reasons.push(
      `Desconto à vista de ${formatPct(n.cashDiscountPct)} gera economia imediata de ${formatBRL(calc.cashDiscountAmount)}.`,
    )
  } else if (calc.totalInterest > 0) {
    reasons.push(
      `Juros totais de ${formatBRL(calc.totalInterest)} (taxa equivalente de ${formatPct(calc.effectiveAnnualRatePct)} ao ano).`,
    )
  }

  if (calc.monthlyImpact > 0 || income > 0) {
    if (leftoverAfter < 0) {
      reasons.push(`Faltariam ${formatBRL(-leftoverAfter)}/mês no orçamento (${formatPct(commitmentAfter)} da renda comprometida).`)
    } else if (calc.monthlyImpact > 0) {
      reasons.push(
        `Comprometimento vai de ${formatPct(commitmentBefore)} para ${formatPct(commitmentAfter)}, deixando ${formatBRL(leftoverAfter)}/mês livres.`,
      )
    } else if (liq.reserveUsed > 0 && safetyFloor > 0 && liq.reserveAfterUpfront < safetyFloor) {
      reasons.push(
        `Sua reserva ficaria em ${formatBRL(liq.reserveAfterUpfront)}, abaixo do colchão ideal de 3 meses (${formatBRL(safetyFloor)}).`,
      )
    }
  }

  const buildAlt = (title: string, description: string, patch: Partial<WishInput>): WishAlternative => {
    const next = normalizeWishInput({ ...n, ...patch })
    const ac = evaluateCore(next)
    const after = leftoverBefore - ac.monthlyImpact
    const commit = income > 0 ? ((baseline + ac.monthlyImpact) / income) * 100 : 0
    const aLiq = evaluateLiquidity(ac.upfrontNeeded, next.startMonth, leftoverBefore, profile)
    const aVerdict = evaluateVerdict(ac, aLiq, income, commit, after, safetyFloor)
    return {
      title,
      description,
      paymentMode: ac.paymentMode,
      installments: ac.effectiveInstallments,
      downPayment: next.paymentMode === 'cash' ? 0 : next.downPayment,
      upfrontNeeded: ac.upfrontNeeded,
      installmentValue: ac.installmentValue,
      totalPaid: ac.totalPaid,
      savingsVsCurrent: calc.totalPaid - ac.totalPaid,
      monthlyImpact: ac.monthlyImpact,
      commitmentAfter: commit,
      verdict: aVerdict,
      patch,
    }
  }

  const cheaperPrice = Math.round(n.price * 0.85)
  const cheaperDown = Math.min(n.downPayment, cheaperPrice)
  const waitMonths = Math.min(Math.max(monthsToBuyCash ?? 3, 2), 12)
  const waitExtra = Math.max(leftoverBefore, 0) * 0.7 * 6

  let alternatives: WishAlternative[]
  if (n.paymentMode === 'cash') {
    const parcN = n.price >= 3000 ? 12 : 6
    const betterDisc = n.cashDiscountPct < 10 ? 10 : Math.min(n.cashDiscountPct + 5, 25)
    alternatives = [
      buildAlt(
        `Parcelar em ${parcN}× sem juros`,
        'Preserva seu saldo e evita sacar da reserva.',
        { paymentMode: 'installment', downPayment: 0, installments: parcN, monthlyInterestPct: 0, cashDiscountPct: 0 },
      ),
      buildAlt(
        `Negociar ${betterDisc}% à vista`,
        'Desconto maior reduz a saída inicial e gera economia direta.',
        { paymentMode: 'cash', cashDiscountPct: betterDisc },
      ),
      buildAlt(
        `Juntar por ${waitMonths} ${waitMonths === 1 ? 'mês' : 'meses'}`,
        'Adia a compra para acumular caixa sem comprometer o pé de meia.',
        { startMonth: addMonths(cm, waitMonths) },
      ),
      buildAlt(
        'Opção 15% mais enxuta',
        'Buscar modelo ou escopo com custo menor.',
        { price: cheaperPrice },
      ),
    ]
  } else if (n.paymentMode === 'installment') {
    const targetCashDisc = Math.max(n.cashDiscountPct, 8)
    const secondAlt =
      n.installments < 12
        ? buildAlt('Estender para 12× sem juros', 'Reduz a parcela mensal mantendo juros zero.', {
            paymentMode: 'installment',
            installments: 12,
            monthlyInterestPct: 0,
          })
        : verdict === 'go'
          ? buildAlt(
              `Quitar em ${Math.max(Math.round(n.installments / 2), 3)}× sem juros`,
              'Libera seu fluxo mensal pela metade do tempo.',
              { paymentMode: 'installment', installments: Math.max(Math.round(n.installments / 2), 3), monthlyInterestPct: 0 },
            )
          : buildAlt('Dar 30% de entrada', 'Diminui o valor das parcelas futuras.', {
              paymentMode: 'installment',
              downPayment: Math.round(n.price * 0.3),
            })

    const thirdAlt =
      n.downPayment === 0
        ? buildAlt('Entrada de 25% + parcelas', 'Equilibra saída inicial e comprometimento mensal.', {
            paymentMode: 'installment',
            downPayment: Math.round(n.price * 0.25),
          })
        : buildAlt('Adiar 3 meses e juntar mais', 'Reforça o caixa antes de iniciar as parcelas.', {
            startMonth: addMonths(n.startMonth, 3),
            downPayment: Math.min(Math.round(n.downPayment + Math.max(leftoverBefore, 0) * 0.7 * 3), n.price),
          })

    alternatives = [
      buildAlt(
        `À vista com ${targetCashDisc}% desc.`,
        'Economiza com desconto à vista e evita parcelas mensais.',
        { paymentMode: 'cash', cashDiscountPct: targetCashDisc, downPayment: 0, monthlyInterestPct: 0 },
      ),
      secondAlt,
      thirdAlt,
      buildAlt('Opção 15% mais enxuta', 'Buscar modelo ou escopo mais acessível.', {
        price: cheaperPrice,
        downPayment: cheaperDown,
      }),
    ]
  } else {
    const boostedDown = Math.min(Math.round(n.downPayment + n.price * 0.15), n.price)
    const secondFinAlt =
      n.price <= 15000
        ? buildAlt('Trocar por 12× sem juros', 'Elimina os juros do financiamento buscando condição sem acréscimo.', {
            paymentMode: 'installment',
            installments: 12,
            monthlyInterestPct: 0,
            downPayment: 0,
          })
        : verdict === 'go'
          ? buildAlt(
              `Reduzir para ${Math.max(Math.round(n.installments * 0.75), 6)}×`,
              'Prazo menor corta bastante os juros totais.',
              { paymentMode: 'financed', installments: Math.max(Math.round(n.installments * 0.75), 6) },
            )
          : buildAlt(
              `Alongar para ${Math.min(n.installments + 12, 72)}×`,
              'Alivia a parcela mensal, porém eleva os juros totais.',
              { paymentMode: 'financed', installments: Math.min(n.installments + 12, 72) },
            )

    alternatives = [
      buildAlt('Entrada 15% maior', 'Financia menos capital e reduz parcela e juros.', {
        paymentMode: 'financed',
        downPayment: boostedDown,
      }),
      secondFinAlt,
      buildAlt('Esperar 6 meses poupando', 'Usa 70% da sobra mensal para aumentar a entrada.', {
        startMonth: addMonths(n.startMonth, 6),
        downPayment: Math.min(Math.round(n.downPayment + waitExtra), n.price),
      }),
      buildAlt('Opção 15% mais enxuta', 'Mirar num modelo ou escopo mais acessível.', {
        price: cheaperPrice,
        downPayment: cheaperDown,
      }),
    ]
  }

  return {
    paymentMode: calc.paymentMode,
    effectivePrice: calc.effectivePrice,
    cashDiscountAmount: calc.cashDiscountAmount,
    upfrontNeeded: calc.upfrontNeeded,
    effectiveInstallments: calc.effectiveInstallments,
    financedAmount: calc.financedAmount,
    installmentValue: calc.installmentValue,
    totalPaid: calc.totalPaid,
    totalInterest: calc.totalInterest,
    ongoingMonthlyCost: calc.ongoingMonthlyCost,
    monthlyImpact: calc.monthlyImpact,
    effectiveAnnualRatePct: calc.effectiveAnnualRatePct,
    payoffMonthLabel,
    projectedCashAtStart: liq.projectedCashAtStart,
    reserveUsed: liq.reserveUsed,
    reserveUsedPct: liq.reserveUsedPct,
    reserveAfterUpfront: liq.reserveAfterUpfront,
    upfrontShortfall: liq.upfrontShortfall,
    monthsToBuyCash,
    safeMonthlySaving,
    incomeUsed: income,
    baselineMonthly: baseline,
    commitmentBefore,
    commitmentAfter,
    leftoverBefore,
    leftoverAfter,
    verdict,
    reasons,
    alternatives,
  }
}

export function projectWishCashflow(
  txs: Transaction[],
  profile: Profile,
  rawInput: WishInput,
  result: WishResult,
  count = 12,
): ProjectionPoint[] {
  const n = normalizeWishInput(rawInput)
  const cm = currentMonth()
  const outflows = analyzeFixedOutflows(txs, profile)
  const income = outflows.effectiveIncome
  const firstOffset = n.startMonth === cm ? 0 : 1
  let balance = profile.currentBalance - (n.startMonth < cm ? result.upfrontNeeded : 0)

  return Array.from({ length: count }, (_, i) => {
    const month = addMonths(cm, firstOffset + i)
    const base =
      outflows.fixedMonthlyTotal +
      outflows.variableAvg +
      (month === cm ? outflows.activeInstallments : installmentsIn(txs, month))

    const diff = monthDiff(n.startMonth, month)
    const upfrontInMonth = month === n.startMonth ? result.upfrontNeeded : 0
    const installmentInMonth =
      result.effectiveInstallments > 0 && diff >= 0 && diff < result.effectiveInstallments
        ? result.installmentValue
        : 0
    const ongoingInMonth = diff >= 0 ? result.ongoingMonthlyCost : 0

    const expense = base + upfrontInMonth + installmentInMonth + ongoingInMonth
    balance += income - expense
    return { month, income, expense, net: income - expense, balance }
  })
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
  profile.fixedExpenses
    .filter((f) => (f.type ?? 'expense') === 'expense')
    .forEach((f) => {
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

  const fixedIncomeTotal = sum(profile.fixedExpenses.filter((f) => f.type === 'income').map((f) => f.amount))
  const profileTotalIncome = profile.monthlyIncome + fixedIncomeTotal
  const curIncome = sum(txs.filter((t) => t.type === 'income' && monthOf(t.date) === cm).map((t) => t.amount))
  const effectiveIncome = profileTotalIncome > 0 ? profileTotalIncome : curIncome

  return { fixedItems, fixedMonthlyTotal, activeInstallments, variableAvg, totalMonthlyOutflow, effectiveIncome }
}

export interface FixedSyncDiff {
  nextTransactions: Transaction[]
  toUpsert: Transaction[]
  toDeleteIds: string[]
}

/**
 * Reconcilia entradas e despesas fixas do Perfil com os lançamentos mensais (janela de 12 meses),
 * criando meses futuros sem duplicar, atualizando pendentes editadas e removendo pendentes
 * de itens excluídos (preservando histórico já pago/recebido).
 */
export function reconcileFixedExpenseTransactions(
  txs: Transaction[],
  prevFixed: FixedExpense[],
  nextFixed: FixedExpense[],
  opts?: { horizonMonths?: number; onlyMissingGroups?: boolean; startMonth?: string },
): FixedSyncDiff {
  const cm = opts?.startMonth ?? currentMonth()
  const horizon = Math.max(1, opts?.horizonMonths ?? 12)
  const months = Array.from({ length: horizon }, (_, i) => addMonths(cm, i))

  const nextIds = new Set(nextFixed.map((f) => f.id))
  const prevById = new Map(prevFixed.map((p) => [p.id, p]))
  const removed = prevFixed.filter((p) => !nextIds.has(p.id))
  const removedIds = new Set(removed.map((r) => r.id))
  const removedKeys = new Set(
    removed
      .filter((r) => r.name.trim())
      .map((r) => `${r.type ?? 'expense'}|${r.name.trim().toLowerCase()}`),
  )

  const working: Transaction[] = [...txs]
  const toDeleteSet = new Set<string>()
  const toUpsertMap = new Map<string, Transaction>()

  // 1. Remover pendentes de itens fixos excluídos do Perfil; preservar os já efetivados
  for (let i = 0; i < working.length; i++) {
    const t = working[i]
    const matchedRemoved =
      (t.fixedExpenseId && removedIds.has(t.fixedExpenseId)) ||
      (!t.fixedExpenseId &&
        t.recurrence === 'monthly' &&
        monthOf(t.date) >= cm &&
        removedKeys.has(`${t.type}|${t.description.trim().toLowerCase()}`))

    if (!matchedRemoved) continue
    if (t.status === 'pending') {
      toDeleteSet.add(t.id)
    } else if (t.fixedExpenseId) {
      working[i] = { ...t, fixedExpenseId: undefined }
    }
  }

  // 2. Criar ou atualizar lançamentos pendentes na janela de meses para cada item fixo ativo
  for (const f of nextFixed) {
    const cleanName = f.name.trim()
    if (!cleanName || !(f.amount > 0)) continue
    const itemType = f.type ?? 'expense'

    if (opts?.onlyMissingGroups) {
      const hasLinked = working.some(
        (t) => !toDeleteSet.has(t.id) && t.fixedExpenseId === f.id && monthOf(t.date) >= cm,
      )
      if (hasLinked) continue
    }

    const prevItem = prevById.get(f.id)
    const prevName = prevItem?.name.trim().toLowerCase()
    const curName = cleanName.toLowerCase()
    const dueDay = f.dueDay ?? 10
    const dueChanged = !prevItem || (prevItem.dueDay ?? 10) !== dueDay

    for (const m of months) {
      const idx = working.findIndex((t) => {
        if (toDeleteSet.has(t.id)) return false
        if (monthOf(t.date) !== m) return false
        if (t.fixedExpenseId === f.id) return true
        if (!t.fixedExpenseId && t.type === itemType && t.recurrence === 'monthly') {
          const desc = t.description.trim().toLowerCase()
          return desc === curName || (prevName ? desc === prevName : false)
        }
        return false
      })

      if (idx >= 0) {
        const existing = working[idx]
        if (existing.status === 'pending') {
          const nextDate = dueChanged ? dateInMonth(m, dueDay) : existing.date
          if (
            existing.type !== itemType ||
            existing.description !== cleanName ||
            existing.amount !== f.amount ||
            existing.category !== f.category ||
            existing.date !== nextDate ||
            existing.fixedExpenseId !== f.id
          ) {
            const updated: Transaction = {
              ...existing,
              type: itemType,
              description: cleanName,
              amount: f.amount,
              category: f.category,
              date: nextDate,
              fixedExpenseId: f.id,
            }
            working[idx] = updated
            toUpsertMap.set(updated.id, updated)
          }
        } else if (!existing.fixedExpenseId) {
          const linked: Transaction = { ...existing, fixedExpenseId: f.id }
          working[idx] = linked
          toUpsertMap.set(linked.id, linked)
        }
      } else {
        const created: Transaction = {
          id: uid(),
          type: itemType,
          description: cleanName,
          amount: f.amount,
          category: f.category,
          date: dateInMonth(m, dueDay),
          recurrence: 'monthly',
          paymentMethod: itemType === 'income' ? 'transfer' : 'boleto',
          status: 'pending',
          source: 'manual',
          fixedExpenseId: f.id,
        }
        working.push(created)
        toUpsertMap.set(created.id, created)
      }
    }
  }

  return {
    nextTransactions: working.filter((t) => !toDeleteSet.has(t.id)),
    toUpsert: [...toUpsertMap.values()],
    toDeleteIds: [...toDeleteSet],
  }
}

export interface InvestmentModalityMeta {
  id: InvestmentModality
  label: string
  shortLabel: string
  defaultYieldPct: number
  liquidity: string
  dailyLiquidity: boolean
  note: string
}

export const INVESTMENT_MODALITIES: InvestmentModalityMeta[] = [
  { id: 'cdb', label: 'CDB Liquidez Diária (100% CDI)', shortLabel: 'CDB Liquidez Diária', defaultYieldPct: 0.88, liquidity: 'Resgate imediato (D+0)', dailyLiquidity: true, note: 'Liquidez diária · proteção FGC' },
  { id: 'tesouro_selic', label: 'Tesouro Selic (D+0 / D+1)', shortLabel: 'Tesouro Selic', defaultYieldPct: 0.85, liquidity: 'Resgate D+0 / D+1', dailyLiquidity: true, note: 'Liquidez diária · risco soberano' },
  { id: 'savings', label: 'Poupança / Conta remunerada (D+0)', shortLabel: 'Poupança / Conta CDI', defaultYieldPct: 0.50, liquidity: 'Resgate imediato 24h', dailyLiquidity: true, note: 'Liquidez imediata · disponível 24h' },
  { id: 'other', label: 'Fundo DI / Caixinha (liquidez diária)', shortLabel: 'Fundo DI / Caixinha', defaultYieldPct: 0.85, liquidity: 'Resgate imediato (D+0)', dailyLiquidity: true, note: 'Liquidez diária · taxa personalizada' },
  { id: 'tesouro_ipca', label: 'Tesouro IPCA+', shortLabel: 'Tesouro IPCA+', defaultYieldPct: 0.95, liquidity: 'Longo prazo · marcação a mercado', dailyLiquidity: false, note: 'Inflação + juros reais' },
  { id: 'lci_lca', label: 'LCI / LCA', shortLabel: 'LCI / LCA', defaultYieldPct: 0.82, liquidity: 'Carência mínima de vencimento', dailyLiquidity: false, note: 'Isento de IR para pessoa física' },
  { id: 'fii', label: 'Fundos Imobiliários (FIIs)', shortLabel: 'FIIs', defaultYieldPct: 0.90, liquidity: 'Renda variável (D+2)', dailyLiquidity: false, note: 'Proventos mensais · renda variável' },
  { id: 'stocks', label: 'Ações / ETFs', shortLabel: 'Ações / ETFs', defaultYieldPct: 1.10, liquidity: 'Longo prazo · renda variável', dailyLiquidity: false, note: 'Longo prazo · renda variável' },
]

export const RESERVE_LIQUID_MODALITIES: InvestmentModalityMeta[] = INVESTMENT_MODALITIES.filter((m) => m.dailyLiquidity)

export const isDailyLiquidityModality = (id?: InvestmentModality): id is ReserveLiquidityModality =>
  Boolean(id && RESERVE_LIQUID_MODALITIES.some((m) => m.id === id))

export const toSafeReserveModality = (id?: InvestmentModality): ReserveLiquidityModality =>
  isDailyLiquidityModality(id) ? id : 'cdb'

export type ReserveBasis = 'fixed' | 'fixed_installments' | 'full'

export interface ReserveOptions {
  basis: ReserveBasis
  targetMonths: number
  monthlyYieldPct: number
  monthlyContribution?: number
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
  totalBalance: number
  investedPrincipal: number
  interestEarned: number
  goal: number
}

export interface ReserveGrowthSummary {
  months: number
  finalBalance: number
  initialAmount: number
  futureDeposits: number
  totalContributed: number
  totalInterestEarned: number
  interestSharePct: number
  nextMonthInterest: number
  annualYieldPct: number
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
  plannedContribution: number
  hasCustomContribution: boolean
  plannedMonthsToGoal: number | null
  plannedTargetMonthLabel: string | null
  requiredMonthlyForTarget: number
  verdict: 'safe' | 'tight' | 'unrealistic'
  paces: ReservePace[]
  projection: ReserveProjectionPoint[]
  growth: ReserveGrowthSummary
  insights: ReserveInsight[]
}

function monthsToReachGoal(current: number, goal: number, monthlyDeposit: number, rate: number): number | null {
  if (goal <= current) return 0
  if (monthlyDeposit <= 0 && (current <= 0 || rate <= 0)) return null
  let bal = current
  for (let m = 1; m <= 360; m++) {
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

  const customInput = Math.max(opts.monthlyContribution ?? 0, 0)
  const hasCustomContribution = customInput > 0
  const plannedContribution = hasCustomContribution ? customInput : safeDeposit
  const plannedMonthsToGoal = monthsToReachGoal(current, goal, plannedContribution, rate)
  const plannedTargetMonthLabel =
    plannedMonthsToGoal === null ? null : monthLabel(addMonths(cm, plannedMonthsToGoal), true)

  const n = Math.max(1, Math.round(opts.targetMonths))
  const fvCurrent = current * Math.pow(1 + rate, n)
  const gap = Math.max(goal - fvCurrent, 0)
  const requiredMonthlyForTarget =
    gap === 0 ? 0 : rate === 0 ? gap / n : (gap * rate) / (Math.pow(1 + rate, n) - 1)

  const verdict: ReserveAnalysis['verdict'] = hasCustomContribution
    ? plannedContribution <= safeDeposit
      ? 'safe'
      : plannedContribution <= freeCashflow
        ? 'tight'
        : 'unrealistic'
    : remaining === 0 || requiredMonthlyForTarget <= safeDeposit
      ? 'safe'
      : requiredMonthlyForTarget <= freeCashflow
        ? 'tight'
        : 'unrealistic'

  // Resumo exato de juros compostos no horizonte até atingir a meta (ou prazo desejado)
  const simMonths = plannedMonthsToGoal !== null && plannedMonthsToGoal > 0 ? plannedMonthsToGoal : n
  let simTotal = current
  let simPrincipal = current
  for (let i = 1; i <= simMonths; i++) {
    simTotal = simTotal * (1 + rate) + plannedContribution
    simPrincipal += plannedContribution
  }
  const finalBalance = Math.round(simTotal)
  const futureDeposits = Math.round(plannedContribution * simMonths)
  const totalContributed = Math.round(simPrincipal)
  const totalInterestEarned = Math.max(Math.round(simTotal - simPrincipal), 0)
  const interestSharePct = finalBalance > 0 ? (totalInterestEarned / finalBalance) * 100 : 0
  const growth: ReserveGrowthSummary = {
    months: simMonths,
    finalBalance,
    initialAmount: Math.round(current),
    futureDeposits,
    totalContributed,
    totalInterestEarned,
    interestSharePct,
    nextMonthInterest: Math.round(current * rate * 100) / 100,
    annualYieldPct: rate > 0 ? (Math.pow(1 + rate, 12) - 1) * 100 : 0,
  }

  // Série para o gráfico: compara saldo com juros compostos vs. total real aportado
  const horizon = Math.min(
    60,
    Math.max(12, n, plannedMonthsToGoal && plannedMonthsToGoal > 0 ? plannedMonthsToGoal : 12),
  )
  let chartTotal = current
  let chartPrincipal = current
  const projection: ReserveProjectionPoint[] = [
    {
      month: cm,
      label: 'Hoje',
      totalBalance: Math.round(chartTotal),
      investedPrincipal: Math.round(chartPrincipal),
      interestEarned: 0,
      goal,
    },
  ]
  for (let i = 1; i <= horizon; i++) {
    chartTotal = chartTotal * (1 + rate) + plannedContribution
    chartPrincipal += plannedContribution
    const m = addMonths(cm, i)
    projection.push({
      month: m,
      label: monthLabel(m),
      totalBalance: Math.round(chartTotal),
      investedPrincipal: Math.round(chartPrincipal),
      interestEarned: Math.max(Math.round(chartTotal - chartPrincipal), 0),
      goal,
    })
  }

  // Insights objetivos baseados nas saídas fixas, aporte escolhido e juros compostos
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

  if (profile.reserveModality && !isDailyLiquidityModality(profile.reserveModality)) {
    insights.push({
      id: 'daily-liquidity',
      level: 'warning',
      title: 'Prefira liquidez diária na reserva de emergência',
      message:
        'A modalidade anterior tinha carência ou volatilidade. Direcione novos aportes para CDB 100% CDI, Tesouro Selic ou Fundo DI/Caixinha (D+0/D+1) para cobrir imprevistos; ativos de longo prazo ficam na Carteira de investimentos.',
    })
  } else {
    insights.push({
      id: 'daily-liquidity',
      level: 'info',
      title: 'Reserva protegida em liquidez diária',
      message:
        'Aporte no Pé de meia somente em investimentos com resgate rápido (D+0/D+1) para imprevistos sem perda de capital. Ativos de longo prazo devem ficar na Carteira de investimentos.',
    })
  }

  if (hasCustomContribution) {
    const leftAfterPlan = freeCashflow - plannedContribution
    insights.push({
      id: 'planned-pace',
      level: leftAfterPlan < 0 ? 'warning' : 'positive',
      title: `Plano de aporte: ${formatBRL(plannedContribution)}/mês`,
      message:
        leftAfterPlan < 0
          ? `Excede sua sobra livre atual (${formatBRL(freeCashflow)}/mês) em ${formatBRL(-leftAfterPlan)}/mês.`
          : `Deixa ${formatBRL(leftAfterPlan)}/mês livres${plannedMonthsToGoal && plannedTargetMonthLabel ? ` e bate a meta em ${plannedMonthsToGoal} ${plannedMonthsToGoal === 1 ? 'mês' : 'meses'} (${plannedTargetMonthLabel})` : ''}.`,
    })
  } else if (freeCashflow <= 0) {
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

  if (growth.totalInterestEarned > 0) {
    insights.push({
      id: 'compound-interest',
      level: 'info',
      title: `Juros compostos: +${formatBRL(growth.totalInterestEarned)} em ${simMonths} ${simMonths === 1 ? 'mês' : 'meses'}`,
      message:
        `Você aporta ${formatBRL(growth.totalContributed)} do bolso e os rendimentos (${opts.monthlyYieldPct.toLocaleString('pt-BR')}% a.m.) somam ${formatPct(growth.interestSharePct, 0)} do saldo final de ${formatBRL(growth.finalBalance)}.`,
    })
  }

  if (fixedShare > 60) {
    insights.push({
      id: 'heavy-fixed',
      level: 'warning',
      title: 'Saídas fixas acima de 60% da renda',
      message: `Suas contas fixas comprometem ${formatPct(fixedShare)} da renda. Manter o foco na reserva é ainda mais importante para evitar apertos.`,
    })
  } else if (opts.monthlyYieldPct > 0 && remaining > 0) {
    const noYieldMonths = monthsToReachGoal(current, goal, plannedContribution, 0)
    if (noYieldMonths && plannedMonthsToGoal && noYieldMonths > plannedMonthsToGoal) {
      insights.push({
        id: 'yield-boost',
        level: 'info',
        title: 'Rendimento acelera sua meta',
        message: `Com ${opts.monthlyYieldPct.toLocaleString('pt-BR')}% a.m., você alcança a meta ${noYieldMonths - plannedMonthsToGoal} ${noYieldMonths - plannedMonthsToGoal === 1 ? 'mês' : 'meses'} antes do que deixando parado sem rendimento.`,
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
    plannedContribution,
    hasCustomContribution,
    plannedMonthsToGoal,
    plannedTargetMonthLabel,
    requiredMonthlyForTarget,
    verdict,
    paces,
    projection,
    growth,
    insights,
  }
}

/* ---------- Carteira de Investimentos ---------- */
export interface AssetClassMeta {
  id: AssetClass
  label: string
  color: string
  defaultYieldPct: number
}

export const ASSET_CLASSES: AssetClassMeta[] = [
  { id: 'fixed_income', label: 'Renda fixa', color: '#D4AF5A', defaultYieldPct: 0.88 },
  { id: 'stocks', label: 'Ações', color: '#50C882', defaultYieldPct: 1.05 },
  { id: 'fiis', label: 'FIIs', color: '#5AA0E8', defaultYieldPct: 0.90 },
  { id: 'crypto', label: 'Cripto', color: '#A982F5', defaultYieldPct: 1.50 },
  { id: 'etf', label: 'ETFs / Fundos', color: '#E88B5A', defaultYieldPct: 0.95 },
  { id: 'international', label: 'Internacional', color: '#4FC3C3', defaultYieldPct: 0.90 },
  { id: 'other', label: 'Outros', color: '#9898A0', defaultYieldPct: 0.85 },
]

export function assetClassMeta(cls: AssetClass): AssetClassMeta {
  return ASSET_CLASSES.find((c) => c.id === cls) ?? ASSET_CLASSES[ASSET_CLASSES.length - 1]
}

export interface AllocationSlice {
  id: string
  label: string
  color: string
  value: number
  sharePct: number
  count: number
  invested: number
  gain: number
}

export interface PortfolioSummary {
  totalValue: number
  totalInvested: number
  totalGain: number
  totalGainPct: number
  estimatedMonthlyYield: number
  weightedYieldPct: number
  assetCount: number
  classCount: number
  reserveValue: number
  totalWithReserve: number
  allocation: AllocationSlice[]
  portfolioAllocation: AllocationSlice[]
}

export function analyzePortfolio(
  investments: InvestmentAsset[],
  profile: Profile,
  opts?: { includeReserve?: boolean },
): PortfolioSummary {
  const totalValue = sum(investments.map((a) => Math.max(a.currentValue, 0)))
  const totalInvested = sum(investments.map((a) => Math.max(a.investedAmount, 0)))
  const totalGain = totalValue - totalInvested
  const totalGainPct = totalInvested > 0 ? (totalGain / totalInvested) * 100 : 0
  const estimatedMonthlyYield = sum(
    investments.map((a) => Math.max(a.currentValue, 0) * (Math.max(a.expectedYieldPct, 0) / 100)),
  )
  const weightedYieldPct = totalValue > 0 ? (estimatedMonthlyYield / totalValue) * 100 : 0

  const byClass = new Map<AssetClass, { value: number; invested: number; count: number }>()
  investments.forEach((a) => {
    const val = Math.max(a.currentValue, 0)
    const inv = Math.max(a.investedAmount, 0)
    const cur = byClass.get(a.assetClass) ?? { value: 0, invested: 0, count: 0 }
    byClass.set(a.assetClass, { value: cur.value + val, invested: cur.invested + inv, count: cur.count + 1 })
  })

  const classCount = [...byClass.values()].filter((v) => v.value > 0 || v.count > 0).length
  const portfolioAllocation: AllocationSlice[] = [...byClass.entries()]
    .filter(([, g]) => g.value > 0)
    .map(([cls, g]) => {
      const meta = assetClassMeta(cls)
      return {
        id: cls,
        label: meta.label,
        color: meta.color,
        value: g.value,
        sharePct: totalValue > 0 ? (g.value / totalValue) * 100 : 0,
        count: g.count,
        invested: g.invested,
        gain: g.value - g.invested,
      }
    })
    .sort((a, b) => b.value - a.value)

  const reserveValue = Math.max(profile.reserveCurrent, 0)
  const includeReserve = opts?.includeReserve !== false && reserveValue > 0
  const totalWithReserve = totalValue + (includeReserve ? reserveValue : 0)

  const rawCombined: Omit<AllocationSlice, 'sharePct'>[] = [
    ...portfolioAllocation.map(({ sharePct: _, ...rest }) => rest),
    ...(includeReserve
      ? [
          {
            id: 'reserve',
            label: 'Pé de meia',
            color: '#E5B85B',
            value: reserveValue,
            count: 1,
            invested: reserveValue,
            gain: 0,
          },
        ]
      : []),
  ]

  const allocation: AllocationSlice[] = rawCombined
    .map((s) => ({ ...s, sharePct: totalWithReserve > 0 ? (s.value / totalWithReserve) * 100 : 0 }))
    .sort((a, b) => b.value - a.value)

  return {
    totalValue,
    totalInvested,
    totalGain,
    totalGainPct,
    estimatedMonthlyYield,
    weightedYieldPct,
    assetCount: investments.length,
    classCount,
    reserveValue,
    totalWithReserve,
    allocation,
    portfolioAllocation,
  }
}
