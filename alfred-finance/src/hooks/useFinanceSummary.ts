import { useMemo } from 'react'
import { useFinance } from '@/context/FinanceContext'
import { balanceEvolution, buildAdvice, healthScore, monthlySeries, profileMetrics, projectMonths, summarizeMonth } from '@/services/financeEngine'
import { addMonths } from '@/utils/format'

/** Cálculos derivados para o mês selecionado no filtro. */
export function useFinanceSummary() {
  const { transactions, profile, filters } = useFinance()
  return useMemo(() => {
    const month = filters.month
    const summary = summarizeMonth(transactions, month, profile)
    const prev = summarizeMonth(transactions, addMonths(month, -1), profile)
    const metrics = profileMetrics(profile, transactions)
    return {
      month, summary, prev, metrics,
      health: healthScore(metrics),
      series: monthlySeries(transactions, month, 6, profile),
      balance: balanceEvolution(transactions, profile, month, 6),
      projection: projectMonths(transactions, profile, 6),
      advice: buildAdvice(transactions, profile),
    }
  }, [transactions, profile, filters.month])
}
