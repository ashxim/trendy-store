// Replaces the hand photos of the new draft products with clean packshots.
// Uses new file names so the Supabase CDN does not serve the old cached image.
//
//   node scripts/refresh-new-product-photos.js
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const SRC = path.join(ROOT, '.tmp-img')
const DEST = path.join(ROOT, 'public', 'images', 'products')
const BUCKET = 'product-images'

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

const env = readEnvFile()
const url = env.SUPABASE_URL
const key = env.SUPABASE_SERVICE_ROLE_KEY

const ITEMS = [
  { file: 'p1.jpg', out: 'skin1004-centella-ampoule-foam-shop.jpg', id: 'skin1004-centella-ampoule-foam' },
  { file: 'p2.jpg', out: 'equal-berry-vitamin-illuminating-serum-shop.jpg', id: 'equal-berry-vitamin-illuminating-serum' },
  { file: 'p3b.jpg', out: 'equal-berry-nad-peptide-serum-shop.jpg', id: 'equal-berry-nad-peptide-serum' },
  { file: 'p4.jpg', out: 'skin1004-centella-light-cleansing-oil-shop.jpg', id: 'skin1004-centella-light-cleansing-oil' },
  { file: 'p5.jpg', out: 'dr-melaxin-calcium-core-stick-shop.jpg', id: 'dr-melaxin-calcium-core-stick' },
  { file: 'p6.jpg', out: 'medicube-deodorant-fresh-that-lasts-shop.jpg', id: 'medicube-deodorant-fresh-that-lasts' },
  { file: 'p7.jpg', out: 'medicube-rosemary-pdrn-scalp-serum-shop.jpg', id: 'medicube-rosemary-pdrn-scalp-serum' },
  { file: 'p8.jpg', out: 'medicube-one-day-exosome-shot-7500-shop.jpg', id: 'medicube-one-day-exosome-shot-7500' },
  { file: 'p9.jpg', out: 'epii-hpr-pro-shot-shop.jpg', id: 'epii-hpr-pro-shot' },
  { file: 'p10.jpg', out: 'epii-double-up-cream-shop.jpg', id: 'epii-double-up-cream' },
  { file: 'p11.jpg', out: 'bioaqua-nienhong-tender-pink-shop.jpg', id: 'bioaqua-whitening' },
]

async function rest(p, opts = {}) {
  const res = await fetch(url + '/rest/v1' + p, {
    ...opts,
    headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', ...(opts.headers || {}) },
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${opts.method || 'GET'} ${p} -> ${res.status}: ${text.slice(0, 200)}`)
  return text ? JSON.parse(text) : null
}

async function main() {
  for (const item of ITEMS) {
    const src = path.join(SRC, item.file)
    const dest = path.join(DEST, item.out)
    if (!fs.existsSync(src)) throw new Error('missing source: ' + item.file)
    fs.copyFileSync(src, dest)

    const body = fs.readFileSync(dest)
    const storagePath = `products/${item.out}`
    const up = await fetch(`${url}/storage/v1/object/${BUCKET}/${storagePath}`, {
      method: 'POST',
      headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'image/jpeg', 'x-upsert': 'true' },
      body,
    })
    if (!up.ok) throw new Error(`upload failed ${item.out}: ${up.status} ${(await up.text()).slice(0, 120)}`)
    const publicUrl = `${url}/storage/v1/object/public/${BUCKET}/${storagePath}`
    await rest(`/products?id=eq.${encodeURIComponent(item.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ image: publicUrl, images: [publicUrl] }),
    })
    console.log(`photo updated: ${item.id}`)
  }

  await rest('/products?id=eq.bioaqua-whitening', {
    method: 'PATCH',
    body: JSON.stringify({
      name: 'BIOAQUA Nienhong Tender Pink Cream (تفتيح وتوريد)',
      short: 'كريم التفتيح والتوريد Bioaqua',
      short_description: 'كريم Bioaqua للتفتيح والتوريد، للشفاه والمناطق الحساسة. الاسم والسعر يحددهما صاحب المتجر.',
    }),
  })
  console.log('Bioaqua name updated')
}

main().catch((e) => { console.error(e.message); process.exit(1) })
