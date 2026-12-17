export const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || ''

export function trackPixel(event, params = {}) {
  if (!PIXEL_ID) return
  if (typeof window === 'undefined') return
  if (typeof window.fbq !== 'function') return
  try {
    window.fbq('track', event, params)
  } catch (e) { /* ignore pixel errors */ }
}
