import type { SupabaseClient } from '@supabase/supabase-js'
import { emptyOpenFinance } from '@/services/openFinanceService'
import type {
  AssetClass, CategoryId, CategoryMeta, ExternalTransaction, FixedExpense, InvestmentAsset,
  InvestmentModality, InvestmentMovement, InvestmentMovementType, Profile, ReserveEntry,
  ReserveLiquidityModality, Transaction, TxSource, TxType, WishSimulation,
} from '@/types'
import type { FinanceData, FinanceRepository } from './types'

/** Perfil de um usuário novo: tudo zerado (sem dados de demonstração). */
export const emptyProfile: Profile = {
  name: '', monthlyIncome: 0, currentBalance: 0, reserveGoal: 0, reserveCurrent: 0,
  reserveMonthlyContribution: 0, reserveModality: 'cdb', reserveYieldPct: 0.88,
  reserveSource: 'manual', balanceSource: 'manual',
  fixedExpenses: [], estimates: {},
}

/* ---------- mapeadores snake_case (DB) <-> camelCase (app) ---------- */
type Row = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

const txFromRow = (r: Row): Transaction => ({
  id: r.id, type: r.type, description: r.description, amount: Number(r.amount),
  category: r.category as CategoryId, date: r.date, recurrence: r.recurrence,
  installment: r.installment_total ? { current: r.installment_current, total: r.installment_total } : undefined,
  installmentGroupId: r.installment_group_id ?? undefined,
  fixedExpenseId: r.fixed_expense_id ?? undefined,
  paymentMethod: r.payment_method, status: r.status, paidAt: r.paid_at ?? undefined,
  source: r.source, externalId: r.external_id ?? undefined,
  wishId: r.wish_id ?? undefined, wishItemId: r.wish_item_id ?? undefined,
})

const txToRow = (t: Transaction, userId: string): Row => ({
  id: t.id, user_id: userId, type: t.type, description: t.description, amount: t.amount,
  category: t.category, date: t.date, recurrence: t.recurrence,
  installment_current: t.recurrence === 'installment' ? t.installment?.current ?? null : null,
  installment_total: t.recurrence === 'installment' ? t.installment?.total ?? null : null,
  installment_group_id: t.installmentGroupId ?? null,
  fixed_expense_id: t.fixedExpenseId ?? null,
  payment_method: t.paymentMethod, status: t.status,
  paid_at: t.status === 'paid' ? (t.paidAt ?? t.date) : null,
  source: t.source, external_id: t.externalId ?? null,
  wish_id: t.wishId ?? null, wish_item_id: t.wishItemId ?? null,
})

const fail = (error: { message: string } | null) => { if (error) throw new Error(error.message) }
const inList = (ids: string[]) => `(${ids.map((i) => `"${i}"`).join(',')})`

export function createSupabaseRepository(db: SupabaseClient, userId: string): FinanceRepository {
  /** Mantém a tabela igual ao conjunto enviado: upsert dos novos + apaga os removidos. */
  async function syncSet(table: string, rows: Row[], onConflict = 'user_id,id') {
    if (rows.length) fail((await db.from(table).upsert(rows, { onConflict })).error)
    const ids = rows.map((r) => r.id as string)
    const del = db.from(table).delete().eq('user_id', userId)
    fail((ids.length ? await del.not('id', 'in', inList(ids)) : await del).error)
  }

  async function load(): Promise<FinanceData> {
    const [p, fx, tx, cs, ac, im, cats, ws, re, inv, invMov] = await Promise.all([
      db.from('profiles').select('*').eq('id', userId).maybeSingle(),
      db.from('fixed_expenses').select('*').eq('user_id', userId).order('created_at'),
      db.from('transactions').select('*').eq('user_id', userId).order('date', { ascending: false }),
      db.from('of_consents').select('*').eq('user_id', userId),
      db.from('of_accounts').select('*').eq('user_id', userId),
      db.from('of_transactions').select('*').eq('user_id', userId),
      db.from('categories').select('*').eq('user_id', userId).order('created_at'),
      db.from('wish_simulations').select('*').eq('user_id', userId).order('updated_at', { ascending: false }),
      db.from('reserve_entries').select('*').eq('user_id', userId).order('date', { ascending: false }).order('created_at', { ascending: false }),
      db.from('investments').select('*').eq('user_id', userId).order('current_value', { ascending: false }).order('created_at', { ascending: false }),
      db.from('investment_movements').select('*').eq('user_id', userId).order('date', { ascending: false }).order('created_at', { ascending: false }),
    ])
    ;[p, fx, tx, cs, ac, im, cats, ws, re, inv, invMov].forEach((r) => fail(r.error))

    const profile: Profile = p.data
      ? {
          name: p.data.name, monthlyIncome: Number(p.data.monthly_income), currentBalance: Number(p.data.current_balance),
          reserveGoal: Number(p.data.reserve_goal), reserveCurrent: Number(p.data.reserve_current),
          reserveMonthlyContribution: Number(p.data.reserve_monthly_contribution ?? 0),
          reserveModality: (p.data.reserve_modality ?? 'cdb') as InvestmentModality,
          reserveYieldPct: Number(p.data.reserve_yield_pct ?? 0.88),
          reserveSource: (p.data.reserve_source ?? 'manual') as TxSource,
          reserveAccountId: p.data.reserve_account_id ?? undefined,
          reserveSyncedAt: p.data.reserve_synced_at ?? undefined,
          balanceSource: (p.data.balance_source ?? 'manual') as TxSource,
          balanceSyncedAt: p.data.balance_synced_at ?? undefined,
          estimates: {},
          fixedExpenses: (fx.data ?? []).map<FixedExpense>((f) => ({
            id: f.id,
            type: (f.type ?? 'expense') as TxType,
            name: f.name,
            amount: Number(f.amount),
            category: f.category,
            dueDay: f.due_day ?? 10,
          })),
        }
      : emptyProfile

    return {
      profile,
      transactions: (tx.data ?? []).map(txFromRow),
      customCategories: (cats.data ?? []).map<CategoryMeta>((c) => ({
        id: c.id, label: c.label, color: c.color, kind: c.kind, custom: true,
      })),
      wishes: (ws.data ?? []).map<WishSimulation>((w) => ({
        id: w.id, label: w.label, kind: w.kind, input: w.input, result: w.result, verdict: w.verdict,
        status: w.status ?? 'planning', notes: w.notes ?? '',
        createdAt: w.created_at, updatedAt: w.updated_at ?? w.created_at,
      })),
      reserveEntries: (re.data ?? []).map<ReserveEntry>((r) => ({
        id: r.id,
        type: r.type,
        amount: Number(r.amount),
        date: r.date,
        note: r.note ?? '',
        modality: (r.modality ?? undefined) as ReserveLiquidityModality | undefined,
        source: (r.source ?? 'manual') as TxSource,
        externalId: r.external_id ?? undefined,
        accountId: r.account_id ?? undefined,
        createdAt: r.created_at,
      })),
      investments: (inv.data ?? []).map<InvestmentAsset>((a) => ({
        id: a.id,
        name: a.name,
        ticker: a.ticker ?? '',
        assetClass: a.asset_class as AssetClass,
        institution: a.institution ?? '',
        investedAmount: Number(a.invested_amount),
        currentValue: Number(a.current_value),
        quantity: Number(a.quantity ?? 0),
        unitPrice: Number(a.unit_price ?? 0),
        expectedYieldPct: Number(a.expected_yield_pct),
        notes: a.notes ?? '',
        source: (a.source ?? 'manual') as TxSource,
        externalId: a.external_id ?? undefined,
        accountId: a.account_id ?? undefined,
        syncedAt: a.synced_at ?? undefined,
        createdAt: a.created_at,
        updatedAt: a.updated_at ?? a.created_at,
      })),
      investmentMovements: (invMov.data ?? []).map<InvestmentMovement>((m) => ({
        id: m.id,
        investmentId: m.investment_id,
        type: m.type as InvestmentMovementType,
        amount: Number(m.amount),
        date: m.date,
        note: m.note ?? '',
        source: (m.source ?? 'manual') as TxSource,
        externalId: m.external_id ?? undefined,
        createdAt: m.created_at,
      })),
      openFinance: {
        ...emptyOpenFinance,
        lastSync: p.data?.of_last_sync ?? undefined,
        consents: (cs.data ?? []).map((c) => ({
          id: c.id, provider: c.provider, institution: c.institution, scopes: c.scopes,
          grantedAt: c.granted_at, expiresAt: c.expires_at,
        })),
        accounts: (ac.data ?? []).map((a) => ({
          id: a.id, institution: a.institution, type: a.type, mask: a.mask, balance: Number(a.balance),
        })),
        imported: (im.data ?? []).map<ExternalTransaction>((e) => ({
          id: e.id, accountId: e.account_id, date: e.date, description: e.description, amount: Number(e.amount),
          suggestedCategory: e.suggested_category, matchedTransactionId: e.matched_transaction_id ?? undefined,
          wishId: e.wish_id ?? undefined, wishItemId: e.wish_item_id ?? undefined,
        })),
      },
    }
  }

  return {
    kind: 'supabase',
    load,

    async saveProfile(p) {
      fail((await db.from('profiles').upsert({
        id: userId, name: p.name, monthly_income: p.monthlyIncome, current_balance: p.currentBalance,
        reserve_goal: p.reserveGoal, reserve_current: p.reserveCurrent,
        reserve_monthly_contribution: p.reserveMonthlyContribution ?? 0,
        reserve_modality: p.reserveModality ?? 'cdb',
        reserve_yield_pct: p.reserveYieldPct ?? 0.88,
        reserve_source: p.reserveSource ?? 'manual',
        reserve_account_id: p.reserveAccountId ?? null,
        reserve_synced_at: p.reserveSyncedAt ?? null,
        balance_source: p.balanceSource ?? 'manual',
        balance_synced_at: p.balanceSyncedAt ?? null,
        estimates: {},
      })).error)
      await syncSet('fixed_expenses', p.fixedExpenses.map((f) => ({
        id: f.id, user_id: userId, type: f.type ?? 'expense', name: f.name, amount: f.amount, category: f.category, due_day: f.dueDay ?? 10,
      })), 'id')
    },

    async upsertTransactions(txs) {
      if (!txs.length) return
      fail((await db.from('transactions').upsert(txs.map((t) => txToRow(t, userId)))).error)
    },

    async deleteTransaction(id) {
      fail((await db.from('transactions').delete().eq('id', id).eq('user_id', userId)).error)
    },

    async deleteTransactions(ids) {
      if (!ids.length) return
      fail((await db.from('transactions').delete().eq('user_id', userId).in('id', ids)).error)
    },

    async deleteTransactionGroup(groupId) {
      fail((await db.from('transactions').delete().eq('installment_group_id', groupId).eq('user_id', userId)).error)
    },

    async upsertCategory(cat) {
      fail((await db.from('categories').upsert({
        user_id: userId, id: cat.id, label: cat.label, color: cat.color, kind: cat.kind,
      }, { onConflict: 'user_id,id' })).error)
    },

    async deleteCategory(id) {
      fail((await db.from('categories').delete().eq('id', id).eq('user_id', userId)).error)
    },

    async upsertWish(w) {
      fail((await db.from('wish_simulations').upsert({
        id: w.id, user_id: userId, label: w.label, kind: w.kind,
        input: w.input, result: w.result, verdict: w.verdict,
        status: w.status, notes: w.notes,
      })).error)
    },

    async deleteWish(id) {
      fail((await db.from('wish_simulations').delete().eq('id', id).eq('user_id', userId)).error)
    },

    async upsertReserveEntry(e) {
      fail((await db.from('reserve_entries').upsert({
        id: e.id, user_id: userId, type: e.type, amount: e.amount, date: e.date, note: e.note,
        modality: e.modality ?? null, source: e.source ?? 'manual', external_id: e.externalId ?? null, account_id: e.accountId ?? null,
      })).error)
    },

    async deleteReserveEntry(id) {
      fail((await db.from('reserve_entries').delete().eq('id', id).eq('user_id', userId)).error)
    },

    async upsertInvestment(a) {
      fail((await db.from('investments').upsert({
        id: a.id, user_id: userId, name: a.name, ticker: a.ticker, asset_class: a.assetClass,
        institution: a.institution, invested_amount: a.investedAmount, current_value: a.currentValue,
        quantity: a.quantity ?? 0, unit_price: a.unitPrice ?? 0,
        expected_yield_pct: a.expectedYieldPct, notes: a.notes,
        source: a.source ?? 'manual', external_id: a.externalId ?? null,
        account_id: a.accountId ?? null, synced_at: a.syncedAt ?? null,
      })).error)
    },

    async deleteInvestment(id) {
      fail((await db.from('investments').delete().eq('id', id).eq('user_id', userId)).error)
    },

    async upsertInvestmentMovement(m) {
      fail((await db.from('investment_movements').upsert({
        id: m.id, user_id: userId, investment_id: m.investmentId,
        type: m.type, amount: m.amount, date: m.date, note: m.note,
        source: m.source ?? 'manual', external_id: m.externalId ?? null,
      })).error)
    },

    async deleteInvestmentMovement(id) {
      fail((await db.from('investment_movements').delete().eq('id', id).eq('user_id', userId)).error)
    },

    async saveOpenFinance(s) {
      await syncSet('of_consents', s.consents.map((c) => ({
        user_id: userId, id: c.id, provider: c.provider, institution: c.institution,
        scopes: c.scopes, granted_at: c.grantedAt, expires_at: c.expiresAt,
      })))
      await syncSet('of_accounts', s.accounts.map((a) => ({
        user_id: userId, id: a.id, institution: a.institution, type: a.type, mask: a.mask, balance: a.balance,
      })))
      await syncSet('of_transactions', s.imported.map((e) => ({
        user_id: userId, id: e.id, account_id: e.accountId, date: e.date, description: e.description,
        amount: e.amount, suggested_category: e.suggestedCategory, matched_transaction_id: e.matchedTransactionId ?? null,
        wish_id: e.wishId ?? null, wish_item_id: e.wishItemId ?? null,
      })))
      fail((await db.from('profiles').update({ of_last_sync: s.lastSync ?? null }).eq('id', userId)).error)
    },

    async reset() {
      for (const t of ['of_transactions', 'of_accounts', 'of_consents', 'investment_movements', 'investments', 'reserve_entries', 'wish_simulations', 'transactions', 'fixed_expenses', 'categories'])
        fail((await db.from(t).delete().eq('user_id', userId)).error)
      fail((await db.from('profiles').upsert({
        id: userId, name: '', monthly_income: 0, current_balance: 0, reserve_goal: 0,
        reserve_current: 0, reserve_monthly_contribution: 0, reserve_modality: 'cdb', reserve_yield_pct: 0.88,
        reserve_source: 'manual', reserve_account_id: null, reserve_synced_at: null,
        balance_source: 'manual', balance_synced_at: null,
        estimates: {}, of_last_sync: null,
      })).error)
      return load()
    },
  }
}
