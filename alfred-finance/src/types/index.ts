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
  fixedExpenseId?: string
  paymentMethod: PaymentMethod
  status: TxStatus
  paidAt?: string // YYYY-MM-DD (data efetiva de pagamento/recebimento)
  source: TxSource
  externalId?: string // id no provedor Open Finance (conciliação)
  wishId?: string
  wishItemId?: string
}

export interface FixedExpense {
  id: string
  type?: TxType // 'expense' (padrão) ou 'income'
  name: string
  amount: number
  category: CategoryId
  dueDay?: number // dia de vencimento (1–31, padrão 10)
}

export type InvestmentModality =
  | 'cdb' | 'tesouro_selic' | 'tesouro_ipca' | 'lci_lca'
  | 'fii' | 'stocks' | 'savings' | 'other'

export type ReserveLiquidityModality = 'cdb' | 'tesouro_selic' | 'savings' | 'other'

export interface Profile {
  name: string
  monthlyIncome: number
  fixedExpenses: FixedExpense[]
  /** Campo legado mantido por compatibilidade de schema; gastos variáveis agora vêm da planilha. */
  estimates?: Partial<Record<CategoryId, number>>
  reserveGoal: number
  reserveCurrent: number
  reserveMonthlyContribution?: number
  reserveModality?: InvestmentModality
  reserveYieldPct?: number
  reserveSource?: TxSource
  reserveAccountId?: string
  reserveSyncedAt?: string
  /** Saldo atual em conta (ponto de partida das projeções) */
  currentBalance: number
  balanceSource?: TxSource
  balanceSyncedAt?: string
}

export type StatusFilter = 'all' | 'pending' | 'overdue' | 'future' | 'paid'

export interface Filters {
  month: string // YYYY-MM
  dateMode: 'month' | 'range'
  dateRange?: { start: string; end: string } // YYYY-MM-DD
  category: CategoryId | 'all'
  type: TxType | 'all'
  recurrence: Recurrence | 'all'
  status: StatusFilter
  search: string
  source?: TxSource | 'all'
  wishId?: string | 'all' | 'linked' | 'unlinked'
}

export type Theme = 'dark' | 'light'

/* ---------- Simulador ---------- */
export type WishKind = 'car' | 'moto' | 'equipment' | 'home' | 'other'
export type WishPaymentMode = 'cash' | 'installment' | 'financed'

export interface WishItem {
  id: string
  label: string
  amount: number
  note?: string
}

export interface WishInput {
  label: string
  kind: WishKind
  paymentMode?: WishPaymentMode
  price: number
  items?: WishItem[]
  cashDiscountPct?: number // desconto % quando pago à vista
  oneTimeExtras?: number // frete, instalação, documentação, imprevistos
  downPayment: number
  installments: number
  monthlyInterestPct: number // 0 = sem juros
  insuranceMonthly: number
  maintenanceMonthly: number
  taxesYearly: number // IPVA/documentação ou anuidade estimada por ano
  startMonth: string // YYYY-MM
}

export type Verdict = 'go' | 'caution' | 'no'

export interface WishResult {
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
  monthlyImpact: number // parcela (durante o prazo) + recorrentes
  effectiveAnnualRatePct: number
  payoffMonthLabel: string | null
  projectedCashAtStart: number
  reserveUsed: number
  reserveUsedPct: number
  reserveAfterUpfront: number
  upfrontShortfall: number
  monthsToBuyCash: number | null
  safeMonthlySaving: number
  incomeUsed: number
  baselineMonthly: number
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
  paymentMode: WishPaymentMode
  installments: number
  downPayment: number
  upfrontNeeded: number
  installmentValue: number
  totalPaid: number
  savingsVsCurrent: number
  monthlyImpact: number
  commitmentAfter: number
  verdict: Verdict
  patch: Partial<WishInput>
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
  wishId?: string
  wishItemId?: string
}

export interface OpenFinanceState {
  mode: 'mock' | 'sandbox'
  consents: Consent[]
  accounts: BankAccount[]
  imported: ExternalTransaction[]
  lastSync?: string
}

export interface ExternalReserveSnapshot {
  accountId: string
  institution: string
  balance: number
  modality?: InvestmentModality
  yieldPct?: number
  syncedAt: string
}

export interface ExternalReserveMovement {
  id: string
  accountId: string
  type: ReserveEntryType
  amount: number
  date: string
  description: string
}

export interface ExternalInvestmentPosition {
  id: string
  accountId?: string
  name: string
  ticker: string
  assetClass: AssetClass
  institution: string
  investedAmount: number
  currentValue: number
  quantity?: number
  unitPrice?: number
  expectedYieldPct?: number
  syncedAt: string
}

/* ---------- Extrato da Reserva (Pé de Meia) ---------- */
export type ReserveEntryType = 'deposit' | 'withdraw'

export interface ReserveEntry {
  id: string
  type: ReserveEntryType
  amount: number
  date: string // YYYY-MM-DD
  note: string
  modality?: ReserveLiquidityModality
  source?: TxSource
  externalId?: string
  accountId?: string
  createdAt: string
}

/* ---------- Carteira de Investimentos ---------- */
export type AssetClass =
  | 'fixed_income'
  | 'stocks'
  | 'fiis'
  | 'crypto'
  | 'etf'
  | 'international'
  | 'other'

export interface InvestmentAsset {
  id: string
  name: string
  ticker: string
  assetClass: AssetClass
  institution: string
  investedAmount: number
  currentValue: number
  quantity?: number
  unitPrice?: number
  expectedYieldPct: number
  notes: string
  source?: TxSource
  externalId?: string
  accountId?: string
  syncedAt?: string
  createdAt: string
  updatedAt: string
}

export type InvestmentMovementType = 'deposit' | 'withdraw' | 'yield'

export interface InvestmentMovement {
  id: string
  investmentId: string
  type: InvestmentMovementType
  amount: number
  date: string // YYYY-MM-DD
  note: string
  source?: TxSource
  externalId?: string
  createdAt: string
}
