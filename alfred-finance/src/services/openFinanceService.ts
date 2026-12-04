import type {
  BankAccount, CategoryId, Consent, ExternalInvestmentPosition, ExternalReserveMovement,
  ExternalReserveSnapshot, ExternalTransaction, OpenFinanceState, ReserveEntry, Transaction,
} from '@/types'
import { addMonths, currentMonth, todayISO, uid } from '@/utils/format'

/* =====================================================================
 * openFinanceService
 *
 * `OpenFinanceProvider` é o contrato que um provedor real (Pluggy, Belvo,
 * Open Finance Brasil via backend...) deve implementar. O frontend NUNCA
 * fala com o banco: um backend guarda tokens/credenciais e expõe estes
 * mesmos métodos via HTTP. Para plugar: crie `HttpOpenFinanceProvider`
 * e troque o retorno de `getProvider()`.
 * ===================================================================== */

export interface OpenFinanceProvider {
  readonly name: string
  listInstitutions(): Promise<{ id: string; name: string }[]>
  requestConsent(institutionId: string, scopes: string[]): Promise<{ consent: Consent; accounts: BankAccount[] }>
  revokeConsent(consentId: string): Promise<void>
  fetchTransactions(accountIds: string[], sinceISO: string): Promise<ExternalTransaction[]>
  fetchReserveSnapshot?(accountIds: string[]): Promise<ExternalReserveSnapshot | null>
  fetchReserveMovements?(accountIds: string[], sinceISO: string): Promise<ExternalReserveMovement[]>
  fetchInvestments?(accountIds: string[]): Promise<ExternalInvestmentPosition[]>
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms))

const INSTITUTIONS = [
  { id: 'nubank', name: 'Nubank' },
  { id: 'itau', name: 'Itaú' },
  { id: 'inter', name: 'Banco Inter' },
  { id: 'bb', name: 'Banco do Brasil' },
]

/** Regras simples de categorização por palavra-chave (substituível por ML no backend). */
const RULES: [RegExp, CategoryId][] = [
  [/mercado|supermerc|padaria|ifood|restaur|pão de/i, 'food'],
  [/pet|veterin|ração/i, 'pets'],
  [/posto|uber|99|combust|estacion/i, 'transport'],
  [/netflix|spotify|prime|assinatura/i, 'subscriptions'],
  [/cinema|bar |show|ingresso/i, 'leisure'],
  [/farm[aá]cia|droga|clinica|plano de sa/i, 'health'],
  [/aluguel|condom[ií]nio|energia|[áa]gua/i, 'housing'],
  [/sal[aá]rio|folha/i, 'salary'],
]
export const categorize = (desc: string): CategoryId =>
  RULES.find(([re]) => re.test(desc))?.[1] ?? 'other'

class MockProvider implements OpenFinanceProvider {
  readonly name = 'Alfred Sandbox (mock)'

  async listInstitutions() { await delay(250); return INSTITUTIONS }

  async requestConsent(institutionId: string, scopes: string[]) {
    await delay(900) // simula redirecionamento + autorização no banco
    const inst = INSTITUTIONS.find((i) => i.id === institutionId)!
    const now = new Date()
    const exp = new Date(now); exp.setFullYear(exp.getFullYear() + 1)
    const consent: Consent = {
      id: uid(), provider: this.name, institution: inst.name, scopes,
      grantedAt: now.toISOString(), expiresAt: exp.toISOString(),
    }
    const accounts: BankAccount[] = [
      { id: `${institutionId}-cc`, institution: inst.name, type: 'checking', mask: '•••• 4821', balance: 7840.55 },
      { id: `${institutionId}-cr`, institution: inst.name, type: 'credit_card', mask: '•••• 9013', balance: -1962.3 },
    ]
    return { consent, accounts }
  }

  async revokeConsent() { await delay(300) }

  async fetchTransactions(accountIds: string[], sinceISO: string) {
    await delay(1100)
    const cm = currentMonth()
    const d = (m: string, day: number) => `${m}-${String(day).padStart(2, '0')}`
    const last = addMonths(cm, -1)
    const base = [
      { m: cm, day: 3, desc: 'PIX VETERINARIO PATAS', amt: -340 },
      { m: cm, day: 4, desc: 'SUPERMERCADO ZONA SUL', amt: -812.4 },
      { m: cm, day: 5, desc: 'SALARIO EMPRESA XYZ', amt: 9500 },
      { m: cm, day: 6, desc: 'POSTO IPIRANGA', amt: -210 },
      { m: cm, day: 7, desc: 'NETFLIX.COM', amt: -55.9 },
      { m: cm, day: 9, desc: 'UBER *TRIP', amt: -38.7 },
      { m: cm, day: 11, desc: 'FARMACIA PAGUE MENOS', amt: -97.3 },
      { m: cm, day: 12, desc: 'CINEMARK INGRESSO', amt: -64 },
      { m: last, day: 25, desc: 'IFOOD *RESTAURANTE', amt: -89.9 },
      { m: last, day: 27, desc: 'TRANSFERENCIA ENVIADA', amt: -150 },
    ]
    return base
      .filter((b) => d(b.m, b.day) >= sinceISO && d(b.m, b.day) <= todayISO())
      .map<ExternalTransaction>((b, i) => ({
        id: `ext-${accountIds[0]}-${b.m}-${b.day}-${i}`,
        accountId: accountIds[0],
        date: d(b.m, b.day),
        description: b.desc,
        amount: b.amt,
        suggestedCategory: categorize(b.desc),
      }))
  }
}

let provider: OpenFinanceProvider = new MockProvider()
export const getProvider = () => provider
export const setProvider = (p: OpenFinanceProvider) => { provider = p }

/* ---------- Conciliação ---------- */

/** Tenta casar movimentações externas com lançamentos manuais (mesmo valor, ±3 dias). */
export function reconcile(
  external: ExternalTransaction[], manual: Transaction[], alreadyImported: ExternalTransaction[],
): ExternalTransaction[] {
  const known = new Set(alreadyImported.map((e) => e.id))
  const taken = new Set(alreadyImported.map((e) => e.matchedTransactionId).filter(Boolean))
  const day = (iso: string) => new Date(iso + 'T00:00:00').getTime() / 86_400_000
  return external
    .filter((e) => !known.has(e.id))
    .map((e) => {
      const match = manual.find(
        (t) =>
          t.source === 'manual' && !taken.has(t.id) &&
          Math.abs(t.amount - Math.abs(e.amount)) < 0.01 &&
          (t.type === 'income') === (e.amount > 0) &&
          Math.abs(day(t.date) - day(e.date)) <= 3,
      )
      if (match) taken.add(match.id)
      return { ...e, matchedTransactionId: match?.id }
    })
}

/** Converte movimentações não conciliadas em lançamentos do Alfred. */
export function toTransaction(e: ExternalTransaction): Transaction {
  return {
    id: uid(), type: e.amount > 0 ? 'income' : 'expense', description: e.description,
    amount: Math.abs(e.amount), category: e.suggestedCategory, date: e.date,
    recurrence: 'none', paymentMethod: 'pix', status: 'paid', source: 'open-finance', externalId: e.id,
    wishId: e.wishId, wishItemId: e.wishItemId,
  }
}

/** Converte movimentação bancária de caixinha/reserva em lançamento do Pé de meia. */
export function toReserveEntry(m: ExternalReserveMovement): ReserveEntry {
  return {
    id: uid(),
    type: m.type,
    amount: Math.abs(m.amount),
    date: m.date,
    note: m.description,
    source: 'open-finance',
    externalId: m.id,
    accountId: m.accountId,
    createdAt: new Date().toISOString(),
  }
}

export const emptyOpenFinance: OpenFinanceState = { mode: 'mock', consents: [], accounts: [], imported: [] }
export const OF_SCOPES = ['Contas e saldos', 'Movimentações (90 dias)', 'Cartão de crédito', 'Investimentos e reservas']
export const listInstitutions = () => getProvider().listInstitutions()
