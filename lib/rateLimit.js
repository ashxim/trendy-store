/* Small in-memory rate limiter for public endpoints.
   Per server instance only; enough to stop simple spam bursts. */
const buckets = new Map()
const MAX_KEYS = 5000

export function rateLimit(key, { limit = 10, windowMs = 10 * 60 * 1000 } = {}) {
  const now = Date.now()
  if (buckets.size > MAX_KEYS) {
    for (const [k, v] of buckets) {
      if (now > v.reset) buckets.delete(k)
    }
  }
  const entry = buckets.get(key)
  if (!entry || now > entry.reset) {
    buckets.set(key, { count: 1, reset: now + windowMs })
    return { ok: true, retryAfter: 0 }
  }
  if (entry.count >= limit) {
    return { ok: false, retryAfter: Math.max(1, Math.ceil((entry.reset - now) / 1000)) }
  }
  entry.count += 1
  return { ok: true, retryAfter: 0 }
}

export function clientIp(request) {
  const fwd = request.headers.get('x-forwarded-for') || ''
  const first = fwd.split(',')[0].trim()
  return first || request.headers.get('x-real-ip') || 'unknown'
}
