import { useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { AlfredLogo } from '@/components/ui/AlfredLogo'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'

export function Login({ db }: { db: SupabaseClient }) {
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setMsg(null)
    const { data, error } = mode === 'in'
      ? await db.auth.signInWithPassword({ email, password })
      : await db.auth.signUp({ email, password })
    setBusy(false)
    if (error) return setMsg({ text: error.message, error: true })
    if (mode === 'up' && !data.session)
      setMsg({ text: 'Conta criada! Confirme o e-mail enviado para entrar.', error: false })
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <form onSubmit={submit} className="w-full max-w-sm animate-sheet-in space-y-5 rounded-2xl border border-line bg-surface p-7 shadow-card">
        <div className="text-center">
          <AlfredLogo size="md" className="mx-auto mb-3" />
          <h1 className="font-display text-2xl">Alfred</h1>
          <p className="mt-1 text-sm text-muted">{mode === 'in' ? 'Bem-vindo de volta.' : 'Crie sua conta.'}</p>
        </div>
        <Input label="E-mail" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input label="Senha" type="password" required minLength={6} autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
          value={password} onChange={(e) => setPassword(e.target.value)} />
        {msg && <p className={`text-sm ${msg.error ? 'text-neg' : 'text-pos'}`}>{msg.text}</p>}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? 'Aguarde…' : mode === 'in' ? 'Entrar' : 'Criar conta'}</Button>
        <button type="button" className="w-full text-center text-sm text-muted hover:text-ink"
          onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setMsg(null) }}>
          {mode === 'in' ? 'Não tem conta? Cadastre-se' : 'Já tem conta? Entrar'}
        </button>
      </form>
    </div>
  )
}
