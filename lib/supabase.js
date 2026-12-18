import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY

export const isSupabaseConfigured = () => Boolean(url && key)

export const supabaseAdmin = isSupabaseConfigured()
  ? createClient(url, key, {
    auth: { persistSession: false },
    /* Always read fresh rows (no Next.js fetch cache) so admin edits show at once. */
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  })
  : null
