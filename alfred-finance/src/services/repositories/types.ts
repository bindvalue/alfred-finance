import type {
  CategoryMeta, InvestmentAsset, InvestmentMovement, OpenFinanceState,
  Profile, ReserveEntry, Transaction, WishSimulation,
} from '@/types'

export interface FinanceData {
  profile: Profile
  transactions: Transaction[]
  openFinance: OpenFinanceState
  customCategories: CategoryMeta[]
  wishes: WishSimulation[]
  reserveEntries: ReserveEntry[]
  investments: InvestmentAsset[]
  investmentMovements: InvestmentMovement[]
}

/**
 * Contrato de persistência. O app só conhece esta interface:
 * - localRepository    -> localStorage (modo demo / offline)
 * - supabaseRepository -> Postgres via Supabase (RLS por usuário)
 */
export interface FinanceRepository {
  readonly kind: 'local' | 'supabase'
  load(): Promise<FinanceData>
  saveProfile(profile: Profile): Promise<void>
  upsertTransactions(txs: Transaction[]): Promise<void>
  deleteTransaction(id: string): Promise<void>
  deleteTransactions(ids: string[]): Promise<void>
  deleteTransactionGroup(groupId: string): Promise<void>
  upsertCategory(cat: CategoryMeta): Promise<void>
  deleteCategory(id: string): Promise<void>
  upsertWish(wish: WishSimulation): Promise<void>
  deleteWish(id: string): Promise<void>
  upsertReserveEntry(entry: ReserveEntry): Promise<void>
  deleteReserveEntry(id: string): Promise<void>
  upsertInvestment(asset: InvestmentAsset): Promise<void>
  deleteInvestment(id: string): Promise<void>
  upsertInvestmentMovement(movement: InvestmentMovement): Promise<void>
  deleteInvestmentMovement(id: string): Promise<void>
  saveOpenFinance(state: OpenFinanceState): Promise<void>
  /** Restaura o estado inicial (demo no local; limpa os dados no Supabase). */
  reset(): Promise<FinanceData>
}
