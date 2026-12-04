import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { DatePicker } from '@/components/ui/DatePicker'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Modal } from '@/components/ui/Modal'
import { expenseCategories, incomeCategories, PAYMENT_METHODS, RECURRENCES, STATUSES } from '@/data/categories'
import { useFinance } from '@/context/FinanceContext'
import type { CategoryId, CategoryMeta, PaymentMethod, Recurrence, Transaction, TxStatus, TxType } from '@/types'
import { addMonthsToDate, formatBRL, monthDiff, monthLabel, monthOf, todayISO, uid } from '@/utils/format'
import { cn } from '@/utils/cn'

type Draft = Omit<Transaction, 'id' | 'source'> & { id?: string; source?: Transaction['source'] }

const blank = (): Draft => ({
  type: 'expense', description: '', amount: 0, category: 'food', date: todayISO(),
  recurrence: 'none', paymentMethod: 'pix', status: 'pending',
})

interface Props {
  open: boolean
  onClose: () => void
  editing?: Transaction | null
  onOpenCategories?: (kind: TxType, onCreated: (c: CategoryMeta) => void) => void
}

export function TransactionModal({ open, onClose, editing, onOpenCategories }: Props) {
  const { addTransaction, addTransactions, updateTransaction, categories, wishes } = useFinance()
  const [d, setD] = useState<Draft>(blank)
  const [inst, setInst] = useState({ current: 1, total: 12 })
  const [amountMode, setAmountMode] = useState<'per' | 'total'>('per')
  const [repeatMonths, setRepeatMonths] = useState(1)

  useEffect(() => {
    if (!open) return
    setD(editing ?? blank())
    setInst(editing?.installment ?? { current: 1, total: 12 })
    setAmountMode('per')
    setRepeatMonths(1)
  }, [open, editing])

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((p) => ({ ...p, [k]: v }))
  const cats = d.type === 'income' ? incomeCategories(categories) : expenseCategories(categories)
  const selectedWish = d.wishId ? wishes.find((w) => w.id === d.wishId) : undefined
  const selectedWishItems = selectedWish?.input.items ?? []
  const valid = d.description.trim() && d.amount > 0 && d.date

  const remainingInstallments = Math.max(1, inst.total - inst.current + 1)
  const endDate = addMonthsToDate(d.date, remainingInstallments - 1)
  const perInstallment =
    amountMode === 'total' && d.recurrence === 'installment'
      ? Math.round((d.amount / remainingInstallments) * 100) / 100
      : d.amount

  const onChangeEndDate = (newEnd: string) => {
    const diff = monthDiff(monthOf(d.date), monthOf(newEnd))
    const total = Math.max(inst.current + 1, Math.min(120, inst.current + Math.max(1, diff)))
    setInst((p) => ({ ...p, total }))
  }

  const save = () => {
    if (editing) {
      updateTransaction({
        ...d,
        paidAt: d.status === 'paid' ? (d.paidAt ?? todayISO()) : undefined,
        installment: d.recurrence === 'installment' ? inst : undefined,
      } as Transaction)
      onClose()
      return
    }

    if (d.recurrence === 'installment') {
      const groupId = uid()
      const batch: Omit<Transaction, 'id' | 'source'>[] = Array.from({ length: remainingInstallments }, (_, i) => ({
        ...d,
        amount: perInstallment,
        date: addMonthsToDate(d.date, i),
        installment: { current: inst.current + i, total: inst.total },
        installmentGroupId: groupId,
        status: i === 0 ? d.status : 'pending',
        paidAt: i === 0 && d.status === 'paid' ? (d.paidAt ?? todayISO()) : undefined,
      }))
      addTransactions(batch)
      onClose()
      return
    }

    if (d.recurrence === 'monthly' && repeatMonths > 1) {
      const batch: Omit<Transaction, 'id' | 'source'>[] = Array.from({ length: repeatMonths }, (_, i) => ({
        ...d,
        date: addMonthsToDate(d.date, i),
        status: i === 0 ? d.status : 'pending',
        paidAt: i === 0 && d.status === 'paid' ? (d.paidAt ?? todayISO()) : undefined,
      }))
      addTransactions(batch)
      onClose()
      return
    }

    addTransaction({
      ...d,
      paidAt: d.status === 'paid' ? (d.paidAt ?? todayISO()) : undefined,
      installment: undefined,
    })
    onClose()
  }

  return (
    <Modal open={open} onClose={onClose} title={editing ? 'Editar lançamento' : 'Novo lançamento'}
      footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button disabled={!valid} onClick={save}>Salvar</Button></>}>
      <div className="space-y-4">
        <div className="flex rounded-xl border border-line bg-elevated p-0.5 text-sm">
          {(['expense', 'income'] as TxType[]).map((t) => (
            <button key={t} type="button" onClick={() => setD((p) => ({
              ...p,
              type: t,
              category: (t === 'income' ? 'salary' : 'food') as CategoryId,
              ...(t === 'income' ? { wishId: undefined, wishItemId: undefined } : {}),
            }))}
              className={cn('flex-1 rounded-[10px] py-2 transition', d.type === t
                ? t === 'income' ? 'bg-pos/20 text-pos' : 'bg-neg/20 text-neg' : 'text-muted')}>
              {t === 'income' ? 'Entrada' : 'Saída'}
            </button>
          ))}
        </div>

        <Input label="Descrição" value={d.description} onChange={(e) => set('description', e.target.value)}
          placeholder="Ex.: Parcela do carro, Conta de luz…" autoFocus />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input label={!editing && d.recurrence === 'installment' && amountMode === 'total' ? 'Valor total' : 'Valor'}
            money value={d.amount || ''} onChange={(e) => set('amount', Number(e.target.value))} />
          <DatePicker label={!editing && d.recurrence === 'installment' ? 'Data da 1ª parcela' : 'Data'}
            value={d.date} onChange={(v) => set('date', v)} />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select
            label="Categoria"
            value={d.category}
            onChange={(v) => set('category', v as CategoryId)}
            options={cats.map((c) => ({ value: c.id, label: c.label, color: c.color }))}
            footer={onOpenCategories ? (close) => (
              <button
                type="button"
                onClick={() => { close(); onOpenCategories(d.type, (created) => set('category', created.id)) }}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-gold hover:bg-gold/10"
              >
                <Plus size={14} />Nova categoria
              </button>
            ) : undefined}
          />
          <Select label="Forma de pagamento" value={d.paymentMethod} onChange={(v) => set('paymentMethod', v as PaymentMethod)} options={PAYMENT_METHODS} />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select label="Recorrência" value={d.recurrence} onChange={(v) => set('recurrence', v as Recurrence)} options={RECURRENCES} />
          <Select
            label="Status"
            value={d.status}
            onChange={(v) => {
              const nextStatus = v as TxStatus
              setD((p) => ({
                ...p,
                status: nextStatus,
                paidAt: nextStatus === 'paid' ? (p.paidAt ?? todayISO()) : undefined,
              }))
            }}
            options={STATUSES}
          />
        </div>

        {d.status === 'paid' && (
          <DatePicker
            label={d.type === 'income' ? 'Recebido em (data efetiva)' : 'Pago em (data efetiva)'}
            value={d.paidAt ?? todayISO()}
            onChange={(v) => set('paidAt', v)}
          />
        )}

        {d.type === 'expense' && wishes.length > 0 && (
          <div className={cn('grid grid-cols-1 gap-3', selectedWishItems.length > 0 && 'sm:grid-cols-2')}>
            <Select
              label="Orçamento vinculado (opcional)"
              value={d.wishId ?? ''}
              onChange={(v) => setD((p) => ({ ...p, wishId: v || undefined, wishItemId: undefined }))}
              options={[
                { value: '', label: 'Nenhum orçamento' },
                ...wishes.filter((w) => w.status !== 'archived' || w.id === d.wishId).map((w) => ({ value: w.id, label: w.label })),
              ]}
            />
            {selectedWishItems.length > 0 && (
              <Select
                label="Item do orçamento"
                value={d.wishItemId ?? ''}
                onChange={(v) => set('wishItemId', v || undefined)}
                options={[
                  { value: '', label: 'Orçamento geral' },
                  ...selectedWishItems.map((it) => ({ value: it.id, label: it.label || 'Item' })),
                ]}
              />
            )}
          </div>
        )}

        {d.recurrence === 'installment' && (
          <div className="space-y-3 rounded-2xl border border-line bg-elevated/60 p-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input label="Parcela inicial" type="number" min={1} max={inst.total} value={inst.current}
                onChange={(e) => setInst((p) => ({ ...p, current: Math.max(1, Math.min(p.total, Number(e.target.value) || 1)) }))} />
              <Input label="Total de parcelas" type="number" min={Math.max(2, inst.current)} max={120} value={inst.total}
                onChange={(e) => setInst((p) => ({ ...p, total: Math.max(Math.max(2, p.current), Math.min(120, Number(e.target.value) || 2)) }))} />
            </div>

            {!editing && (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 items-end">
                  <DatePicker label="Última parcela (range)" value={endDate} min={d.date} onChange={onChangeEndDate} />
                  <div>
                    <span className="mb-1.5 block text-xs font-medium text-muted">Valor informado</span>
                    <div className="flex h-10 rounded-xl border border-line bg-surface p-0.5 text-xs">
                      {([['per', 'Por parcela'], ['total', 'Total dividido']] as ['per' | 'total', string][]).map(([m, l]) => (
                        <button key={m} type="button" onClick={() => setAmountMode(m)}
                          className={cn('flex-1 rounded-[10px] transition', amountMode === m ? 'bg-gold/15 text-gold font-medium' : 'text-muted')}>
                          {l}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border border-gold/25 bg-gold/10 px-3 py-2 text-xs text-muted">
                  Serão geradas <b className="text-ink">{remainingInstallments} parcelas</b> de{' '}
                  <b className="money text-ink">{formatBRL(perInstallment)}</b> ({monthLabel(monthOf(d.date))} → {monthLabel(monthOf(endDate))}).
                  Total: <b className="money text-ink">{formatBRL(perInstallment * remainingInstallments)}</b>.
                </div>
              </>
            )}
          </div>
        )}

        {!editing && d.recurrence === 'monthly' && (
          <div className="space-y-2 rounded-2xl border border-line bg-elevated/60 p-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 items-center">
              <Input label="Repetir nos próximos (meses)" type="number" min={1} max={24} value={repeatMonths}
                onChange={(e) => setRepeatMonths(Math.max(1, Math.min(24, Number(e.target.value) || 1)))} />
              <div className="pt-4 text-xs text-muted">
                {repeatMonths > 1
                  ? `Gera ${repeatMonths} lançamentos (${monthLabel(monthOf(d.date))} → ${monthLabel(monthOf(addMonthsToDate(d.date, repeatMonths - 1)))})`
                  : 'Cria apenas neste mês; projeções usam o Perfil.'}
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
