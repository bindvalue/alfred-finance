import { useRef, useState, type FormEvent } from 'react'
import { AlertCircle, CalendarClock, Check, Clock, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { fieldClass } from '@/components/ui/Input'
import { Popover } from '@/components/ui/Popover'
import { useFinance } from '@/context/FinanceContext'
import { getTxVisualState, type TxVisualState } from '@/services/financeEngine'
import type { Transaction } from '@/types'
import { formatBRL, formatDate, formatDateShort, todayISO } from '@/utils/format'
import { cn } from '@/utils/cn'

interface Props {
  tx: Transaction
  compact?: boolean
  align?: 'left' | 'right'
}

export function TxStatusControl({ tx, compact = false, align = 'left' }: Props) {
  const { profile, updateTransaction } = useFinance()
  const anchorRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [paidAt, setPaidAt] = useState(todayISO())
  const [amountStr, setAmountStr] = useState(String(tx.amount))

  const today = todayISO()
  const state = getTxVisualState(tx, today)

  const handleClick = () => {
    if (tx.status === 'paid') {
      updateTransaction({ ...tx, status: 'pending', paidAt: undefined })
      return
    }
    if (tx.date <= today) {
      updateTransaction({ ...tx, status: 'paid', paidAt: today })
      return
    }
    // Lançamento futuro: abre popover para ajustar data efetiva e valor real
    setPaidAt(today)
    setAmountStr(String(tx.amount))
    setOpen(true)
  }

  const submitFuture = (e: FormEvent) => {
    e.preventDefault()
    const val = Number(amountStr)
    if (!paidAt || !(val > 0)) return
    updateTransaction({ ...tx, status: 'paid', paidAt, amount: val })
    setOpen(false)
  }

  const draftAmount = Number(amountStr) || 0
  const diff = draftAmount - tx.amount
  const signed = tx.type === 'income' ? draftAmount : -draftAmount
  const nextBalance = profile.currentBalance + signed

  const pillMeta: Record<TxVisualState, { icon: typeof Check; label: string; cls: string; title: string }> = {
    paid: {
      icon: Check,
      label: tx.type === 'income' ? (compact ? 'Receb.' : 'Recebido') : 'Pago',
      cls: 'bg-pos/15 text-pos hover:bg-pos/25',
      title: tx.paidAt
        ? `Efetivado em ${formatDate(tx.paidAt)} · clique para desfazer`
        : 'Clique para marcar como pendente',
    },
    early: {
      icon: Sparkles,
      label: compact ? 'Antecip.' : 'Antecipado',
      cls: 'bg-pos/15 text-pos ring-1 ring-pos/30 hover:bg-pos/25',
      title: `Antecipado em ${formatDate(tx.paidAt ?? today)} (competência ${formatDate(tx.date)}) · clique para desfazer`,
    },
    overdue: {
      icon: AlertCircle,
      label: 'Atrasado',
      cls: 'bg-neg/15 text-neg hover:bg-neg/25',
      title: `Previsto para ${formatDate(tx.date)} · clique para efetivar hoje`,
    },
    due_today: {
      icon: Clock,
      label: 'Hoje',
      cls: 'bg-warn/20 text-warn ring-1 ring-warn/35 hover:bg-warn/30',
      title: 'Vence hoje · clique para efetivar',
    },
    scheduled: {
      icon: CalendarClock,
      label: 'Agendado',
      cls: 'border border-line bg-elevated text-muted hover:border-gold/50 hover:text-ink',
      title: `Futuro (${formatDate(tx.date)}) · clique para antecipar`,
    },
  }

  const meta = pillMeta[state]
  const Icon = meta.icon

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        onClick={handleClick}
        title={meta.title}
        className={cn(
          'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition',
          meta.cls,
        )}
      >
        <Icon size={12} />
        <span>{meta.label}</span>
      </button>

      <Popover open={open} onClose={() => setOpen(false)} anchorRef={anchorRef} align={align} minWidth={286}>
        <form onSubmit={submitFuture} className="space-y-3 p-2.5">
          <div>
            <div className="text-xs font-semibold text-ink">
              {tx.type === 'income' ? 'Antecipar recebimento' : 'Antecipar pagamento'}
            </div>
            <div className="mt-0.5 text-[11px] text-muted">
              Competência <b className="text-ink">{formatDate(tx.date)}</b> mantida no planejamento
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-muted">
              <label htmlFor={`paid-at-${tx.id}`}>Efetivado em</label>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setPaidAt(today)}
                  className={cn(
                    'rounded-md px-1.5 py-0.5 text-[10px] font-medium transition',
                    paidAt === today ? 'bg-gold/15 text-gold' : 'hover:bg-surface text-muted hover:text-ink',
                  )}
                >
                  Hoje
                </button>
                <button
                  type="button"
                  onClick={() => setPaidAt(tx.date)}
                  className={cn(
                    'rounded-md px-1.5 py-0.5 text-[10px] font-medium transition',
                    paidAt === tx.date ? 'bg-gold/15 text-gold' : 'hover:bg-surface text-muted hover:text-ink',
                  )}
                >
                  {formatDateShort(tx.date)}
                </button>
              </div>
            </div>
            <input
              id={`paid-at-${tx.id}`}
              type="date"
              value={paidAt}
              onChange={(e) => setPaidAt(e.target.value)}
              className={cn(fieldClass, 'h-9 px-2.5 text-xs')}
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={`paid-val-${tx.id}`} className="block text-[11px] text-muted">
              Valor efetivo
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted">
                R$
              </span>
              <input
                id={`paid-val-${tx.id}`}
                type="number"
                step="0.01"
                min={0.01}
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                className={cn(fieldClass, 'money h-9 pl-8 pr-2.5 text-right text-xs')}
              />
            </div>
            {Math.abs(diff) >= 0.01 && draftAmount > 0 && (
              <div className={cn('text-[11px]', diff < 0 ? 'text-pos' : 'text-warn')}>
                {diff < 0
                  ? `${tx.type === 'expense' ? 'Desconto' : 'Redução'} de ${formatBRL(-diff)}`
                  : `Acréscimo de ${formatBRL(diff)}`}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-line/70 bg-surface/70 px-2.5 py-2 text-[11px]">
            <div className="flex items-center justify-between text-muted">
              <span>Saldo em conta</span>
              <span className={cn('money font-semibold', signed >= 0 ? 'text-pos' : 'text-ink')}>
                {signed >= 0 ? '+' : '−'} {formatBRL(Math.abs(signed))}
              </span>
            </div>
            <div className="mt-0.5 flex items-center justify-between text-muted">
              <span>Novo saldo</span>
              <span className={cn('money font-medium', nextBalance >= 0 ? 'text-ink' : 'text-neg')}>
                {formatBRL(nextBalance)}
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-1.5 pt-0.5">
            <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" size="sm" disabled={!paidAt || !(draftAmount > 0)}>
              <Check size={13} />Confirmar
            </Button>
          </div>
        </form>
      </Popover>
    </>
  )
}
