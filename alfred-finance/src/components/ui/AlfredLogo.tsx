import { useId, useState } from 'react'
import { cn } from '@/utils/cn'

type LogoSize = 'sm' | 'md' | 'lg'

interface AlfredLogoProps {
  size?: LogoSize
  framed?: boolean
  replayOnClick?: boolean
  className?: string
}

const SIZE_CLASSES: Record<LogoSize, string> = {
  sm: 'h-11 w-11',
  md: 'h-20 w-20',
  lg: 'h-24 w-24',
}

/**
 * Logo do Alfred: monograma 'A' integrado a uma gravata borboleta geométrica,
 * animada via @keyframes CSS (traço desenhado em âmbar #F59E0B + pulso sutil no nó).
 */
export function AlfredLogo({
  size = 'sm',
  framed = false,
  replayOnClick = false,
  className,
}: AlfredLogoProps) {
  const gradId = `alfred-amber-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const [animKey, setAnimKey] = useState(0)

  const replay = () => {
    if (replayOnClick) setAnimKey((k) => k + 1)
  }

  return (
    <div
      role="img"
      aria-label="Logo Alfred"
      onClick={replay}
      title={replayOnClick ? 'Clique para repetir a animação' : undefined}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center select-none',
        SIZE_CLASSES[size],
        framed && 'rounded-2xl border border-amber-500/20 bg-gradient-to-b from-elevated to-surface p-2 shadow-card',
        replayOnClick && 'cursor-pointer transition-transform hover:scale-105 active:scale-95',
        className,
      )}
    >
      <svg
        key={animKey}
        viewBox="8 6 32 35"
        className="h-full w-full overflow-visible"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={gradId} gradientUnits="userSpaceOnUse" x1="10" y1="8" x2="38" y2="38">
            <stop offset="0%" stopColor="#FBBF24" />
            <stop offset="55%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
        </defs>

        {/* Monograma 'A' desenhado em ~1s */}
        <path
          d="M 11 38 L 24 9 L 37 38"
          stroke={`url(#${gradId})`}
          strokeWidth={2.7}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="alfred-draw-a"
        />

        {/* Preenchimento translúcido sutil das asas da gravata borboleta */}
        <path
          d="M 24 27.5 L 15.6 23.2 L 15.6 31.8 Z"
          fill="#F59E0B"
          fillOpacity={0.14}
          className="alfred-fill-tie"
        />
        <path
          d="M 24 27.5 L 32.4 23.2 L 32.4 31.8 Z"
          fill="#F59E0B"
          fillOpacity={0.14}
          className="alfred-fill-tie"
        />

        {/* Traçado das asas da gravata borboleta (travessa do 'A') */}
        <path
          d="M 24 27.5 L 15.6 23.2 L 15.6 31.8 Z"
          stroke={`url(#${gradId})`}
          strokeWidth={2}
          strokeLinejoin="round"
          className="alfred-draw-tie"
        />
        <path
          d="M 24 27.5 L 32.4 23.2 L 32.4 31.8 Z"
          stroke={`url(#${gradId})`}
          strokeWidth={2}
          strokeLinejoin="round"
          className="alfred-draw-tie"
        />

        {/* Halo expansivo sutil e nó central da gravata */}
        <circle
          cx="24"
          cy="27.5"
          r="3.6"
          fill="#F59E0B"
          className="alfred-halo"
        />
        <polygon
          points="24,24.4 27.1,27.5 24,30.6 20.9,27.5"
          fill={`url(#${gradId})`}
          className="alfred-knot"
        />
      </svg>
    </div>
  )
}
