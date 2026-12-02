import { useMemo, useState } from 'react'
import { Check, CheckCheck, Landmark, List, MoreHorizontal, Pencil, Plus, RotateCcw, Table2, Tags, Trash2 } from 'lucide-react'
import { Topbar } from '@/components/layout/Layout'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Dropdown } from '@/components/ui/Dropdown'
import { FilterBar } from '@/components/ui/FilterBar'
import { categoryMeta, PAYMENT_METHODS } from '@/data/categories'
import { useFinance } from '@/context/FinanceContext'
import { formatBRL, formatDate, formatDateShort, todayISO } from '@/utils/format'
import type { CategoryMeta, Transaction, TxType } from '@/types'
import { CategoryManagerModal } from './CategoryManagerModal'
import { ExpenseSpreadsheet } from './ExpenseSpreadsheet'
import { TransactionModal } from './TransactionModal'
import { TxStatusControl } from './TxStatusControl'
import { cn } from '@/utils/cn'

export function Transactions() {
  const {
    filtered, filters, setFilters, categories, profile,
    updateTransaction, settleTransactions, removeTransaction, removeTransactionGroup,
  } = useFinance()
  const [viewMode, setViewMode] = useState<'sheet' | 'list'>('sheet')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [catModal, setCatModal] = useState<{ open: boolean; kind?: TxType; onCreated?: (c: CategoryMeta) => void }>({ open: false })

  const today = todayISO()
  const income = filtered.filter((t) => t.type === 'income').reduce((a, t) => a + t.amount, 0)
  const expense = filtered.filter((t) => t.type === 'expense').reduce((a, t) => a + t.amount, 0)
  const paidIncome = filtered.filter((t) => t.type === 'income' && t.status === 'paid').reduce((a, t) => a + t.amount, 0)
  const paidExpense = filtered.filter((t) => t.type === 'expense' && t.status === 'paid').reduce((a, t) => a + t.amount, 0)
  const pendingIncome = filtered.filter((t) => t.type === 'income' && t.status === 'pending').reduce((a, t) => a + t.amount, 0)
  const pendingExpense = filtered.filter((t) => t.type === 'expense' && t.status === 'pending').reduce((a, t) => a + t.amount, 0)
  const duePending = useMemo(
    () => filtered.filter((t) => t.status === 'pending' && t.date <= today),
    [filtered, today],
  )

  const openNew = () => { setEditing(null); setOpen(true) }
  const openCategories = (kind?: TxType, onCreated?: (c: CategoryMeta) => void) => setCatModal({ open: true, kind, onCreated })

  return (
    <>
      <Topbar
        title="Lançamentos"
        subtitle="Planilha visual de gastos, parcelas e recorrências."
        actions={
          <>
            <div className="flex h-10 rounded-xl border border-line bg-elevated p-0.5 text-xs font-medium">
              <button type="button" onClick={() => setViewMode('sheet')}
                className={cn('flex items-center gap-1.5 rounded-[10px] px-3 transition', viewMode === 'sheet' ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}>
                <Table2 size={14} />Planilha
              </button>
              <button type="button" onClick={() => setViewMode('list')}
                className={cn('flex items-center gap-1.5 rounded-[10px] px-3 transition', viewMode === 'list' ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}>
                <List size={14} />Lista
              </button>
            </div>
            <Button variant="secondary" onClick={() => openCategories()}><Tags size={16} />Categorias</Button>
            <Button onClick={openNew}><Plus size={16} />Novo lançamento</Button>
          </>
        }
      />

      <FilterBar filters={filters} onChange={setFilters} />

      {viewMode === 'sheet' ? (
        <ExpenseSpreadsheet
          onEdit={(t) => { setEditing(t); setOpen(true) }}
          onOpenCategories={openCategories}
        />
      ) : (
        <Card className="mt-4 overflow-hidden">
          {duePending.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-elevated/40 px-4 py-2.5">
              <span className="text-xs text-muted">
                {duePending.length} {duePending.length === 1 ? 'lançamento vencido ou de hoje pendente' : 'lançamentos vencidos ou de hoje pendentes'}
              </span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => settleTransactions(duePending.map((t) => ({ id: t.id, status: 'paid', paidAt: today })))}
              >
                <CheckCheck size={14} className="text-pos" />Quitar vencidos ({duePending.length})
              </Button>
            </div>
          )}
          {filtered.length === 0 ? (
            <div className="py-16 text-center text-sm text-muted">Nenhum lançamento encontrado com esses filtros.</div>
          ) : (
            <ul className="divide-y divide-line">
              {filtered.map((t) => {
                const cat = categoryMeta(t.category, categories)
                return (
                  <li key={t.id} className="flex items-center gap-3 px-4 py-3 hover:bg-elevated/50">
                    <span className="h-9 w-1 shrink-0 rounded-full" style={{ background: cat.color }} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium">{t.description}</span>
                        {t.source === 'open-finance' && <Badge tone="gold"><Landmark size={11} />Open Finance</Badge>}
                        {t.installment && <Badge>{t.installment.current}/{t.installment.total}</Badge>}
                        {t.recurrence === 'monthly' && (
                          <Badge title={t.fixedExpenseId ? 'Sincronizada com Despesas Fixas do Perfil' : undefined}>Fixa</Badge>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-muted">
                        {cat.label} · {formatDate(t.date)} · {PAYMENT_METHODS.find((p) => p.value === t.paymentMethod)?.label}
                        {t.status === 'paid' && t.paidAt && t.paidAt !== t.date && ` · Efetivado em ${formatDateShort(t.paidAt)}`}
                      </div>
                    </div>
                    <TxStatusControl tx={t} compact align="right" />
                    <div className={`money shrink-0 text-right text-sm font-semibold sm:w-28 ${t.type === 'income' ? 'text-pos' : 'text-ink'}`}>
                      {t.type === 'income' ? '+' : '−'} {formatBRL(t.amount)}
                    </div>
                    <Dropdown trigger={<MoreHorizontal size={18} />} items={[
                      {
                        label: t.status === 'paid'
                          ? 'Marcar como pendente'
                          : t.type === 'income' ? 'Marcar como recebido' : 'Marcar como pago',
                        icon: t.status === 'paid' ? <RotateCcw size={14} /> : <Check size={14} />,
                        onClick: () => updateTransaction({
                          ...t,
                          status: t.status === 'paid' ? 'pending' : 'paid',
                          paidAt: t.status === 'paid' ? undefined : today,
                        }),
                      },
                      { label: 'Editar', icon: <Pencil size={14} />, onClick: () => { setEditing(t); setOpen(true) } },
                      { label: 'Excluir', icon: <Trash2 size={14} />, danger: true, onClick: () => removeTransaction(t.id) },
                      ...(t.installmentGroupId ? [{
                        label: 'Excluir todas as parcelas',
                        icon: <Trash2 size={14} />,
                        danger: true,
                        onClick: () => removeTransactionGroup(t.installmentGroupId!),
                      }] : []),
                    ]} />
                  </li>
                )
              })}
            </ul>
          )}
          <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-line bg-elevated/40 px-4 py-3 text-sm">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
              <span>
                Realizado <b className={cn('money ml-1', paidIncome - paidExpense >= 0 ? 'text-pos' : 'text-neg')}>
                  {formatBRL(paidIncome - paidExpense)}
                </b>
              </span>
              {pendingIncome > 0 && (
                <span>A receber <b className="money ml-1 text-pos">{formatBRL(pendingIncome)}</b></span>
              )}
              <span>A pagar <b className="money ml-1 text-warn">{formatBRL(pendingExpense)}</b></span>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
              <span className="text-muted">Entradas <b className="money ml-1 text-pos">{formatBRL(income)}</b></span>
              <span className="text-muted">Saídas <b className="money ml-1 text-neg">{formatBRL(expense)}</b></span>
              <span className="text-muted">Previsto <b className="money ml-1 text-ink">{formatBRL(income - expense)}</b></span>
              <span className="text-muted">Saldo em conta <b className={cn('money ml-1', profile.currentBalance >= 0 ? 'text-gold' : 'text-neg')}>{formatBRL(profile.currentBalance)}</b></span>
            </div>
          </div>
        </Card>
      )}

      <TransactionModal
        open={open}
        onClose={() => setOpen(false)}
        editing={editing}
        onOpenCategories={(kind, cb) => openCategories(kind, cb)}
      />

      <CategoryManagerModal
        open={catModal.open}
        onClose={() => setCatModal({ open: false })}
        defaultKind={catModal.kind}
        onCreated={catModal.onCreated}
      />
    </>
  )
}
