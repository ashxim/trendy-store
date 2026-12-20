// Rebuilds store categories by product type/use (Arabic names) and assigns every product.
// Safe to re-run. Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local.
const fs = require('fs')
const path = require('path')
const ROOT = path.resolve(__dirname, '..')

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

const CATEGORIES = [
  {
    id: 'serums',
    name: 'سيرومات وإيسنس',
    description: 'سيرومات وإيسنس للترطيب، التفتيح، الإشراقة ومكافحة التجاعيد.',
    imageFrom: 'anua-green-serum',
    products: [
      'aren-vit',
      'medicube-deep-vita-a-retinol-serum',
      'dr-althea-vitamin-c-boosting-serum',
      'medicube-pdrn-pink-peptide-serum',
      'anua-green-serum',
      'anua-red-serum',
      'celimax-retinal-shot-tightening-booster',
      'numbuzin-nad-bio-lifting-sil-essence',
      'ordinary-240ml',
    ],
  },
  {
    id: 'creams',
    name: 'كريمات ومرطبات',
    description: 'كريمات مغذية ومرطبة للبشرة الجافة والحساسة والعادية.',
    imageFrom: 'dr-345',
    products: [
      'dr-345',
      'medicube-pdrn-pink-capsule-cream',
      'purito-seoul-mighty-bamboo-panthenol-cream',
      'acm-azeane-15-azelaic-acid',
      'medicube-blue-box-cream',
      'medicube-collagen-jelly-cream',
      'creme-depp-whitening',
      'eucerin-cream',
      'purito-beige',
      'embryolisse-lait-creme-concentre',
      'bioderma-pigmentbio-sensitive-areas',
      'medicube-stick',
      'frozen-capsules',
    ],
  },
  {
    id: 'eye-neck',
    name: 'العناية بالعين والرقبة',
    description: 'باتشات العين وكريمات محيط العين والرقبة والرموش.',
    imageFrom: 'medicube-pdrn-pink-collagen-jelly-eye-mask',
    products: [
      'medicube-pdrn-pink-collagen-jelly-eye-mask',
      'medicube-eye-patch-unit',
      'anua-visibly-firming-collagen-retinol-gua-sha-cream',
      'medicube-pdrn-collagen-gua-sha-neck-wrinkle-cream',
      'biowaqua',
    ],
  },
  {
    id: 'sunscreens',
    name: 'واقيات الشمس',
    description: 'واقيات شمس للوجه بحماية عالية ضد الأشعة فوق البنفسجية.',
    imageFrom: 'bio-taches-spf-50',
    products: [
      'tocobo-sunscreen',
      'tocobo-cica-cooling-sun-stick',
      'bio-taches-spf-50',
    ],
  },
  {
    id: 'masks',
    name: 'ماسكات وبادات',
    description: 'ماسكات الطين والكولاجين وبادات تنظيف المسام.',
    imageFrom: 'medicube-zero-pore-blackhead-mud-mask',
    products: [
      'medicube-zero-pore-blackhead-mud-mask',
      'medicube-collagen-night-wrapping-mask',
      'medicube-zero-pore-pad',
    ],
  },
  {
    id: 'cleansers-toners',
    name: 'غسول وتونر',
    description: 'غسولات لطيفة وتونرات لتنظيف البشرة وتوازنها.',
    imageFrom: 'dr-althea-345-relief-cream-mist',
    products: [
      'medicube-kojic-acid-turmeric-cleanser',
      'arencia-fresh-green-cleanser',
      'dr-althea-345-relief-cream-mist',
      'dr-althea-345-toner-mini',
    ],
  },
  {
    id: 'whitening-soaps',
    name: 'صابون التبييض',
    description: 'صابون للتبييض وتوحيد لون البشرة.',
    imageFrom: 'voot-gold-snail-whitening-soap',
    products: [
      'alpha-arbutin-collagen-soap',
      'kojic-acid-vitamin-c-soap',
      'voot-gold-snail-whitening-soap',
      'aha-gold-collagen-gluta-whitening-soap',
    ],
  },
  {
    id: 'teeth-care',
    name: 'العناية بالأسنان',
    description: 'شرائح تبييض الأسنان.',
    imageFrom: 'drdent-whitening-strips',
    products: [
      'drdent-whitening-strips',
    ],
  },
]

async function main() {
  const products = await rest('/products?select=id,image&limit=1000')
  const imageById = {}
  const productIds = new Set()
  products.forEach((p) => { imageById[p.id] = p.image || ''; productIds.add(p.id) })

  const existingCats = await rest('/categories?select=id')
  const existingIds = new Set(existingCats.map((c) => c.id))

  // Remove category links from all products before deleting old categories.
  await rest('/products?category_id=not.is.null', { method: 'PATCH', body: JSON.stringify({ category_id: null }) })

  // Delete categories that are not part of the new list.
  const keepIds = new Set(CATEGORIES.map((c) => c.id))
  for (const c of existingCats) {
    if (!keepIds.has(c.id)) {
      await rest(`/categories?id=eq.${encodeURIComponent(c.id)}`, { method: 'DELETE' })
      console.log('removed old category', c.id)
    }
  }

  const assigned = new Set()
  for (let i = 0; i < CATEGORIES.length; i++) {
    const c = CATEGORIES[i]
    const row = {
      id: c.id,
      name: c.name,
      slug: c.id,
      description: c.description,
      image: imageById[c.imageFrom] || null,
      sort_order: i + 1,
      active: true,
    }
    if (existingIds.has(c.id)) {
      await rest(`/categories?id=eq.${encodeURIComponent(c.id)}`, { method: 'PATCH', body: JSON.stringify(row) })
    } else {
      await rest('/categories', { method: 'POST', body: JSON.stringify(row) })
    }
    console.log('category saved', c.id, c.name, `(${c.products.length} products)`)
    for (const productId of c.products) {
      if (!productIds.has(productId)) {
        console.log('WARN product not found:', productId)
        continue
      }
      await rest(`/products?id=eq.${encodeURIComponent(productId)}`, { method: 'PATCH', body: JSON.stringify({ category_id: c.id }) })
      assigned.add(productId)
    }
  }

  const unassigned = products.filter((p) => !assigned.has(p.id)).map((p) => p.id)
  console.log('assigned', assigned.size, 'of', products.length)
  if (unassigned.length) console.log('WARN unassigned products:', unassigned.join(', '))
  console.log('DONE')
}

main().catch((e) => { console.error('FAILED:', e.message); process.exit(1) })
