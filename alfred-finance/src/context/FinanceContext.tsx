import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { CategoryMeta, Filters, OpenFinanceState, Profile, ReserveEntry, Theme, Transaction, TxType, WishSimulation } from '@/types'
import { DEFAULT_CATEGORIES } from '@/data/categories'
import { useLocalStorage } from '@/hooks/useLocalStorage'
import { filterTransactions } from '@/services/financeEngine'
import type { FinanceData, FinanceRepository } from '@/services/repositories/types'
import { Splash } from '@/context/AuthContext'
import { currentMonth, uid } from '@/utils/format'

interface FinanceContextValue {
  profile: Profile
  setProfile: (p: Profile) => void
  transactions: Transaction[]
  filtered: Transaction[]
  addTransaction: (t: Omit<Transaction, 'id' | 'source'>) => void
  addTransactions: (list: Omit<Transaction, 'id' | 'source'>[]) => void
  updateTransaction: (t: Transaction) => void
  removeTransaction: (id: string) => void
  removeTransactionGroup: (groupId: string) => void
  importTransactions: (t: Transaction[]) => void
  categories: CategoryMeta[]
  customCategories: CategoryMeta[]
  addCategory: (input: { label: string; color: string; kind: TxType }) => CategoryMeta
  updateCategory: (cat: CategoryMeta) => void
  removeCategory: (id: string) => void
  wishes: WishSimulation[]
  saveWish: (wish: Omit<WishSimulation, 'id' | 'createdAt' | 'updatedAt'> & { id?: string; createdAt?: string }) => WishSimulation
  removeWish: (id: string) => void
  reserveEntries: ReserveEntry[]
  addReserveEntry: (entry: Omit<ReserveEntry, 'id' | 'createdAt'>) => void
  updateReserveEntry: (entry: ReserveEntry) => void
  removeReserveEntry: (id: string) => void
  filters: Filters
  setFilters: (f: Partial<Filters>) => void
  theme: Theme
  toggleTheme: () => void
  openFinance: OpenFinanceState
  setOpenFinance: (s: OpenFinanceState) => void
  resetDemo: () => void
  storage: 'local' | 'supabase'
  syncError: string | null
  clearSyncError: () => void
}

const Ctx = createContext<FinanceContextValue | null>(null)

const DEFAULT_FILTERS: Filters = {
  month: currentMonth(),
  dateMode: 'month',
  category: 'all',
  type: 'all',
  recurrence: 'all',
  search: '',
}

export function FinanceProvider({ repo, children }: { repo: FinanceRepository; children: ReactNode }) {
  const [data, setData] = useState<FinanceData | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [syncError, setSyncError] = useState<string | null>(null)
  const [theme, setTheme] = useLocalStorage<Theme>('alfred:theme', 'dark')
  const [filters, setFiltersState] = useState<Filters>(DEFAULT_FILTERS)

  useEffect(() => {
    let alive = true
    repo.load().then((d) => alive && setData(d)).catch((e: Error) => alive && setLoadError(e.message))
    return () => { alive = false }
  }, [repo])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  const setFilters = useCallback((f: Partial<Filters>) => setFiltersState((p) => ({ ...p, ...f })), [])

  /** Atualização otimista: a UI muda na hora, a gravação ocorre em segundo plano. */
  const persist = useCallback((job: Promise<unknown>) => {
    job.catch((e: Error) => setSyncError(e.message))
  }, [])

  const value = useMemo<FinanceContextValue | null>(() => {
    if (!data) return null
    const patch = (p: Partial<FinanceData>) => setData((d) => (d ? { ...d, ...p } : d))
    const savedCustom = data.customCategories ?? []
    const defaultIds = new Set(DEFAULT_CATEGORIES.map((d) => d.id))
    const overrideMap = new Map(savedCustom.filter((c) => defaultIds.has(c.id)).map((c) => [c.id, c]))
    const mergedDefaults: CategoryMeta[] = DEFAULT_CATEGORIES.map((d) => {
      const ov = overrideMap.get(d.id)
      return ov
        ? { ...d, label: ov.label, color: ov.color, kind: ov.kind, custom: false, customized: true }
        : d
    })
    const customCategories: CategoryMeta[] = savedCustom
      .filter((c) => !defaultIds.has(c.id))
      .map((c) => ({ ...c, custom: true }))
    const categories = [...mergedDefaults, ...customCategories]

    return {
      profile: data.profile,
      setProfile: (p) => { patch({ profile: p }); persist(repo.saveProfile(p)) },
      transactions: data.transactions,
      filtered: filterTransactions(data.transactions, filters),
      addTransaction: (t) => {
        const tx: Transaction = { ...t, id: uid(), source: 'manual' }
        setData((d) => d && { ...d, transactions: [...d.transactions, tx] })
        persist(repo.upsertTransactions([tx]))
      },
      addTransactions: (list) => {
        if (!list.length) return
        const created = list.map<Transaction>((t) => ({ ...t, id: uid(), source: 'manual' }))
        setData((d) => d && { ...d, transactions: [...d.transactions, ...created] })
        persist(repo.upsertTransactions(created))
      },
      updateTransaction: (t) => {
        setData((d) => d && { ...d, transactions: d.transactions.map((x) => (x.id === t.id ? t : x)) })
        persist(repo.upsertTransactions([t]))
      },
      removeTransaction: (id) => {
        setData((d) => d && { ...d, transactions: d.transactions.filter((x) => x.id !== id) })
        persist(repo.deleteTransaction(id))
      },
      removeTransactionGroup: (groupId) => {
        setData((d) => d && { ...d, transactions: d.transactions.filter((x) => x.installmentGroupId !== groupId) })
        persist(repo.deleteTransactionGroup(groupId))
      },
      importTransactions: (t) => {
        setData((d) => d && { ...d, transactions: [...d.transactions, ...t] })
        persist(repo.upsertTransactions(t))
      },
      categories,
      customCategories,
      addCategory: ({ label, color, kind }) => {
        const cat: CategoryMeta = { id: `cat-${uid().slice(0, 8)}`, label: label.trim(), color, kind, custom: true }
        setData((d) => d && { ...d, customCategories: [...d.customCategories, cat] })
        persist(repo.upsertCategory(cat))
        return cat
      },
      updateCategory: (cat) => {
        const normalized: CategoryMeta = { ...cat, label: cat.label.trim() }
        setData((d) => {
          if (!d) return d
          const exists = d.customCategories.some((c) => c.id === normalized.id)
          const next = exists
            ? d.customCategories.map((c) => (c.id === normalized.id ? normalized : c))
            : [...d.customCategories, normalized]
          return { ...d, customCategories: next }
        })
        persist(repo.upsertCategory(normalized))
      },
      removeCategory: (id) => {
        setData((d) => d && { ...d, customCategories: d.customCategories.filter((c) => c.id !== id) })
        persist(repo.deleteCategory(id))
      },
      wishes: data.wishes ?? [],
      saveWish: (input) => {
        const now = new Date().toISOString()
        const wish: WishSimulation = {
          ...input,
          id: input.id ?? uid(),
          label: input.label.trim(),
          createdAt: input.createdAt ?? now,
          updatedAt: now,
        }
        setData((d) => {
          if (!d) return d
          const next = [wish, ...(d.wishes ?? []).filter((w) => w.id !== wish.id)]
          return { ...d, wishes: next }
        })
        persist(repo.upsertWish(wish))
        return wish
      },
      removeWish: (id) => {
        setData((d) => d && { ...d, wishes: (d.wishes ?? []).filter((w) => w.id !== id) })
        persist(repo.deleteWish(id))
      },
      reserveEntries: data.reserveEntries ?? [],
      addReserveEntry: (input) => {
        const entry: ReserveEntry = { ...input, id: uid(), note: input.note.trim(), createdAt: new Date().toISOString() }
        const signed = entry.type === 'deposit' ? entry.amount : -entry.amount
        const nextReserve = Math.max(0, Math.round((data.profile.reserveCurrent + signed) * 100) / 100)
        const nextProfile = { ...data.profile, reserveCurrent: nextReserve }
        const sortDesc = (list: ReserveEntry[]) =>
          [...list].sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1))
        setData((d) => d && {
          ...d,
          profile: nextProfile,
          reserveEntries: sortDesc([entry, ...(d.reserveEntries ?? [])]),
        })
        persist(Promise.all([repo.upsertReserveEntry(entry), repo.saveProfile(nextProfile)]))
      },
      updateReserveEntry: (updated) => {
        const prev = (data.reserveEntries ?? []).find((r) => r.id === updated.id)
        const prevSigned = prev ? (prev.type === 'deposit' ? prev.amount : -prev.amount) : 0
        const nextSigned = updated.type === 'deposit' ? updated.amount : -updated.amount
        const delta = nextSigned - prevSigned
        const nextReserve = Math.max(0, Math.round((data.profile.reserveCurrent + delta) * 100) / 100)
        const nextProfile = { ...data.profile, reserveCurrent: nextReserve }
        const clean: ReserveEntry = { ...updated, note: updated.note.trim() }
        const sortDesc = (list: ReserveEntry[]) =>
          [...list].sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1))
        setData((d) => d && {
          ...d,
          profile: nextProfile,
          reserveEntries: sortDesc((d.reserveEntries ?? []).map((r) => (r.id === clean.id ? clean : r))),
        })
        persist(Promise.all([repo.upsertReserveEntry(clean), repo.saveProfile(nextProfile)]))
      },
      removeReserveEntry: (id) => {
        const prev = (data.reserveEntries ?? []).find((r) => r.id === id)
        const prevSigned = prev ? (prev.type === 'deposit' ? prev.amount : -prev.amount) : 0
        const nextReserve = Math.max(0, Math.round((data.profile.reserveCurrent - prevSigned) * 100) / 100)
        const nextProfile = { ...data.profile, reserveCurrent: nextReserve }
        setData((d) => d && {
          ...d,
          profile: nextProfile,
          reserveEntries: (d.reserveEntries ?? []).filter((r) => r.id !== id),
        })
        persist(Promise.all([repo.deleteReserveEntry(id), repo.saveProfile(nextProfile)]))
      },
      filters, setFilters, theme,
      toggleTheme: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')),
      openFinance: data.openFinance,
      setOpenFinance: (s) => { patch({ openFinance: s }); persist(repo.saveOpenFinance(s)) },
      resetDemo: () => { repo.reset().then(setData).catch((e: Error) => setSyncError(e.message)) },
      storage: repo.kind, syncError, clearSyncError: () => setSyncError(null),
    }
  }, [data, filters, theme, syncError, repo, persist, setFilters, setTheme])

  if (loadError) return <Splash text={`Não foi possível carregar seus dados: ${loadError}`} />
  if (!value) return <Splash />
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useFinance() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useFinance deve ser usado dentro de <FinanceProvider>')
  return v
}
