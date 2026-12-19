/* Algerian phone helpers for customer WhatsApp messages. */

export function normalizeAlgerianPhone(raw) {
  let digits = String(raw || '').replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.startsWith('213')) {
    digits = '213' + digits.slice(3)
  } else if (digits.startsWith('0')) {
    digits = '213' + digits.slice(1)
  } else if (/^[5-7]\d{8}$/.test(digits)) {
    digits = '213' + digits
  }
  /* Mobile numbers in Algeria: 213 + 9 digits starting with 5, 6 or 7. */
  if (!/^213[5-7]\d{8}$/.test(digits)) return ''
  return digits
}

export function waMeUrl(phoneRaw, message = '') {
  const phone = normalizeAlgerianPhone(phoneRaw) || String(phoneRaw || '').replace(/\D/g, '')
  if (!phone) return ''
  const text = message ? `?text=${encodeURIComponent(message)}` : ''
  return `https://wa.me/${phone}${text}`
}
