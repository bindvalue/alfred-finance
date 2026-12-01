import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { CATEGORY_COLORS } from '@/data/categories'
import { Field, fieldClass } from './Input'
import { Popover } from './Popover'
import { cn } from '@/utils/cn'

interface ColorPickerProps {
  label?: string
  value: string // #RRGGBB
  onChange: (hex: string) => void
  previewLabel?: string
  compact?: boolean
  className?: string
  'aria-label'?: string
}

interface Hsv { h: number; s: number; v: number }

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

export function normalizeHex(raw: string): string | null {
  const s = raw.trim().replace(/^#/, '')
  if (/^[0-9a-fA-F]{3}$/.test(s)) {
    return `#${s.split('').map((c) => c + c).join('')}`.toUpperCase()
  }
  if (/^[0-9a-fA-F]{6}$/.test(s)) {
    return `#${s}`.toUpperCase()
  }
  return null
}

export function hexToHsv(hex: string): Hsv {
  const norm = normalizeHex(hex) ?? '#F59E0B'
  const r = parseInt(norm.slice(1, 3), 16) / 255
  const g = parseInt(norm.slice(3, 5), 16) / 255
  const b = parseInt(norm.slice(5, 7), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  let h = 0
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h = Math.round(h * 60)
    if (h < 0) h += 360
  }
  const s = max === 0 ? 0 : d / max
  return { h, s, v: max }
}

export function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = v - c
  let r = 0, g = 0, b = 0
  if (h < 60) [r, g, b] = [c, x, 0]
  else if (h < 120) [r, g, b] = [x, c, 0]
  else if (h < 180) [r, g, b] = [0, c, x]
  else if (h < 240) [r, g, b] = [0, x, c]
  else if (h < 300) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]
  const toHex = (n: number) => Math.round((n + m) * 255).toString(16).padStart(2, '0')
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase()
}

export function ColorPicker({
  label, value, onChange, previewLabel, compact = false, className, 'aria-label': ariaLabel,
}: ColorPickerProps) {
  const [open, setOpen] = useState(false)
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(value))
  const [hexInput, setHexInput] = useState(() => normalizeHex(value) ?? '#F59E0B')
  const triggerRef = useRef<HTMLButtonElement>(null)
  const draggingSv = useRef(false)
  const draggingHue = useRef(false)

  const currentHex = normalizeHex(value) ?? '#F59E0B'

  useEffect(() => {
    setHexInput(currentHex)
    const fromHsv = hsvToHex(hsv.h, hsv.s, hsv.v)
    if (fromHsv !== currentHex) {
      setHsv(hexToHsv(currentHex))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentHex])

  const commitHsv = (next: Hsv) => {
    setHsv(next)
    const hex = hsvToHex(next.h, next.s, next.v)
    setHexInput(hex)
    onChange(hex)
  }

  const updateSvFromEvent = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const s = clamp((e.clientX - rect.left) / rect.width, 0, 1)
    const v = clamp(1 - (e.clientY - rect.top) / rect.height, 0, 1)
    commitHsv({ h: hsv.h, s, v })
  }

  const updateHueFromEvent = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const h = Math.round(clamp((e.clientX - rect.left) / rect.width, 0, 1) * 359)
    commitHsv({ ...hsv, h })
  }

  const onHexChange = (raw: string) => {
    setHexInput(raw)
    const parsed = normalizeHex(raw)
    if (parsed) {
      setHsv(hexToHsv(parsed))
      onChange(parsed)
    }
  }

  const trigger = (
    <button
      ref={triggerRef}
      type="button"
      aria-label={ariaLabel ?? label ?? 'Selecionar cor'}
      aria-expanded={open}
      onClick={() => setOpen((o) => !o)}
      className={cn(
        compact
          ? 'inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-line bg-elevated px-2 text-xs text-ink transition hover:border-muted/50 focus:border-gold/60'
          : cn(fieldClass, 'flex w-full items-center justify-between gap-2 text-left'),
        open && 'border-gold/60 ring-2 ring-gold/30',
        className,
      )}
    >
      <span className="flex min-w-0 items-center gap-2">
        <span
          className={cn('shrink-0 rounded-full ring-1 ring-white/25 shadow-sm', compact ? 'h-4 w-4' : 'h-5 w-5')}
          style={{ background: currentHex }}
        />
        {!compact && (
          <>
            <span className="font-mono text-xs uppercase text-muted">{currentHex}</span>
            {previewLabel && (
              <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-line bg-surface px-2 py-0.5 text-xs">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: currentHex }} />
                <span className="truncate">{previewLabel}</span>
              </span>
            )}
          </>
        )}
      </span>
      <ChevronDown
        size={compact ? 13 : 16}
        className={cn('shrink-0 text-muted transition-transform duration-200', open && 'rotate-180 text-gold')}
      />
    </button>
  )

  const pureHue = hsvToHex(hsv.h, 1, 1)

  return (
    <>
      {label ? <Field label={label}>{trigger}</Field> : trigger}
      <Popover open={open} onClose={() => setOpen(false)} anchorRef={triggerRef} minWidth={280}>
        <div className="space-y-3 p-2.5">
          {/* Área 2D Saturação × Brilho */}
          <div
            role="slider"
            aria-label="Saturação e brilho"
            tabIndex={0}
            onPointerDown={(e) => {
              draggingSv.current = true
              e.currentTarget.setPointerCapture(e.pointerId)
              updateSvFromEvent(e)
            }}
            onPointerMove={(e) => { if (draggingSv.current) updateSvFromEvent(e) }}
            onPointerUp={(e) => {
              draggingSv.current = false
              e.currentTarget.releasePointerCapture(e.pointerId)
            }}
            style={{ backgroundColor: pureHue }}
            className="relative h-36 w-full cursor-crosshair touch-none select-none overflow-hidden rounded-xl border border-white/10"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-white to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-t from-black to-transparent" />
            <span
              style={{
                left: `${hsv.s * 100}%`,
                top: `${(1 - hsv.v) * 100}%`,
                backgroundColor: currentHex,
              }}
              className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md"
            />
          </div>

          {/* Slider de Matiz (Hue) */}
          <div
            role="slider"
            aria-label="Matiz"
            aria-valuemin={0}
            aria-valuemax={359}
            aria-valuenow={hsv.h}
            tabIndex={0}
            onPointerDown={(e) => {
              draggingHue.current = true
              e.currentTarget.setPointerCapture(e.pointerId)
              updateHueFromEvent(e)
            }}
            onPointerMove={(e) => { if (draggingHue.current) updateHueFromEvent(e) }}
            onPointerUp={(e) => {
              draggingHue.current = false
              e.currentTarget.releasePointerCapture(e.pointerId)
            }}
            style={{
              background: 'linear-gradient(to right, #f00 0%, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00 100%)',
            }}
            className="relative h-3.5 w-full cursor-pointer touch-none select-none rounded-full border border-white/10"
          >
            <span
              style={{ left: `${(hsv.h / 359) * 100}%`, backgroundColor: pureHue }}
              className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md"
            />
          </div>

          {/* Paleta rápida curada (24 cores) */}
          <div className="grid grid-cols-8 gap-1.5">
            {CATEGORY_COLORS.map((c) => {
              const selected = c.toUpperCase() === currentHex
              return (
                <button
                  key={c}
                  type="button"
                  aria-label={`Cor ${c}`}
                  onClick={() => { setHsv(hexToHsv(c)); onChange(c.toUpperCase()) }}
                  style={{ background: c }}
                  className={cn(
                    'flex h-6 w-6 items-center justify-center rounded-full transition hover:scale-110',
                    selected && 'ring-2 ring-gold ring-offset-2 ring-offset-elevated scale-110',
                  )}
                >
                  {selected && <Check size={12} className="text-white drop-shadow" />}
                </button>
              )
            })}
          </div>

          {/* Campo HEX manual + prévia ao vivo */}
          <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
            <input
              type="text"
              aria-label="Código hexadecimal da cor"
              value={hexInput}
              maxLength={7}
              onChange={(e) => onHexChange(e.target.value)}
              onBlur={() => setHexInput(currentHex)}
              className={cn(fieldClass, 'h-8 w-24 rounded-lg px-2 font-mono text-xs uppercase')}
            />
            <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-xs">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: currentHex }} />
              <span className="truncate font-medium">{previewLabel || 'Categoria'}</span>
            </span>
          </div>
        </div>
      </Popover>
    </>
  )
}
