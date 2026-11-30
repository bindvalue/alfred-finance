import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** true quando as variáveis de ambiente estão preenchidas; senão o app roda em modo local. */
export const isSupabaseConfigured = Boolean(url && anon && !url.includes('SEU-PROJETO'))

let client: SupabaseClient | null = null
export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null
  client ??= createClient(url!, anon!)
  return client
}
