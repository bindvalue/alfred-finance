import { buildSeedTransactions, seedProfile } from '@/data/seed'
import { emptyOpenFinance } from '@/services/openFinanceService'
import type { CategoryMeta, OpenFinanceState, Profile, Transaction } from '@/types'
import type { FinanceData, FinanceRepository } from './types'

const K = {
  profile: 'alfred:profile',
  tx: 'alfred:transactions',
  of: 'alfred:open-finance',
  cat: 'alfred:categories',
}

function read<T>(key: string, fallback: () => T): T {
  try {
    const raw = localStorage.getItem(key)
    if (raw) return JSON.parse(raw) as T
  } catch { /* JSON corrompido */ }
  return fallback()
}
const write = (key: string, v: unknown) => localStorage.setItem(key, JSON.stringify(v))

const demo = (): FinanceData => ({
  profile: seedProfile,
  transactions: buildSeedTransactions(),
  openFinance: emptyOpenFinance,
  customCategories: [],
})

export const localRepository: FinanceRepository = {
  kind: 'local',
  async load() {
    return {
      profile: read<Profile>(K.profile, () => seedProfile),
      transactions: read<Transaction[]>(K.tx, buildSeedTransactions),
      openFinance: read<OpenFinanceState>(K.of, () => emptyOpenFinance),
      customCategories: read<CategoryMeta[]>(K.cat, () => []),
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
  async saveOpenFinance(s) { write(K.of, s) },
  async reset() {
    const d = demo()
    write(K.profile, d.profile); write(K.tx, d.transactions); write(K.of, d.openFinance); write(K.cat, [])
    return d
  },
}
