import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type {
  CategoryMeta, Filters, InvestmentAsset, InvestmentMovement, OpenFinanceState,
  Profile, ReserveEntry, Theme, Transaction, TxStatus, TxType, WishSimulation,
} from '@/types'
import { DEFAULT_CATEGORIES } from '@/data/categories'
import { useLocalStorage } from '@/hooks/useLocalStorage'
import { filterTransactions, reconcileFixedExpenseTransactions } from '@/services/financeEngine'
import type { FinanceData, FinanceRepository } from '@/services/repositories/types'
import { Splash } from '@/context/AuthContext'
import { currentMonth, todayISO, uid } from '@/utils/format'

const round2 = (n: number) => Math.round(n * 100) / 100
const round4 = (n: number) => Math.round(n * 10000) / 10000
const round6 = (n: number) => Math.round(n * 1000000) / 1000000
const signedImpact = (t: Pick<Transaction, 'type' | 'amount' | 'status'>) =>
  t.status === 'paid' ? (t.type === 'income' ? t.amount : -t.amount) : 0

export interface SettlePatch {
  id: string
  status: TxStatus
  paidAt?: string
  amount?: number
}

interface FinanceContextValue {
  profile: Profile
  setProfile: (p: Profile) => void
  transactions: Transaction[]
  filtered: Transaction[]
  addTransaction: (t: Omit<Transaction, 'id' | 'source'>) => void
  addTransactions: (list: Omit<Transaction, 'id' | 'source'>[]) => void
  updateTransaction: (t: Transaction) => void
  settleTransactions: (items: SettlePatch[]) => void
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
  addReserveEntry: (entry: Omit<ReserveEntry, 'id' | 'createdAt'>, options?: { adjustBalance?: boolean }) => void
  updateReserveEntry: (entry: ReserveEntry) => void
  removeReserveEntry: (id: string) => void
  reconcileReserve: (mode: 'sync_balance' | 'record_adjustment') => void
  investments: InvestmentAsset[]
  investmentMovements: InvestmentMovement[]
  saveInvestment: (
    asset: Omit<InvestmentAsset, 'id' | 'createdAt' | 'updatedAt'> & { id?: string; createdAt?: string },
  ) => InvestmentAsset
  removeInvestment: (id: string) => void
  addInvestmentMovement: (mov: Omit<InvestmentMovement, 'id' | 'createdAt'>) => void
  removeInvestmentMovement: (id: string) => void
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
  status: 'all',
  search: '',
  source: 'all',
  wishId: 'all',
}

export function FinanceProvider({ repo, children }: { repo: FinanceRepository; children: ReactNode }) {
  const [data, setData] = useState<FinanceData | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [syncError, setSyncError] = useState<string | null>(null)
  const [theme, setTheme] = useLocalStorage<Theme>('alfred:theme', 'dark')
  const [filters, setFiltersState] = useState<Filters>(DEFAULT_FILTERS)

  /** Atualização otimista: a UI muda na hora, a gravação ocorre em segundo plano. */
  const persist = useCallback((job: Promise<unknown>) => {
    job.catch((e: Error) => setSyncError(e.message))
  }, [])

  const applyInitialBackfill = useCallback((loaded: FinanceData): FinanceData => {
    if (!loaded.profile.fixedExpenses.length) return loaded
    const diff = reconcileFixedExpenseTransactions(
      loaded.transactions,
      loaded.profile.fixedExpenses,
      loaded.profile.fixedExpenses,
      { horizonMonths: 12, onlyMissingGroups: true },
    )
    if (diff.toUpsert.length > 0) {
      persist(repo.upsertTransactions(diff.toUpsert))
      return { ...loaded, transactions: diff.nextTransactions }
    }
    return loaded
  }, [persist, repo])

  useEffect(() => {
    let alive = true
    repo.load()
      .then((d) => alive && setData(applyInitialBackfill(d)))
      .catch((e: Error) => alive && setLoadError(e.message))
    return () => { alive = false }
  }, [repo, applyInitialBackfill])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  const setFilters = useCallback((f: Partial<Filters>) => setFiltersState((p) => ({ ...p, ...f })), [])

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
      setProfile: (p) => {
        const cleanProfile: Profile = { ...p, estimates: {} }
        const diff = reconcileFixedExpenseTransactions(
          data.transactions,
          data.profile.fixedExpenses,
          cleanProfile.fixedExpenses,
          { horizonMonths: 12 },
        )
        patch({ profile: cleanProfile, transactions: diff.nextTransactions })
        persist((async () => {
          await repo.saveProfile(cleanProfile)
          if (diff.toUpsert.length) await repo.upsertTransactions(diff.toUpsert)
          if (diff.toDeleteIds.length) await repo.deleteTransactions(diff.toDeleteIds)
        })())
      },
      transactions: data.transactions,
      filtered: filterTransactions(data.transactions, filters),
      addTransaction: (t) => {
        const today = todayISO()
        const tx: Transaction = {
          ...t,
          id: uid(),
          source: 'manual',
          paidAt: t.status === 'paid' ? (t.paidAt ?? today) : undefined,
        }
        const delta = round2(signedImpact(tx))
        const nextProfile = delta !== 0
          ? { ...data.profile, currentBalance: round2(data.profile.currentBalance + delta) }
          : data.profile
        setData((d) => d && { ...d, profile: nextProfile, transactions: [...d.transactions, tx] })
        persist(
          delta !== 0
            ? Promise.all([repo.upsertTransactions([tx]), repo.saveProfile(nextProfile)])
            : repo.upsertTransactions([tx]),
        )
      },
      addTransactions: (list) => {
        if (!list.length) return
        const today = todayISO()
        const created = list.map<Transaction>((t) => ({
          ...t,
          id: uid(),
          source: 'manual',
          paidAt: t.status === 'paid' ? (t.paidAt ?? today) : undefined,
        }))
        const delta = round2(created.reduce((acc, tx) => acc + signedImpact(tx), 0))
        const nextProfile = delta !== 0
          ? { ...data.profile, currentBalance: round2(data.profile.currentBalance + delta) }
          : data.profile
        setData((d) => d && { ...d, profile: nextProfile, transactions: [...d.transactions, ...created] })
        persist(
          delta !== 0
            ? Promise.all([repo.upsertTransactions(created), repo.saveProfile(nextProfile)])
            : repo.upsertTransactions(created),
        )
      },
      updateTransaction: (t) => {
        const prev = data.transactions.find((x) => x.id === t.id)
        const today = todayISO()
        const next: Transaction = {
          ...t,
          paidAt: t.status === 'paid' ? (t.paidAt ?? prev?.paidAt ?? today) : undefined,
        }
        const delta = round2(signedImpact(next) - (prev ? signedImpact(prev) : 0))
        const nextProfile = delta !== 0
          ? { ...data.profile, currentBalance: round2(data.profile.currentBalance + delta) }
          : data.profile
        setData((d) => d && {
          ...d,
          profile: nextProfile,
          transactions: d.transactions.map((x) => (x.id === next.id ? next : x)),
        })
        persist(
          delta !== 0
            ? Promise.all([repo.upsertTransactions([next]), repo.saveProfile(nextProfile)])
            : repo.upsertTransactions([next]),
        )
      },
      settleTransactions: (items) => {
        if (!items.length) return
        const today = todayISO()
        const patchMap = new Map(items.map((i) => [i.id, i]))
        const updated: Transaction[] = []
        let delta = 0
        const nextTxs = data.transactions.map((tx) => {
          const patch = patchMap.get(tx.id)
          if (!patch) return tx
          const next: Transaction = {
            ...tx,
            status: patch.status,
            amount: patch.amount !== undefined ? patch.amount : tx.amount,
            paidAt: patch.status === 'paid' ? (patch.paidAt ?? tx.paidAt ?? today) : undefined,
          }
          delta += signedImpact(next) - signedImpact(tx)
          updated.push(next)
          return next
        })
        if (!updated.length) return
        const roundedDelta = round2(delta)
        const nextProfile = roundedDelta !== 0
          ? { ...data.profile, currentBalance: round2(data.profile.currentBalance + roundedDelta) }
          : data.profile
        setData((d) => d && { ...d, profile: nextProfile, transactions: nextTxs })
        persist(
          roundedDelta !== 0
            ? Promise.all([repo.upsertTransactions(updated), repo.saveProfile(nextProfile)])
            : repo.upsertTransactions(updated),
        )
      },
      removeTransaction: (id) => {
        const prev = data.transactions.find((x) => x.id === id)
        const delta = prev ? round2(-signedImpact(prev)) : 0
        const nextProfile = delta !== 0
          ? { ...data.profile, currentBalance: round2(data.profile.currentBalance + delta) }
          : data.profile
        setData((d) => d && {
          ...d,
          profile: nextProfile,
          transactions: d.transactions.filter((x) => x.id !== id),
        })
        persist(
          delta !== 0
            ? Promise.all([repo.deleteTransaction(id), repo.saveProfile(nextProfile)])
            : repo.deleteTransaction(id),
        )
      },
      removeTransactionGroup: (groupId) => {
        const removed = data.transactions.filter((x) => x.installmentGroupId === groupId)
        const delta = round2(removed.reduce((acc, t) => acc - signedImpact(t), 0))
        const nextProfile = delta !== 0
          ? { ...data.profile, currentBalance: round2(data.profile.currentBalance + delta) }
          : data.profile
        setData((d) => d && {
          ...d,
          profile: nextProfile,
          transactions: d.transactions.filter((x) => x.installmentGroupId !== groupId),
        })
        persist(
          delta !== 0
            ? Promise.all([repo.deleteTransactionGroup(groupId), repo.saveProfile(nextProfile)])
            : repo.deleteTransactionGroup(groupId),
        )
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
        setData((d) =>
          d && {
            ...d,
            wishes: (d.wishes ?? []).filter((w) => w.id !== id),
            transactions: d.transactions.map((t) =>
              t.wishId === id ? { ...t, wishId: undefined, wishItemId: undefined } : t,
            ),
            openFinance: {
              ...d.openFinance,
              imported: d.openFinance.imported.map((e) =>
                e.wishId === id ? { ...e, wishId: undefined, wishItemId: undefined } : e,
              ),
            },
          },
        )
        persist(repo.deleteWish(id))
      },
      reserveEntries: data.reserveEntries ?? [],
      addReserveEntry: (input, options) => {
        const adjustBalance = options?.adjustBalance ?? true
        const entry: ReserveEntry = {
          ...input,
          id: uid(),
          note: input.note.trim(),
          source: input.source ?? 'manual',
          createdAt: new Date().toISOString(),
        }
        const sortDesc = (list: ReserveEntry[]) =>
          [...list].sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1))
        if (!adjustBalance) {
          setData((d) => d && {
            ...d,
            reserveEntries: sortDesc([entry, ...(d.reserveEntries ?? [])]),
          })
          persist(repo.upsertReserveEntry(entry))
          return
        }
        const signed = entry.type === 'deposit' ? entry.amount : -entry.amount
        const nextReserve = Math.max(0, round2(data.profile.reserveCurrent + signed))
        const nextProfile = { ...data.profile, reserveCurrent: nextReserve }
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
        const nextReserve = Math.max(0, round2(data.profile.reserveCurrent + delta))
        const nextProfile = { ...data.profile, reserveCurrent: nextReserve }
        const clean: ReserveEntry = {
          ...updated,
          note: updated.note.trim(),
          source: updated.source ?? prev?.source ?? 'manual',
        }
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
        const nextReserve = Math.max(0, round2(data.profile.reserveCurrent - prevSigned))
        const nextProfile = { ...data.profile, reserveCurrent: nextReserve }
        setData((d) => d && {
          ...d,
          profile: nextProfile,
          reserveEntries: (d.reserveEntries ?? []).filter((r) => r.id !== id),
        })
        persist(Promise.all([repo.deleteReserveEntry(id), repo.saveProfile(nextProfile)]))
      },
      reconcileReserve: (mode) => {
        const entries = data.reserveEntries ?? []
        const deposited = entries.filter((e) => e.type === 'deposit').reduce((a, e) => a + e.amount, 0)
        const withdrawn = entries.filter((e) => e.type === 'withdraw').reduce((a, e) => a + e.amount, 0)
        const ledgerNet = Math.max(0, round2(deposited - withdrawn))
        const diff = round2(data.profile.reserveCurrent - ledgerNet)
        if (Math.abs(diff) < 0.01) return
        if (mode === 'sync_balance') {
          const nextProfile = { ...data.profile, reserveCurrent: ledgerNet }
          patch({ profile: nextProfile })
          persist(repo.saveProfile(nextProfile))
          return
        }
        const entry: ReserveEntry = {
          id: uid(),
          type: diff > 0 ? 'deposit' : 'withdraw',
          amount: Math.abs(diff),
          date: todayISO(),
          note: 'Ajuste de conciliação',
          source: 'manual',
          createdAt: new Date().toISOString(),
        }
        const sortDesc = (list: ReserveEntry[]) =>
          [...list].sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1))
        setData((d) => d && {
          ...d,
          reserveEntries: sortDesc([entry, ...(d.reserveEntries ?? [])]),
        })
        persist(repo.upsertReserveEntry(entry))
      },
      investments: data.investments ?? [],
      investmentMovements: data.investmentMovements ?? [],
      saveInvestment: (input) => {
        const now = new Date().toISOString()
        const isNew = !input.id
        const inv = Math.max(0, round2(input.investedAmount))
        const qty = Math.max(0, round6(input.quantity ?? 0))
        const unit = Math.max(0, round4(input.unitPrice ?? 0))
        const rawCur = Math.max(0, round2(input.currentValue))
        const cur = qty > 0 && unit > 0 ? round2(qty * unit) : rawCur === 0 && inv > 0 ? inv : rawCur
        const asset: InvestmentAsset = {
          ...input,
          id: input.id ?? uid(),
          name: input.name.trim(),
          ticker: input.ticker.trim().toUpperCase(),
          institution: input.institution.trim(),
          notes: input.notes.trim(),
          investedAmount: inv,
          currentValue: cur,
          quantity: qty,
          unitPrice: unit,
          expectedYieldPct: Math.max(0, input.expectedYieldPct),
          source: input.source ?? 'manual',
          createdAt: input.createdAt ?? now,
          updatedAt: now,
        }
        const initMov: InvestmentMovement | null =
          isNew && asset.investedAmount > 0
            ? {
                id: uid(),
                investmentId: asset.id,
                type: 'deposit',
                amount: asset.investedAmount,
                date: todayISO(),
                note: 'Aporte inicial',
                source: 'manual',
                createdAt: now,
              }
            : null
        const sortAssets = (list: InvestmentAsset[]) =>
          [...list].sort((a, b) => b.currentValue - a.currentValue)
        const sortMovs = (list: InvestmentMovement[]) =>
          [...list].sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1))
        setData((d) => {
          if (!d) return d
          return {
            ...d,
            investments: sortAssets([asset, ...(d.investments ?? []).filter((a) => a.id !== asset.id)]),
            investmentMovements: initMov
              ? sortMovs([initMov, ...(d.investmentMovements ?? [])])
              : (d.investmentMovements ?? []),
          }
        })
        persist((async () => {
          await repo.upsertInvestment(asset)
          if (initMov) await repo.upsertInvestmentMovement(initMov)
        })())
        return asset
      },
      removeInvestment: (id) => {
        setData((d) => d && {
          ...d,
          investments: (d.investments ?? []).filter((a) => a.id !== id),
          investmentMovements: (d.investmentMovements ?? []).filter((m) => m.investmentId !== id),
        })
        persist(repo.deleteInvestment(id))
      },
      addInvestmentMovement: (input) => {
        const asset = (data.investments ?? []).find((a) => a.id === input.investmentId)
        if (!asset) return
        const now = new Date().toISOString()
        const amt = Math.max(0, round2(input.amount))
        if (!(amt > 0)) return
        const mov: InvestmentMovement = {
          ...input,
          id: uid(),
          amount: amt,
          note: input.note.trim(),
          source: input.source ?? 'manual',
          createdAt: now,
        }
        let nextInvested = asset.investedAmount
        let nextCurrent = asset.currentValue
        let nextQty = asset.quantity ?? 0
        const unit = asset.unitPrice ?? 0
        if (mov.type === 'deposit') {
          nextInvested = round2(asset.investedAmount + amt)
          nextCurrent = round2(asset.currentValue + amt)
          if (unit > 0) nextQty = round6(nextQty + amt / unit)
        } else if (mov.type === 'yield') {
          nextCurrent = round2(asset.currentValue + amt)
        } else {
          nextCurrent = Math.max(0, round2(asset.currentValue - amt))
          const ratio = asset.currentValue > 0 ? nextCurrent / asset.currentValue : 0
          nextInvested = Math.max(0, round2(asset.investedAmount * ratio))
          if (nextQty > 0) nextQty = Math.max(0, round6(nextQty * ratio))
        }
        const nextAsset: InvestmentAsset = {
          ...asset,
          investedAmount: nextInvested,
          currentValue: nextCurrent,
          quantity: nextQty,
          updatedAt: now,
        }
        const sortAssets = (list: InvestmentAsset[]) =>
          [...list].sort((a, b) => b.currentValue - a.currentValue)
        const sortMovs = (list: InvestmentMovement[]) =>
          [...list].sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1))
        setData((d) => d && {
          ...d,
          investments: sortAssets((d.investments ?? []).map((a) => (a.id === nextAsset.id ? nextAsset : a))),
          investmentMovements: sortMovs([mov, ...(d.investmentMovements ?? [])]),
        })
        persist(Promise.all([repo.upsertInvestment(nextAsset), repo.upsertInvestmentMovement(mov)]))
      },
      removeInvestmentMovement: (id) => {
        const mov = (data.investmentMovements ?? []).find((m) => m.id === id)
        if (!mov) return
        const asset = (data.investments ?? []).find((a) => a.id === mov.investmentId)
        const now = new Date().toISOString()
        let nextAsset: InvestmentAsset | null = null
        if (asset) {
          let nextInvested = asset.investedAmount
          let nextCurrent = asset.currentValue
          let nextQty = asset.quantity ?? 0
          const unit = asset.unitPrice ?? 0
          if (mov.type === 'deposit') {
            nextCurrent = Math.max(0, round2(asset.currentValue - mov.amount))
            nextInvested = Math.max(0, round2(asset.investedAmount - mov.amount))
            if (unit > 0 && nextQty > 0) nextQty = Math.max(0, round6(nextQty - mov.amount / unit))
          } else if (mov.type === 'yield') {
            nextCurrent = Math.max(0, round2(asset.currentValue - mov.amount))
          } else {
            nextCurrent = round2(asset.currentValue + mov.amount)
            nextInvested = round2(asset.investedAmount + mov.amount)
            if (unit > 0) nextQty = round6(nextQty + mov.amount / unit)
          }
          nextAsset = {
            ...asset,
            investedAmount: nextInvested,
            currentValue: nextCurrent,
            quantity: nextQty,
            updatedAt: now,
          }
        }
        const sortAssets = (list: InvestmentAsset[]) =>
          [...list].sort((a, b) => b.currentValue - a.currentValue)
        setData((d) => d && {
          ...d,
          investments: nextAsset
            ? sortAssets((d.investments ?? []).map((a) => (a.id === nextAsset!.id ? nextAsset! : a)))
            : (d.investments ?? []),
          investmentMovements: (d.investmentMovements ?? []).filter((m) => m.id !== id),
        })
        persist(
          nextAsset
            ? Promise.all([repo.deleteInvestmentMovement(id), repo.upsertInvestment(nextAsset)])
            : repo.deleteInvestmentMovement(id),
        )
      },
      filters, setFilters, theme,
      toggleTheme: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')),
      openFinance: data.openFinance,
      setOpenFinance: (s) => { patch({ openFinance: s }); persist(repo.saveOpenFinance(s)) },
      resetDemo: () => { repo.reset().then((d) => setData(applyInitialBackfill(d))).catch((e: Error) => setSyncError(e.message)) },
      storage: repo.kind, syncError, clearSyncError: () => setSyncError(null),
    }
  }, [data, filters, theme, syncError, repo, persist, applyInitialBackfill, setFilters, setTheme])

  if (loadError) return <Splash text={`Não foi possível carregar seus dados: ${loadError}`} />
  if (!value) return <Splash />
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useFinance() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useFinance deve ser usado dentro de <FinanceProvider>')
  return v
}
