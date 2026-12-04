import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Check, CheckCheck, Gem, Landmark, MoreHorizontal, Pencil, Plus, RotateCcw, Sparkles, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { DatePicker } from '@/components/ui/DatePicker'
import { Dropdown } from '@/components/ui/Dropdown'
import { fieldClass } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { categoryMeta, expenseCategories, incomeCategories, RECURRENCES } from '@/data/categories'
import { useFinance } from '@/context/FinanceContext'
import { effectivePeriodBalance } from '@/services/financeEngine'
import type { CategoryId, CategoryMeta, Recurrence, Transaction, TxType } from '@/types'
import { addMonthsToDate, currentMonth, dateInMonth, formatBRL, formatDateShort, todayISO, uid } from '@/utils/format'
import { TxStatusControl } from './TxStatusControl'
import { cn } from '@/utils/cn'

interface Props {
  onEdit: (tx: Transaction) => void
  onOpenCategories: (kind?: TxType, onCreated?: (c: CategoryMeta) => void) => void
}

export function ExpenseSpreadsheet({ onEdit, onOpenCategories }: Props) {
  const {
    filtered, transactions, filters, setFilters, categories, profile, wishes,
    addTransaction, addTransactions, updateTransaction, settleTransactions, removeTransaction, removeTransactionGroup,
  } = useFinance()
  const today = todayISO()

  const defaultDate = filters.month === currentMonth() ? todayISO() : `${filters.month}-10`
  const [qType, setQType] = useState<TxType>('expense')
  const [qDesc, setQDesc] = useState('')
  const [qCat, setQCat] = useState<CategoryId>('food')
  const [qRec, setQRec] = useState<Recurrence>('none')
  const [qCount, setQCount] = useState(2)
  const [qDate, setQDate] = useState(defaultDate)
  const [qAmount, setQAmount] = useState('')
  const descRef = useRef<HTMLInputElement>(null)

  const [editingAmountId, setEditingAmountId] = useState<string | null>(null)
  const [editingAmountVal, setEditingAmountVal] = useState('')
  const [editingDescId, setEditingDescId] = useState<string | null>(null)
  const [editingDescVal, setEditingDescVal] = useState('')

  const qCats = qType === 'income' ? incomeCategories(categories) : expenseCategories(categories)

  const missingFixed = useMemo(() => {
    if (filters.dateMode !== 'month') return []
    const inMonth = transactions.filter((t) => t.date.startsWith(filters.month))
    return profile.fixedExpenses.filter((f) => {
      const itemType = f.type ?? 'expense'
      return (
        f.amount > 0 &&
        !inMonth.some(
          (t) =>
            t.fixedExpenseId === f.id ||
            (t.type === itemType && t.description.trim().toLowerCase() === f.name.trim().toLowerCase()),
        )
      )
    })
  }, [filters.dateMode, filters.month, transactions, profile.fixedExpenses])

  const launchFixed = () => {
    if (!missingFixed.length) return
    addTransactions(missingFixed.map((f) => {
      const itemType = f.type ?? 'expense'
      return {
        type: itemType,
        description: f.name,
        amount: f.amount,
        category: f.category,
        date: dateInMonth(filters.month, f.dueDay ?? 10),
        recurrence: 'monthly',
        fixedExpenseId: f.id,
        paymentMethod: itemType === 'income' ? 'transfer' : 'boleto',
        status: 'pending',
      }
    }))
  }

  const quickAdd = () => {
    const val = Number(qAmount)
    if (!qDesc.trim() || !val || val <= 0) return
    const date = qDate || defaultDate
    if (qRec === 'installment' && qCount >= 2) {
      const groupId = uid()
      addTransactions(Array.from({ length: qCount }, (_, i) => ({
        type: qType,
        description: qDesc.trim(),
        amount: val,
        category: qCat,
        date: addMonthsToDate(date, i),
        recurrence: 'installment',
        installment: { current: i + 1, total: qCount },
        installmentGroupId: groupId,
        paymentMethod: 'credit',
        status: 'pending',
      })))
    } else {
      addTransaction({
        type: qType,
        description: qDesc.trim(),
        amount: val,
        category: qCat,
        date,
        recurrence: qRec,
        paymentMethod: qRec === 'installment' ? 'credit' : 'pix',
        status: 'pending',
      })
    }
    setQDesc('')
    setQAmount('')
    descRef.current?.focus()
  }

  const onQuickKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      quickAdd()
    }
  }

  const commitAmount = (tx: Transaction) => {
    const v = Number(editingAmountVal)
    setEditingAmountId(null)
    if (v > 0 && v !== tx.amount) updateTransaction({ ...tx, amount: v })
  }

  const commitDesc = (tx: Transaction) => {
    const v = editingDescVal.trim()
    setEditingDescId(null)
    if (v && v !== tx.description) updateTransaction({ ...tx, description: v })
  }

  const period = useMemo(
    () => effectivePeriodBalance(transactions, filters, profile),
    [transactions, filters, profile],
  )
  const hasSecondaryFilters =
    filters.category !== 'all' ||
    filters.type !== 'all' ||
    filters.recurrence !== 'all' ||
    filters.status !== 'all' ||
    (Boolean(filters.source) && filters.source !== 'all') ||
    (Boolean(filters.wishId) && filters.wishId !== 'all') ||
    filters.search.trim().length > 0

  const income = filtered.filter((t) => t.type === 'income').reduce((a, t) => a + t.amount, 0)
  const expenses = filtered.filter((t) => t.type === 'expense')
  const expense = expenses.reduce((a, t) => a + t.amount, 0)
  const displayIncome = hasSecondaryFilters ? income : period.totalIncome
  const displayNet = displayIncome - expense
  const paidIncome = filtered.filter((t) => t.type === 'income' && t.status === 'paid').reduce((a, t) => a + t.amount, 0)
  const paidExpense = expenses.filter((t) => t.status === 'paid').reduce((a, t) => a + t.amount, 0)
  const pendingIncome = filtered.filter((t) => t.type === 'income' && t.status === 'pending').reduce((a, t) => a + t.amount, 0)
  const pendingExpense = expenses.filter((t) => t.status === 'pending').reduce((a, t) => a + t.amount, 0)
  const duePending = useMemo(
    () => filtered.filter((t) => t.status === 'pending' && t.date <= today),
    [filtered, today],
  )
  const settleDue = () => {
    if (!duePending.length) return
    settleTransactions(duePending.map((t) => ({ id: t.id, status: 'paid', paidAt: today })))
  }

  const byCat = useMemo(() => {
    const map = new Map<CategoryId, number>()
    expenses.forEach((t) => map.set(t.category, (map.get(t.category) ?? 0) + t.amount))
    return [...map.entries()]
      .map(([id, value]) => ({ meta: categoryMeta(id, categories), value }))
      .sort((a, b) => b.value - a.value)
  }, [expenses, categories])

  return (
    <div className="mt-4 space-y-4">
      {byCat.length > 0 && (
        <Card className="p-4">
          <div className="mb-2.5 flex items-center justify-between text-xs text-muted">
            <span>Distribuição das saídas no período</span>
            {filters.category !== 'all' && (
              <button type="button" onClick={() => setFilters({ category: 'all' })} className="text-gold hover:underline">
                Limpar filtro
              </button>
            )}
          </div>
          <div className="mb-3 flex h-2 overflow-hidden rounded-full bg-elevated">
            {byCat.map(({ meta, value }) => (
              <div key={meta.id} style={{ width: `${(value / expense) * 100}%`, background: meta.color }} title={`${meta.label}: ${formatBRL(value)}`} />
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {byCat.map(({ meta, value }) => {
              const active = filters.category === meta.id
              return (
                <button
                  key={meta.id}
                  type="button"
                  onClick={() => setFilters({ category: active ? 'all' : meta.id })}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition',
                    active ? 'border-gold bg-gold/15 text-gold' : 'border-line bg-elevated/60 text-muted hover:text-ink',
                  )}
                >
                  <span className="h-2 w-2 rounded-full" style={{ background: meta.color }} />
                  <span>{meta.label}</span>
                  <span className="money font-medium text-ink">{formatBRL(value)}</span>
                </button>
              )
            })}
          </div>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-elevated/40 px-4 py-3">
          <div className="text-xs font-medium text-muted">
            Planilha de gastos · clique no status para efetivar ou antecipar
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {duePending.length > 0 && (
              <Button size="sm" variant="secondary" onClick={settleDue}>
                <CheckCheck size={14} className="text-pos" />Quitar vencidos ({duePending.length})
              </Button>
            )}
            {missingFixed.length > 0 && (
              <Button size="sm" variant="secondary" onClick={launchFixed}>
                <Sparkles size={14} className="text-gold" />Lançar fixas do perfil ({missingFixed.length})
              </Button>
            )}
          </div>
        </div>

        {/* Linha de inserção rápida */}
        <div className="grid grid-cols-1 gap-2 border-b border-line bg-elevated/25 p-3 lg:grid-cols-[76px_1fr_170px_185px_124px_120px_auto] lg:items-center">
          <div className="flex h-8 rounded-lg border border-line bg-surface p-0.5 text-xs font-semibold">
            {(['expense', 'income'] as TxType[]).map((t) => (
              <button key={t} type="button" onClick={() => { setQType(t); setQCat(t === 'income' ? 'salary' : 'food') }}
                className={cn('flex-1 rounded-md transition', qType === t
                  ? t === 'income' ? 'bg-pos/20 text-pos' : 'bg-neg/20 text-neg' : 'text-muted')}>
                {t === 'income' ? '+' : '−'}
              </button>
            ))}
          </div>

          <input
            ref={descRef}
            className={cn(fieldClass, 'h-8 rounded-lg px-2.5 text-xs')}
            placeholder="Novo gasto… (ex.: Parcela do carro, Luz, Telefone)"
            value={qDesc}
            onChange={(e) => setQDesc(e.target.value)}
            onKeyDown={onQuickKey}
          />

          <Select
            compact
            aria-label="Categoria do novo gasto"
            value={qCat}
            onChange={(v) => setQCat(v)}
            options={qCats.map((c) => ({ value: c.id, label: c.label, color: c.color }))}
            footer={(close) => (
              <button type="button" onClick={() => { close(); onOpenCategories(qType, (c) => setQCat(c.id)) }}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-gold hover:bg-gold/10">
                <Plus size={14} />Nova categoria
              </button>
            )}
          />

          <div className="flex items-center gap-1.5">
            <div className="flex-1">
              <Select
                compact
                aria-label="Recorrência"
                value={qRec}
                onChange={(v) => setQRec(v as Recurrence)}
                options={RECURRENCES}
              />
            </div>
            {qRec === 'installment' && (
              <input
                type="number"
                min={2}
                max={120}
                title="Quantidade de parcelas"
                aria-label="Quantidade de parcelas"
                value={qCount}
                onChange={(e) => setQCount(Math.max(2, Math.min(120, Number(e.target.value) || 2)))}
                className={cn(fieldClass, 'money h-8 w-14 rounded-lg px-1.5 text-center text-xs')}
              />
            )}
          </div>

          <DatePicker compact value={qDate} onChange={setQDate} aria-label="Data do novo gasto" />

          <div className="relative">
            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted">R$</span>
            <input
              type="number"
              step="0.01"
              min={0}
              placeholder="0,00"
              value={qAmount}
              onChange={(e) => setQAmount(e.target.value)}
              onKeyDown={onQuickKey}
              className={cn(fieldClass, 'money h-8 rounded-lg pl-7 pr-2 text-right text-xs')}
            />
          </div>

          <Button size="sm" onClick={quickAdd} disabled={!qDesc.trim() || !(Number(qAmount) > 0)}>
            <Plus size={14} />Adicionar
          </Button>
        </div>

        {/* Tabela */}
        {filtered.length === 0 ? (
          <div className="py-14 text-center text-sm text-muted">
            Nenhum lançamento para este filtro. Use a linha acima para lançar rapidamente.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="border-b border-line bg-elevated/30 text-[11px] uppercase tracking-wide text-muted">
                <tr>
                  <th className="w-24 px-3 py-2.5 font-medium">Status</th>
                  <th className="px-3 py-2.5 font-medium">Descrição</th>
                  <th className="w-44 px-3 py-2.5 font-medium">Categoria</th>
                  <th className="w-32 px-3 py-2.5 font-medium">Tipo</th>
                  <th className="w-28 px-3 py-2.5 font-medium">Data</th>
                  <th className="w-32 px-3 py-2.5 text-right font-medium">Valor</th>
                  <th className="w-12 px-2 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((t) => {
                  const rowCats = t.type === 'income' ? incomeCategories(categories) : expenseCategories(categories)
                  const linkedWish = t.wishId ? wishes.find((w) => w.id === t.wishId) : undefined
                  const linkedWishItem = linkedWish && t.wishItemId
                    ? linkedWish.input.items?.find((it) => it.id === t.wishItemId)?.label
                    : undefined
                  return (
                    <tr key={t.id} className="group hover:bg-elevated/35">
                      <td className="px-3 py-2">
                        <TxStatusControl tx={t} compact />
                      </td>

                      <td className="px-3 py-2">
                        {editingDescId === t.id ? (
                          <input
                            autoFocus
                            value={editingDescVal}
                            onChange={(e) => setEditingDescVal(e.target.value)}
                            onBlur={() => commitDesc(t)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitDesc(t)
                              if (e.key === 'Escape') setEditingDescId(null)
                            }}
                            className={cn(fieldClass, 'h-8 rounded-lg px-2 text-xs')}
                          />
                        ) : (
                          <div>
                            <button type="button" onClick={() => { setEditingDescId(t.id); setEditingDescVal(t.description) }}
                              className="flex w-full flex-wrap items-center gap-1.5 text-left font-medium hover:text-gold">
                              <span className="truncate">{t.description}</span>
                              {t.source === 'open-finance' && <Badge tone="gold"><Landmark size={10} />OF</Badge>}
                              {linkedWish && (
                                <Badge tone="gold">
                                  <Gem size={10} />
                                  {linkedWish.label}{linkedWishItem ? ` · ${linkedWishItem}` : ''}
                                </Badge>
                              )}
                            </button>
                            {t.status === 'paid' && t.paidAt && t.paidAt !== t.date && (
                              <div className="mt-0.5 text-[11px] text-muted">
                                Efetivado em {formatDateShort(t.paidAt)}
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-2">
                        <Select
                          compact
                          aria-label="Categoria"
                          value={t.category}
                          onChange={(v) => updateTransaction({ ...t, category: v })}
                          options={rowCats.map((c) => ({ value: c.id, label: c.label, color: c.color }))}
                          footer={(close) => (
                            <button type="button" onClick={() => { close(); onOpenCategories(t.type, (c) => updateTransaction({ ...t, category: c.id })) }}
                              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-gold hover:bg-gold/10">
                              <Plus size={14} />Nova categoria
                            </button>
                          )}
                        />
                      </td>

                      <td className="px-3 py-2">
                        {t.installment ? (
                          <Badge tone="gold">{t.installment.current}/{t.installment.total}</Badge>
                        ) : t.recurrence === 'monthly' ? (
                          <Badge title={t.fixedExpenseId ? 'Sincronizada com o Perfil' : undefined}>Fixa</Badge>
                        ) : (
                          <span className="text-xs text-muted">Única</span>
                        )}
                      </td>

                      <td className="px-3 py-2">
                        <DatePicker compact value={t.date} onChange={(date) => updateTransaction({ ...t, date })} />
                      </td>

                      <td className="px-3 py-2 text-right">
                        {editingAmountId === t.id ? (
                          <input
                            autoFocus
                            type="number"
                            step="0.01"
                            min={0}
                            value={editingAmountVal}
                            onChange={(e) => setEditingAmountVal(e.target.value)}
                            onBlur={() => commitAmount(t)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitAmount(t)
                              if (e.key === 'Escape') setEditingAmountId(null)
                            }}
                            className={cn(fieldClass, 'money h-8 w-28 rounded-lg px-2 text-right text-xs')}
                          />
                        ) : (
                          <button type="button" onClick={() => { setEditingAmountId(t.id); setEditingAmountVal(String(t.amount)) }}
                            className={cn('money font-semibold hover:underline', t.type === 'income' ? 'text-pos' : 'text-ink')}>
                            {t.type === 'income' ? '+' : '−'} {formatBRL(t.amount)}
                          </button>
                        )}
                      </td>

                      <td className="px-2 py-2 text-right">
                        <Dropdown trigger={<MoreHorizontal size={16} />} items={[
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
                          { label: 'Editar detalhes', icon: <Pencil size={14} />, onClick: () => onEdit(t) },
                          { label: 'Excluir', icon: <Trash2 size={14} />, danger: true, onClick: () => removeTransaction(t.id) },
                          ...(t.installmentGroupId ? [{
                            label: 'Excluir todas as parcelas',
                            icon: <Trash2 size={14} />,
                            danger: true,
                            onClick: () => removeTransactionGroup(t.installmentGroupId!),
                          }] : []),
                        ]} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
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
            <span className="text-muted">
              Entradas <b className="money ml-1 text-pos">{formatBRL(displayIncome)}</b>
              {!hasSecondaryFilters && period.profileIncome > 0 && (
                <span className="ml-1 text-[11px] text-muted">(inclui Perfil)</span>
              )}
            </span>
            <span className="text-muted">Saídas <b className="money ml-1 text-neg">{formatBRL(expense)}</b></span>
            <span className="text-muted">
              Balanço <b className={cn('money ml-1', displayNet >= 0 ? 'text-pos' : 'text-neg')}>{formatBRL(displayNet)}</b>
            </span>
            <span className="text-muted">
              Saldo em conta <b className={cn('money ml-1', profile.currentBalance >= 0 ? 'text-gold' : 'text-neg')}>{formatBRL(profile.currentBalance)}</b>
              {(period.pendingExpense > 0 || period.pendingIncome > 0) && (
                <span className="ml-1 text-xs text-muted">(após pend.: {formatBRL(period.balanceAfterPending)})</span>
              )}
            </span>
          </div>
        </div>
      </Card>
    </div>
  )
}
