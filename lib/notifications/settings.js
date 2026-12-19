import { supabaseAdmin, isSupabaseConfigured } from '@/lib/supabase'
import { DEFAULT_TEMPLATES, DEFAULT_TRIGGERS, normalizeProvider } from '@/lib/notifications/templates'

const SETTINGS_KEY = 'whatsapp_settings'

function mergeTemplates(stored) {
  const src = stored && typeof stored === 'object' ? stored : {}
  const out = {}
  for (const [key, def] of Object.entries(DEFAULT_TEMPLATES)) {
    const custom = src[key] && typeof src[key] === 'object' ? src[key] : {}
    out[key] = {
      ...def,
      body: typeof custom.body === 'string' && custom.body.trim() ? custom.body : def.body,
      name: typeof custom.name === 'string' && custom.name.trim() ? custom.name : def.name,
    }
  }
  return out
}

function mergeTriggers(stored) {
  const src = stored && typeof stored === 'object' ? stored : {}
  const out = {}
  for (const [key, def] of Object.entries(DEFAULT_TRIGGERS)) {
    const custom = src[key] && typeof src[key] === 'object' ? src[key] : {}
    out[key] = {
      enabled: typeof custom.enabled === 'boolean' ? custom.enabled : def.enabled,
      template: DEFAULT_TEMPLATES[custom.template] ? custom.template : def.template,
    }
  }
  return out
}

async function readStoredSettings() {
  if (!isSupabaseConfigured()) return {}
  try {
    const { data, error } = await supabaseAdmin.from('settings').select('value').eq('key', SETTINGS_KEY).maybeSingle()
    if (error) return {}
    return data?.value && typeof data.value === 'object' ? data.value : {}
  } catch (e) {
    return {}
  }
}

export async function getNotificationSettings() {
  const stored = await readStoredSettings()
  const envProvider = String(process.env.WHATSAPP_PROVIDER || '').trim()
  const storedProvider = stored.provider ? normalizeProvider(stored.provider) : ''
  const provider = storedProvider || normalizeProvider(envProvider || 'manual')
  return {
    templates: mergeTemplates(stored.templates),
    triggers: mergeTriggers(stored.triggers),
    provider,
    providerSource: storedProvider ? 'dashboard' : envProvider ? 'env' : 'default',
    storeName: 'Skinova',
    senderNumber: String(process.env.WHATSAPP_SENDER_NUMBER || '').trim(),
  }
}

async function writeStoredSettings(value) {
  if (!isSupabaseConfigured()) throw new Error('قاعدة البيانات غير مهيأة.')
  const { error } = await supabaseAdmin.from('settings').upsert(
    [{ key: SETTINGS_KEY, value, updated_at: new Date().toISOString() }],
    { onConflict: 'key' }
  )
  if (error) throw new Error(error.message)
}

export async function saveNotificationSettings(input = {}) {
  const current = await getNotificationSettings()
  const stored = await readStoredSettings()
  const next = {
    ...stored,
    templates: mergeTemplates(stored.templates),
    triggers: mergeTriggers(stored.triggers),
    provider: current.provider,
  }
  if (input.templates && typeof input.templates === 'object') {
    for (const [key, value] of Object.entries(input.templates)) {
      if (!DEFAULT_TEMPLATES[key] || !value || typeof value !== 'object') continue
      if (typeof value.body === 'string') next.templates[key] = { ...next.templates[key], body: value.body.trim() ? value.body : DEFAULT_TEMPLATES[key].body }
    }
  }
  if (input.triggers && typeof input.triggers === 'object') {
    for (const [key, value] of Object.entries(input.triggers)) {
      if (!DEFAULT_TRIGGERS[key] || !value || typeof value !== 'object') continue
      next.triggers[key] = {
        enabled: typeof value.enabled === 'boolean' ? value.enabled : next.triggers[key].enabled,
        template: DEFAULT_TEMPLATES[value.template] ? value.template : next.triggers[key].template,
      }
    }
  }
  if (input.provider) next.provider = normalizeProvider(input.provider)
  if (input.resetProvider) delete next.provider
  await writeStoredSettings(next)
  return getNotificationSettings()
}
