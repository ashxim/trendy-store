import { supabaseAdmin, isSupabaseConfigured } from '@/lib/supabase'
import { normalizeImage, slugify } from '@/lib/format'

function toProduct(p) {
  const images = Array.isArray(p.images) ? p.images.map(String).filter(Boolean) : []
  const image = normalizeImage(p.image || images[0] || '')
  const normalizedImages = (images.length ? images : (image ? [image] : [])).map(normalizeImage)
  const regular = p.regular_price != null && Number(p.regular_price) > 0 ? Number(p.regular_price) : null
  const oldPrice = p.old_price != null && Number(p.old_price) > 0 ? Number(p.old_price) : null
  const comparePrice = regular != null ? regular : oldPrice
  return {
    id: String(p.id),
    slug: p.slug || String(p.id),
    name: p.name || '',
    short: p.short || p.name || '',
    shortDescription: p.short_description || p.short || '',
    tagline: p.tagline || '',
    price: Number(p.price) || 0,
    oldPrice: comparePrice != null && comparePrice > Number(p.price) ? comparePrice : null,
    regularPrice: regular,
    image,
    images: normalizedImages,
    badge: p.badge || '',
    featured: Boolean(p.featured),
    offerActive: Boolean(p.offer_active),
    offerStart: p.offer_start || null,
    offerEnd: p.offer_end || null,
    offerBadge: p.offer_badge || '',
    active: p.active !== false,
    sellByUnit: Boolean(p.sell_by_unit),
    unitPrice: p.unit_price != null ? Number(p.unit_price) : null,
    showNew: p.show_new !== false,
    showBestSeller: Boolean(p.show_best_seller) || Boolean(p.featured),
    categoryId: p.category_id || null,
    rating: Number(p.rating) || 5,
    reviews: p.reviews || '',
    benefits: Array.isArray(p.benefits) ? p.benefits : [],
    sortOrder: Number(p.sort_order) || 0,
    createdAt: p.created_at || null,
  }
}

export function isOfferLive(p, now = new Date()) {
  if (!p.offerActive || !p.active) return false
  if (!(Number(p.oldPrice) > Number(p.price))) return false
  const today = now
  if (p.offerStart) {
    const s = new Date(String(p.offerStart).slice(0, 10) + 'T00:00:00')
    if (today < s) return false
  }
  if (p.offerEnd) {
    const e = new Date(String(p.offerEnd).slice(0, 10) + 'T23:59:59')
    if (today > e) return false
  }
  return true
}

export async function getProducts({ activeOnly = true } = {}) {
  if (!isSupabaseConfigured()) return []
  try {
    const { data, error } = await supabaseAdmin
      .from('products')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false })
    if (error) throw error
    const list = (data || []).map(toProduct)
    return activeOnly ? list.filter((p) => p.active) : list
  } catch (error) {
    console.error('[Catalog] getProducts:', error.message)
    return []
  }
}

export async function getProductBySlug(slug) {
  const products = await getProducts({ activeOnly: false })
  const key = String(slug || '')
  return products.find((p) => p.slug === key || p.id === key) || null
}

export async function getCategories({ activeOnly = true } = {}) {
  if (!isSupabaseConfigured()) return []
  try {
    const { data, error } = await supabaseAdmin
      .from('categories')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true })
    if (error) throw error
    const list = (data || []).map((c) => ({
      id: String(c.id),
      name: c.name || '',
      slug: c.slug || slugify(c.name),
      description: c.description || '',
      image: normalizeImage(c.image || ''),
      sortOrder: Number(c.sort_order) || 0,
      active: c.active !== false,
    }))
    return activeOnly ? list.filter((c) => c.active) : list
  } catch (error) {
    console.error('[Catalog] getCategories:', error.message)
    return []
  }
}

export async function getPacks({ activeOnly = true } = {}) {
  if (!isSupabaseConfigured()) return []
  try {
    const { data, error } = await supabaseAdmin
      .from('offers')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false })
    if (error) throw error
    const offers = data || []
    if (!offers.length) return []
    const ids = offers.map((o) => o.id)
    const { data: itemsData } = await supabaseAdmin
      .from('offer_items')
      .select('*')
      .in('offer_id', ids)
    const productIds = [...new Set((itemsData || []).map((it) => it.product_id).filter(Boolean))]
    const productImageById = {}
    if (productIds.length) {
      const { data: productRows } = await supabaseAdmin
        .from('products')
        .select('id, image, images')
        .in('id', productIds)
      ;(productRows || []).forEach((p) => {
        const imgs = Array.isArray(p.images) ? p.images.map(String).filter(Boolean) : []
        productImageById[p.id] = normalizeImage(p.image || imgs[0] || '')
      })
    }
    const itemsByOffer = {}
    ;(itemsData || []).forEach((it) => {
      if (!itemsByOffer[it.offer_id]) itemsByOffer[it.offer_id] = []
      itemsByOffer[it.offer_id].push({
        id: it.id,
        productId: it.product_id || null,
        name: it.product_name || '',
        quantity: Number(it.quantity) || 1,
        unitPrice: Number(it.unit_price) || 0,
        image: productImageById[it.product_id] || '',
      })
    })
    const now = new Date()
    const list = offers.map((o) => {
      const images = Array.isArray(o.images) ? o.images.map(String).filter(Boolean) : []
      const image = normalizeImage(o.image || images[0] || '')
      const normalizedImages = (images.length ? images : (image ? [image] : [])).map(normalizeImage)
      const items = itemsByOffer[o.id] || []
      const itemImages = [...new Set(items.map((it) => it.image).filter(Boolean))]
      const itemsTotal = items.reduce((s, it) => s + it.unitPrice * it.quantity, 0)
      const originalPrice = Number(o.original_price) > 0 ? Number(o.original_price) : itemsTotal
      const price = Number(o.price) || 0
      let inWindow = true
      if (o.start_date && now < new Date(String(o.start_date).slice(0, 10) + 'T00:00:00')) inWindow = false
      if (o.end_date && now > new Date(String(o.end_date).slice(0, 10) + 'T23:59:59')) inWindow = false
      const expired = Boolean(o.end_date && now > new Date(String(o.end_date).slice(0, 10) + 'T23:59:59'))
      const notStarted = Boolean(o.start_date && now < new Date(String(o.start_date).slice(0, 10) + 'T00:00:00'))
      return {
        id: String(o.id),
        title: o.title || '',
        slug: o.slug || slugify(o.title),
        description: o.description || '',
        shortDescription: o.short_description || o.description || '',
        images: normalizedImages,
        image,
        itemImages,
        price,
        originalPrice,
        itemsTotal,
        savings: Math.max(0, originalPrice - price),
        discountPct: originalPrice > price ? Math.round(((originalPrice - price) / originalPrice) * 100) : 0,
        badge: o.badge || '',
        items,
        startDate: o.start_date || null,
        endDate: o.end_date || null,
        active: o.active !== false,
        live: o.active !== false && inWindow,
        expired,
        notStarted,
        inWindow,
        sortOrder: Number(o.sort_order) || 0,
      }
    })
    return activeOnly ? list.filter((p) => p.live) : list
  } catch (error) {
    console.error('[Catalog] getPacks:', error.message)
    return []
  }
}

export async function getPackBySlug(slug) {
  const packs = await getPacks({ activeOnly: false })
  const key = String(slug || '')
  return packs.find((p) => p.slug === key || p.id === key) || null
}

export async function getLiveProductOffers() {
  const products = await getProducts({ activeOnly: true })
  return products.filter((p) => isOfferLive(p))
}
