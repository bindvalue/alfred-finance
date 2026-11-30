import { useEffect, useState, type ReactNode } from 'react'

/**
 * Transição entre módulos: o conteúdo atual some rapidamente (fade-out) e o novo
 * entra em cascata. `render` recebe a chave exibida, que só troca após a saída.
 */
export function PageTransition({ pageKey, render }: { pageKey: string; render: (key: string) => ReactNode }) {
  const [shown, setShown] = useState(pageKey)
  const leaving = shown !== pageKey

  useEffect(() => {
    if (!leaving) return
    const t = setTimeout(() => { setShown(pageKey); window.scrollTo({ top: 0 }) }, 140)
    return () => clearTimeout(t)
  }, [leaving, pageKey])

  return (
    <div key={shown} className={leaving ? 'page-leave' : 'page-enter'}>
      {render(shown)}
    </div>
  )
}
