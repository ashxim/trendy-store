import { NextResponse } from 'next/server'
import { handleCarrierWebhook } from '@/lib/shipping/service'

/* Carrier webhook. Requires CARRIER_WEBHOOK_SECRET (header x-carrier-secret or
   ?secret=). Payload shape is parsed flexibly in handleCarrierWebhook. */
export async function POST(request) {
  const secret = process.env.CARRIER_WEBHOOK_SECRET || ''
  if (!secret) return NextResponse.json({ ok: false, error: 'Webhook secret is not configured' }, { status: 503 })
  const { searchParams } = new URL(request.url)
  const provided = request.headers.get('x-carrier-secret') || searchParams.get('secret') || ''
  if (provided !== secret) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  try {
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 })
    const res = await handleCarrierWebhook(body)
    return NextResponse.json(res, { status: res.status || 200 })
  } catch (error) {
    console.error('[API Shipping Webhook] error:', error.message)
    return NextResponse.json({ ok: false, error: 'Webhook failed' }, { status: 500 })
  }
}
