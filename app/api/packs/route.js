import { NextResponse } from 'next/server'
import { supabaseAdmin, isSupabaseConfigured } from '@/lib/supabase'
import { slugify } from '@/lib/format'

function isAuthorized(request) {
  const token = request.headers.get('x-admin-token') || ''
  return Boolean(process.env.ADMIN_TOKEN) && token === process.env.ADMIN_TOKEN
}

function unauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
}

function notConfigured() {
  return NextResponse.json(
    { error: 'Offers storage is not configured (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing)' },
    { status: 503 }
  )
}

/* Gifts inside a pack: one piece from the box, free with the pack. */
const FREE_PACK_ITEMS = {
  'medicube-pdrn-pink-collagen-jelly-eye-mask': 'باتش العين (حبة واحدة — مجانًا)',
  'drdent-whitening-strips': 'لاصق الأسنان (قطعة واحدة — مجانًا)',
}

const clean = (v, max = 2000) => {
  const s = v == null ? '' : String(v).trim()
  return s ? s.slice(0, max) : ''
}
const money = (v) => Math.max(0, Math.round(Number(v) || 0))
const dateOnly = (v) => {
  const s = clean(v, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null
}

function shapeOffer(o, items, now = new Date()) {
  const list = (items || []).map((it) => ({
    id: it.id,
    productId: it.product_id || null,
    name: it.product_name || '',
    quantity: Number(it.quantity) || 1,
    unitPrice: Number(it.unit_price) || 0,
  }))
  const itemsTotal = list.reduce((s, it) => s + it.unitPrice * it.quantity, 0)
  const originalPrice = Number(o.original_price) > 0 ? Number(o.original_price) : itemsTotal
  const price = Number(o.price) || 0
  const start = o.start_date || null
  const end = o.end_date || null
  const notStarted = Boolean(start && now < new Date(String(start).slice(0, 10) + 'T00:00:00'))
  const expired = Boolean(end && now > new Date(String(end).slice(0, 10) + 'T23:59:59'))
  const active = o.active !== false
  const images = Array.isArray(o.images) ? o.images.map(String).filter(Boolean) : []
  return {
    id: String(o.id),
    title: o.title || '',
    slug: o.slug || slugify(o.title),
    description: o.description || '',
    shortDescription: o.short_description || '',
    images: images.length ? images : (o.image ? [o.image] : []),
    image: o.image || images[0] || '',
    price,
    originalPrice,
    itemsTotal,
    savings: Math.max(0, originalPrice - price),
    discountPct: originalPrice > price ? Math.round(((originalPrice - price) / originalPrice) * 100) : 0,
    badge: o.badge || '',
    items: list,
    startDate: start,
    endDate: end,
    active,
    live: active && !notStarted && !expired,
    notStarted,
    expired,
    sortOrder: Number(o.sort_order) || 0,
    createdAt: o.created_at || null,
  }
}

async function fetchItemsByOfferIds(ids) {
  if (!ids.length) return {}
  const { data, error } = await supabaseAdmin.from('offer_items').select('*').in('offer_id', ids)
  if (error) throw new Error(error.message)
  const map = {}
  ;(data || []).forEach((it) => {
    if (!map[it.offer_id]) map[it.offer_id] = []
    map[it.offer_id].push(it)
  })
  return map
}

async function uniqueSlug(desired, excludeId = null) {
  const base = slugify(desired) || 'offer'
  let slug = base
  for (let i = 2; i < 300; i++) {
    let q = supabaseAdmin.from('offers').select('id').eq('slug', slug).limit(1)
    if (excludeId) q = q.neq('id', excludeId)
    const { data, error } = await q
    if (error) return slug
    if (!data || !data.length) return slug
    slug = `${base}-${i}`
  }
  return `${base}-${Date.now().toString(36)}`
}

async function resolveItems(rawItems) {
  if (!Array.isArray(rawItems) || !rawItems.length) {
    return { error: 'Offer must include at least one product', errors: ['items'] }
  }
  const merged = []
  const seen = new Map()
  for (const raw of rawItems) {
    const productId = clean(raw.productId, 120)
    const qty = Math.min(99, Math.max(1, parseInt(raw.quantity, 10) || 1))
    if (!productId) continue
    if (seen.has(productId)) {
      merged[seen.get(productId)].quantity = Math.min(99, merged[seen.get(productId)].quantity + qty)
    } else {
      seen.set(productId, merged.length)
      merged.push({ productId, quantity: qty })
    }
  }
  if (!merged.length) return { error: 'Offer must include at least one product', errors: ['items'] }
  const ids = merged.map((m) => m.productId)
  const { data: products, error } = await supabaseAdmin.from('products').select('id, name, short, price').in('id', ids)
  if (error) throw new Error(error.message)
  const byId = {}
  ;(products || []).forEach((p) => { byId[p.id] = p })
  const missing = ids.filter((id) => !byId[id])
  if (missing.length) return { error: `Unknown product: ${missing.join(', ')}`, errors: ['items'] }
  return {
    items: merged.map((m) => {
      const freeName = FREE_PACK_ITEMS[m.productId]
      return {
        product_id: m.productId,
        product_name: freeName || byId[m.productId].short || byId[m.productId].name,
        quantity: freeName ? 1 : m.quantity,
        unit_price: freeName ? 0 : Number(byId[m.productId].price) || 0,
      }
    }),
  }
}

export async function GET(request) {
  if (!isSupabaseConfigured()) return notConfigured()
  const { searchParams } = new URL(request.url)
  const wantsAll = searchParams.get('all') === '1'
  if (wantsAll && !isAuthorized(request)) return unauthorized()
  try {
    const { data, error } = await supabaseAdmin
      .from('offers')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false })
    if (error) throw new Error(error.message)
    const rows = data || []
    const itemsMap = await fetchItemsByOfferIds(rows.map((o) => o.id))
    const now = new Date()
    const packs = rows.map((o) => shapeOffer(o, itemsMap[o.id], now))
    return NextResponse.json({ packs: wantsAll ? packs : packs.filter((p) => p.live) })
  } catch (error) {
    console.error('[API Packs] GET error:', error.message)
    return NextResponse.json({ error: 'Failed to load offers' }, { status: 500 })
  }
}

export async function POST(request) {
  if (!isAuthorized(request)) return unauthorized()
  if (!isSupabaseConfigured()) return notConfigured()
  try {
    const body = await request.json()
    const title = clean(body.title, 200)
    const errors = []
    if (!title) errors.push('title')
    if (body.price == null || !(Number(body.price) >= 0)) errors.push('price')
    if (errors.length) return NextResponse.json({ error: 'Validation failed', errors }, { status: 400 })

    let resolved
    try { resolved = await resolveItems(body.items) }
    catch (e) { throw e }
    if (resolved.error) return NextResponse.json({ error: resolved.error, errors: resolved.errors }, { status: 400 })

    const images = Array.isArray(body.images) ? body.images.map((s) => clean(s, 1000)).filter(Boolean) : []
    const slug = await uniqueSlug(body.slug ? slugify(body.slug) : (slugify(title) || `offer-${Date.now().toString(36)}`))
    const row = {
      title,
      slug,
      description: clean(body.description, 4000) || null,
      short_description: clean(body.shortDescription, 500) || null,
      images,
      image: clean(body.image, 1000) || images[0] || null,
      price: money(body.price),
      original_price: body.originalPrice != null && body.originalPrice !== '' ? money(body.originalPrice) : null,
      badge: clean(body.badge, 100) || null,
      start_date: dateOnly(body.startDate),
      end_date: dateOnly(body.endDate),
      active: body.active !== false,
      sort_order: Number(body.sortOrder) || 0,
    }
    const { data, error } = await supabaseAdmin.from('offers').insert([row]).select().single()
    if (error) throw new Error(error.message)

    const itemsToInsert = resolved.items.map((it) => ({ ...it, offer_id: data.id }))
    const { error: itemsError } = await supabaseAdmin.from('offer_items').insert(itemsToInsert)
    if (itemsError) {
      await supabaseAdmin.from('offers').delete().eq('id', data.id)
      throw new Error(itemsError.message)
    }
    return NextResponse.json({ pack: shapeOffer(data, itemsToInsert) }, { status: 201 })
  } catch (error) {
    console.error('[API Packs] POST error:', error.message)
    return NextResponse.json({ error: 'Failed to create offer' }, { status: 500 })
  }
}

export async function PUT(request) {
  if (!isAuthorized(request)) return unauthorized()
  if (!isSupabaseConfigured()) return notConfigured()
  try {
    const body = await request.json()
    const id = clean(body.id, 60)
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })

    const { data: current, error: findError } = await supabaseAdmin.from('offers').select('*').eq('id', id).maybeSingle()
    if (findError) throw new Error(findError.message)
    if (!current) return NextResponse.json({ error: 'Offer not found' }, { status: 404 })

    const patch = {}
    if (body.title !== undefined) {
      const title = clean(body.title, 200)
      if (!title) return NextResponse.json({ error: 'Validation failed', errors: ['title'] }, { status: 400 })
      patch.title = title
    }
    if (body.slug !== undefined && body.slug !== '') {
      patch.slug = await uniqueSlug(slugify(body.slug), id)
    }
    if (body.price !== undefined) {
      if (!(Number(body.price) >= 0)) return NextResponse.json({ error: 'Validation failed', errors: ['price'] }, { status: 400 })
      patch.price = money(body.price)
    }
    if (body.description !== undefined) patch.description = clean(body.description, 4000) || null
    if (body.shortDescription !== undefined) patch.short_description = clean(body.shortDescription, 500) || null
    if (body.images !== undefined) {
      const images = Array.isArray(body.images) ? body.images.map((s) => clean(s, 1000)).filter(Boolean) : []
      patch.images = images
    }
    if (body.image !== undefined) patch.image = clean(body.image, 1000) || null
    if (body.originalPrice !== undefined) patch.original_price = body.originalPrice != null && body.originalPrice !== '' ? money(body.originalPrice) : null
    if (body.badge !== undefined) patch.badge = clean(body.badge, 100) || null
    if (body.startDate !== undefined) patch.start_date = dateOnly(body.startDate)
    if (body.endDate !== undefined) patch.end_date = dateOnly(body.endDate)
    if (body.active !== undefined) patch.active = Boolean(body.active)
    if (body.sortOrder !== undefined) patch.sort_order = Number(body.sortOrder) || 0

    let newItems = null
    if (body.items !== undefined) {
      const resolved = await resolveItems(body.items)
      if (resolved.error) return NextResponse.json({ error: resolved.error, errors: resolved.errors }, { status: 400 })
      newItems = resolved.items
    }

    if (Object.keys(patch).length) {
      const { error } = await supabaseAdmin.from('offers').update(patch).eq('id', id)
      if (error) throw new Error(error.message)
    }
    if (newItems) {
      const { error: delError } = await supabaseAdmin.from('offer_items').delete().eq('offer_id', id)
      if (delError) throw new Error(delError.message)
      const { error: insError } = await supabaseAdmin.from('offer_items').insert(newItems.map((it) => ({ ...it, offer_id: id })))
      if (insError) throw new Error(insError.message)
    }

    const { data: fresh } = await supabaseAdmin.from('offers').select('*').eq('id', id).maybeSingle()
    const itemsMap = await fetchItemsByOfferIds([id])
    return NextResponse.json({ pack: shapeOffer(fresh || current, itemsMap[id]) })
  } catch (error) {
    console.error('[API Packs] PUT error:', error.message)
    return NextResponse.json({ error: 'Failed to update offer' }, { status: 500 })
  }
}

export async function DELETE(request) {
  if (!isAuthorized(request)) return unauthorized()
  if (!isSupabaseConfigured()) return notConfigured()
  try {
    const id = new URL(request.url).searchParams.get('id')
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })
    const { error } = await supabaseAdmin.from('offers').delete().eq('id', id)
    if (error) throw new Error(error.message)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[API Packs] DELETE error:', error.message)
    return NextResponse.json({ error: 'Failed to delete offer' }, { status: 500 })
  }
}
