// Uploads corrected product photos to Supabase storage and links them to products.
// Safe to re-run. Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local.
const fs = require('fs')
const path = require('path')
const ROOT = path.resolve(__dirname, '..')
const IMG_DIR = path.join(ROOT, 'public', 'images', 'products')
const BUCKET = 'product-images'

const env = {}
fs.readFileSync(path.join(ROOT, '.env.local'), 'utf8').split(/\r?\n/).forEach((line) => {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
})
const url = env.SUPABASE_URL
const key = env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) {
  console.error('Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

const PHOTOS = [
  { productId: 'ordinary-240ml', file: 'ordinary-240ml.jpg', mime: 'image/jpeg', name: 'The Ordinary (240ml)' },
  { productId: 'creme-depp-whitening', file: 'creme-depp-whitening.png', mime: 'image/png', name: 'Crème Depp Whitening' },
  { productId: 'medicube-stick', file: 'medicube-stick.jpg', mime: 'image/jpeg', name: 'Medicube Stick' },
  { productId: 'frozen-capsules', file: 'frozen-capsules.jpg', mime: 'image/jpeg', name: 'Frozen Capsules' },
  { productId: 'purito-beige', file: 'purito-beige.jpg', mime: 'image/jpeg', name: 'Purito Beige' },
  { productId: 'dr-althea-345-toner-mini', file: 'dr-althea-345-toner-mini.jpg', mime: 'image/jpeg', name: 'Dr. Althea 345 Toner Mini' },
]

async function rest(pathname, opts = {}) {
  const res = await fetch(url + '/rest/v1' + pathname, {
    ...opts,
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    },
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${opts.method || 'GET'} ${pathname} -> ${res.status}: ${text.slice(0, 300)}`)
  return text ? JSON.parse(text) : null
}

async function upload(file, mime) {
  const full = path.join(IMG_DIR, file)
  if (!fs.existsSync(full)) throw new Error('Missing local image: ' + file)
  const body = fs.readFileSync(full)
  const res = await fetch(`${url}/storage/v1/object/${BUCKET}/products/${file}`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + key,
      'Content-Type': mime,
      'x-upsert': 'true',
    },
    body,
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`Upload failed for ${file} (${res.status}): ${text.slice(0, 200)}`)
  }
  return `${url}/storage/v1/object/public/${BUCKET}/products/${file}`
}

async function main() {
  for (const p of PHOTOS) {
    const imageUrl = await upload(p.file, p.mime)
    await rest(`/products?id=eq.${encodeURIComponent(p.productId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ image: imageUrl, images: [imageUrl] }),
    })
    console.log('photo updated', p.productId, '->', imageUrl)
  }
  console.log('DONE')
}

main().catch((e) => { console.error('FAILED:', e.message); process.exit(1) })
