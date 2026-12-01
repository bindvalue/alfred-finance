import { useMemo, useState } from 'react'
import {
  Archive, Bike, BookmarkCheck, Car, Check, CheckCircle2, Copy, MoreHorizontal,
  Package, Pencil, Plus, Save, Trash2, Wrench,
} from 'lucide-react'
import { Topbar } from '@/components/layout/Layout'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { Dropdown } from '@/components/ui/Dropdown'
import { Field, Input, fieldClass } from '@/components/ui/Input'
import { MonthPicker } from '@/components/ui/MonthPicker'
import { Select } from '@/components/ui/Select'
import { ProjectionChart } from '@/components/charts/Charts'
import { useFinance } from '@/context/FinanceContext'
import { projectMonths, simulateWish } from '@/services/financeEngine'
import type { Verdict, WishAlternative, WishInput, WishSimulation, WishStatus } from '@/types'
import { addMonths, currentMonth, formatBRL, formatPct, monthLabel } from '@/utils/format'
import { cn } from '@/utils/cn'

const KINDS: { value: WishInput['kind']; label: string; icon: typeof Car }[] = [
  { value: 'car', label: 'Carro', icon: Car },
  { value: 'moto', label: 'Moto', icon: Bike },
  { value: 'equipment', label: 'Equipamento', icon: Wrench },
  { value: 'other', label: 'Outro', icon: Package },
]

const VERDICT: Record<Verdict, { label: string; tone: 'pos' | 'warn' | 'neg'; text: string }> = {
  go: { label: 'Pode comprar', tone: 'pos', text: 'O orçamento comporta a aquisição com folga.' },
  caution: { label: 'Com cautela', tone: 'warn', text: 'Cabe no orçamento, mas reduz bastante sua margem.' },
  no: { label: 'Não recomendado', tone: 'neg', text: 'O impacto compromete o equilíbrio mensal.' },
}

const STATUS_META: Record<WishStatus, { label: string; tone: 'neutral' | 'gold' | 'pos' | 'warn' }> = {
  planning: { label: 'Planejando', tone: 'gold' },
  approved: { label: 'Aprovado', tone: 'pos' },
  acquired: { label: 'Adquirido', tone: 'pos' },
  archived: { label: 'Arquivado', tone: 'neutral' },
}

const STATUS_OPTIONS: { value: WishStatus; label: string }[] = [
  { value: 'planning', label: 'Planejando' },
  { value: 'approved', label: 'Aprovado' },
  { value: 'acquired', label: 'Adquirido' },
  { value: 'archived', label: 'Arquivado' },
]

const blankInput = (): WishInput => ({
  label: 'Carro novo',
  kind: 'car',
  price: 90000,
  downPayment: 20000,
  installments: 48,
  monthlyInterestPct: 1.5,
  insuranceMonthly: 250,
  maintenanceMonthly: 150,
  taxesYearly: 2800,
  startMonth: addMonths(currentMonth(), 1),
})

export function WishSimulator() {
  const { profile, transactions, wishes, saveWish, removeWish } = useFinance()

  const [activeId, setActiveId] = useState<string | null>(() => wishes[0]?.id ?? null)
  const [w, setW] = useState<WishInput>(() => wishes[0]?.input ?? blankInput())
  const [status, setStatus] = useState<WishStatus>(() => wishes[0]?.status ?? 'planning')
  const [notes, setNotes] = useState<string>(() => wishes[0]?.notes ?? '')
  const [savedFlash, setSavedFlash] = useState(false)

  const activeWish = useMemo(() => wishes.find((item) => item.id === activeId) ?? null, [wishes, activeId])

  const dirty = useMemo(() => {
    if (!activeWish) return true
    return (
      JSON.stringify({ input: w, status, notes }) !==
      JSON.stringify({ input: activeWish.input, status: activeWish.status, notes: activeWish.notes })
    )
  }, [activeWish, w, status, notes])

  const set = <K extends keyof WishInput>(k: K, v: WishInput[K]) => {
    setSavedFlash(false)
    setW((p) => ({ ...p, [k]: v }))
  }
  const n = (v: string) => Math.max(Number(v) || 0, 0)

  const r = useMemo(() => simulateWish(w, transactions, profile), [w, transactions, profile])
  const v = VERDICT[r.verdict]
  const withWish = useMemo(
    () => projectMonths(transactions, profile, 12, r.monthlyImpact, w.startMonth),
    [transactions, profile, r.monthlyImpact, w.startMonth],
  )

  const loadWish = (item: WishSimulation) => {
    setActiveId(item.id)
    setW(item.input)
    setStatus(item.status)
    setNotes(item.notes)
    setSavedFlash(false)
  }

  const startNew = () => {
    setActiveId(null)
    setW({
      label: '',
      kind: 'car',
      price: 0,
      downPayment: 0,
      installments: 24,
      monthlyInterestPct: 0,
      insuranceMonthly: 0,
      maintenanceMonthly: 0,
      taxesYearly: 0,
      startMonth: addMonths(currentMonth(), 1),
    })
    setStatus('planning')
    setNotes('')
    setSavedFlash(false)
  }

  const handleSave = () => {
    if (!w.label.trim()) return
    const cleanInput: WishInput = { ...w, label: w.label.trim() }
    const saved = saveWish({
      id: activeWish?.id,
      createdAt: activeWish?.createdAt,
      label: cleanInput.label,
      kind: cleanInput.kind,
      input: cleanInput,
      result: r,
      verdict: r.verdict,
      status,
      notes,
    })
    setActiveId(saved.id)
    setW(saved.input)
    setSavedFlash(true)
  }

  const duplicateWish = (item: WishSimulation) => {
    const copyLabel = `${item.label} (cópia)`
    const copyInput: WishInput = { ...item.input, label: copyLabel }
    const copyRes = simulateWish(copyInput, transactions, profile)
    const created = saveWish({
      label: copyLabel,
      kind: item.kind,
      input: copyInput,
      result: copyRes,
      verdict: copyRes.verdict,
      status: 'planning',
      notes: item.notes,
    })
    loadWish(created)
  }

  const quickStatus = (item: WishSimulation, nextStatus: WishStatus) => {
    const fresh = simulateWish(item.input, transactions, profile)
    saveWish({
      id: item.id,
      createdAt: item.createdAt,
      label: item.label,
      kind: item.kind,
      input: item.input,
      result: fresh,
      verdict: fresh.verdict,
      status: nextStatus,
      notes: item.notes,
    })
    if (item.id === activeId) setStatus(nextStatus)
  }

  const handleDelete = (id: string) => {
    const remaining = wishes.filter((x) => x.id !== id)
    removeWish(id)
    if (id === activeId) {
      if (remaining[0]) loadWish(remaining[0])
      else startNew()
    }
  }

  const applyAlternative = (alt: WishAlternative, idx: number) => {
    setSavedFlash(false)
    setW((prev) => {
      const nextPrice = idx === 3 ? Math.round(prev.price * 0.8) : prev.price
      return {
        ...prev,
        price: nextPrice,
        downPayment: Math.min(Math.round(alt.downPayment), nextPrice),
        installments: alt.installments,
      }
    })
  }

  return (
    <>
      <Topbar
        title="Quero adquirir um novo brinquedo"
        subtitle="Monte, salve e acompanhe seus orçamentos antes de fechar negócio."
        actions={
          <>
            <Button variant="secondary" onClick={startNew}>
              <Plus size={16} />Novo orçamento
            </Button>
            <Button
              disabled={!w.label.trim() || (Boolean(activeWish) && !dirty)}
              onClick={handleSave}
            >
              {savedFlash && !dirty ? <Check size={16} /> : <Save size={16} />}
              {savedFlash && !dirty ? 'Salvo ✓' : activeWish ? 'Salvar alterações' : 'Salvar orçamento'}
            </Button>
          </>
        }
      />

      {/* Lista de orçamentos salvos */}
      <section className="mb-5">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
            <BookmarkCheck size={14} className="text-gold" />
            Meus orçamentos salvos ({wishes.length})
          </h2>
        </div>

        {wishes.length === 0 ? (
          <Card className="border-dashed p-4 text-center text-sm text-muted">
            Nenhum orçamento salvo ainda. Ajuste os valores abaixo e clique em <b className="text-ink">Salvar orçamento</b> para consultar e editar depois.
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {wishes.map((item) => {
              const selected = item.id === activeId
              const KindIcon = KINDS.find((k) => k.value === item.kind)?.icon ?? Package
              const live = simulateWish(item.input, transactions, profile)
              const verdictMeta = VERDICT[live.verdict]
              const stMeta = STATUS_META[item.status]
              return (
                <Card
                  key={item.id}
                  onClick={() => loadWish(item)}
                  className={cn(
                    'cursor-pointer p-4 transition-all hover:border-gold/50',
                    selected && 'border-gold/70 bg-elevated/50 ring-1 ring-gold/30',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', selected ? 'bg-gold/15 text-gold' : 'bg-elevated text-muted')}>
                        <KindIcon size={18} />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold">{item.label}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                          <Badge tone={stMeta.tone}>{stMeta.label}</Badge>
                          <Badge tone={verdictMeta.tone}>{verdictMeta.label}</Badge>
                        </div>
                      </div>
                    </div>

                    <div onClick={(e) => e.stopPropagation()}>
                      <Dropdown
                        trigger={<MoreHorizontal size={16} />}
                        items={[
                          { label: 'Editar', icon: <Pencil size={14} />, onClick: () => loadWish(item) },
                          { label: 'Duplicar', icon: <Copy size={14} />, onClick: () => duplicateWish(item) },
                          { label: 'Marcar como aprovado', icon: <CheckCircle2 size={14} />, onClick: () => quickStatus(item, 'approved') },
                          { label: 'Marcar como adquirido', icon: <Check size={14} />, onClick: () => quickStatus(item, 'acquired') },
                          { label: 'Arquivar', icon: <Archive size={14} />, onClick: () => quickStatus(item, 'archived') },
                          { label: 'Excluir', icon: <Trash2 size={14} />, danger: true, onClick: () => handleDelete(item.id) },
                        ]}
                      />
                    </div>
                  </div>

                  <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-line/70 pt-2.5 text-xs">
                    <div>
                      <dt className="text-muted">Valor</dt>
                      <dd className="money font-semibold text-ink">{formatBRL(item.input.price)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">Impacto / mês</dt>
                      <dd className="money font-semibold text-warn">{formatBRL(live.monthlyImpact)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">Parcelamento</dt>
                      <dd className="money text-ink">{item.input.installments}× de {formatBRL(live.installmentValue)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">Previsão</dt>
                      <dd className="capitalize text-ink">{monthLabel(item.input.startMonth, true)}</dd>
                    </div>
                  </dl>
                </Card>
              )
            })}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader
            title={activeWish ? 'Editando orçamento' : 'Novo orçamento'}
            subtitle={activeWish ? `Atualizado em ${new Date(activeWish.updatedAt).toLocaleDateString('pt-BR')}` : 'Preencha os custos previstos'}
            action={activeWish && dirty ? <Badge tone="warn">Não salvo</Badge> : undefined}
          />
          <div className="space-y-4 p-5">
            <div className="grid grid-cols-4 gap-2">
              {KINDS.map((k) => (
                <button key={k.value} type="button" onClick={() => set('kind', k.value)}
                  className={cn('flex flex-col items-center gap-1 rounded-xl border py-2.5 text-xs transition',
                    w.kind === k.value ? 'border-gold/60 bg-gold/10 text-gold' : 'border-line text-muted hover:text-ink')}>
                  <k.icon size={18} />{k.label}
                </button>
              ))}
            </div>
            <Input label="Nome do bem" value={w.label} onChange={(e) => set('label', e.target.value)} placeholder="Ex.: Civic 2024, MacBook Pro…" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input label="Valor do bem" money value={w.price || ''} onChange={(e) => set('price', n(e.target.value))} />
              <Input label="Entrada" money value={w.downPayment || ''} onChange={(e) => set('downPayment', Math.min(n(e.target.value), w.price))} />
              <Input label="Parcelas" type="number" min={1} max={120} value={w.installments} onChange={(e) => set('installments', Math.max(1, n(e.target.value)))} />
              <Input label="Juros (opcional)" type="number" step="0.01" min={0} suffix="% a.m." value={w.monthlyInterestPct} onChange={(e) => set('monthlyInterestPct', n(e.target.value))} />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input label="Seguro / mês" money value={w.insuranceMonthly || ''} onChange={(e) => set('insuranceMonthly', n(e.target.value))} />
              <Input label="Manutenção / mês" money value={w.maintenanceMonthly || ''} onChange={(e) => set('maintenanceMonthly', n(e.target.value))} />
              <Input label="Impostos e docs / ano" money value={w.taxesYearly || ''} onChange={(e) => set('taxesYearly', n(e.target.value))} hint="IPVA, licenciamento…" />
              <MonthPicker variant="field" label="Data desejada" value={w.startMonth} onChange={(x) => set('startMonth', x)} />
            </div>
            <div className="grid grid-cols-1 gap-3">
              <Select
                label="Status do orçamento"
                value={status}
                onChange={(val) => { setSavedFlash(false); setStatus(val as WishStatus) }}
                options={STATUS_OPTIONS}
              />
              <Field label="Observações">
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => { setSavedFlash(false); setNotes(e.target.value) }}
                  placeholder="Link do anúncio, concessionária, detalhes…"
                  className={cn(fieldClass, 'h-auto py-2 resize-y')}
                />
              </Field>
            </div>
          </div>
        </Card>

        <div className="space-y-4 lg:col-span-3">
          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs text-muted">Veredito do Alfred</div>
                <div className="mt-1 font-display text-2xl">{v.label}</div>
              </div>
              <Badge tone={v.tone} className="px-3 py-1 text-sm">{formatPct(r.commitmentAfter)} comprometido</Badge>
            </div>
            <p className="mt-2 text-sm text-muted">{v.text}</p>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted">{r.reasons.map((x) => <li key={x}>{x}</li>)}</ul>
          </Card>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Metric label="Parcela" value={formatBRL(r.installmentValue)} />
            <Metric label="Impacto mensal" value={formatBRL(r.monthlyImpact)} tone="warn" />
            <Metric label="Sobra antes" value={formatBRL(r.leftoverBefore)} />
            <Metric label="Sobra depois" value={formatBRL(r.leftoverAfter)} tone={r.leftoverAfter >= 0 ? 'pos' : 'neg'} />
            <Metric label="Total pago" value={formatBRL(r.totalPaid)} />
            <Metric label="Juros totais" value={formatBRL(r.totalInterest)} />
            <Metric label="Financiado" value={formatBRL(r.financedAmount)} />
            <Metric label="Comprometimento" value={`${formatPct(r.commitmentBefore)} → ${formatPct(r.commitmentAfter)}`} />
          </div>

          <Card>
            <CardHeader title="Fluxo com a aquisição" subtitle="Próximos 12 meses incluindo o novo custo mensal" />
            <div className="p-3"><ProjectionChart data={withWish} /></div>
          </Card>
        </div>
      </div>

      <h2 className="mb-3 mt-6 font-display text-lg">Cenários alternativos</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {r.alternatives.map((a, idx) => (
          <Card key={a.title} className="flex flex-col p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">{a.title}</span>
              <Badge tone={VERDICT[a.verdict].tone}>{VERDICT[a.verdict].label}</Badge>
            </div>
            <p className="mt-1 text-xs text-muted">{a.description}</p>
            <dl className="mt-3 flex-1 space-y-1 text-sm">
              <Row k="Entrada" v={formatBRL(a.downPayment)} />
              <Row k="Parcelas" v={`${a.installments}×`} />
              <Row k="Impacto mensal" v={formatBRL(a.monthlyImpact)} />
              <Row k="Comprometimento" v={formatPct(a.commitmentAfter)} />
            </dl>
            <Button size="sm" variant="secondary" className="mt-3 w-full" onClick={() => applyAlternative(a, idx)}>
              Aplicar cenário
            </Button>
          </Card>
        ))}
      </div>
    </>
  )
}

const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="flex justify-between"><dt className="text-muted">{k}</dt><dd className="money">{v}</dd></div>
)

function Metric({ label, value, tone }: { label: string; value: string; tone?: 'pos' | 'neg' | 'warn' }) {
  const c = tone ? { pos: 'text-pos', neg: 'text-neg', warn: 'text-warn' }[tone] : ''
  return (
    <Card className="p-3">
      <div className="text-[11px] text-muted">{label}</div>
      <div className={cn('money mt-1 text-sm font-semibold', c)}>{value}</div>
    </Card>
  )
}
