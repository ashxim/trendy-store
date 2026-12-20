// Enables "sell by unit" for the eye patch and teeth patch products.
// Run AFTER applying supabase/migrations/20261220000006_product_units.sql.
//   node scripts/enable-unit-selling.js
const fs = require('fs')
const path = require('path')
const ROOT = path.resolve(__dirname, '..')
function readEnvFile() {
  const file = path.join(ROOT, '.env.local')
  const env = {}
  if (!fs.existsSync(file)) return env
  fs.readFileSync(file, 'utf8').split(/\r?\n/).forEach((line) => {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
  })
  return env
}
const fileEnv = readEnvFile()
const url = process.env.SUPABASE_URL || fileEnv.SUPABASE_URL || ''
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || fileEnv.SUPABASE_SERVICE_ROLE_KEY || ''
if (!url || !key) { console.error('Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY'); process.exit(1) }
async function rest(pathname, opts = {}) {
  const res = await fetch(url + '/rest/v1' + pathname, { ...opts, headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', ...(opts.headers || {}) } })
  const text = await res.text()
  if (!res.ok) throw new Error(`${opts.method || 'GET'} ${pathname} -> ${res.status}: ${text.slice(0, 300)}`)
  return text ? JSON.parse(text) : null
}
async function main() {
  const updates = [
    { id: 'medicube-pdrn-pink-collagen-jelly-eye-mask', unitPrice: 450 },
    { id: 'drdent-whitening-strips', unitPrice: 200 },
  ]
  for (const u of updates) {
    await rest(`/products?id=eq.${encodeURIComponent(u.id)}`, { method: 'PATCH', body: JSON.stringify({ sell_by_unit: true, unit_price: u.unitPrice }) })
    console.log('enabled unit selling:', u.id, u.unitPrice)
  }
  console.log('DONE')
}
main().catch((e) => { console.error('FAILED:', e.message); process.exit(1) })
