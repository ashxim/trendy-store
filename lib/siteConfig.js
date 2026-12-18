/* One place for store contact details.
   Set NEXT_PUBLIC_WHATSAPP_NUMBER to override (international format digits,
   e.g. 213554976515). A leading 0 is converted to 213 automatically. */

const DEFAULT_WHATSAPP = '213554976515'

export function normalizeWhatsappNumber(raw) {
  let digits = String(raw || '').replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.startsWith('0')) digits = '213' + digits.slice(1)
  return digits || DEFAULT_WHATSAPP
}

export const WHATSAPP_NUMBER = normalizeWhatsappNumber(process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || DEFAULT_WHATSAPP)
export const STORE_PHONE_LOCAL = '0554976515'
export const STORE_PHONE_DISPLAY = '0554 97 65 15'
export const STORE_PHONE_TEL = 'tel:+213554976515'
export const STORE_WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}`

export function whatsappUrl(message = '') {
  const text = message ? `?text=${encodeURIComponent(message)}` : ''
  return `${STORE_WHATSAPP_URL}${text}`
}

export function siteBaseUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')
}
