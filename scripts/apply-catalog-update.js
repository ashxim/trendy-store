// Applies the December catalog update: new products, price fixes and 24 packs.
// Safe to re-run: products are updated/inserted by id and packs by slug.
// Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local.
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const IMG_DIR = path.join(ROOT, 'public', 'images', 'products')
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

const fileEnv = readEnvFile()
const url = process.env.SUPABASE_URL || fileEnv.SUPABASE_URL || ''
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || fileEnv.SUPABASE_SERVICE_ROLE_KEY || ''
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

async function uploadLocal(localFile, storageName, contentType) {
  const full = path.isAbsolute(localFile) ? localFile : path.join(ROOT, localFile)
  const body = fs.readFileSync(full)
  const res = await fetch(`${url}/storage/v1/object/${BUCKET}/products/${storageName}`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + key,
      'Content-Type': contentType,
      'x-upsert': 'true',
    },
    body,
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`storage upload ${storageName} failed (${res.status}): ${text.slice(0, 200)}`)
  }
  return `${url}/storage/v1/object/public/${BUCKET}/products/${storageName}`
}

async function main() {
  const existingProducts = await rest('/products?select=id,name,image,images')
  const byId = {}
  existingProducts.forEach((p) => { byId[p.id] = p })
  const existingImages = {}
  existingProducts.forEach((p) => { existingImages[p.id] = p.image || (p.images && p.images[0]) || '' })

  // 1) Upload local photos for the new products.
  const uploads = [
    ['public/images/products/medicube-blue-box-cream.png', 'medicube-blue-box-cream.png', 'image/png'],
    ['public/images/products/anua-green-serum.png', 'anua-green-serum.png', 'image/png'],
    ['public/images/products/anua-red-serum.png', 'anua-red-serum.png', 'image/png'],
    ['public/images/products/eucerin-cream.png', 'eucerin-cream.png', 'image/png'],
    ['public/images/products/medicube-collagen-jelly-cream.jpg', 'medicube-collagen-jelly-cream.jpg', 'image/jpeg'],
    ['public/images/products/ordinary-240ml.jpg', 'ordinary-240ml.jpg', 'image/jpeg'],
    ['public/images/products/frozen-capsules.jpg', 'frozen-capsules.jpg', 'image/jpeg'],
    ['public/images/products/creme-depp-whitening.png', 'creme-depp-whitening.png', 'image/png'],
    ['public/images/products/medicube-stick.jpg', 'medicube-stick.jpg', 'image/jpeg'],
    ['public/images/products/purito-beige.jpg', 'purito-beige.jpg', 'image/jpeg'],
    ['public/images/products/dr-althea-345-toner-mini.jpg', 'dr-althea-345-toner-mini.jpg', 'image/jpeg'],
  ]
  const uploaded = {}
  for (const [local, name, mime] of uploads) {
    if (!fs.existsSync(path.join(ROOT, local))) {
      console.log('WARN missing local image:', local)
      continue
    }
    uploaded[name] = await uploadLocal(local, name, mime)
    console.log('uploaded', name)
  }

  // 2) Existing product updates (prices, clearer names, active state).
  const updates = {
    'dr-345': {
      price: 2500,
      short: 'كريم 345',
      short_description: 'كريم 345 المهدئ والمرطب من Dr. Althea لتهدئة الاحمرار ودعم حاجز البشرة.',
    },
    'dr-althea-345-relief-cream-mist': {
      name: 'Dr. Althea 345 Big Toner',
      short: 'تونر 345 الكبير',
      price: 2600,
    },
    'dr-althea-vitamin-c-boosting-serum': {
      name: 'Dr. Althea 345 Vitamin C Serum',
      short: 'سيروم فيتامين C 345',
      price: 2300,
      active: true,
      show_new: true,
      badge: 'جديد',
    },
    'medicube-pdrn-pink-capsule-cream': {
      name: 'Medicube Pink Box Moisturizing Cream',
      short: 'كريم Medicube الوردي المرطب',
      price: 2600,
      active: true,
      show_new: true,
      badge: 'جديد',
    },
    'medicube-pdrn-pink-peptide-serum': {
      name: 'Medicube Pink Serum',
      short: 'سيروم Medicube الوردي',
      price: 2150,
    },
    'purito-seoul-mighty-bamboo-panthenol-cream': {
      name: 'Purito Green (Mighty Bamboo Cream)',
      short: 'Purito الأخضر',
      price: 2900,
    },
    'bioderma-pigmentbio-sensitive-areas': {
      price: 2100,
    },
    'bio-taches-spf-50': {
      name: 'Bio-Taches SPF 50+ Sunscreen',
      short: 'واقي الشمس Bio-Taches SPF 50+',
      price: 2100,
      active: true,
      show_new: true,
    },
    'medicube-deep-vita-a-retinol-serum': {
      price: 2300,
      active: true,
      show_new: true,
    },
    'voot-gold-snail-whitening-soap': {
      price: 1500,
      active: true,
      show_new: true,
    },
    'medicube-pdrn-pink-collagen-jelly-eye-mask': {
      name: 'Medicube PDRN Pink Eye Patch (Box of 6)',
      short: 'باتش العين — علبة 6 حبات',
      price: 2400,
    },
  }
  for (const [id, patch] of Object.entries(updates)) {
    if (!byId[id]) { console.log('WARN product not found for update:', id); continue }
    await rest(`/products?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) })
    console.log('updated', id)
  }

  // 3) New products.
  const newProducts = [
    {
      id: 'medicube-collagen-jelly-cream',
      name: 'Medicube Collagen Jelly Cream (Pink Box)',
      short: 'Medicube كولاجين جيلي كريم',
      tagline: 'MEDICUBE COLLAGEN JELLY CREAM',
      short_description: 'كريم جيلي غني بالكولاجين يمنح البشرة ترطيبًا عميقًا ونعومة ولمعانًا صحيًا.',
      price: 2800,
      image: uploaded['medicube-collagen-jelly-cream.jpg'],
      badge: 'جديد',
    },
    {
      id: 'medicube-blue-box-cream',
      name: 'Medicube Blue Box Moisturizing Cream',
      short: 'كريم Medicube الأزرق المرطب',
      tagline: 'MEDICUBE BLUE BOX CREAM',
      short_description: 'كريم مرطب من Medicube بقوام خفيف يهدئ البشرة ويحافظ على رطوبتها طوال اليوم.',
      price: 2600,
      image: uploaded['medicube-blue-box-cream.png'],
      badge: 'جديد',
    },
    {
      id: 'dr-althea-345-toner-mini',
      name: 'Dr. Althea 345 Toner Mini',
      short: 'تونر 345 الصغير',
      tagline: 'DR. ALTHEA 345 TONER MINI',
      short_description: 'النسخة الصغيرة من تونر 345 المهدئ والمرطب، مناسبة للسفر أو التجربة.',
      price: 2100,
      image: uploaded['dr-althea-345-toner-mini.jpg'],
      badge: 'جديد',
    },
    {
      id: 'purito-beige',
      name: 'Purito Beige',
      short: 'Purito البيج',
      tagline: 'PURITO BEIGE',
      short_description: 'كريم BB بلون البيج من Purito، يرطب ويوحد لون البشرة مع حماية SPF30.',
      price: 2900,
      image: uploaded['purito-beige.jpg'],
      badge: 'جديد',
    },
    {
      id: 'anua-green-serum',
      name: 'Anua Green Serum',
      short: 'سيروم Anua الأخضر',
      tagline: 'ANUA GREEN SERUM',
      short_description: 'سيروم Anua الأخضر المهدئ والمرطب للبشرة، مناسب للاستعمال اليومي.',
      price: 2600,
      image: uploaded['anua-green-serum.png'],
      badge: 'جديد',
    },
    {
      id: 'anua-red-serum',
      name: 'Anua Red Serum',
      short: 'سيروم Anua الأحمر',
      tagline: 'ANUA RED SERUM',
      short_description: 'سيروم Anua الأحمر للإشراقة وتوحيد لون البشرة، خفيف وسريع الامتصاص.',
      price: 2600,
      image: uploaded['anua-red-serum.png'],
      badge: 'جديد',
    },
    {
      id: 'eucerin-cream',
      name: 'Eucerin Cream',
      short: 'كريم Eucerin',
      tagline: 'EUCERIN CREAM',
      short_description: 'كريم Eucerin المرطب للبشرة الجافة والحساسة، يرطب بعمق ويهدئ البشرة.',
      price: 3500,
      image: uploaded['eucerin-cream.png'],
      badge: 'جديد',
    },
    {
      id: 'ordinary-240ml',
      name: 'The Ordinary (240ml)',
      short: 'The Ordinary 240 مل',
      tagline: 'THE ORDINARY 240ML',
      short_description: 'منتج The Ordinary بحجم 240 مل للعناية اليومية بالبشرة.',
      price: 5000,
      image: uploaded['ordinary-240ml.jpg'],
      badge: 'جديد',
    },
    {
      id: 'frozen-capsules',
      name: 'Frozen Capsules',
      short: 'كبسولات Frozen',
      tagline: 'FROZEN CAPSULES',
      short_description: 'كبسولات العناية بالبشرة Frozen، سعر برومو لفترة محدودة.',
      price: 2900,
      old_price: 3500,
      regular_price: 3500,
      offer_active: true,
      image: uploaded['frozen-capsules.jpg'],
      badge: 'برومو',
    },
    {
      id: 'creme-depp-whitening',
      name: 'Crème Depp Whitening',
      short: 'كريم Depp للتبييض',
      tagline: 'CREME DEPP WHITENING',
      short_description: 'كريم Depp للتبييض وتوحيد لون البشرة.',
      price: 1700,
      image: uploaded['creme-depp-whitening.png'],
      badge: 'جديد',
    },
    {
      id: 'medicube-stick',
      name: 'Medicube Stick',
      short: 'ستيك Medicube',
      tagline: 'MEDICUBE STICK',
      short_description: 'ستيك Medicube المرطب وسهل الاستعمال خلال اليوم.',
      price: 1900,
      image: uploaded['medicube-stick.jpg'],
      badge: 'جديد',
    },
    {
      id: 'medicube-eye-patch-unit',
      name: 'Medicube Eye Patch — 1 Unit',
      short: 'باتش العين — حبة واحدة',
      tagline: 'MEDICUBE EYE PATCH UNIT',
      short_description: 'حبة واحدة من باتش العين Medicube PDRN الوردي. العلبة الكاملة (6 حبات) متوفرة أيضًا.',
      price: 450,
      image: existingImages['medicube-pdrn-pink-collagen-jelly-eye-mask'],
      badge: '',
    },
  ]
  for (const p of newProducts) {
    const row = {
      id: p.id,
      slug: p.id,
      name: p.name,
      short: p.short,
      tagline: p.tagline,
      short_description: p.short_description,
      price: p.price,
      old_price: p.old_price ?? null,
      regular_price: p.regular_price ?? null,
      image: p.image,
      images: [p.image],
      badge: p.badge || null,
      featured: false,
      active: true,
      show_new: true,
      show_best_seller: false,
      rating: 5,
      reviews: '',
      benefits: [],
      sort_order: 100,
      offer_active: Boolean(p.offer_active),
    }
    if (byId[p.id]) {
      await rest(`/products?id=eq.${encodeURIComponent(p.id)}`, { method: 'PATCH', body: JSON.stringify(row) })
      console.log('re-updated', p.id)
    } else {
      await rest('/products', { method: 'POST', body: JSON.stringify(row) })
      console.log('created', p.id)
    }
    byId[p.id] = { id: p.id }
    existingImages[p.id] = p.image
  }

  // Refresh final products for pack images/names.
  const allProducts = await rest('/products?select=id,name,short,price,image')
  const prod = {}
  allProducts.forEach((p) => { prod[p.id] = p })

  // 4) Packs.
  const P = {
    maskBlue: 'medicube-zero-pore-blackhead-mud-mask',
    maskRose: 'medicube-collagen-night-wrapping-mask',
    cream345: 'dr-345',
    vitc: 'dr-althea-vitamin-c-boosting-serum',
    bigToner: 'dr-althea-345-relief-cream-mist',
    miniToner: 'dr-althea-345-toner-mini',
    eye: 'medicube-pdrn-pink-collagen-jelly-eye-mask',
    teeth: 'drdent-whitening-strips',
    serumAnua: 'anua-green-serum',
    acm: 'acm-azeane-15-azelaic-acid',
    arencia: 'aren-vit',
    celimax: 'celimax-retinal-shot-tightening-booster',
    biouqua: 'biowaqua',
    sunscreen: 'bio-taches-spf-50',
    bioderma: 'bioderma-pigmentbio-sensitive-areas',
    embryolisse: 'embryolisse-lait-creme-concentre',
    guashaAnua: 'anua-visibly-firming-collagen-retinol-gua-sha-cream',
    guashaMedicube: 'medicube-pdrn-collagen-gua-sha-neck-wrinkle-cream',
    serumMedicube: 'medicube-pdrn-pink-peptide-serum',
    stickMedicube: 'medicube-stick',
  }
  const L = {
    maskBlue: 'Mask Blue',
    maskRose: 'Mask Rose',
    cream345: 'Crème 345',
    vitc: 'Sérum Vit C 345',
    bigToner: 'Big Toner 345',
    miniToner: 'Mini Toner 345',
    eye: 'Eye Patch',
    teeth: 'Teeth Patch',
    serumAnua: 'Sérum Anua',
    acm: 'ACM',
    arencia: 'Arencia Vit C',
    celimax: 'Celimax',
    biouqua: 'Biouqua',
    sunscreen: 'Crème Solaire',
    bioderma: 'Bioderma',
    embryolisse: 'Embryolisse',
    guashaAnua: 'Guasha Anua',
    guashaMedicube: 'Guasha Medicube',
    serumMedicube: 'Sérum Medicube',
    stickMedicube: 'Stick Medicube',
  }
  // Free gifts in packs: one piece from the box (eye patch / whitening patch).
  const FREE_KEYS = new Set(['eye', 'teeth'])
  const FREE_NAMES = {
    eye: 'باتش العين (حبة واحدة — مجانًا)',
    teeth: 'لاصق الأسنان (قطعة واحدة — مجانًا)',
  }
  const packs = [
    [1, 4500, ['maskBlue', 'maskRose']],
    [2, 4500, ['cream345', 'vitc']],
    [3, 4500, ['cream345', 'bigToner', 'eye', 'teeth']],
    [4, 4500, ['cream345', 'serumAnua', 'eye', 'teeth']],
    [5, 4500, ['cream345', 'acm', 'arencia', 'eye', 'teeth']],
    [6, 4500, ['cream345', 'acm', 'celimax', 'eye', 'teeth']],
    [7, 4500, ['cream345', 'biouqua', 'acm', 'eye', 'teeth']],
    [8, 4500, ['cream345', 'celimax', 'biouqua', 'eye', 'teeth']],
    [9, 4500, ['cream345', 'arencia', 'biouqua', 'eye', 'teeth']],
    [10, 4500, ['cream345', 'sunscreen', 'biouqua', 'eye', 'teeth']],
    [11, 4500, ['cream345', 'sunscreen', 'celimax', 'eye', 'teeth']],
    [12, 4500, ['cream345', 'sunscreen', 'arencia', 'eye', 'teeth']],
    [13, 4500, ['cream345', 'sunscreen', 'acm', 'eye', 'teeth']],
    [14, 4000, ['cream345', 'maskRose', 'eye', 'teeth']],
    [15, 3900, ['cream345', 'miniToner', 'teeth']],
    [16, 4000, ['bioderma', 'cream345', 'eye', 'teeth']],
    [17, 3000, ['embryolisse', 'biouqua', 'eye', 'teeth']],
    [18, 4000, ['guashaAnua', 'serumAnua', 'teeth']],
    [19, 3500, ['serumMedicube', 'stickMedicube', 'teeth']],
    [20, 3900, ['celimax', 'arencia', 'acm', 'eye', 'teeth']],
    [21, 3500, ['embryolisse', 'arencia', 'teeth', 'eye']],
    [22, 3500, ['embryolisse', 'acm', 'teeth', 'eye']],
    [23, 4000, ['bioderma', 'arencia', 'celimax']],
    [24, 4000, ['guashaMedicube', 'serumMedicube', 'eye', 'teeth']],
  ]

  const existingOffers = await rest('/offers?select=id,slug')
  const offerBySlug = {}
  existingOffers.forEach((o) => { offerBySlug[o.slug] = o.id })

  for (const [num, price, keys] of packs) {
    const slug = `pack-${num}`
    const items = keys.map((k) => ({ key: k, productId: P[k], label: L[k], free: FREE_KEYS.has(k) }))
    const missing = items.filter((it) => !prod[it.productId])
    if (missing.length) throw new Error(`Pack ${num}: missing product ${missing.map((m) => m.productId).join(', ')}`)
    const title = `Pack ${num} — ${items.map((it) => it.label).join(' + ')}`
    const shortDescription = items.map((it) => it.label + (it.free ? ' (مجانًا)' : '')).join(' + ')
    const description = `باقة Pack ${num} تتضمن: ${items.map((it) => it.free ? `${FREE_NAMES[it.key]}` : `${prod[it.productId].short || prod[it.productId].name} ×1`).join(' + ')}.`
    const images = [...new Set(items.map((it) => prod[it.productId].image).filter(Boolean))]
    const offerRow = {
      title,
      slug,
      description,
      short_description: shortDescription,
      images,
      image: images[0] || null,
      price,
      original_price: null,
      badge: 'باقة',
      start_date: null,
      end_date: null,
      active: true,
      sort_order: num,
    }
    let offerId = offerBySlug[slug]
    if (offerId) {
      await rest(`/offers?id=eq.${encodeURIComponent(offerId)}`, { method: 'PATCH', body: JSON.stringify(offerRow) })
      await rest(`/offer_items?offer_id=eq.${encodeURIComponent(offerId)}`, { method: 'DELETE' })
    } else {
      const created = await rest('/offers', { method: 'POST', body: JSON.stringify(offerRow), headers: { Prefer: 'return=representation' } })
      offerId = created[0].id
      offerBySlug[slug] = offerId
    }
    const itemRows = items.map((it) => ({
      offer_id: offerId,
      product_id: it.productId,
      product_name: it.free ? FREE_NAMES[it.key] : (prod[it.productId].short || prod[it.productId].name),
      quantity: 1,
      unit_price: it.free ? 0 : (Number(prod[it.productId].price) || 0),
    }))
    await rest('/offer_items', { method: 'POST', body: JSON.stringify(itemRows) })
    console.log('pack saved', num, price, items.map((it) => it.label).join(' + '))
  }

  console.log('DONE')
}

main().catch((e) => { console.error('FAILED:', e.message); process.exit(1) })
