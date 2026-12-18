export const WILAYA_AR = {
  1: 'أدرار', 2: 'الشلف', 3: 'الأغواط', 4: 'أم البواقي', 5: 'باتنة', 6: 'بجاية', 7: 'بسكرة', 8: 'بشار',
  9: 'البليدة', 10: 'البويرة', 11: 'تمنراست', 12: 'تبسة', 13: 'تلمسان', 14: 'تيارت', 15: 'تيزي وزو',
  16: 'الجزائر', 17: 'الجلفة', 18: 'جيجل', 19: 'سطيف', 20: 'سعيدة', 21: 'سكيكدة', 22: 'سيدي بلعباس',
  23: 'عنابة', 24: 'قالمة', 25: 'قسنطينة', 26: 'المدية', 27: 'مستغانم', 28: 'المسيلة', 29: 'معسكر',
  30: 'ورقلة', 31: 'وهران', 32: 'البيض', 33: 'إليزي', 34: 'برج بوعريريج', 35: 'بومرداس', 36: 'الطارف',
  37: 'تندوف', 38: 'تسمسيلت', 39: 'الوادي', 40: 'خنشلة', 41: 'سوق أهراس', 42: 'تيبازة', 43: 'ميلة',
  44: 'عين الدفلى', 45: 'النعامة', 46: 'عين تموشنت', 47: 'غرداية', 48: 'غليزان', 49: 'تيميمون',
  50: 'برج باجي مختار', 51: 'أولاد جلال', 52: 'بني عباس', 53: 'عين صالح', 54: 'عين قزام',
  55: 'تقرت', 56: 'جانت', 57: 'المغير', 58: 'المنيعة',
}

import { WHATSAPP_NUMBER, whatsappUrl } from '@/lib/siteConfig'

export const STORE_WHATSAPP = WHATSAPP_NUMBER
export const UNSUPPORTED_WILAYA_NOTE = 'لا نوصّل إلى هذه الولاية حاليًا. تواصل معنا عبر واتساب لتسجيل طلبك.'

export function whatsappOrderUrl(message) {
  return whatsappUrl(message || '')
}

export function normLat(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '').replace(/[-–—]/g, ' ').replace(/\s+/g, ' ').trim()
}

export function wilayaName(w) {
  if (!w) return ''
  return WILAYA_AR[w.wilaya_id] || w.wilaya_name || w.name || String(w.wilaya_id)
}

export async function loadDeliveryBase() {
  const [wRes, fRes, dRes] = await Promise.all([
    fetch('/api/delivery/wilayas'),
    fetch('/api/delivery/fees'),
    fetch('/api/delivery/desks'),
  ])
  const wData = wRes.ok ? await wRes.json() : { wilayas: [] }
  const fData = fRes.ok ? await fRes.json() : { fees: [] }
  const dData = dRes.ok ? await dRes.json() : { desks: [] }
  const apiWilayas = Array.isArray(wData.wilayas) ? wData.wilayas : []
  const byId = new Map(apiWilayas.map((w) => [String(w.wilaya_id), w]))
  // Show all 58 wilayas. Mark the ones Express Delivery does not cover.
  const wilayas = Array.from({ length: 58 }, (_, i) => {
    const id = i + 1
    const api = byId.get(String(id))
    return {
      wilaya_id: id,
      wilaya_name: api ? api.wilaya_name : (WILAYA_AR[id] || String(id)),
      supported: Boolean(api),
    }
  })
  const fees = {}
  ;(Array.isArray(fData.fees) ? fData.fees : []).forEach((f) => {
    fees[f.wilaya_id] = { home: Number(f.home) || 0, stopdesk: Number(f.stopdesk) || 0 }
  })
  const desks = Array.isArray(dData.desks) ? dData.desks : []
  return { wilayas, fees, desks }
}

export async function loadCommunes(wilayaId) {
  try {
    const res = await fetch('/api/delivery/communes?wilaya_id=' + encodeURIComponent(wilayaId))
    const data = res.ok ? await res.json() : { communes: [] }
    return Array.isArray(data.communes) ? data.communes : []
  } catch (e) {
    return []
  }
}

export function desksForWilaya(desks, wilayaId) {
  return desks.filter((d) => String(d.code_wilaya) === String(wilayaId) && d.phone && d.map)
}

export function deskLabel(d) {
  return 'مكتب ' + (d.commune || d.wilaya || d.name || '')
}
