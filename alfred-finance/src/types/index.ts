export type TxType = 'income' | 'expense'
export type TxStatus = 'paid' | 'pending'
export type Recurrence = 'none' | 'monthly' | 'installment'
export type PaymentMethod = 'pix' | 'credit' | 'debit' | 'cash' | 'transfer' | 'boleto'
export type TxSource = 'manual' | 'open-finance'

export type DefaultCategoryId =
  | 'salary' | 'extra' | 'housing' | 'food' | 'pets' | 'transport'
  | 'leisure' | 'health' | 'education' | 'subscriptions' | 'shopping' | 'other'

export type CategoryId = string

export interface CategoryMeta {
  id: CategoryId
  label: string
  color: string
  kind: TxType
  custom?: boolean
  customized?: boolean
}

export interface Transaction {
  id: string
  type: TxType
  description: string
  amount: number // sempre positivo; o sinal vem de `type`
  category: CategoryId
  date: string // YYYY-MM-DD
  recurrence: Recurrence
  installment?: { current: number; total: number }
  installmentGroupId?: string
  paymentMethod: PaymentMethod
  status: TxStatus
  source: TxSource
  externalId?: string // id no provedor Open Finance (conciliação)
}

export interface FixedExpense {
  id: string
  name: string
  amount: number
  category: CategoryId
}

export interface Profile {
  name: string
  monthlyIncome: number
  fixedExpenses: FixedExpense[]
  /** Estimativa mensal de gastos variáveis por categoria */
  estimates: Partial<Record<CategoryId, number>>
  reserveGoal: number
  reserveCurrent: number
  /** Saldo atual em conta (ponto de partida das projeções) */
  currentBalance: number
}

export interface Filters {
  month: string // YYYY-MM
  dateMode: 'month' | 'range'
  dateRange?: { start: string; end: string } // YYYY-MM-DD
  category: CategoryId | 'all'
  type: TxType | 'all'
  recurrence: Recurrence | 'all'
  search: string
}

export type Theme = 'dark' | 'light'

/* ---------- Simulador ---------- */
export interface WishInput {
  label: string
  kind: 'car' | 'moto' | 'equipment' | 'other'
  price: number
  downPayment: number
  installments: number
  monthlyInterestPct: number // 0 = sem juros
  insuranceMonthly: number
  maintenanceMonthly: number
  taxesYearly: number // IPVA/documentação estimados por ano
  startMonth: string // YYYY-MM
}

export type Verdict = 'go' | 'caution' | 'no'

export interface WishResult {
  financedAmount: number
  installmentValue: number
  totalPaid: number
  totalInterest: number
  monthlyImpact: number // parcela + seguro + manutenção + impostos/12
  commitmentBefore: number // % renda
  commitmentAfter: number
  leftoverBefore: number
  leftoverAfter: number
  verdict: Verdict
  reasons: string[]
  alternatives: WishAlternative[]
}

export interface WishAlternative {
  title: string
  description: string
  installments: number
  downPayment: number
  monthlyImpact: number
  commitmentAfter: number
  verdict: Verdict
}

export type WishStatus = 'planning' | 'approved' | 'acquired' | 'archived'

export interface WishSimulation {
  id: string
  label: string
  kind: WishInput['kind']
  input: WishInput
  result: WishResult
  verdict: Verdict
  status: WishStatus
  notes: string
  createdAt: string
  updatedAt: string
}

/* ---------- Projeção / Conselhos ---------- */
export interface ProjectionPoint {
  month: string
  income: number
  expense: number
  net: number
  balance: number
}

export interface Advice {
  id: string
  level: 'info' | 'warning' | 'critical' | 'positive'
  title: string
  message: string
}

/* ---------- Open Finance ---------- */
export interface BankAccount {
  id: string
  institution: string
  type: 'checking' | 'savings' | 'credit_card'
  mask: string
  balance: number
}

export interface Consent {
  id: string
  provider: string
  institution: string
  scopes: string[]
  grantedAt: string
  expiresAt: string
}

export interface ExternalTransaction {
  id: string
  accountId: string
  date: string
  description: string
  amount: number // negativo = saída
  suggestedCategory: CategoryId
  /** id do lançamento manual com o qual foi conciliado automaticamente */
  matchedTransactionId?: string
}

export interface OpenFinanceState {
  mode: 'mock' | 'sandbox'
  consents: Consent[]
  accounts: BankAccount[]
  imported: ExternalTransaction[]
  lastSync?: string
}

/* ---------- Extrato da Reserva (Pé de Meia) ---------- */
export type ReserveEntryType = 'deposit' | 'withdraw'

export interface ReserveEntry {
  id: string
  type: ReserveEntryType
  amount: number
  date: string // YYYY-MM-DD
  note: string
  createdAt: string
}
