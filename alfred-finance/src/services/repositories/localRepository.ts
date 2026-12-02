import { buildSeedTransactions, seedProfile } from '@/data/seed'
import { emptyOpenFinance } from '@/services/openFinanceService'
import type { CategoryMeta, OpenFinanceState, Profile, ReserveEntry, Transaction, WishSimulation } from '@/types'
import type { FinanceData, FinanceRepository } from './types'

const K = {
  profile: 'alfred:profile',
  tx: 'alfred:transactions',
  of: 'alfred:open-finance',
  cat: 'alfred:categories',
  wish: 'alfred:wishes',
  reserve: 'alfred:reserve-entries',
}

function read<T>(key: string, fallback: () => T): T {
  try {
    const raw = localStorage.getItem(key)
    if (raw) return JSON.parse(raw) as T
  } catch { /* JSON corrompido */ }
  return fallback()
}
const write = (key: string, v: unknown) => localStorage.setItem(key, JSON.stringify(v))

const sortReserve = (list: ReserveEntry[]) =>
  [...list].sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1))

const demo = (): FinanceData => ({
  profile: seedProfile,
  transactions: buildSeedTransactions(),
  openFinance: emptyOpenFinance,
  customCategories: [],
  wishes: [],
  reserveEntries: [],
})

export const localRepository: FinanceRepository = {
  kind: 'local',
  async load() {
    return {
      profile: read<Profile>(K.profile, () => seedProfile),
      transactions: read<Transaction[]>(K.tx, buildSeedTransactions),
      openFinance: read<OpenFinanceState>(K.of, () => emptyOpenFinance),
      customCategories: read<CategoryMeta[]>(K.cat, () => []),
      wishes: read<WishSimulation[]>(K.wish, () => []),
      reserveEntries: sortReserve(read<ReserveEntry[]>(K.reserve, () => [])),
    }
  },
  async saveProfile(p) { write(K.profile, p) },
  async upsertTransactions(txs) {
    const all = read<Transaction[]>(K.tx, buildSeedTransactions)
    const map = new Map(all.map((t) => [t.id, t]))
    txs.forEach((t) => map.set(t.id, t))
    write(K.tx, [...map.values()])
  },
  async deleteTransaction(id) {
    write(K.tx, read<Transaction[]>(K.tx, buildSeedTransactions).filter((t) => t.id !== id))
  },
  async deleteTransactions(ids) {
    if (!ids.length) return
    const set = new Set(ids)
    write(K.tx, read<Transaction[]>(K.tx, buildSeedTransactions).filter((t) => !set.has(t.id)))
  },
  async deleteTransactionGroup(groupId) {
    write(K.tx, read<Transaction[]>(K.tx, buildSeedTransactions).filter((t) => t.installmentGroupId !== groupId))
  },
  async upsertCategory(cat) {
    const all = read<CategoryMeta[]>(K.cat, () => [])
    const map = new Map(all.map((c) => [c.id, c]))
    map.set(cat.id, cat)
    write(K.cat, [...map.values()])
  },
  async deleteCategory(id) {
    write(K.cat, read<CategoryMeta[]>(K.cat, () => []).filter((c) => c.id !== id))
  },
  async upsertWish(wish) {
    const all = read<WishSimulation[]>(K.wish, () => [])
    const next = [wish, ...all.filter((w) => w.id !== wish.id)].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
    write(K.wish, next)
  },
  async deleteWish(id) {
    write(K.wish, read<WishSimulation[]>(K.wish, () => []).filter((w) => w.id !== id))
  },
  async upsertReserveEntry(entry) {
    const all = read<ReserveEntry[]>(K.reserve, () => [])
    const next = sortReserve([entry, ...all.filter((r) => r.id !== entry.id)])
    write(K.reserve, next)
  },
  async deleteReserveEntry(id) {
    write(K.reserve, read<ReserveEntry[]>(K.reserve, () => []).filter((r) => r.id !== id))
  },
  async saveOpenFinance(s) { write(K.of, s) },
  async reset() {
    const d = demo()
    write(K.profile, d.profile); write(K.tx, d.transactions); write(K.of, d.openFinance)
    write(K.cat, []); write(K.wish, []); write(K.reserve, [])
    return d
  },
}
