const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const brlCompact = new Intl.NumberFormat('pt-BR', {
  style: 'currency', currency: 'BRL', notation: 'compact', maximumFractionDigits: 1,
})

export const formatBRL = (v: number) => brl.format(v)
export const formatBRLCompact = (v: number) => brlCompact.format(v)
export const formatPct = (v: number, digits = 0) =>
  `${(Number.isFinite(v) ? v : 0).toLocaleString('pt-BR', {
    minimumFractionDigits: digits, maximumFractionDigits: digits,
  })}%`

export const uid = () => crypto.randomUUID() // uuid v4: compatível com colunas uuid do Postgres

/* ----- datas (YYYY-MM e YYYY-MM-DD, sem fuso) ----- */
export const monthOf = (date: string) => date.slice(0, 7)
export const currentMonth = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
export const todayISO = () => {
  const d = new Date()
  return `${currentMonth()}-${String(d.getDate()).padStart(2, '0')}`
}
export const addMonths = (month: string, n: number) => {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
export const monthDiff = (from: string, to: string) => {
  const [y1, m1] = from.split('-').map(Number)
  const [y2, m2] = to.split('-').map(Number)
  return (y2 - y1) * 12 + (m2 - m1)
}
export const monthLabel = (month: string, long = false) => {
  const [y, m] = month.split('-').map(Number)
  const s = new Date(y, m - 1, 1).toLocaleDateString('pt-BR', {
    month: long ? 'long' : 'short', year: long ? 'numeric' : '2-digit',
  })
  return s.replace('.', '')
}
export const formatDate = (iso: string) => {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

export const formatDateShort = (iso: string) => {
  const [, m, d] = iso.split('-')
  return `${d}/${m}`
}

/** Soma `n` meses a uma data YYYY-MM-DD mantendo o dia (com clamp no fim do mês). */
export const addMonthsToDate = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number)
  const target = new Date(y, m - 1 + n, 1)
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
  const day = Math.min(d, lastDay)
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** Retorna YYYY-MM-DD dentro do mês `month` (YYYY-MM), ajustando `day` (1–31) ao último dia do mês. */
export const dateInMonth = (month: string, day = 10) => {
  const [y, m] = month.split('-').map(Number)
  const lastDay = new Date(y, m, 0).getDate()
  const clamped = Math.max(1, Math.min(Math.round(day) || 10, lastDay))
  return `${month}-${String(clamped).padStart(2, '0')}`
}

export const monthStartEnd = (month: string) => {
  const [y, m] = month.split('-').map(Number)
  const lastDay = new Date(y, m, 0).getDate()
  return {
    start: `${month}-01`,
    end: `${month}-${String(lastDay).padStart(2, '0')}`,
  }
}
