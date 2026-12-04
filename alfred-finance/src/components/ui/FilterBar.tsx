import { Search } from 'lucide-react'
import { Select } from './Select'
import { fieldClass } from './Input'
import { MonthPicker } from './MonthPicker'
import { DateRangePicker } from './DatePicker'
import { useFinance } from '@/context/FinanceContext'
import { monthStartEnd } from '@/utils/format'
import type { CategoryId, Filters, Recurrence, StatusFilter, TxSource, TxType } from '@/types'
import { cn } from '@/utils/cn'

export function FilterBar({ filters, onChange }: { filters: Filters; onChange: (f: Partial<Filters>) => void }) {
  const { categories, wishes } = useFinance()
  const range = filters.dateRange ?? monthStartEnd(filters.month)

  const setDateMode = (mode: 'month' | 'range') => {
    if (mode === 'range' && !filters.dateRange) {
      onChange({ dateMode: mode, dateRange: monthStartEnd(filters.month) })
    } else {
      onChange({ dateMode: mode })
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <div className="flex h-10 rounded-xl border border-line bg-elevated p-0.5 text-xs font-medium">
        {([['month', 'Mês'], ['range', 'Período']] as ['month' | 'range', string][]).map(([m, l]) => (
          <button key={m} type="button" onClick={() => setDateMode(m)}
            className={cn('rounded-[10px] px-2.5 transition', filters.dateMode === m ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}>
            {l}
          </button>
        ))}
      </div>

      {filters.dateMode === 'month' ? (
        <MonthPicker value={filters.month} onChange={(month) => onChange({ month })} />
      ) : (
        <DateRangePicker value={range} onChange={(dateRange) => onChange({ dateRange })} />
      )}

      <div className="w-full sm:w-44">
        <Select
          value={filters.category}
          onChange={(v) => onChange({ category: v as CategoryId | 'all' })}
          aria-label="Categoria"
          options={[
            { value: 'all', label: 'Todas categorias' },
            ...categories.map((c) => ({ value: c.id, label: c.label, color: c.color })),
          ]}
        />
      </div>

      <div className="w-full sm:w-36">
        <Select
          value={filters.recurrence}
          onChange={(v) => onChange({ recurrence: v as Recurrence | 'all' })}
          aria-label="Recorrência"
          options={[
            { value: 'all', label: 'Todas formas' },
            { value: 'monthly', label: 'Fixas' },
            { value: 'installment', label: 'Parceladas' },
            { value: 'none', label: 'Únicas' },
          ]}
        />
      </div>

      <div className="w-full sm:w-40">
        <Select
          value={filters.status}
          onChange={(v) => onChange({ status: v as StatusFilter })}
          aria-label="Status de pagamento"
          options={[
            { value: 'all', label: 'Todos status' },
            { value: 'pending', label: 'Pendentes' },
            { value: 'overdue', label: 'Atrasados' },
            { value: 'future', label: 'Agendados' },
            { value: 'paid', label: 'Pagos / Receb.' },
          ]}
        />
      </div>

      <div className="w-full sm:w-40">
        <Select
          value={filters.source ?? 'all'}
          onChange={(v) => onChange({ source: v as TxSource | 'all' })}
          aria-label="Origem"
          options={[
            { value: 'all', label: 'Todas origens' },
            { value: 'open-finance', label: 'Open Finance' },
            { value: 'manual', label: 'Manuais' },
          ]}
        />
      </div>

      {wishes.length > 0 && (
        <div className="w-full sm:w-48">
          <Select
            value={filters.wishId ?? 'all'}
            onChange={(v) => onChange({ wishId: v })}
            aria-label="Orçamento vinculado"
            options={[
              { value: 'all', label: 'Todos orçamentos' },
              { value: 'linked', label: 'Com orçamento' },
              { value: 'unlinked', label: 'Sem orçamento' },
              ...wishes.map((w) => ({ value: w.id, label: w.label })),
            ]}
          />
        </div>
      )}

      <div className="flex h-10 rounded-xl border border-line bg-elevated p-0.5 text-sm">
        {([['all', 'Todos'], ['income', 'Entradas'], ['expense', 'Saídas']] as [TxType | 'all', string][]).map(([v, l]) => (
          <button key={v} type="button" onClick={() => onChange({ type: v })}
            className={cn('rounded-[10px] px-3 transition', filters.type === v ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}>
            {l}
          </button>
        ))}
      </div>

      <div className="relative w-full min-w-0 sm:min-w-44 sm:flex-1">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input className={cn(fieldClass, 'pl-9')} placeholder="Buscar lançamento…" value={filters.search}
          onChange={(e) => onChange({ search: e.target.value })} />
      </div>
    </div>
  )
}
