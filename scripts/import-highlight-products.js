// Adds every product from the Instagram highlight "منتجاتنا" (skine_house_beauty)
// to the store as inactive drafts, with a clean product photo in
// public/images/products/<slug>.jpg (cropped from the highlighted slide or a real photo).
// Also refreshes the photo + info of products that already exist (the ones sent
// earlier as hand photos).
//
// Safe to re-run: existing products are updated, new ones are inserted once.
//
//   node scripts/import-highlight-products.js
//
// Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local (or environment).
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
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

// New products from the highlight. Published as drafts (active: false, price 0)
// until the owner sets the price in the dashboard; a price found on the slide
// is written as-is.
const NEW_PRODUCTS = [
  {
    id: 'medicube-one-day-exosome-shot-7500',
    name: 'Medicube One Day Exosome Shot 7500',
    short: 'سيروم الإكسوسوم 7500',
    tagline: 'MEDICUBE ONE DAY EXOSOME SHOT 7500',
    short_description: 'سيروم إكسوسوم بتركيبة لبنية وأحماض AHA + BHA + PHA يقشّر البشرة بلطف، يقلّص المسام ويمنح إشراقة وترطيبًا عميقًا.',
    price: 0,
    benefits: [
      { t: 'تقشير لطيف', d: 'إزالة خلايا الجلد الميتة بلطف.' },
      { t: 'مسام أصغر', d: 'تقليص المسام وبشرة أكثر تماسكًا.' },
      { t: 'توحيد اللون', d: 'إشراقة وتوحيد لون البشرة.' },
      { t: 'ترطيب عميق', d: 'ترطيب يدوم طوال اليوم.' },
      { t: 'دعم الكولاجين', d: 'تحفيز الكولاجين لبشرة أكثر شبابًا.' },
    ],
  },
  {
    id: 'medicube-deep-vita-a-retinol-serum',
    name: 'Medicube Deep Vita A Retinol Serum',
    short: 'سيروم الريتينول Deep Vita A',
    tagline: 'MEDICUBE DEEP VITA A RETINOL SERUM',
    short_description: 'سيروم ريتينول بتركيبة PHA 5-Retinol Complex 1% وكولاجين 3% لمحاربة التجاعيد وتوحيد اللون ومنح البشرة إشراقة صحية.',
    price: 0,
    benefits: [
      { t: 'مكافحة التجاعيد', d: 'يقلل التجاعيد وعلامات التقدم في السن.' },
      { t: 'ملمس أنعم', d: 'بشرة أنعم وأكثر نعومة.' },
      { t: 'توحيد اللون', d: 'يوحّد اللون ويقلل البقع الداكنة.' },
      { t: 'شدّ وتحفيز الكولاجين', d: 'يحفز الكولاجين ويشد البشرة.' },
      { t: 'ترطيب وإشراقة', d: 'ترطيب عميق وإشراقة صحية.' },
    ],
  },
  {
    id: 'numbuzin-nad-bio-lifting-sil-essence',
    name: 'Numbuzin NAD+ BIO Lifting-sil Essence',
    short: 'إيسنس شدّ البشرة NAD+',
    tagline: 'NUMBUZIN NAD+ BIO LIFTING-SIL ESSENCE',
    short_description: 'إيسنس كوري بتركيبة NAD+ و50 ببتيدًا يساعد على شدّ البشرة ومحاربة الترهل وتحسين المرونة مع ترطيب عميق. 50 مل.',
    price: 0,
    benefits: [
      { t: 'شدّ ومحاربة الترهل', d: 'يساعد على شد البشرة ومحاربة الترهل.' },
      { t: 'مرونة ونعومة', d: 'يحسّن المرونة ونعومة البشرة.' },
      { t: 'ترطيب عميق', d: 'ترطيب عميق يدوم طويلًا.' },
      { t: 'مضاد للتجاعيد', d: 'يقلل مظهر الخطوط والتجاعيد.' },
      { t: 'توحيد اللون', d: 'يوحّد لون البشرة ويمنحها نضارة.' },
    ],
  },
  {
    id: 'dr-althea-vitamin-c-boosting-serum',
    name: 'Dr. Althea Vitamin C Boosting Serum',
    short: 'سيروم فيتامين C من Dr. Althea',
    tagline: 'DR. ALTHEA VITAMIN C BOOSTING SERUM',
    short_description: 'سيروم فيتامين C بتركيبة 63% من ماء عنب البحر يفتّح البشرة ويقلّل التصبغات ويحميها من الأكسدة. 30 مل.',
    price: 0,
    benefits: [
      { t: 'تفتيح وتوحيد اللون', d: 'يمنح البشرة إشراقة ويوحّد لونها.' },
      { t: 'حماية مضادة للأكسدة', d: 'يحمي البشرة من العوامل الخارجية.' },
      { t: 'ترطيب عميق', d: 'ترطيب يدوم طوال اليوم.' },
      { t: 'تقليل البقع الداكنة', d: 'يقلل التصبغات والبقع الداكنة.' },
      { t: 'مرونة ونعومة', d: 'يحسّن مرونة البشرة ونعومتها.' },
      { t: 'مناسب للبشرة الحساسة', d: 'لطيف على البشرة الحساسة.' },
    ],
  },
  {
    id: 'arencia-fresh-green-cleanser',
    name: 'Arencia Fresh Green Cleanser',
    short: 'غسول Arencia الأخضر',
    tagline: 'ARENCIA FRESH GREEN CLEANSER',
    short_description: 'غسول منعش بخلاصة الشاي الأخضر والسنتيلا والنعناع ينظف البشرة بعمق دون جفاف ويوازن الدهون ويهدئ الاحمرار. 120 غ.',
    price: 0,
    benefits: [
      { t: 'تنظيف عميق ولطيف', d: 'ينظف البشرة بعمق دون جفاف.' },
      { t: 'توازن الدهون', d: 'يوازن إفراز الدهون في البشرة.' },
      { t: 'تهدئة الاحمرار', d: 'يهدئ البشرة ويقلل الاحمرار.' },
      { t: 'ترطيب ومرونة', d: 'يحافظ على ترطيب البشرة ونعومتها.' },
      { t: 'لجميع أنواع البشرة', d: 'مناسب لجميع أنواع البشرة.' },
    ],
  },
  {
    id: 'celimax-retinal-shot-tightening-booster',
    name: 'Celimax Retinal Shot Tightening Booster',
    short: 'بوستر الريتينال من Celimax',
    tagline: 'CELIMAX RETINAL SHOT TIGHTENING BOOSTER',
    short_description: 'بوستر مشدّ للبشرة بريتينال 0.1% وMatrixyl 3000 يساعد على تقليل التجاعيد الدقيقة والترهل واستعادة نضارة البشرة. 15 مل.',
    price: 0,
    benefits: [
      { t: 'شدّ البشرة', d: 'يساعد على شد البشرة ومحاربة الترهل.' },
      { t: 'تقليل الخطوط الدقيقة', d: 'يقلل التجاعيد والخطوط الدقيقة.' },
      { t: 'مرونة ونعومة', d: 'يحسّن مرونة البشرة ونعومتها.' },
      { t: 'توحيد اللون والإشراقة', d: 'يوحّد اللون ويمنح إشراقة.' },
      { t: 'تجديد البشرة', d: 'يجدد خلايا البشرة.' },
    ],
  },
  {
    id: 'drdent-whitening-strips',
    name: 'DR.DENT Whitening Strips',
    short: 'شرائح تبييض الأسنان',
    tagline: 'DR.DENT WHITENING STRIPS',
    short_description: 'شرائح تبييض أسنان (14 شريحة) تزيل البقع السطحية وتمنح أسنانًا أكثر بياضًا من الاستخدام الأول، لطيفة على المينا وسهلة في المنزل.',
    price: 0,
    benefits: [
      { t: 'إزالة البقع السطحية', d: 'تزيل بقع القهوة والشاي عن الأسنان.' },
      { t: 'تبييض من الاستخدام الأول', d: 'نتائج ملحوظة منذ أول استخدام.' },
      { t: 'سهلة في المنزل', d: 'استعمال بسيط في دقائق.' },
      { t: 'لطيفة على المينا', d: 'تركيبة لطيفة على الأسنان.' },
      { t: 'تناسب جميع الأسنان', d: 'شرائح مناسبة لكل أشكال الأسنان.' },
    ],
  },
  {
    id: 'purito-seoul-mighty-bamboo-panthenol-cream',
    name: 'Purito Seoul Mighty Bamboo Panthenol Cream',
    short: 'كريم الخيزران من Purito',
    tagline: 'PURITO SEOUL MIGHTY BAMBOO PANTHENOL CREAM',
    short_description: 'كريم مرطب بخلاصة الخيزران والبنتينول يقوّي حاجز البشرة ويهدّئ التهيّج ويرطّب البشرة الجافة بلطف. 100 مل.',
    price: 0,
    benefits: [
      { t: 'تقوية حاجز البشرة', d: 'يقوّي حاجز البشرة الطبيعي.' },
      { t: 'ترطيب عميق', d: 'يرطّب البشرة بعمق.' },
      { t: 'تهدئة التهيّج', d: 'يهدّئ البشرة ويقلل الاحمرار.' },
      { t: 'نعومة ومرونة', d: 'يمنح البشرة نعومة ومرونة.' },
      { t: 'للبشرة الحساسة والجافة', d: 'مناسب للبشرة الحساسة أو الجافة.' },
    ],
  },
  {
    id: 'medicube-pdrn-pink-collagen-jelly-eye-mask',
    name: 'Medicube PDRN Pink Collagen Jelly Eye Mask',
    short: 'ماسك العين الجيلي PDRN',
    tagline: 'MEDICUBE PDRN PINK COLLAGEN JELLY EYE MASK',
    short_description: 'ماسك جيلي لمنطقة تحت العين بتركيبة PDRN والكولاجين يرطّب وينعّش ويمنح نظرة أكثر شبابًا.',
    price: 0,
    benefits: [
      { t: 'ترطيب منطقة العين', d: 'يرطّب تحت العين بعمق.' },
      { t: 'إشراقة وتفتيح الهالات', d: 'يمنح إشراقة ويقلل الهالات السوداء.' },
      { t: 'تنعيم الخطوط الدقيقة', d: 'يقلل الخطوط الدقيقة حول العين.' },
      { t: 'انتعاش وتقليل الانتفاخ', d: 'ينعش العين ويقلل الانتفاخ.' },
    ],
  },
  {
    id: 'anua-visibly-firming-collagen-retinol-gua-sha-cream',
    name: 'Anua Visibly Firming Collagen + Retinol Gua Sha Cream',
    short: 'كريم Gua Sha للعين',
    tagline: 'ANUA VISIBLY FIRMING COLLAGEN + RETINOL GUA SHA CREAM',
    short_description: 'كريم للعين بأداة Gua Sha يجمع الكولاجين والريتينول لتقليل التجاعيد والانتفاخ والهالات السوداء. 60 مل.',
    price: 0,
    benefits: [
      { t: 'تقليل التجاعيد الدقيقة', d: 'يقلل الخطوط الدقيقة حول العين.' },
      { t: 'ترطيب وإشراقة', d: 'يرطّب ويمنح إشراقة صباحية.' },
      { t: 'مرونة وشدّ', d: 'يحسّن مرونة البشرة وشدّها.' },
      { t: 'تقليل الانتفاخ والهالات', d: 'يقلل الانتفاخ والهالات السوداء.' },
    ],
  },
  {
    id: 'medicube-pdrn-collagen-gua-sha-neck-wrinkle-cream',
    name: 'Medicube PDRN Collagen Gua Sha Neck Wrinkle Cream',
    short: 'كريم الرقبة PDRN Gua Sha',
    tagline: 'MEDICUBE PDRN COLLAGEN GUA SHA NECK WRINKLE CREAM',
    short_description: 'كريم للرقبة والفك بأداة Gua Sha بتركيبة PDRN وVolufiline 5% لشدّ الخطوط وتحسين مرونة البشرة. 50 مل.',
    price: 0,
    benefits: [
      { t: 'تحسين خطوط الرقبة', d: 'يقلل خطوط وتجاعيد الرقبة.' },
      { t: 'شدّ ومرونة', d: 'يحسّن مرونة البشرة وشدّها.' },
      { t: 'ترطيب وامتلاء', d: 'يرطّب البشرة ويمنحها امتلاءً.' },
      { t: 'أداة Gua Sha', d: 'أداة لشدّ الفك والرقبة أثناء الاستخدام.' },
    ],
  },
  {
    id: 'alpha-arbutin-collagen-soap',
    name: 'Alpha Arbutin 3+ .2 Collagen Soap',
    short: 'صابون ألفا أربوتين 3+',
    tagline: 'ALPHA ARBUTIN 3+ .2 COLLAGEN SOAP',
    short_description: 'صابون بالكولاجين وألفا أربوتين يساعد على تفتيح التصبغات وتوحيد لون البشرة وتقليل البقع الداكنة.',
    price: 0,
    benefits: [
      { t: 'تفتيح التصبغات', d: 'يساعد على تفتيح التصبغات الداكنة.' },
      { t: 'توحيد اللون', d: 'يوحّد لون البشرة ويقلل البقع.' },
      { t: 'تنظيف لطيف', d: 'ينظف البشرة بلطف.' },
      { t: 'للبشرة غير الموحدة', d: 'مناسب للبشرة ذات البقع واللون غير الموحد.' },
    ],
  },
  {
    id: 'kojic-acid-vitamin-c-soap',
    name: 'Kojic Acid + Vitamin C & E .1 Soap',
    short: 'صابون الكوجيك أسيد وفيتامين C',
    tagline: 'KOJIC ACID + VITAMIN C & E .1 SOAP',
    short_description: 'صابون بالكوجيك أسيد وفيتامين C وE يساعد على تفتيح البقع الداكنة وتوحيد اللون مع ترطيب وحماية من الجفاف. 250 غ.',
    price: 0,
    benefits: [
      { t: 'تفتيح البقع الداكنة', d: 'يساعد على تقليل التصبغات والبقع.' },
      { t: 'توحيد اللون', d: 'يوحّد لون البشرة وآثار الحبوب.' },
      { t: 'ترطيب وحماية', d: 'فيتامين E يرطّب ويحمي البشرة من الجفاف.' },
      { t: 'لبقع الشمس', d: 'مناسب خصوصًا لبقع الشمس.' },
    ],
  },
  {
    id: 'voot-gold-snail-whitening-soap',
    name: 'Voot Gold Snail Whitening Soap',
    short: 'صابون الحلزون الذهبي',
    tagline: 'VOOT GOLD SNAIL WHITENING SOAP',
    short_description: 'صابون بخلاصة الحلزون والكولاجين والأربوتين ينظف البشرة ويساعد على توحيد لونها وتقليل البقع.',
    price: 0,
    benefits: [
      { t: 'تنظيف وإزالة الشوائب', d: 'ينظف البشرة ويزيل الشوائب.' },
      { t: 'تحسين البقع وتوحيد اللون', d: 'يساعد على تقليل البقع وتوحيد اللون.' },
      { t: 'نعومة للبشرة', d: 'يمنح البشرة نعومة.' },
      { t: 'كولاجين وأربوتين', d: 'يحتوي على الكولاجين والأربوتين.' },
    ],
  },
  {
    id: 'aha-gold-collagen-gluta-whitening-soap',
    name: 'AHA Gold Collagen Gluta Whitening Soap',
    short: 'صابون AHA الذهبي',
    tagline: 'AHA GOLD COLLAGEN GLUTA WHITENING SOAP',
    short_description: 'صابون بالكولاجين والنياسيناميد والسيراميد يساعد على إزالة الخلايا الميتة وتوحيد لون البشرة مع الاستخدام المنتظم.',
    price: 0,
    benefits: [
      { t: 'إزالة الخلايا الميتة', d: 'يقشّر بلطف وينعّم البشرة.' },
      { t: 'توحيد اللون', d: 'يوحّد اللون ويقلل البقع مع الاستخدام المنتظم.' },
      { t: 'تنظيف عميق', d: 'ينظف البشرة بعمق.' },
      { t: 'كولاجين ونياسيناميد وسيراميد', d: 'تركيبة غنية بمكونات العناية بالبشرة.' },
    ],
  },
  {
    id: 'bio-taches-spf-50',
    name: 'Bio-Taches SPF 50+',
    short: 'واقي شمس Bio-Taches SPF 50+',
    tagline: 'BIO-TACHES SPF 50+ UVA/UVB',
    short_description: 'واقي شمس عالي الحماية SPF 50+ للوقاية من البقع الداكنة والحفاظ على نتائج علاج التصبغات، خفيف وغير دهني. 50 مل.',
    price: 0,
    benefits: [
      { t: 'حماية عالية', d: 'حماية عالية من أشعة UVA وUVB.' },
      { t: 'يمنع بقعًا جديدة', d: 'يساعد على منع ظهور بقع داكنة جديدة.' },
      { t: 'يحافظ على نتائج التصبغات', d: 'يحافظ على نتائج روتين علاج التصبغات.' },
      { t: 'خفيف وغير دهني', d: 'تركيبة غير مرئية وغير دهنية، مناسبة للاستعمال اليومي.' },
      { t: 'يُعاد كل ساعتين', d: 'يُعاد استعماله كل ساعتين عند التعرض للشمس أو التعرق أو السباحة.' },
    ],
  },
  {
    id: 'acm-azeane-15-azelaic-acid',
    name: 'ACM Azéane 15% Azelaic Acid',
    short: 'كريم الأزيليك أسيد 15%',
    tagline: 'ACM AZÉANE 15% AZELAIC ACID',
    short_description: 'كريم بالأزيليك أسيد 15% يقلّل آثار الحبوب والتصبغات والاحمرار ويساعد على توحيد لون البشرة. 30 غ.',
    price: 0,
    benefits: [
      { t: 'تقليل آثار الحبوب والتصبغات', d: 'يقلل آثار الحبوب والتصبغات.' },
      { t: 'تقليل الحبوب والاحمرار', d: 'يساعد على تهدئة الحبوب والاحمرار.' },
      { t: 'تنعيم وتفتيح', d: 'ينعّم البشرة ويفتّح البقع الداكنة.' },
      { t: 'للبشرة المعرّضة للحبوب', d: 'مناسب للبشرة التي تظهر عليها الحبوب.' },
    ],
  },
  {
    id: 'bioderma-pigmentbio-sensitive-areas',
    name: 'Bioderma Pigmentbio Sensitive Areas',
    short: 'بيوديرما للمناطق الحساسة',
    tagline: 'BIODERMA PIGMENTBIO SENSITIVE AREAS',
    short_description: 'كريم مخصص للمناطق الحساسة (الإبطين، الفخذين، المرفقين) يفتّح التصبغات ويوحّد اللون مع ترطيب لطيف. 75 مل.',
    price: 0,
    benefits: [
      { t: 'تفتيح التصبغات', d: 'يساعد على تقليل التصبغات والبقع الداكنة.' },
      { t: 'توحيد اللون', d: 'يوحّد لون البشرة في المناطق الحساسة.' },
      { t: 'ترطيب وراحة', d: 'يرطّب ويمنح البشرة راحة.' },
      { t: 'للمناطق الحساسة', d: 'للإبطين والفخذين والمرفقين.' },
      { t: 'نتائج تدريجية', d: 'نتائج تدريجية مع الاستخدام المنتظم.' },
    ],
  },
  {
    id: 'medicube-zero-pore-blackhead-mud-mask',
    name: 'Medicube Zero Pore Blackhead Mud Mask',
    short: 'ماسك الطين للرؤوس السوداء',
    tagline: 'MEDICUBE ZERO PORE BLACKHEAD MUD MASK',
    short_description: 'ماسك طين ينظّف المسام بعمق ويزيل الرؤوس السوداء والزيوت الزائدة لبشرة أنعم وأقل لمعانًا. 100 غ.',
    price: 0,
    benefits: [
      { t: 'تنظيف عميق للمسام', d: 'ينظف المسام بعمق ويزيل الشوائب والزيوت الزائدة.' },
      { t: 'تقليل الرؤوس السوداء', d: 'يقلل الرؤوس السوداء والمسام الواسعة.' },
      { t: 'تنعيم البشرة', d: 'ينعّم البشرة ويقلل اللمعان.' },
      { t: 'للبشرة الدهنية والمختلطة', d: 'مناسب للبشرة الدهنية أو المختلطة.' },
    ],
  },
  {
    id: 'medicube-zero-pore-pad',
    name: 'Medicube Zero Pore Pad',
    short: 'بادات المسام Zero Pore',
    tagline: 'MEDICUBE ZERO PORE PAD',
    short_description: 'بادات تقشير لطيف بتركيبة AHA/BHA والبنتينول تنظّف المسام وتقلّل الرؤوس السوداء والزيوت الزائدة. 70 بادة (155 غ).',
    price: 2500,
    benefits: [
      { t: 'تنظيف المسام', d: 'تنظف المسام وتزيل الشوائب.' },
      { t: 'إزالة خلايا الجلد الميتة', d: 'تقشير لطيف يجدد البشرة.' },
      { t: 'تقليل الرؤوس السوداء والزيوت', d: 'تقلل الرؤوس السوداء والزيوت الزائدة.' },
      { t: 'مكونات مهدئة ومرطبة', d: 'تحتوي على AHA وBHA والبنتينول والسيراميد والهيالورونيك.' },
    ],
  },
  {
    id: 'medicube-pdrn-pink-peptide-serum',
    name: 'Medicube PDRN Pink Peptide Serum',
    short: 'سيروم PDRN الوردي',
    tagline: 'MEDICUBE PDRN PINK PEPTIDE SERUM',
    short_description: 'سيروم بتركيبة PDRN 1% و5 ببتيدات يعيد الإشراقة للبشرة ويحسّن المرونة والخطوط الدقيقة ويرطّب بعمق. 30 مل.',
    price: 0,
    benefits: [
      { t: 'استعادة الإشراقة', d: 'يعيد الإشراقة والإشراق للبشرة.' },
      { t: 'مرونة وشدّ', d: 'يحسّن المرونة ويقلل الخطوط الدقيقة.' },
      { t: 'ترطيب ونعومة', d: 'يرطّب البشرة وينعّمها.' },
      { t: 'تحسين البهتان', d: 'يقلل البهتان ويوحّد اللون.' },
    ],
  },
  {
    id: 'embryolisse-lait-creme-concentre',
    name: 'Embryolisse Lait-Crème Concentré',
    short: 'كريم Embryolisse المرطب',
    tagline: 'EMBRYOLISSE LAIT-CRÈME CONCENTRÉ',
    short_description: 'كريم حليبي متعدد الاستخدامات بزبدة الشيا والصبار يرطّب بعمق ويصلح كقاعدة مكياج أو ماسك أو مزيل مكياج. 75 مل.',
    price: 0,
    benefits: [
      { t: 'ترطيب عميق', d: 'يرطّب البشرة بعمق.' },
      { t: 'نعومة وإشراقة', d: 'يمنح البشرة نعومة وإشراقة.' },
      { t: 'قاعدة مثالية للمكياج', d: 'يستعمل كقاعدة قبل المكياج.' },
      { t: 'متعدد الاستخدامات', d: 'ماسك مرطب ومزيل مكياج أيضًا.' },
      { t: 'بزبدة الشيا والصبار', d: 'تركيبة غنية بزبدة الشيا والصبار.' },
    ],
  },
  {
    id: 'medicube-collagen-night-wrapping-mask',
    name: 'Medicube Collagen Night Wrapping Mask',
    short: 'قناع الكولاجين الليلي',
    tagline: 'MEDICUBE COLLAGEN NIGHT WRAPPING MASK',
    short_description: 'قناع ليلي بالكولاجين يرطّب بعمق ويشدّ البشرة أثناء النوم ويحسّن الخطوط الدقيقة والتصبغات. 75 مل.',
    price: 0,
    benefits: [
      { t: 'ترطيب ليلي عميق', d: 'يرطّب البشرة بعمق أثناء النوم.' },
      { t: 'امتلاء ونعومة', d: 'يمنح البشرة امتلاءً ونعومة.' },
      { t: 'إشراقة صباحية', d: 'تستيقظ البشرة أكثر إشراقًا.' },
      { t: 'تحسين الخطوط والتصبغات', d: 'يقلل الخطوط الدقيقة والتصبغات.' },
    ],
  },
]

// Existing products to refresh (the hand photos sent earlier + highlight items
// already in the store). `image: true` uploads local <id>.jpg (or given file).
const UPDATES = [
  {
    id: 'tocobo-cica-cooling-sun-stick',
    file: 'tocobo-cica-cooling-sun-stick.jpg',
    benefits: [
      { t: 'حماية عالية', d: 'SPF50+ PA++++ ضد أشعة الشمس.' },
      { t: 'تهدئة بخلاصة Cica', d: 'تركيبة Centella تهدئ البشرة.' },
      { t: 'إحساس منعش', d: 'خفيف ومنعش على البشرة.' },
      { t: 'سهل الحمل', d: 'ستيك عملي للاستعمال في أي مكان.' },
    ],
  },
  {
    id: 'medicube-collagen-jelly-cream',
    file: 'medicube-collagen-jelly-cream.jpg',
    benefits: [
      { t: 'إشراقة ولمعان صحي', d: 'يمنح البشرة إشراقة صحية.' },
      { t: 'ترطيب عميق', d: 'يرطّب البشرة بعمق.' },
      { t: 'مرونة وشدّ', d: 'يحسّن المرونة ويقلل الخطوط الدقيقة.' },
      { t: 'ملمس جيلي خفيف', d: 'قوام جيلي خفيف سريع الامتصاص.' },
    ],
  },
  {
    id: 'medicube-kojic-acid-turmeric-cleanser',
    file: 'medicube-kojic-acid-turmeric-cleanser.jpg',
    benefits: [
      { t: 'تفتيح وتوحيد اللون', d: 'يساعد على توحيد لون البشرة وإشراقها.' },
      { t: 'تقليل البقع الداكنة', d: 'يقلل البقع الداكنة مع الاستخدام المنتظم.' },
      { t: 'تنظيف عميق للمسام', d: 'يصل إلى داخل المسام وينظفها.' },
      { t: 'ضد البهتان', d: 'يحارب البهتان والإرهاق.' },
      { t: 'ترطيب بدون جفاف', d: 'ينظف دون أن يسبب جفاف البشرة.' },
    ],
  },
  {
    id: 'medicube-pdrn-pink-capsule-cream',
    file: 'medicube-pdrn-pink-capsule-cream.jpg',
    benefits: [
      { t: 'إشراقة ونضارة', d: 'يمنح البشرة إشراقة ونضارة.' },
      { t: 'مرونة وشدّ', d: 'يساعد على شدّ البشرة وتحسين مرونتها.' },
      { t: 'ترطيب عميق', d: 'يرطّب البشرة بعمق.' },
      { t: 'توحيد اللون', d: 'يوحّد لون البشرة.' },
    ],
  },
  {
    id: 'dr-althea-345-relief-cream-mist',
    file: 'dr-althea-345-relief-cream-mist.jpg',
    benefits: [
      { t: 'تهدئة البشرة', d: 'يهدئ البشرة ويقلل الاحمرار.' },
      { t: 'ترطيب ودعم الحاجز', d: 'يرطّب ويدعم حاجز البشرة.' },
      { t: 'آثار الحبوب والتصبغات', d: 'يحسّن آثار الحبوب والتصبغات.' },
      { t: 'راحة بدون ثقل', d: 'ملمس خفيف ومريح بدون إحساس ثقيل.' },
      { t: 'للبشرة الحساسة', d: 'مناسب للبشرة الحساسة والمعرضة للحبوب.' },
    ],
  },
  {
    id: 'biowaqua',
    file: 'biowaqua.jpg',
  },
]

// Existing products already in the store that are on the highlight: update text,
// keep their current photo and price.
const TEXT_UPDATES = [
  {
    id: 'aren-vit',
    name: 'Arencia Vitamin C Booster Shot',
    short: 'سيروم فيتامين C من Arencia',
    tagline: 'ARENCIA VITAMIN C BOOSTER SHOT',
    short_description: 'سيروم فيتامين C وGlutathione يفتّح البشرة ويقلل البقع الداكنة ويرطّبها ويحميها من الأكسدة. 30 مل.',
    benefits: [
      { t: 'تفتيح وتوحيد اللون', d: 'يمنح البشرة إشراقة ويوحّد لونها.' },
      { t: 'تقليل البقع الداكنة', d: 'يقلل البقع الداكنة والتصبغات.' },
      { t: 'مضاد للشيخوخة', d: 'يحمي البشرة من علامات التقدم في السن.' },
      { t: 'ترطيب عميق', d: 'يرطّب البشرة بعمق.' },
      { t: 'تقوية الحاجز', d: 'يقوّي حاجز البشرة بفضل مضادات الأكسدة.' },
      { t: 'لجميع أنواع البشرة', d: 'مناسب لجميع أنواع البشرة.' },
    ],
  },
  {
    id: 'dr-345',
    name: 'Dr. Althea 345 Relief Cream',
    short: 'كريم 345 للتهدئة من Dr. Althea',
    tagline: 'DR. ALTHEA 345 RELIEF CREAM',
    short_description: 'كريم مهدئ ومرطب يساعد على تهدئة الاحمرار وتقوية حاجز البشرة وتقليل آثار الحبوب والتصبغات.',
    benefits: [
      { t: 'تهدئة الاحمرار', d: 'يهدئ البشرة ويقلل الاحمرار.' },
      { t: 'ترطيب ودعم الحاجز', d: 'يرطّب ويدعم حاجز البشرة.' },
      { t: 'آثار الحبوب والتصبغات', d: 'يحسّن آثار الحبوب والتصبغات.' },
      { t: 'ملمس خفيف مريح', d: 'قوام لطيف بدون إحساس ثقيل.' },
    ],
  },
]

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
  const log = (m) => console.log(m)
  if (!url || !key) {
    log('Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local.')
    process.exit(1)
  }

  // 1) Refresh photos of existing products (sent earlier as hand photos)
  for (const u of UPDATES) {
    const existing = await rest(`/products?id=eq.${encodeURIComponent(u.id)}&select=id`)
    if (!existing || !existing.length) {
      log(`WARNING: product not found, skipped: ${u.id}`)
      continue
    }
    let imageUrl = null
    if (u.file) {
      if (!fs.existsSync(path.join(DEST_DIR, u.file))) {
        log(`WARNING: local image missing: ${u.file}`)
      } else {
        imageUrl = await uploadImage(u.file, log)
      }
    }
    const patch = {}
    if (imageUrl) { patch.image = imageUrl; patch.images = [imageUrl] }
    if (u.benefits) patch.benefits = u.benefits
    if (Object.keys(patch).length) {
      await rest(`/products?id=eq.${encodeURIComponent(u.id)}`, { method: 'PATCH', body: JSON.stringify(patch) })
      log(`updated: ${u.id}` + (imageUrl ? ' (new photo)' : ''))
    }
  }

  // 2) Enrich existing highlight products (text only)
  for (const t of TEXT_UPDATES) {
    const existing = await rest(`/products?id=eq.${encodeURIComponent(t.id)}&select=id`)
    if (!existing || !existing.length) {
      log(`WARNING: product not found, skipped: ${t.id}`)
      continue
    }
    const { id, ...patch } = t
    await rest(`/products?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) })
    log(`text updated: ${id}`)
  }

  // 3) Add new products from the highlight as drafts
  let order = 10
  for (const p of NEW_PRODUCTS) {
    order += 1
    const existing = await rest(`/products?id=eq.${encodeURIComponent(p.id)}&select=id`)
    const filename = `${p.id}.jpg`
    if (!fs.existsSync(path.join(DEST_DIR, filename))) {
      log(`WARNING: image missing for ${p.id}: public/images/products/${filename}`)
      continue
    }
    const imageUrl = await uploadImage(filename, log)
    if (existing && existing.length) {
      // Already inserted by an earlier run: keep the owner's price/active state,
      // only refresh the photo and copy that was empty.
      await rest(`/products?id=eq.${encodeURIComponent(p.id)}`, { method: 'PATCH', body: JSON.stringify({ image: imageUrl, images: [imageUrl] }) })
      log(`exists (photo refreshed): ${p.id}`)
      continue
    }
    const row = {
      id: p.id,
      slug: p.id,
      name: p.name,
      short: p.short,
      tagline: p.tagline,
      short_description: p.short_description,
      price: p.price || 0,
      image: imageUrl,
      images: [imageUrl],
      badge: 'جديد',
      featured: false,
      active: false,
      rating: 5,
      reviews: '',
      benefits: p.benefits || [],
      sort_order: order,
      show_new: true,
      show_best_seller: false,
    }
    await rest('/products', { method: 'POST', body: JSON.stringify(row) })
    log(`created (draft): ${p.id}`)
  }
}

main().catch((e) => { console.error(e.message); process.exit(1) })
