import type { Profile, Transaction } from '@/types'
import { addMonths, currentMonth } from '@/utils/format'

export const seedProfile: Profile = {
  name: 'Bruce',
  monthlyIncome: 9500,
  currentBalance: 7200,
  reserveGoal: 57000,
  reserveCurrent: 18000,
  fixedExpenses: [
    { id: 'f1', name: 'Aluguel', amount: 2400, category: 'housing' },
    { id: 'f2', name: 'Condomínio + contas', amount: 650, category: 'housing' },
    { id: 'f3', name: 'Plano de saúde', amount: 520, category: 'health' },
    { id: 'f4', name: 'Internet + celular', amount: 190, category: 'subscriptions' },
  ],
  estimates: { food: 1200, pets: 350, transport: 500, leisure: 600, shopping: 300 },
}

/** Gera ~4 meses de histórico realista para o app abrir com dados. */
export function buildSeedTransactions(): Transaction[] {
  const cm = currentMonth()
  const txs: Transaction[] = []
  let n = 0
  const add = (t: Omit<Transaction, 'id' | 'source'>) =>
    txs.push({ ...t, id: `seed-${n++}`, source: 'manual' })

  for (let i = -3; i <= 0; i++) {
    const m = addMonths(cm, i)
    const d = (day: number) => `${m}-${String(day).padStart(2, '0')}`
    const past = i < 0
    const st = (past ? 'paid' : 'pending') as 'paid' | 'pending'
    add({ type: 'income', description: 'Salário', amount: 9500, category: 'salary', date: d(5), recurrence: 'monthly', paymentMethod: 'transfer', status: 'paid' })
    add({ type: 'expense', description: 'Aluguel', amount: 2400, category: 'housing', date: d(10), recurrence: 'monthly', paymentMethod: 'boleto', status: st })
    add({ type: 'expense', description: 'Condomínio + contas', amount: 650, category: 'housing', date: d(12), recurrence: 'monthly', paymentMethod: 'boleto', status: st })
    add({ type: 'expense', description: 'Plano de saúde', amount: 520, category: 'health', date: d(8), recurrence: 'monthly', paymentMethod: 'debit', status: st })
    add({ type: 'expense', description: 'Supermercado', amount: 780 + i * 40, category: 'food', date: d(7), recurrence: 'none', paymentMethod: 'credit', status: 'paid' })
    add({ type: 'expense', description: 'Restaurantes', amount: 420 - i * 20, category: 'food', date: d(15), recurrence: 'none', paymentMethod: 'credit', status: past ? 'paid' : 'pending' })
    add({ type: 'expense', description: 'Veterinário / ração', amount: 340, category: 'pets', date: d(9), recurrence: 'none', paymentMethod: 'pix', status: 'paid' })
    add({ type: 'expense', description: 'Combustível', amount: 380, category: 'transport', date: d(11), recurrence: 'none', paymentMethod: 'credit', status: 'paid' })
    add({ type: 'expense', description: 'Cinema e saídas', amount: 520 + (i % 2) * 120, category: 'leisure', date: d(18), recurrence: 'none', paymentMethod: 'credit', status: past ? 'paid' : 'pending' })
    add({ type: 'expense', description: 'Notebook (parcela)', amount: 450, category: 'shopping', date: d(20), recurrence: 'installment', installment: { current: 4 + i, total: 10 }, paymentMethod: 'credit', status: st })
    if (i === -2) add({ type: 'income', description: 'Freelance', amount: 1800, category: 'extra', date: d(22), recurrence: 'none', paymentMethod: 'pix', status: 'paid' })
  }
  return txs
}
