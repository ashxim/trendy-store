import { supabaseAdmin, isSupabaseConfigured } from '@/lib/supabase'
import { fetchOrders } from '@/lib/ordersQuery'
import { normalizeStatus, ORDER_STATUSES, IN_TRANSIT_STATUSES } from '@/lib/orderStatuses'

/* ---------- Date helpers (local server time, YYYY-MM-DD) ---------- */
function ymd(date) {
  const d = date instanceof Date ? date : new Date(date)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() + days)
  return ymd(dt)
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export const ACCOUNTING_PRESETS = ['today', 'yesterday', '7d', 'this_month', 'custom', 'all']

/* Resolve preset + custom dates into { preset, from, to, label }.
   Empty from/to = all time. */
export function resolveRange(raw = {}, now = new Date()) {
  const preset = ACCOUNTING_PRESETS.includes(raw.preset) ? raw.preset : 'this_month'
  const today = ymd(now)
  const fromInput = DATE_RE.test(String(raw.from || '')) ? String(raw.from) : ''
  const toInput = DATE_RE.test(String(raw.to || '')) ? String(raw.to) : ''
  let from = ''
  let to = ''
  let label = ''
  if (preset === 'today') { from = today; to = today; label = 'اليوم' }
  else if (preset === 'yesterday') { from = addDays(today, -1); to = addDays(today, -1); label = 'أمس' }
  else if (preset === '7d') { from = addDays(today, -6); to = today; label = 'آخر 7 أيام' }
  else if (preset === 'this_month') { from = `${today.slice(0, 7)}-01`; to = today; label = 'هذا الشهر' }
  else if (preset === 'all') { from = ''; to = ''; label = 'كل الفترات' }
  else {
    from = fromInput
    to = toInput
    label = 'فترة مخصّصة'
  }
  return { preset, from, to, label }
}

function datesBetween(from, to, cap = 370) {
  if (!from || !to) return []
  const out = []
  let cur = from
  let guard = 0
  while (cur <= to && guard < cap) {
    out.push(cur)
    cur = addDays(cur, 1)
    guard += 1
  }
  return out
}

function orderDate(order) {
  const value = order.created_at || order.order_date
  if (!value) return ''
  try { return ymd(new Date(value)) } catch (e) { return '' }
}

function orderProductCost(order) {
  const stored = Number(order.product_cost_total)
  if (Number.isFinite(stored) && stored > 0) return stored
  const items = Array.isArray(order.items) ? order.items : []
  return items.reduce((s, it) => {
    const cost = Number(it.cost_subtotal)
    if (Number.isFinite(cost) && cost > 0) return s + cost
    const unitCost = Number(it.cost_subtotal ?? 0)
    return s + unitCost
  }, 0)
}

function orderDeliveryFee(order) {
  if (order.carrier_delivery_fee != null && Number.isFinite(Number(order.carrier_delivery_fee))) {
    return Math.max(0, Number(order.carrier_delivery_fee))
  }
  return Math.max(0, Number(order.delivery_price) || 0)
}

function orderReturnFee(order) {
  if (order.carrier_return_fee != null && Number.isFinite(Number(order.carrier_return_fee))) {
    return Math.max(0, Number(order.carrier_return_fee))
  }
  return 0
}

/* Was this order handed to the carrier?
   New/confirmed/cancelled-before-shipment orders were never sent. */
export function wasSentToCarrier(order) {
  const status = normalizeStatus(order.status)
  if (status === 'delivered' || status === 'returned' || status === 'failed') return true
  if (IN_TRANSIT_STATUSES.includes(status)) return true
  if (order.tracking_number || order.shipped_at || order.carrier_reference) return true
  return false
}

function emptyMetrics() {
  return {
    counts: Object.fromEntries(ORDER_STATUSES.map((s) => [s, 0])),
    totalOrders: 0,
    deliveredOrders: 0,
    sentOrders: 0,
    revenue: 0,
    productCosts: 0,
    deliveryFees: 0,
    returnFees: 0,
    adSpend: 0,
    expenses: 0,
    netProfit: 0,
    grossProfit: 0,
    deliveryRate: 0,
    returnRate: 0,
    avgProfitPerOrder: 0,
  }
}

/* Fetch orders + manual entries and calculate every accounting number. */
export async function fetchAccounting(rawFilters = {}) {
  if (!isSupabaseConfigured()) throw new Error('Not configured')
  const range = resolveRange(rawFilters)
  const orders = await fetchOrders({ from: range.from, to: range.to }, { max: 20000 })

  let adSpend = []
  let expenses = []
  let entriesWarning = ''
  try {
    let q = supabaseAdmin.from('ad_spend').select('*').order('date', { ascending: false })
    if (range.from) q = q.gte('date', range.from)
    if (range.to) q = q.lte('date', range.to)
    const { data, error } = await q
    if (error) throw new Error(error.message)
    adSpend = data || []
  } catch (e) {
    entriesWarning = `جدول ad_spend غير جاهز: ${e.message}`
  }
  try {
    let q = supabaseAdmin.from('expenses').select('*').order('date', { ascending: false })
    if (range.from) q = q.gte('date', range.from)
    if (range.to) q = q.lte('date', range.to)
    const { data, error } = await q
    if (error) throw new Error(error.message)
    expenses = data || []
  } catch (e) {
    entriesWarning = entriesWarning ? `${entriesWarning} · expenses: ${e.message}` : `جدول expenses غير جاهز: ${e.message}`
  }

  const metrics = emptyMetrics()
  const dailyMap = {}
  const productMap = {}
  const offerMap = {}
  const campaignMap = {}

  const ensureDay = (date) => {
    if (!date) return null
    if (!dailyMap[date]) dailyMap[date] = { date, revenue: 0, productCosts: 0, deliveryFees: 0, returnFees: 0, adSpend: 0, expenses: 0, profit: 0, deliveredOrders: 0 }
    return dailyMap[date]
  }
  const ensureCampaign = (key) => {
    if (!campaignMap[key]) campaignMap[key] = { campaign: key, deliveredOrders: 0, revenue: 0, productCosts: 0, deliveryFees: 0, adSpend: 0, netProfit: 0 }
    return campaignMap[key]
  }

  metrics.totalOrders = orders.length
  for (const order of orders) {
    const status = normalizeStatus(order.status)
    metrics.counts[status] = (metrics.counts[status] || 0) + 1
    if (wasSentToCarrier(order)) metrics.sentOrders += 1

    if (status === 'delivered') {
      const revenue = Math.max(0, Number(order.total_price) || 0)
      const productCost = orderProductCost(order)
      const deliveryFee = orderDeliveryFee(order)
      const gross = revenue - productCost - deliveryFee
      metrics.deliveredOrders += 1
      metrics.revenue += revenue
      metrics.productCosts += productCost
      metrics.deliveryFees += deliveryFee

      const day = ensureDay(orderDate(order))
      if (day) {
        day.revenue += revenue
        day.productCosts += productCost
        day.deliveryFees += deliveryFee
        day.deliveredOrders += 1
      }

      const campKey = String(order.utm_campaign || '').trim() || 'بدون حملة'
      const camp = ensureCampaign(campKey)
      camp.deliveredOrders += 1
      camp.revenue += revenue
      camp.productCosts += productCost
      camp.deliveryFees += deliveryFee

      const items = Array.isArray(order.items) ? order.items : []
      for (const it of items) {
        const kind = (it.kind === 'offer' || it.offerId || it.offer_id || order.offer_id) ? 'offer' : 'product'
        const name = String(it.name || '—')
        const qty = Math.max(1, Number(it.quantity) || 1)
        const lineRevenue = Math.max(0, Number(it.subtotal) || 0)
        const lineCost = Math.max(0, Number(it.cost_subtotal) || (Number(it.unit_cost) || 0) * qty || 0)
        const map = kind === 'offer' ? offerMap : productMap
        const key = `${kind}:${name}`
        if (!map[key]) map[key] = { name, kind, quantity: 0, revenue: 0, cost: 0, profit: 0, orders: 0 }
        map[key].quantity += qty
        map[key].revenue += lineRevenue
        map[key].cost += lineCost
        map[key].profit += lineRevenue - lineCost
        map[key].orders += 1
      }
    } else if (['returned', 'cancelled', 'failed'].includes(status)) {
      const fee = orderReturnFee(order)
      metrics.returnFees += fee
      if (fee > 0) {
        const day = ensureDay(orderDate(order))
        if (day) day.returnFees += fee
      }
      /* Cancelled/returned orders count as campaign cost only through fees, not revenue. */
      const campKey = String(order.utm_campaign || '').trim()
      if (campKey) ensureCampaign(campKey)
    } else {
      const campKey = String(order.utm_campaign || '').trim()
      if (campKey) ensureCampaign(campKey)
    }
  }

  for (const entry of adSpend) {
    const amount = Math.max(0, Number(entry.amount) || 0)
    metrics.adSpend += amount
    const day = ensureDay(entry.date)
    if (day) day.adSpend += amount
    const campKey = String(entry.campaign || '').trim()
    if (campKey) ensureCampaign(campKey).adSpend += amount
  }
  for (const entry of expenses) {
    const amount = Math.max(0, Number(entry.amount) || 0)
    metrics.expenses += amount
    const day = ensureDay(entry.date)
    if (day) day.expenses += amount
  }

  metrics.grossProfit = metrics.revenue - metrics.productCosts - metrics.deliveryFees - metrics.returnFees
  metrics.netProfit = metrics.revenue - metrics.productCosts - metrics.deliveryFees - metrics.returnFees - metrics.adSpend - metrics.expenses
  metrics.deliveryRate = metrics.sentOrders > 0 ? (metrics.deliveredOrders / metrics.sentOrders) * 100 : 0
  metrics.returnRate = metrics.sentOrders > 0 ? ((metrics.counts.returned || 0) / metrics.sentOrders) * 100 : 0
  metrics.avgProfitPerOrder = metrics.deliveredOrders > 0 ? metrics.netProfit / metrics.deliveredOrders : 0

  /* Daily profit: fill every day for bounded ranges, otherwise only active days. */
  const days = []
  const boundedDates = datesBetween(range.from, range.to)
  if (boundedDates.length) {
    for (const date of boundedDates) days.push(dailyMap[date] || { date, revenue: 0, productCosts: 0, deliveryFees: 0, returnFees: 0, adSpend: 0, expenses: 0, profit: 0, deliveredOrders: 0 })
  } else {
    days.push(...Object.values(dailyMap))
  }
  days.forEach((d) => {
    d.profit = d.revenue - d.productCosts - d.deliveryFees - d.returnFees - d.adSpend - d.expenses
  })
  days.sort((a, b) => (a.date < b.date ? -1 : 1))

  const campaigns = Object.values(campaignMap).map((c) => {
    c.grossProfit = c.revenue - c.productCosts - c.deliveryFees
    c.netProfit = c.grossProfit - c.adSpend
    return c
  }).sort((a, b) => b.netProfit - a.netProfit)

  const topProducts = Object.values(productMap).sort((a, b) => b.profit - a.profit).slice(0, 10)
  const topOffers = Object.values(offerMap).sort((a, b) => b.profit - a.profit).slice(0, 10)

  return {
    range: { ...range, from: range.from || null, to: range.to || null },
    assumptions: [
      'الإيرادات تُحسب فقط من الطلبات بحالة «تم التسليم»، وتُنسب إلى تاريخ إنشاء الطلب.',
      'تكلفة المنتجات مأخوذة من لقطة التكلفة المحفوظة على الطلب وقت الشراء (وليس من التكلفة الحالية للمنتج).',
      'رسوم التوصيل المدفوعة = رسوم شركة التوصيل الفعلية (carrier_delivery_fee) إن وُجدت، وإلا سعر التوصيل على الطلب.',
      'رسوم الإرجاع/الإلغاء = carrier_return_fee المحفوظة على الطلبات الملغاة/المرتجعة/الفاشلة، وإلا 0.',
      'مصاريف الإعلانات والمصاريف الأخرى تُدخل يدويًا وتُخصم حسب تاريخها.',
      'صافي الربح = الإيرادات − تكلفة المنتجات − رسوم التوصيل − رسوم الإرجاع − الإعلانات − المصاريف الأخرى.',
      'نسبة التسليم = الطلبات المسلّمة ÷ الطلبات التي أُرسلت لشركة التوصيل.',
      'نسبة الإرجاع = الطلبات المرتجعة ÷ الطلبات التي أُرسلت لشركة التوصيل.',
      'متوسط الربح لكل طلب = صافي الربح ÷ عدد الطلبات المسلّمة.',
      'ربح المنتج/العرض = سعر البيع − تكلفة الشراء (دون توزيع رسوم التوصيل أو الإعلانات).',
      'ربح الحملة (utm_campaign) = الإيرادات − تكلفة المنتجات − رسوم التوصيل − مصاريف الإعلانات المرتبطة بنفس اسم الحملة.',
    ],
    metrics,
    daily: days,
    bestProducts: topProducts,
    bestOffers: topOffers,
    campaigns,
    adSpend: adSpend.map((e) => ({ ...e, amount: Number(e.amount) || 0 })),
    expenses: expenses.map((e) => ({ ...e, amount: Number(e.amount) || 0 })),
    orders,
    warning: entriesWarning,
  }
}
