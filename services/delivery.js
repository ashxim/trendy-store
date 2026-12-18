// Delivery Express (Ecotrack) API client.
// Env vars: DELIVERY_API_URL (base URL, e.g. https://your-store.ecotrack.dz)
//           DELIVERY_API_TOKEN (API token from the Delivery Express dashboard)

const TIMEOUT_MS = 10000

const cache = new Map()
const CACHE_TTL = 10 * 60 * 1000

function getConfig() {
  const rawBase = (process.env.DELIVERY_API_URL || '').trim()
  const baseUrl = rawBase.replace(/\/+$/, '').replace(/\/api\/v1$/i, '')
  const token = (process.env.DELIVERY_API_TOKEN || '').trim()
  return { baseUrl, token }
}

export function isDeliveryConfigured() {
  const { baseUrl, token } = getConfig()
  return Boolean(baseUrl && token)
}

async function apiGet(path) {
  const { baseUrl, token } = getConfig()
  if (!baseUrl || !token) throw new Error('Delivery API is not configured')
  const cached = cache.get(path)
  if (cached && Date.now() - cached.at < CACHE_TTL) return cached.data
  const res = await fetch(baseUrl + path, {
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!res.ok) throw new Error('Delivery API responded with ' + res.status)
  const data = await res.json()
  cache.set(path, { at: Date.now(), data })
  return data
}

export async function getWilayas() {
  const data = await apiGet('/api/v1/get/wilayas')
  const list = Array.isArray(data) ? data : Array.isArray(data?.wilayas) ? data.wilayas : []
  return list
    .map((w) => ({
      wilaya_id: Number(w.wilaya_id ?? w.id ?? w.code),
      wilaya_name: String(w.wilaya_name ?? w.name ?? w.nom ?? ''),
    }))
    .filter((w) => Number.isFinite(w.wilaya_id) && w.wilaya_id > 0)
}

export async function getCommunes(wilayaId) {
  const data = await apiGet('/api/v1/get/communes?wilaya_id=' + encodeURIComponent(wilayaId))
  const list = Array.isArray(data)
    ? data
    : Array.isArray(data?.communes)
      ? data.communes
      : data && typeof data === 'object'
        ? Object.values(data)
        : []
  return list
    .filter((c) => c && typeof c === 'object')
    .map((c) => ({
      ...c,
      nom: String(c.nom ?? c.name ?? c.commune ?? ''),
      wilaya_id: Number(c.wilaya_id ?? wilayaId),
      code_postal: c.code_postal != null ? String(c.code_postal) : '',
    }))
    .filter((c) => c.nom)
}

export async function getDesks() {
  const data = await apiGet('/api/v1/get/desks')
  const list = Array.isArray(data?.other_desks) ? [...data.other_desks] : []
  const mine = data?.my_desk
  if (mine?.location && mine.location.commune) {
    const loc = mine.location
    const wilayaName = (loc.wilaya || '').toString()
    const match = list.find((d) => String(d.wilaya || '').toLowerCase() === wilayaName.toLowerCase())
    list.push({
      name: mine.hub_name || mine.name || 'Hub',
      phone: loc.phone,
      phone2: loc.phone2,
      code_wilaya: loc.wilaya?.code_wilaya != null ? String(loc.wilaya.code_wilaya) : (match ? String(match.code_wilaya) : ''),
      wilaya: wilayaName,
      commune: loc.commune,
      adresse: loc.adresse,
      map: loc.map,
    })
  }
  return list
}

export async function getFees() {
  const data = await apiGet('/api/v1/get/fees')
  const list = Array.isArray(data?.livraison)
    ? data.livraison
    : Array.isArray(data)
      ? data
      : Array.isArray(data?.fees)
        ? data.fees
        : []
  return list
    .map((f) => ({
      wilaya_id: Number(f.wilaya_id ?? f.id),
      home: Number(f.tarif ?? f.home ?? f.home_price ?? 0) || 0,
      stopdesk: Number(f.tarif_stopdesk ?? f.stopdesk ?? f.stop_desk ?? 0) || 0,
    }))
    .filter((f) => Number.isFinite(f.wilaya_id) && f.wilaya_id > 0)
}

// Returns the Delivery Express fee for one wilaya and method ('home' | 'stopdesk'),
// or null when the API is not configured / the wilaya is not in the fee table.
export async function getFeeForWilaya(wilayaId, method = 'home') {
  if (!isDeliveryConfigured() || wilayaId == null) return null
  const id = Number(wilayaId)
  if (!Number.isFinite(id)) return null
  const fees = await getFees()
  const row = fees.find((f) => f.wilaya_id === id)
  if (!row) return null
  const price = method === 'stopdesk' ? row.stopdesk : row.home
  return Number.isFinite(price) ? Math.max(0, price) : null
}
