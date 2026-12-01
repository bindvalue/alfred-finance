import { useEffect, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { AlfredLogo } from '@/components/ui/AlfredLogo'
import { Footer } from '@/components/layout/Layout'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'

export function Login({ db }: { db: SupabaseClient }) {
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null)

  useEffect(() => {
    const search = new URLSearchParams(window.location.search)
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const err = search.get('error_description') || hash.get('error_description')
    if (err) {
      setMsg({ text: err, error: true })
      window.history.replaceState({}, document.title, window.location.pathname)
    }
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setMsg(null)
    const { data, error } = mode === 'in'
      ? await db.auth.signInWithPassword({ email, password })
      : await db.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } })
    setBusy(false)
    if (error) return setMsg({ text: error.message, error: true })
    if (mode === 'up' && !data.session)
      setMsg({ text: 'Conta criada! Confirme o e-mail enviado para entrar.', error: false })
  }

  const signInWithGoogle = async () => {
    setGoogleBusy(true); setMsg(null)
    const { error } = await db.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
        queryParams: { prompt: 'select_account' },
      },
    })
    if (error) {
      setGoogleBusy(false)
      setMsg({ text: error.message, error: true })
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-between px-4 py-8">
      <form onSubmit={submit} className="my-auto w-full max-w-sm animate-sheet-in space-y-5 rounded-2xl border border-line bg-surface p-7 shadow-card">
        <div className="text-center">
          <AlfredLogo size="md" className="mx-auto mb-3" />
          <h1 className="font-display text-2xl">Alfred</h1>
          <p className="mt-1 text-sm text-muted">{mode === 'in' ? 'Bem-vindo de volta.' : 'Crie sua conta.'}</p>
        </div>

        <button
          type="button"
          disabled={busy || googleBusy}
          onClick={signInWithGoogle}
          className="flex h-10 w-full items-center justify-center gap-2.5 rounded-xl border border-line bg-elevated text-sm font-medium text-ink transition hover:bg-line/40 disabled:pointer-events-none disabled:opacity-40"
        >
          <GoogleIcon />
          {googleBusy
            ? 'Conectando ao Google…'
            : mode === 'in'
              ? 'Entrar com Google'
              : 'Criar conta com Google'}
        </button>

        <div className="flex items-center gap-3 text-xs text-muted">
          <span className="h-px flex-1 bg-line" />
          <span>ou com e-mail</span>
          <span className="h-px flex-1 bg-line" />
        </div>

        <Input label="E-mail" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input label="Senha" type="password" required minLength={6} autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
          value={password} onChange={(e) => setPassword(e.target.value)} />
        {msg && <p className={`text-sm ${msg.error ? 'text-neg' : 'text-pos'}`}>{msg.text}</p>}
        <Button type="submit" className="w-full" disabled={busy || googleBusy}>
          {busy ? 'Aguarde…' : mode === 'in' ? 'Entrar' : 'Criar conta'}
        </Button>
        <button type="button" className="w-full text-center text-sm text-muted hover:text-ink"
          onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setMsg(null) }}>
          {mode === 'in' ? 'Não tem conta? Cadastre-se' : 'Já tem conta? Entrar'}
        </button>
      </form>
      <Footer compact className="w-full max-w-md" />
    </div>
  )
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
      <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
    </svg>
  )
}
