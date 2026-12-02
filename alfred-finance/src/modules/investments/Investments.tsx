import { useMemo, useState } from 'react'
import {
  ArrowDownLeft, ArrowUpRight, MoreHorizontal, Pencil, Plus,
  Sparkles, Trash2, TrendingUp,
} from 'lucide-react'
import { Topbar } from '@/components/layout/Layout'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { DatePicker } from '@/components/ui/DatePicker'
import { Dropdown } from '@/components/ui/Dropdown'
import { Field, Input, fieldClass } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import { PortfolioAllocationChart } from '@/components/charts/Charts'
import { useFinance } from '@/context/FinanceContext'
import { analyzePortfolio, ASSET_CLASSES, assetClassMeta } from '@/services/financeEngine'
import type { AssetClass, InvestmentAsset, InvestmentMovementType } from '@/types'
import { formatBRL, formatDate, formatPct, todayISO } from '@/utils/format'
import { cn } from '@/utils/cn'

const MOV_META: Record<InvestmentMovementType, { label: string; verb: string; tone: 'pos' | 'neg' | 'gold' }> = {
  deposit: { label: 'Aporte', verb: 'Novo aporte', tone: 'pos' },
  yield: { label: 'Rendimento', verb: 'Lançar rendimento', tone: 'gold' },
  withdraw: { label: 'Resgate', verb: 'Registrar resgate', tone: 'neg' },
}

export function Investments() {
  const {
    profile, investments, investmentMovements,
    saveInvestment, removeInvestment, addInvestmentMovement, removeInvestmentMovement,
  } = useFinance()

  const [classFilter, setClassFilter] = useState<'all' | AssetClass>('all')

  // Modal de Ativo
  const [assetModal, setAssetModal] = useState(false)
  const [editingAsset, setEditingAsset] = useState<InvestmentAsset | null>(null)
  const [name, setName] = useState('')
  const [ticker, setTicker] = useState('')
  const [assetClass, setAssetClass] = useState<AssetClass>('stocks')
  const [institution, setInstitution] = useState('')
  const [investedAmount, setInvestedAmount] = useState('')
  const [currentValue, setCurrentValue] = useState('')
  const [syncedCurrent, setSyncedCurrent] = useState(true)
  const [expectedYieldPct, setExpectedYieldPct] = useState('1.05')
  const [notes, setNotes] = useState('')

  // Modal de Movimento (Aporte / Rendimento / Resgate)
  const [movModal, setMovModal] = useState(false)
  const [movAssetId, setMovAssetId] = useState('')
  const [movType, setMovType] = useState<InvestmentMovementType>('deposit')
  const [movAmount, setMovAmount] = useState('')
  const [movDate, setMovDate] = useState(todayISO())
  const [movNote, setMovNote] = useState('')

  const portfolio = useMemo(
    () => analyzePortfolio(investments, profile, { includeReserve: true }),
    [investments, profile],
  )

  const filteredAssets = useMemo(
    () => (classFilter === 'all' ? investments : investments.filter((a) => a.assetClass === classFilter)),
    [investments, classFilter],
  )

  const openNewAsset = () => {
    setEditingAsset(null)
    setName('')
    setTicker('')
    setAssetClass('stocks')
    setInstitution('')
    setInvestedAmount('')
    setCurrentValue('')
    setSyncedCurrent(true)
    setExpectedYieldPct('1.05')
    setNotes('')
    setAssetModal(true)
  }

  const openEditAsset = (a: InvestmentAsset) => {
    setEditingAsset(a)
    setName(a.name)
    setTicker(a.ticker)
    setAssetClass(a.assetClass)
    setInstitution(a.institution)
    setInvestedAmount(String(a.investedAmount))
    setCurrentValue(String(a.currentValue))
    setSyncedCurrent(false)
    setExpectedYieldPct(String(a.expectedYieldPct))
    setNotes(a.notes)
    setAssetModal(true)
  }

  const onClassSelect = (cls: AssetClass) => {
    setAssetClass(cls)
    if (!editingAsset) {
      setExpectedYieldPct(String(assetClassMeta(cls).defaultYieldPct))
    }
  }

  const submitAsset = () => {
    if (!name.trim()) return
    const inv = Math.max(0, Number(investedAmount) || 0)
    const cur = syncedCurrent ? inv : Math.max(0, Number(currentValue) || 0)
    const yld = Math.max(0, Math.min(50, Number(expectedYieldPct) || 0))
    saveInvestment({
      id: editingAsset?.id,
      createdAt: editingAsset?.createdAt,
      name,
      ticker,
      assetClass,
      institution,
      investedAmount: inv,
      currentValue: cur,
      expectedYieldPct: yld,
      notes,
    })
    setAssetModal(false)
  }

  const openMovement = (assetId?: string, defaultType: InvestmentMovementType = 'deposit') => {
    const targetId = assetId || investments[0]?.id || ''
    if (!targetId) {
      openNewAsset()
      return
    }
    setMovAssetId(targetId)
    setMovType(defaultType)
    setMovAmount('')
    setMovDate(todayISO())
    setMovNote('')
    setMovModal(true)
  }

  const submitMovement = () => {
    const amt = Number(movAmount)
    if (!movAssetId || !(amt > 0) || !movDate) return
    addInvestmentMovement({
      investmentId: movAssetId,
      type: movType,
      amount: amt,
      date: movDate,
      note: movNote,
    })
    setMovModal(false)
  }

  const movAsset = investments.find((a) => a.id === movAssetId) ?? null
  const movPreviewValue = useMemo(() => {
    if (!movAsset) return 0
    const amt = Math.max(0, Number(movAmount) || 0)
    if (movType === 'withdraw') return Math.max(0, movAsset.currentValue - amt)
    return movAsset.currentValue + amt
  }, [movAsset, movAmount, movType])

  const gainPositive = portfolio.totalGain >= 0

  return (
    <>
      <Topbar
        title="Carteira de investimentos"
        subtitle="Gerencie seus ativos em ações, renda fixa, FIIs, cripto e acompanhe cada aporte."
        actions={
          <>
            <Button variant="secondary" onClick={openNewAsset}>
              <Plus size={16} />Novo ativo
            </Button>
            <Button onClick={() => openMovement(undefined, 'deposit')} disabled={!investments.length}>
              <ArrowUpRight size={16} />Novo aporte
            </Button>
          </>
        }
      />

      {/* Card Hero Apple Portfolio */}
      <Card className="p-6 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-muted">Patrimônio em carteira</div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="money font-display text-4xl font-semibold tracking-tight text-gold sm:text-5xl">
                {formatBRL(portfolio.totalValue)}
              </span>
              {portfolio.reserveValue > 0 && (
                <span className="text-sm text-muted">
                  + {formatBRL(portfolio.reserveValue)} no Pé de meia ={' '}
                  <span className="money font-medium text-ink">{formatBRL(portfolio.totalWithReserve)}</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {portfolio.totalInvested > 0 && (
              <Badge tone={gainPositive ? 'pos' : 'neg'} className="px-3 py-1 text-xs">
                {gainPositive ? '+' : '−'} {formatBRL(Math.abs(portfolio.totalGain))} ({gainPositive ? '+' : ''}
                {formatPct(portfolio.totalGainPct, 1)})
              </Badge>
            )}
            <Badge tone="neutral" className="px-3 py-1 text-xs">
              {portfolio.assetCount} {portfolio.assetCount === 1 ? 'ativo' : 'ativos'} · {portfolio.classCount}{' '}
              {portfolio.classCount === 1 ? 'classe' : 'classes'}
            </Badge>
          </div>
        </div>

        {/* Barra de alocação da carteira */}
        <div className="mt-5 flex h-2 overflow-hidden rounded-full bg-elevated">
          {portfolio.portfolioAllocation.map((s) => (
            <div
              key={s.id}
              style={{ width: `${s.sharePct}%`, background: s.color }}
              title={`${s.label}: ${formatBRL(s.value)} (${formatPct(s.sharePct, 1)})`}
            />
          ))}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-line/70 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="text-xs text-muted">Total aportado</div>
            <div className="money mt-0.5 text-lg font-semibold text-ink">{formatBRL(portfolio.totalInvested)}</div>
            <div className="text-[11px] text-muted">Capital investido nos ativos</div>
          </div>
          <div>
            <div className="text-xs text-muted">Resultado acumulado</div>
            <div className={cn('money mt-0.5 text-lg font-semibold', gainPositive ? 'text-pos' : 'text-neg')}>
              {gainPositive ? '+' : '−'} {formatBRL(Math.abs(portfolio.totalGain))}
            </div>
            <div className="text-[11px] text-muted">
              {portfolio.totalInvested > 0
                ? `${gainPositive ? '+' : ''}${formatPct(portfolio.totalGainPct, 1)} sobre o aportado`
                : 'Valorização + proventos'}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted">Rendimento mensal est.</div>
            <div className="money mt-0.5 text-lg font-semibold text-pos">
              + {formatBRL(portfolio.estimatedMonthlyYield)}
            </div>
            <div className="text-[11px] text-muted">
              Taxa média {formatPct(portfolio.weightedYieldPct, 2)} a.m.
            </div>
          </div>
          <div>
            <div className="text-xs text-muted">Patrimônio total investido</div>
            <div className="money mt-0.5 text-lg font-semibold text-ink">{formatBRL(portfolio.totalWithReserve)}</div>
            <div className="text-[11px] text-muted">Carteira + Pé de meia</div>
          </div>
        </div>
      </Card>

      {/* Corpo: Ativos (esq) + Gráfico de Alocação & Movimentações (dir) */}
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Lista de Ativos */}
        <Card className="flex flex-col overflow-hidden lg:col-span-7">
          <CardHeader
            title="Meus ativos"
            subtitle="Clique em + para aportar ou use o menu para lançar rendimentos"
            action={
              investments.length > 0 ? (
                <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-elevated p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setClassFilter('all')}
                    className={cn(
                      'rounded-lg px-2 py-1 font-medium transition',
                      classFilter === 'all' ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink',
                    )}
                  >
                    Todos
                  </button>
                  {ASSET_CLASSES.filter((c) => investments.some((a) => a.assetClass === c.id)).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setClassFilter(c.id)}
                      className={cn(
                        'rounded-lg px-2 py-1 font-medium transition',
                        classFilter === c.id ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink',
                      )}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              ) : undefined
            }
          />

          <div className="mt-2 flex-1">
            {investments.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-elevated text-gold">
                  <TrendingUp size={22} />
                </div>
                <div className="text-sm font-medium text-ink">Sua carteira ainda está vazia</div>
                <p className="mt-1 max-w-sm text-xs text-muted">
                  Adicione ativos como CDBs, Tesouro, Ações, FIIs ou Cripto para acompanhar seus aportes, rentabilidade e o gráfico de alocação na tela inicial.
                </p>
                <Button size="sm" className="mt-4" onClick={openNewAsset}>
                  <Plus size={14} />Cadastrar primeiro ativo
                </Button>
              </div>
            ) : filteredAssets.length === 0 ? (
              <p className="py-12 text-center text-xs text-muted">Nenhum ativo nesta classe.</p>
            ) : (
              <ul className="divide-y divide-line/60">
                {filteredAssets.map((a) => {
                  const meta = assetClassMeta(a.assetClass)
                  const gain = a.currentValue - a.investedAmount
                  const gainPct = a.investedAmount > 0 ? (gain / a.investedAmount) * 100 : 0
                  const share = portfolio.totalValue > 0 ? (a.currentValue / portfolio.totalValue) * 100 : 0
                  return (
                    <li key={a.id} className="flex items-center gap-3.5 px-5 py-3.5 transition hover:bg-elevated/40">
                      <span className="h-10 w-1 shrink-0 rounded-full" style={{ background: meta.color }} />

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-ink">{a.name}</span>
                          {a.ticker && <Badge tone="neutral">{a.ticker}</Badge>}
                          <Badge tone="neutral">{meta.label}</Badge>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                          {a.institution && <span>{a.institution} ·</span>}
                          <span>Aportado <b className="money text-ink">{formatBRL(a.investedAmount)}</b></span>
                          <span>· {formatPct(share, 1)} da carteira</span>
                          <span>· ~{formatPct(a.expectedYieldPct, 2)} a.m.</span>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <div className="money text-sm font-semibold text-ink">{formatBRL(a.currentValue)}</div>
                        <div className={cn('money text-[11px] font-medium', gain >= 0 ? 'text-pos' : 'text-neg')}>
                          {gain >= 0 ? '+' : '−'} {formatBRL(Math.abs(gain))}
                          {a.investedAmount > 0 && ` (${gain >= 0 ? '+' : ''}${formatPct(gainPct, 1)})`}
                        </div>
                      </div>

                      <button
                        type="button"
                        title={`Novo aporte em ${a.name}`}
                        aria-label={`Novo aporte em ${a.name}`}
                        onClick={() => openMovement(a.id, 'deposit')}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-line bg-elevated text-gold transition hover:border-gold/60 hover:bg-gold/10"
                      >
                        <Plus size={15} />
                      </button>

                      <Dropdown
                        trigger={<MoreHorizontal size={16} />}
                        items={[
                          { label: 'Novo aporte', icon: <ArrowUpRight size={14} />, onClick: () => openMovement(a.id, 'deposit') },
                          { label: 'Lançar rendimento', icon: <Sparkles size={14} />, onClick: () => openMovement(a.id, 'yield') },
                          { label: 'Registrar resgate', icon: <ArrowDownLeft size={14} />, onClick: () => openMovement(a.id, 'withdraw') },
                          { label: 'Editar ativo', icon: <Pencil size={14} />, onClick: () => openEditAsset(a) },
                          { label: 'Excluir ativo', icon: <Trash2 size={14} />, danger: true, onClick: () => removeInvestment(a.id) },
                        ]}
                      />
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </Card>

        {/* Coluna Direita: Onde está investido + Movimentações */}
        <div className="space-y-5 lg:col-span-5">
          <Card>
            <CardHeader
              title="Onde está investido"
              subtitle="Carteira + Pé de meia consolidados"
            />
            <div className="p-5 pt-2">
              <PortfolioAllocationChart
                slices={portfolio.allocation}
                total={portfolio.totalWithReserve}
                centerLabel="Total alocado"
              />
            </div>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader
              title="Movimentações recentes"
              subtitle="Histórico de aportes, rendimentos e resgates"
            />
            {investmentMovements.length === 0 ? (
              <p className="px-5 py-10 text-center text-xs text-muted">
                Nenhuma movimentação registrada ainda.
              </p>
            ) : (
              <ul className="max-h-80 divide-y divide-line/60 overflow-y-auto alfred-scroll">
                {investmentMovements.slice(0, 20).map((mov) => {
                  const asset = investments.find((a) => a.id === mov.investmentId)
                  const mm = MOV_META[mov.type]
                  return (
                    <li key={mov.id} className="flex items-center gap-3 px-5 py-3 text-xs">
                      <div
                        className={cn(
                          'flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                          mov.type === 'deposit'
                            ? 'bg-pos/15 text-pos'
                            : mov.type === 'yield'
                              ? 'bg-gold/15 text-gold'
                              : 'bg-neg/15 text-neg',
                        )}
                      >
                        {mov.type === 'deposit' ? (
                          <ArrowUpRight size={14} />
                        ) : mov.type === 'yield' ? (
                          <Sparkles size={14} />
                        ) : (
                          <ArrowDownLeft size={14} />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-ink">
                          {asset ? asset.name : 'Ativo'} · <span className="text-muted">{mm.label}</span>
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-muted">
                          {formatDate(mov.date)}
                          {mov.note ? ` · ${mov.note}` : ''}
                        </div>
                      </div>

                      <span className={cn('money shrink-0 font-semibold', mov.type === 'withdraw' ? 'text-neg' : 'text-pos')}>
                        {mov.type === 'withdraw' ? '−' : '+'} {formatBRL(mov.amount)}
                      </span>

                      <button
                        type="button"
                        title="Estornar movimentação"
                        aria-label="Estornar movimentação"
                        onClick={() => removeInvestmentMovement(mov.id)}
                        className="rounded-lg p-1 text-muted transition hover:bg-neg/15 hover:text-neg"
                      >
                        <Trash2 size={13} />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        </div>
      </div>

      {/* Modal: Novo / Editar Ativo */}
      <Modal
        open={assetModal}
        onClose={() => setAssetModal(false)}
        title={editingAsset ? 'Editar ativo' : 'Novo ativo na carteira'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAssetModal(false)}>Cancelar</Button>
            <Button disabled={!name.trim()} onClick={submitAsset}>
              {editingAsset ? 'Salvar alterações' : 'Adicionar ativo'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Classe do ativo"
              value={assetClass}
              onChange={(v) => onClassSelect(v as AssetClass)}
              options={ASSET_CLASSES.map((c) => ({ value: c.id, label: c.label, color: c.color }))}
            />
            <Input
              label="Ticker / código (opcional)"
              value={ticker}
              onChange={(e) => setTicker(e.target.value)}
              placeholder="Ex.: PETR4, MXRF11, BTC…"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Nome do ativo"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Tesouro IPCA+ 2035, Itaú, Bitcoin…"
            />
            <Input
              label="Corretora / banco (opcional)"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              placeholder="Ex.: XP, BTG, Nubank, Binance…"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              label="Total aportado"
              money
              value={investedAmount}
              onChange={(e) => {
                const v = e.target.value
                setInvestedAmount(v)
                if (syncedCurrent) setCurrentValue(v)
              }}
              placeholder="0,00"
            />
            <Input
              label="Valor atual"
              money
              value={currentValue}
              onChange={(e) => {
                setSyncedCurrent(false)
                setCurrentValue(e.target.value)
              }}
              placeholder="0,00"
            />
            <Input
              label="Rendimento est."
              type="number"
              step="0.01"
              min={0}
              max={50}
              suffix="% a.m."
              value={expectedYieldPct}
              onChange={(e) => setExpectedYieldPct(e.target.value)}
            />
          </div>

          <Field label="Observações">
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Objetivo, vencimento, preço médio…"
              className={cn(fieldClass, 'h-auto resize-y py-2')}
            />
          </Field>
        </div>
      </Modal>

      {/* Modal: Novo Movimento */}
      <Modal
        open={movModal}
        onClose={() => setMovModal(false)}
        title={MOV_META[movType].verb}
        footer={
          <>
            <Button variant="ghost" onClick={() => setMovModal(false)}>Cancelar</Button>
            <Button disabled={!movAssetId || !(Number(movAmount) > 0) || !movDate} onClick={submitMovement}>
              Confirmar
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-elevated p-0.5 text-xs font-medium">
            {(['deposit', 'yield', 'withdraw'] as InvestmentMovementType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setMovType(t)}
                className={cn(
                  'rounded-[10px] py-2 transition',
                  movType === t
                    ? t === 'deposit'
                      ? 'bg-pos/20 text-pos'
                      : t === 'yield'
                        ? 'bg-gold/20 text-gold'
                        : 'bg-neg/20 text-neg'
                    : 'text-muted hover:text-ink',
                )}
              >
                {MOV_META[t].label}
              </button>
            ))}
          </div>

          <Select
            label="Ativo"
            value={movAssetId}
            onChange={setMovAssetId}
            options={investments.map((a) => ({
              value: a.id,
              label: a.ticker ? `${a.name} (${a.ticker})` : a.name,
              color: assetClassMeta(a.assetClass).color,
            }))}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Valor"
              money
              autoFocus
              value={movAmount}
              onChange={(e) => setMovAmount(e.target.value)}
              placeholder="0,00"
            />
            <DatePicker label="Data" value={movDate} onChange={setMovDate} />
          </div>

          <Input
            label="Observação (opcional)"
            value={movNote}
            onChange={(e) => setMovNote(e.target.value)}
            placeholder={
              movType === 'deposit'
                ? 'Ex.: Compra mensal, rebalanceamento…'
                : movType === 'yield'
                  ? 'Ex.: Dividendos, JCP, valorização mensal…'
                  : 'Ex.: Realização de lucro, ajuste…'
            }
          />

          {movAsset && (
            <div className="flex items-center justify-between rounded-xl border border-line bg-elevated/60 px-3.5 py-2.5 text-xs">
              <span className="text-muted">Novo saldo em {movAsset.name}</span>
              <span className="money text-sm font-semibold text-gold">{formatBRL(movPreviewValue)}</span>
            </div>
          )}
        </div>
      </Modal>
    </>
  )
}
