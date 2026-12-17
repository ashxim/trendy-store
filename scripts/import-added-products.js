// Imports the "added products" images as inactive draft products.
// Safe to re-run: existing products are kept, new images are copied only if missing,
// and the same storage path is overwritten with the same file.
//
//   node scripts/import-added-products.js
//
// Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local (or environment).
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const SRC_DIR = path.join(ROOT, 'added products')
const DEST_DIR = path.join(ROOT, 'public', 'images', 'products')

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
const BUCKET = 'product-images'

const ITEMS = [
  {
    source: 'WhatsApp Image 2026-12-16 at 10.21.25 AM.jpeg',
    filename: 'tocobo-cica-cooling-sun-stick-1.jpeg',
    product: {
      id: 'tocobo-cica-cooling-sun-stick',
      slug: 'tocobo-cica-cooling-sun-stick',
      name: 'Tocobo Cica Cooling Sun Stick SPF50+ PA++++',
      short: 'واقي شمس Tocobo Sun Stick',
      tagline: 'TOCOBO CICA COOLING SUN STICK',
      short_description: 'واقي شمس على شكل ستيك بتركيبة Cica مهدئة ومنعشة، حماية عالية SPF50+ PA++++ وخفيف على البشرة.',
      badge: 'جديد',
    },
  },
  {
    source: 'WhatsApp Image 2026-12-16 at 10.21.49 AM.jpeg',
    filename: 'medicube-collagen-jelly-cream-1.jpeg',
    product: {
      id: 'medicube-collagen-jelly-cream',
      slug: 'medicube-collagen-jelly-cream',
      name: 'Medicube Collagen Jelly Cream',
      short: 'كريم الكولاجين جيلي',
      tagline: 'MEDICUBE COLLAGEN JELLY CREAM',
      short_description: 'كريم جيلي غني بالكولاجين يمنح البشرة ترطيبًا عميقًا ونعومة ولمعانًا صحيًا.',
      badge: 'جديد',
    },
  },
  {
    source: 'WhatsApp Image 2026-12-16 at 11.28.50 AM.jpeg',
    filename: 'medicube-kojic-acid-turmeric-cleanser-1.jpeg',
    product: {
      id: 'medicube-kojic-acid-turmeric-cleanser',
      slug: 'medicube-kojic-acid-turmeric-cleanser',
      name: 'Medicube Kojic Acid Turmeric Toning Cleanser 100',
      short: 'غسول الكوجيك أسيد والكركم',
      tagline: 'MEDICUBE KOJIC ACID TURMERIC CLEANSER',
      short_description: 'غسول يومي بالكوجيك أسيد والكركم ينظف البشرة بلطف ويساعد على توحيد لونها وإشراقها.',
      badge: 'جديد',
    },
  },
  {
    source: 'WhatsApp Image 2026-12-16 at 11.28.58 AM.jpeg',
    filename: 'dr-althea-345-relief-cream-1.jpeg',
    product: {
      id: 'dr-althea-345-relief-cream',
      slug: 'dr-althea-345-relief-cream',
      name: 'Dr. Althea 345 Relief Cream',
      short: 'كريم 345 للتهدئة من Dr. Althea',
      tagline: 'DR. ALTHEA 345 RELIEF CREAM',
      short_description: 'كريم مهدئ ومرطب للبشرة الحساسة، يساعد على تهدئة الاحمرار ودعم حاجز البشرة.',
      badge: 'جديد',
    },
  },
  {
    source: 'WhatsApp Image 2026-12-16 at 11.31.18 AM.jpeg',
    filename: 'medicube-pdrn-pink-capsule-cream-1.jpeg',
    product: {
      id: 'medicube-pdrn-pink-capsule-cream',
      slug: 'medicube-pdrn-pink-capsule-cream',
      name: 'Medicube PDRN Pink Collagen Capsule Cream',
      short: 'كريم PDRN الوردي بالكبسولات',
      tagline: 'MEDICUBE PDRN PINK CAPSULE CREAM',
      short_description: 'كريم كبسولات وردي يجمع PDRN والكولاجين والنياسيناميد لترطيب وإشراقة البشرة.',
      badge: 'جديد',
    },
  },
  {
    source: 'WhatsApp Image 2026-12-16 at 11.31.27 AM.jpeg',
    filename: 'dr-althea-345-relief-cream-mist-1.jpeg',
    product: {
      id: 'dr-althea-345-relief-cream-mist',
      slug: 'dr-althea-345-relief-cream-mist',
      name: 'Dr. Althea 345 Relief Cream Mist',
      short: 'ميست 345 للتهدئة من Dr. Althea',
      tagline: 'DR. ALTHEA 345 RELIEF CREAM MIST',
      short_description: 'رذاذ مرطب ومهدئ للبشرة، مناسب للاستخدام خلال اليوم لانتعاش وترطيب فوري.',
      badge: 'جديد',
    },
  },
]

function copyImages(log) {
  if (!fs.existsSync(DEST_DIR)) fs.mkdirSync(DEST_DIR, { recursive: true })
  ITEMS.forEach((item) => {
    const dest = path.join(DEST_DIR, item.filename)
    const src = path.join(SRC_DIR, item.source)
    if (fs.existsSync(dest)) {
      log(`image exists (skip): ${item.filename}`)
      return
    }
    if (!fs.existsSync(src)) {
      log(`WARNING: source image missing: ${item.source}`)
      return
    }
    fs.copyFileSync(src, dest)
    log(`image copied: ${item.source} -> public/images/products/${item.filename}`)
  })
}

async function uploadImage(filename, log) {
  const body = fs.readFileSync(path.join(DEST_DIR, filename))
  const storagePath = `products/${filename}`
  const res = await fetch(`${url}/storage/v1/object/${BUCKET}/${storagePath}`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + key,
      'Content-Type': 'image/jpeg',
      'x-upsert': 'true',
    },
    body,
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    log(`WARNING: storage upload failed for ${filename} (${res.status}). Using local path instead. ${text.slice(0, 120)}`)
    return `/images/products/${filename}`
  }
  return `${url}/storage/v1/object/public/${BUCKET}/${storagePath}`
}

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
  if (!res.ok) {
    const err = new Error(`${opts.method || 'GET'} ${pathname} -> ${res.status}: ${text.slice(0, 200)}`)
    err.status = res.status
    err.body = text
    throw err
  }
  return text ? JSON.parse(text) : null
}

async function main() {
  const logs = []
  const log = (m) => { logs.push(m); console.log(m) }

  copyImages(log)

  if (!url || !key) {
    log('Supabase is not configured. Images are in public/images/products; product insert skipped.')
    return
  }

  for (const item of ITEMS) {
    const p = item.product
    const existing = await rest(`/products?id=eq.${encodeURIComponent(p.id)}&select=id,image`)
    if (existing && existing.length) {
      log(`product exists (skip): ${p.id}`)
      continue
    }
    const imageUrl = await uploadImage(item.filename, log)
    const row = {
      id: p.id,
      slug: p.slug,
      name: p.name,
      short: p.short,
      tagline: p.tagline,
      short_description: p.short_description,
      price: 0,
      image: imageUrl,
      images: [imageUrl],
      badge: p.badge,
      featured: false,
      active: false,
      rating: 5,
      reviews: '',
      benefits: [],
      sort_order: 0,
      show_new: true,
      show_best_seller: false,
    }
    try {
      await rest('/products', { method: 'POST', body: JSON.stringify(row) })
    } catch (err) {
      // Database may not have the Phase 0/2 columns yet: fallback to base columns.
      if (err.status === 400 || err.status === 404) {
        const base = {
          id: p.id, name: p.name, short: p.short, tagline: p.tagline, price: 0,
          image: imageUrl, images: [imageUrl], badge: p.badge, featured: false,
          active: false, rating: 5, reviews: '', benefits: [], sort_order: 0,
        }
        await rest('/products', { method: 'POST', body: JSON.stringify(base) })
        log(`product inserted (base columns, run migrations for slug/category): ${p.id}`)
      } else {
        throw err
      }
    }
    log(`product created (draft, inactive): ${p.id}`)
  }

  log('--- Mapping (source -> new file -> product id) ---')
  ITEMS.forEach((it) => {
    log(`${it.source} -> ${it.filename} -> ${it.product.id}`)
  })
}

main().catch((e) => { console.error(e.message); process.exit(1) })
