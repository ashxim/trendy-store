// Adds the new products the owner sent in "added products/" as inactive drafts
// (price 0, active false). Also swaps the sunscreen inside every pack that has
// "واقي الشمس Bio-Taches" for the new Beauty of Joseon Relief Sun product.
//
//   node scripts/add-new-products-batch.js
//
// Safe to re-run: existing products are kept, images are overwritten with the
// same file, and already-swapped pack items are skipped.
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const SRC_DIR = path.join(ROOT, 'added products')
const DEST_DIR = path.join(ROOT, 'public', 'images', 'products')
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

const JOSEON_ID = 'beauty-of-joseon-relief-sun'

const ITEMS = [
  {
    source: '064f111d-1ee6-4c26-98af-0e1acf281fba_size3840x3840_cropCenter.jpg',
    filename: 'skin1004-centella-ampoule-foam.jpg',
    id: 'skin1004-centella-ampoule-foam',
    name: 'SKIN1004 Madagascar Centella Ampoule Foam 125ml',
    short: 'غسول سنتيلا أمبول فوم',
    tagline: 'SKIN1004 CENTELLA AMPOULE FOAM',
    description: 'غسول رغوي بخلاصة السنتيلا من مدغشقر، ينظف البشرة بلطف ويزيل الشوائب دون أن يجففها.',
    category: 'cleansers-toners',
  },
  {
    source: 'photo_1_2026-12-20_08-58-51.jpg',
    filename: 'equal-berry-vitamin-illuminating-serum.jpg',
    id: 'equal-berry-vitamin-illuminating-serum',
    name: 'Equal Berry Deep Cera Vitamin Illuminating Serum 30ml',
    short: 'سيروم فيتامين سي المضيء',
    tagline: 'EQUAL BERRY DEEP CERA VITAMIN SERUM',
    description: 'سيروم بالأسيرولا والنياسيناميد وحمض الترانيكساميك، يساعد على توحيد لون البشرة وإشراقها.',
    category: 'serums',
  },
  {
    source: 'photo_2_2026-12-20_08-58-51.jpg',
    filename: 'equal-berry-nad-peptide-serum.jpg',
    id: 'equal-berry-nad-peptide-serum',
    name: 'Equal Berry NAD+ Peptide Boosting Serum 30ml',
    short: 'سيروم NAD+ والببتيد',
    tagline: 'EQUAL BERRY NAD+ PEPTIDE SERUM',
    description: 'سيروم بمركب NAD+ و14 ببتيد والكولاجين، يدعم مرونة البشرة وترطيبها.',
    category: 'serums',
  },
  {
    source: 'photo_3_2026-12-20_08-58-52.jpg',
    filename: 'skin1004-centella-light-cleansing-oil.jpg',
    id: 'skin1004-centella-light-cleansing-oil',
    name: 'SKIN1004 Madagascar Centella Light Cleansing Oil 200ml',
    short: 'زيت تنظيف سنتيلا',
    tagline: 'SKIN1004 CENTELLA LIGHT CLEANSING OIL',
    description: 'زيت تنظيف خفيف بخلاصة السنتيلا، يزيل المكياج وواقي الشمس دون ترك أثر دهني.',
    category: 'cleansers-toners',
  },
  {
    source: 'photo_4_2026-12-20_08-58-52.jpg',
    filename: 'dr-melaxin-calcium-core-stick.jpg',
    id: 'dr-melaxin-calcium-core-stick',
    name: 'Dr.Melaxin Calcium Ex Volume Glow Smooth Core Stick',
    short: 'ستيك الكالسيوم للمناطق الدقيقة',
    tagline: 'DR.MELAXIN CALCIUM CORE STICK',
    description: 'ستيك مرطب للاستخدام على محيط العين والرقبة وخطوط الأنف والجبهة.',
    category: 'eye-neck',
  },
  {
    source: null,
    filename: 'beauty-of-joseon-relief-sun.jpg',
    id: JOSEON_ID,
    name: 'Beauty of Joseon Relief Sun: Rice + Probiotics SPF50+ PA++++',
    short: 'واقي الشمس Relief Sun بالأرز',
    tagline: 'BEAUTY OF JOSEON RELIEF SUN',
    description: 'واقي شمس خفيف بخلاصة الأرز والبروبيوتيك، حماية عالية SPF50+ PA++++ بملمس كريم مرطب.',
    category: 'sunscreens',
  },
  {
    source: 'photo_6_2026-12-20_08-58-52.jpg',
    filename: 'epii-double-up-cream.jpg',
    id: 'epii-double-up-cream',
    name: 'epii Double Up Cream Ectoin & Panthenol 50ml',
    short: 'كريم إبي المزدوج',
    tagline: 'EPII DOUBLE UP CREAM',
    description: 'كريم بالإكتوين والبانثينول، يرطب البشرة ويدعم حاجزها ويهدئ الاحمرار.',
    category: 'creams',
  },
  {
    source: 'photo_7_2026-12-20_08-58-52.jpg',
    filename: 'medicube-deodorant-fresh-that-lasts.jpg',
    id: 'medicube-deodorant-fresh-that-lasts',
    name: 'Medicube Fresh That Lasts Deodorant Vanilla & Pistachio 83g',
    short: 'مزيل عرق ميديكيوب',
    tagline: 'MEDICUBE FRESH THAT LASTS DEODORANT',
    description: 'مزيل عرق برائحة الفانيلا والفستق، يمنح انتعاشًا يدوم طويلًا.',
    category: null,
  },
  {
    source: 'photo_8_2026-12-20_08-58-52.jpg',
    filename: 'bioaqua-whitening.jpg',
    id: 'bioaqua-whitening',
    name: 'Bioaqua Whitening (تفتيح)',
    short: 'منتج تفتيح Bioaqua',
    tagline: 'BIOAQUA',
    description: 'منتج Bioaqua للتفتيح. الاسم والسعر يحددهما صاحب المتجر.',
    category: null,
  },
  {
    source: 'photo_9_2026-12-20_08-58-52.jpg',
    filename: 'medicube-rosemary-pdrn-scalp-serum.jpg',
    id: 'medicube-rosemary-pdrn-scalp-serum',
    name: 'Medicube Rosemary PDRN Scalp Serum 20ml',
    short: 'سيروم فروة الرأس بالروزماري',
    tagline: 'MEDICUBE ROSEMARY PDRN SCALP SERUM',
    description: 'سيروم لفروة الرأس بالروزماري وPDRN والكافيين، يقوي الشعر ويهدئ الفروة.',
    category: null,
  },
  {
    source: 'photo_10_2026-12-20_08-58-52.jpg',
    filename: 'medicube-one-day-exosome-shot-7500.jpg',
    id: 'medicube-one-day-exosome-shot-7500',
    name: 'Medicube One Day Exosome Shot 7500 30ml',
    short: 'أمبول الإكسوزوم 7500',
    tagline: 'MEDICUBE ONE DAY EXOSOME SHOT 7500',
    description: 'أمبول بتركيبة الإكسوزوم وAHA وBHA وPHA، يساعد على تنقية المسام وتجديد البشرة.',
    category: 'serums',
  },
  {
    source: 'photo_11_2026-12-20_08-58-52.jpg',
    filename: 'epii-hpr-pro-shot.jpg',
    id: 'epii-hpr-pro-shot',
    name: 'epii HPR Pro Shot 20ml (HPR 0.3% + Retinal 0.1% + Retinol 0.05%)',
    short: 'سيروم HPR برو شوت',
    tagline: 'EPII HPR PRO SHOT',
    description: 'سيروم بتقنية HPR والريتينال والريتينول، يعمل على تجديد البشرة وتقليل الخطوط.',
    category: 'serums',
  },
]

function copyImages(log) {
  if (!fs.existsSync(DEST_DIR)) fs.mkdirSync(DEST_DIR, { recursive: true })
  ITEMS.forEach((item) => {
    const dest = path.join(DEST_DIR, item.filename)
    if (fs.existsSync(dest)) {
      log(`image exists (skip): ${item.filename}`)
      return
    }
    if (!item.source) {
      log(`WARNING: image missing, download it first: ${item.filename}`)
      return
    }
    const src = path.join(SRC_DIR, item.source)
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
  if (!res.ok) throw new Error(`${opts.method || 'GET'} ${pathname} -> ${res.status}: ${text.slice(0, 200)}`)
  return text ? JSON.parse(text) : null
}

async function main() {
  const log = (m) => console.log(m)
  copyImages(log)

  if (!url || !key) {
    log('Supabase is not configured. Images copied only; product insert skipped.')
    return
  }

  for (const item of ITEMS) {
    const existing = await rest(`/products?id=eq.${encodeURIComponent(item.id)}&select=id`)
    if (existing && existing.length) {
      log(`product exists (skip): ${item.id}`)
      continue
    }
    const imageUrl = await uploadImage(item.filename, log)
    const row = {
      id: item.id,
      slug: item.id,
      name: item.name,
      short: item.short,
      tagline: item.tagline,
      short_description: item.description,
      price: 0,
      image: imageUrl,
      images: [imageUrl],
      badge: 'جديد',
      featured: false,
      active: false,
      rating: 5,
      reviews: '',
      benefits: [],
      sort_order: 0,
      show_new: true,
      show_best_seller: false,
      category_id: item.category,
    }
    await rest('/products', { method: 'POST', body: JSON.stringify(row) })
    log(`product created (draft, price 0): ${item.id}`)
  }

  const joseon = await rest(`/products?id=eq.${JOSEON_ID}&select=id`)
  if (!joseon || !joseon.length) {
    log('WARNING: Joseon product not found, pack items not changed.')
    return
  }
  const patch = {
    product_id: JOSEON_ID,
    product_name: 'واقي الشمس Relief Sun (Beauty of Joseon)',
  }
  const updated = await rest('/offer_items?product_id=eq.bio-taches-spf-50', {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(patch),
  })
  log(`pack items switched to Joseon sunscreen: ${(updated || []).length}`)
}

main().catch((e) => { console.error(e.message); process.exit(1) })
