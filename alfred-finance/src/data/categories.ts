import type { CategoryId, CategoryMeta, PaymentMethod, Recurrence, TxStatus } from '@/types'

export const CATEGORY_COLORS: string[] = [
  '#d4af5a', '#50c882', '#e8aa46', '#6c9bd1', '#a784d6', '#6cc3c0',
  '#e07d6c', '#d67fa3', '#8aa0d8', '#c98a5e', '#7dd3a8', '#9a9aa2',
]

export const DEFAULT_CATEGORIES: CategoryMeta[] = [
  { id: 'salary', label: 'Salário', color: '#50c882', kind: 'income' },
  { id: 'extra', label: 'Renda extra', color: '#7dd3a8', kind: 'income' },
  { id: 'housing', label: 'Moradia', color: '#d4af5a', kind: 'expense' },
  { id: 'food', label: 'Alimentação', color: '#e8aa46', kind: 'expense' },
  { id: 'pets', label: 'Pets', color: '#c98a5e', kind: 'expense' },
  { id: 'transport', label: 'Transporte', color: '#6c9bd1', kind: 'expense' },
  { id: 'leisure', label: 'Lazer', color: '#a784d6', kind: 'expense' },
  { id: 'health', label: 'Saúde', color: '#6cc3c0', kind: 'expense' },
  { id: 'education', label: 'Educação', color: '#8aa0d8', kind: 'expense' },
  { id: 'subscriptions', label: 'Assinaturas', color: '#d67fa3', kind: 'expense' },
  { id: 'shopping', label: 'Compras', color: '#e07d6c', kind: 'expense' },
  { id: 'other', label: 'Outros', color: '#9a9aa2', kind: 'expense' },
]

export const CATEGORIES = DEFAULT_CATEGORIES
export const EXPENSE_CATEGORIES = DEFAULT_CATEGORIES.filter((c) => c.kind === 'expense')
export const INCOME_CATEGORIES = DEFAULT_CATEGORIES.filter((c) => c.kind === 'income')

export const expenseCategories = (all: CategoryMeta[] = DEFAULT_CATEGORIES) => all.filter((c) => c.kind === 'expense')
export const incomeCategories = (all: CategoryMeta[] = DEFAULT_CATEGORIES) => all.filter((c) => c.kind === 'income')

const FALLBACK_CATEGORY: CategoryMeta = { id: 'other', label: 'Outros', color: '#9a9aa2', kind: 'expense' }

export const categoryMeta = (id: CategoryId, all: CategoryMeta[] = DEFAULT_CATEGORIES): CategoryMeta =>
  all.find((c) => c.id === id) ?? DEFAULT_CATEGORIES.find((c) => c.id === id) ?? { ...FALLBACK_CATEGORY, id }

export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'pix', label: 'Pix' },
  { value: 'credit', label: 'Cartão de crédito' },
  { value: 'debit', label: 'Cartão de débito' },
  { value: 'cash', label: 'Dinheiro' },
  { value: 'transfer', label: 'Transferência' },
  { value: 'boleto', label: 'Boleto' },
]
export const RECURRENCES: { value: Recurrence; label: string }[] = [
  { value: 'none', label: 'Única' },
  { value: 'monthly', label: 'Mensal (fixa)' },
  { value: 'installment', label: 'Parcelada' },
]
export const STATUSES: { value: TxStatus; label: string }[] = [
  { value: 'paid', label: 'Pago / Recebido' },
  { value: 'pending', label: 'Pendente' },
]
