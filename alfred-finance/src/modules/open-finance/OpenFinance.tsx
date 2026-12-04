import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Link2, Link2Off, Loader2, RefreshCw, Search, ShieldCheck } from 'lucide-react'
import { Topbar } from '@/components/layout/Layout'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { fieldClass } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import { categoryMeta } from '@/data/categories'
import { useFinance } from '@/context/FinanceContext'
import { getProvider, listInstitutions, OF_SCOPES, reconcile, toTransaction } from '@/services/openFinanceService'
import type { CategoryId, ExternalTransaction } from '@/types'
import { addMonths, currentMonth, formatBRL, formatDate } from '@/utils/format'
import { cn } from '@/utils/cn'

const ACCOUNT_LABEL = { checking: 'Conta corrente', savings: 'Poupança', credit_card: 'Cartão de crédito' }

export function OpenFinance() {
  const { openFinance: of, setOpenFinance, transactions, importTransactions, categories, wishes } = useFinance()
  const [institutions, setInstitutions] = useState<{ id: string; name: string }[]>([])
  const [pick, setPick] = useState('nubank')
  const [consentOpen, setConsentOpen] = useState(false)
  const [busy, setBusy] = useState<'connect' | 'sync' | null>(null)
  const [cats, setCats] = useState<Record<string, CategoryId>>({})
  const [wishLinks, setWishLinks] = useState<Record<string, { wishId: string; wishItemId?: string }>>({})
  const [search, setSearch] = useState('')

  useEffect(() => { listInstitutions().then(setInstitutions) }, [])

  const connect = async () => {
    setBusy('connect')
    const { consent, accounts } = await getProvider().requestConsent(pick, OF_SCOPES)
    setOpenFinance({ ...of, consents: [...of.consents, consent], accounts: [...of.accounts, ...accounts] })
    setBusy(null); setConsentOpen(false)
  }

  const disconnect = async (id: string, institution: string) => {
    await getProvider().revokeConsent(id)
    setOpenFinance({
      ...of, consents: of.consents.filter((c) => c.id !== id),
      accounts: of.accounts.filter((a) => a.institution !== institution),
    })
  }

  const sync = async () => {
    setBusy('sync')
    const since = `${addMonths(currentMonth(), -1)}-01`
    const ext = await getProvider().fetchTransactions(of.accounts.map((a) => a.id), since)
    const fresh = reconcile(ext, transactions, of.imported)
    setOpenFinance({ ...of, imported: [...of.imported, ...fresh], lastSync: new Date().toISOString() })
    setBusy(null)
  }

  const activeWishes = useMemo(() => wishes.filter((w) => w.status !== 'archived'), [wishes])
  const q = search.trim().toLowerCase()
  const pending = of.imported.filter(
    (e) =>
      !e.matchedTransactionId &&
      !transactions.some((t) => t.externalId === e.id) &&
      (!q || e.description.toLowerCase().includes(q)),
  )
  const matched = of.imported.filter(
    (e) => e.matchedTransactionId && (!q || e.description.toLowerCase().includes(q)),
  )

  const importOne = (e: ExternalTransaction) => {
    const link = wishLinks[e.id]
    importTransactions([
      {
        ...toTransaction(e),
        category: cats[e.id] ?? e.suggestedCategory,
        wishId: link?.wishId || undefined,
        wishItemId: link?.wishItemId || undefined,
      },
    ])
  }
  const importAll = () =>
    importTransactions(
      pending.map((e) => {
        const link = wishLinks[e.id]
        return {
          ...toTransaction(e),
          category: cats[e.id] ?? e.suggestedCategory,
          wishId: link?.wishId || undefined,
          wishItemId: link?.wishItemId || undefined,
        }
      }),
    )

  return (
    <>
      <Topbar title="Open Finance" subtitle="Movimentações automáticas, sem digitação."
        actions={<>
          <Badge tone="gold">Modo Mock / Sandbox</Badge>
          <Button variant="secondary" onClick={sync} disabled={!of.accounts.length || busy !== null}>
            {busy === 'sync' ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}Sincronizar
          </Button>
          <Button onClick={() => setConsentOpen(true)}><Link2 size={16} />Conectar banco</Button>
        </>} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Contas conectadas" subtitle={of.lastSync ? `Última sincronização: ${new Date(of.lastSync).toLocaleString('pt-BR')}` : 'Nenhuma sincronização ainda'} />
          <div className="space-y-2 p-5">
            {of.accounts.length === 0 && <p className="py-6 text-center text-sm text-muted">Conecte um banco (sandbox) para começar.</p>}
            {of.accounts.map((a) => (
              <div key={a.id} className="flex items-center justify-between rounded-xl border border-line bg-elevated px-4 py-3">
                <div>
                  <div className="text-sm font-medium">{a.institution} <span className="text-muted">{a.mask}</span></div>
                  <div className="text-xs text-muted">{ACCOUNT_LABEL[a.type]}</div>
                </div>
                <div className={`money text-sm font-semibold ${a.balance < 0 ? 'text-neg' : ''}`}>{formatBRL(a.balance)}</div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="Consentimentos" subtitle="Você controla o que o Alfred pode ver" />
          <div className="space-y-2 p-5">
            {of.consents.length === 0 && <p className="py-6 text-center text-sm text-muted">Nenhum consentimento ativo.</p>}
            {of.consents.map((c) => (
              <div key={c.id} className="rounded-xl border border-line bg-elevated px-4 py-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-medium"><ShieldCheck size={16} className="text-pos" />{c.institution}</span>
                  <Button size="sm" variant="danger" onClick={() => disconnect(c.id, c.institution)}><Link2Off size={14} />Revogar</Button>
                </div>
                <div className="mt-1 text-xs text-muted">Válido até {new Date(c.expiresAt).toLocaleDateString('pt-BR')} · {c.scopes.join(', ')}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader
          title="Conciliação"
          subtitle={`${pending.length} para revisar · ${matched.length} conciliadas automaticamente`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              {of.imported.length > 0 && (
                <div className="relative w-48">
                  <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filtrar extrato…"
                    className={cn(fieldClass, 'h-8 pl-8 text-xs')}
                  />
                </div>
              )}
              {pending.length > 0 && <Button size="sm" onClick={importAll}>Importar todas</Button>}
            </div>
          }
        />
        <ul className="divide-y divide-line px-5 py-2">
          {of.imported.length === 0 && <li className="py-8 text-center text-sm text-muted">Sincronize para ver movimentações.</li>}
          {of.imported.length > 0 && pending.length === 0 && matched.length === 0 && (
            <li className="py-8 text-center text-sm text-muted">Nenhuma movimentação encontrada para essa busca.</li>
          )}
          {pending.map((e) => {
            const link = wishLinks[e.id]
            const linkedWish = link?.wishId ? activeWishes.find((w) => w.id === link.wishId) : undefined
            const linkedItems = linkedWish?.input.items ?? []
            return (
              <li key={e.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-[180px] flex-1">
                  <div className="truncate text-sm font-medium">{e.description}</div>
                  <div className="text-xs text-muted">{formatDate(e.date)}</div>
                </div>
                <div className="w-40">
                  <Select aria-label="Categoria" value={cats[e.id] ?? e.suggestedCategory} onChange={(v) => setCats({ ...cats, [e.id]: v as CategoryId })}
                    options={categories.map((c) => ({ value: c.id, label: c.label, color: c.color }))} />
                </div>
                {e.amount < 0 && activeWishes.length > 0 && (
                  <>
                    <div className="w-44">
                      <Select
                        aria-label="Vincular orçamento"
                        value={link?.wishId ?? ''}
                        onChange={(v) =>
                          setWishLinks((prev) => ({ ...prev, [e.id]: { wishId: v, wishItemId: undefined } }))
                        }
                        options={[
                          { value: '', label: 'Sem orçamento' },
                          ...activeWishes.map((w) => ({ value: w.id, label: w.label })),
                        ]}
                      />
                    </div>
                    {linkedWish && linkedItems.length > 0 && (
                      <div className="w-40">
                        <Select
                          aria-label="Item do orçamento"
                          value={link?.wishItemId ?? ''}
                          onChange={(v) =>
                            setWishLinks((prev) => ({
                              ...prev,
                              [e.id]: { wishId: linkedWish.id, wishItemId: v || undefined },
                            }))
                          }
                          options={[
                            { value: '', label: 'Orçamento geral' },
                            ...linkedItems.map((it) => ({ value: it.id, label: it.label || 'Item' })),
                          ]}
                        />
                      </div>
                    )}
                  </>
                )}
                <div className={`money w-28 text-right text-sm font-semibold ${e.amount > 0 ? 'text-pos' : ''}`}>{formatBRL(e.amount)}</div>
                <Button size="sm" variant="secondary" onClick={() => importOne(e)}>Importar</Button>
              </li>
            )
          })}
          {matched.map((e) => (
            <li key={e.id} className="flex items-center gap-3 py-3 opacity-80">
              <CheckCircle2 size={16} className="text-pos" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm">{e.description}</div>
                <div className="text-xs text-muted">{formatDate(e.date)} · conciliada com “{transactions.find((t) => t.id === e.matchedTransactionId)?.description ?? 'lançamento manual'}”</div>
              </div>
              <div className="money text-sm">{formatBRL(e.amount)}</div>
              <Badge tone="pos">{categoryMeta(e.suggestedCategory, categories).label}</Badge>
            </li>
          ))}
        </ul>
      </Card>

      <Modal open={consentOpen} onClose={() => busy === null && setConsentOpen(false)} title="Conectar instituição"
        footer={<><Button variant="ghost" disabled={busy !== null} onClick={() => setConsentOpen(false)}>Cancelar</Button>
          <Button onClick={connect} disabled={busy !== null}>{busy === 'connect' && <Loader2 size={16} className="animate-spin" />}Autorizar</Button></>}>
        <div className="space-y-4">
          <Select label="Instituição" value={pick} onChange={setPick} options={institutions.map((i) => ({ value: i.id, label: i.name }))} />
          <div className="rounded-xl border border-line bg-elevated p-4 text-sm">
            <div className="mb-2 font-medium">O Alfred poderá:</div>
            <ul className="space-y-1.5 text-muted">{OF_SCOPES.map((s) => <li key={s} className="flex items-center gap-2"><CheckCircle2 size={14} className="text-pos" />{s}</li>)}</ul>
            <p className="mt-3 text-xs text-muted">Somente leitura. Validade de 12 meses; revogue quando quiser.</p>
          </div>
          <p className="text-xs text-muted">Ambiente sandbox: dados fictícios, nenhuma credencial real é solicitada.</p>
        </div>
      </Modal>
    </>
  )
}
