import { useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Topbar } from '@/components/layout/Layout'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader, Stat } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { categoryMeta, expenseCategories } from '@/data/categories'
import { useFinance } from '@/context/FinanceContext'
import { profileMetrics } from '@/services/financeEngine'
import type { CategoryId, CategoryMeta, Profile } from '@/types'
import { formatBRL, formatPct, uid } from '@/utils/format'
import { CategoryManagerModal } from '@/modules/transactions/CategoryManagerModal'

export function ProfileModule() {
  const { profile, setProfile, categories } = useFinance()
  const [draft, setDraft] = useState<Profile>(profile)
  const [saved, setSaved] = useState(false)
  const [catOpen, setCatOpen] = useState(false)
  const [onCatCreated, setOnCatCreated] = useState<((c: CategoryMeta) => void) | undefined>(undefined)

  const m = useMemo(() => profileMetrics(draft), [draft])
  const dirty = JSON.stringify(draft) !== JSON.stringify(profile)
  const expCats = useMemo(() => expenseCategories(categories), [categories])
  const estimateCats = useMemo(() => expCats.filter((c) => c.id !== 'housing'), [expCats])

  const patch = (p: Partial<Profile>) => { setSaved(false); setDraft((d) => ({ ...d, ...p })) }
  const num = (v: string) => Math.max(Number(v) || 0, 0)

  return (
    <>
      <Topbar title="Perfil financeiro" subtitle="A base de todos os cálculos do Alfred."
        actions={<Button disabled={!dirty} onClick={() => { setProfile(draft); setSaved(true) }}>{saved ? 'Salvo ✓' : 'Salvar alterações'}</Button>} />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat label="Sobra mensal" value={formatBRL(m.leftover)} tone={m.leftover >= 0 ? 'pos' : 'neg'} sub={`Renda ${formatBRL(draft.monthlyIncome)} − gastos ${formatBRL(m.committed)}`} />
        <Stat label="Comprometimento de renda" value={formatPct(m.commitmentPct, 1)}
          tone={m.commitmentPct > 80 ? 'neg' : m.commitmentPct > 70 ? 'warn' : 'pos'} sub="Recomendado: até 70%" />
        <Stat label="Reserva" value={formatPct(m.reserveProgressPct)} tone="gold"
          sub={m.monthsToReserve === null ? 'Sem sobra para atingir a meta' : m.monthsToReserve === 0 ? 'Meta atingida' : `Meta em ~${m.monthsToReserve} meses`} />
      </section>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Renda e saldo" />
          <div className="space-y-4 p-5">
            <Input label="Seu nome" value={draft.name} onChange={(e) => patch({ name: e.target.value })} />
            <Input label="Salário / renda mensal líquida" money value={draft.monthlyIncome || ''} onChange={(e) => patch({ monthlyIncome: num(e.target.value) })} />
            <Input label="Saldo atual em conta" money value={draft.currentBalance || ''} onChange={(e) => patch({ currentBalance: Number(e.target.value) || 0 })}
              hint="Ponto de partida das projeções." />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input label="Meta de reserva" money value={draft.reserveGoal || ''} onChange={(e) => patch({ reserveGoal: num(e.target.value) })} hint="Sugestão: 6× seus gastos." />
              <Input label="Reserva atual" money value={draft.reserveCurrent || ''} onChange={(e) => patch({ reserveCurrent: num(e.target.value) })} />
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Estimativas mensais (variáveis)"
            subtitle={`Total ${formatBRL(m.variableTotal)}`}
            action={<Button size="sm" variant="ghost" onClick={() => { setOnCatCreated(undefined); setCatOpen(true) }}><Plus size={14} />Categoria</Button>}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 p-5">
            {estimateCats.map((c) => (
              <Input key={c.id} label={c.label} money value={draft.estimates[c.id] || ''}
                onChange={(e) => patch({ estimates: { ...draft.estimates, [c.id]: num(e.target.value) } })} />
            ))}
          </div>
        </Card>
      </div>

      <FixedExpenses
        draft={draft}
        patch={patch}
        total={m.fixedTotal}
        categories={categories}
        expenseCats={expCats}
        onOpenNewCategory={(cb) => { setOnCatCreated(() => cb); setCatOpen(true) }}
      />

      <CategoryManagerModal
        open={catOpen}
        onClose={() => setCatOpen(false)}
        defaultKind="expense"
        onCreated={onCatCreated}
      />
    </>
  )
}

function FixedExpenses({
  draft, patch, total, categories, expenseCats, onOpenNewCategory,
}: {
  draft: Profile
  patch: (p: Partial<Profile>) => void
  total: number
  categories: CategoryMeta[]
  expenseCats: CategoryMeta[]
  onOpenNewCategory: (cb: (c: CategoryMeta) => void) => void
}) {
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [cat, setCat] = useState<CategoryId>('housing')

  const add = () => {
    if (!name.trim() || !Number(amount)) return
    patch({ fixedExpenses: [...draft.fixedExpenses, { id: uid(), name: name.trim(), amount: Number(amount), category: cat }] })
    setName(''); setAmount('')
  }

  return (
    <Card className="mt-4">
      <CardHeader title="Despesas fixas" subtitle="Valores recorrentes todo mês" action={<Badge tone="gold" className="money">{formatBRL(total)}</Badge>} />
      <ul className="divide-y divide-line px-5 pt-2">
        {draft.fixedExpenses.map((f) => {
          const meta = categoryMeta(f.category, categories)
          return (
            <li key={f.id} className="flex items-center justify-between py-2.5 text-sm">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full" style={{ background: meta.color }} />
                <span>{f.name}</span>
                <span className="text-xs text-muted">{meta.label}</span>
              </span>
              <span className="flex items-center gap-3">
                <span className="money">{formatBRL(f.amount)}</span>
                <button aria-label={`Remover ${f.name}`} className="text-muted hover:text-neg"
                  onClick={() => patch({ fixedExpenses: draft.fixedExpenses.filter((x) => x.id !== f.id) })}><Trash2 size={15} /></button>
              </span>
            </li>
          )
        })}
      </ul>
      <div className="grid grid-cols-1 items-end gap-3 p-5 sm:grid-cols-[1fr_160px_180px_auto]">
        <Input label="Nova despesa fixa" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Plano de telefone, Água e luz…" />
        <Input label="Valor" money value={amount} onChange={(e) => setAmount(e.target.value)} />
        <Select
          label="Categoria"
          value={cat}
          onChange={(v) => setCat(v as CategoryId)}
          options={expenseCats.map((c) => ({ value: c.id, label: c.label, color: c.color }))}
          footer={(close) => (
            <button type="button" onClick={() => { close(); onOpenNewCategory((created) => setCat(created.id)) }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-gold hover:bg-gold/10">
              <Plus size={14} />Nova categoria
            </button>
          )}
        />
        <Button variant="secondary" onClick={add}><Plus size={16} />Adicionar</Button>
      </div>
    </Card>
  )
}
