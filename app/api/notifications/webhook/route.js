import { createHmac, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { supabaseAdmin, isSupabaseConfigured } from '@/lib/supabase'

/* Meta WhatsApp Cloud API webhook: delivery / read / failed statuses.
   GET  -> verification challenge with WHATSAPP_WEBHOOK_VERIFY_TOKEN
   POST -> verifies X-Hub-Signature-256 with WHATSAPP_APP_SECRET               */

export async function GET(request) {
  const sp = new URL(request.url).searchParams
  const mode = sp.get('hub.mode')
  const token = sp.get('hub.verify_token')
  const challenge = sp.get('hub.challenge')
  const expected = String(process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || '')
  if (mode === 'subscribe' && expected && token === expected && challenge) {
    return new Response(challenge, { status: 200, headers: { 'Content-Type': 'text/plain' } })
  }
  return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 })
}

function validSignature(rawBody, signatureHeader, appSecret) {
  if (!signatureHeader || !appSecret) return false
  const expected = 'sha256=' + createHmac('sha256', appSecret).update(rawBody, 'utf8').digest('hex')
  const a = Buffer.from(expected)
  const b = Buffer.from(signatureHeader)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export async function POST(request) {
  const appSecret = String(process.env.WHATSAPP_APP_SECRET || '').trim()
  if (!appSecret) return NextResponse.json({ ok: false, error: 'Webhook secret is not configured' }, { status: 503 })
  const rawBody = await request.text()
  const signature = request.headers.get('x-hub-signature-256') || ''
  if (!validSignature(rawBody, signature, appSecret)) {
    return NextResponse.json({ ok: false, error: 'Invalid signature' }, { status: 401 })
  }
  if (!isSupabaseConfigured()) return NextResponse.json({ ok: false, error: 'Not configured' }, { status: 503 })

  let body = null
  try { body = JSON.parse(rawBody) } catch (e) { return NextResponse.json({ ok: true }) }
  try {
    const entries = Array.isArray(body?.entry) ? body.entry : []
    for (const entry of entries) {
      for (const change of (Array.isArray(entry?.changes) ? entry.changes : [])) {
        const statuses = Array.isArray(change?.value?.statuses) ? change.value.statuses : []
        for (const st of statuses) {
          const messageId = String(st?.id || '').trim()
          const state = String(st?.status || '').trim().toLowerCase()
          if (!messageId || !state) continue
          const { data: row } = await supabaseAdmin
            .from('customer_notifications')
            .select('*')
            .eq('provider_message_id', messageId)
            .maybeSingle()
          if (!row) continue
          const ts = st?.timestamp ? new Date(Number(st.timestamp) * 1000).toISOString() : new Date().toISOString()
          const metadata = { ...(row.metadata || {}), delivery_status: state, delivery_updated_at: ts }
          const fields = { metadata, updated_at: new Date().toISOString() }
          if (state === 'delivered') metadata.delivered_at = ts
          if (state === 'read') metadata.read_at = ts
          if (state === 'failed') {
            const reason = st?.errors?.[0]?.title || st?.errors?.[0]?.message || 'فشل تسليم رسالة واتساب.'
            fields.status = 'failed'
            fields.error = String(reason).slice(0, 500)
            metadata.failed_at = ts
          }
          await supabaseAdmin.from('customer_notifications').update(fields).eq('id', row.id)
        }
      }
    }
  } catch (e) {
    console.error('[API WhatsApp Webhook] update error:', e.message)
  }
  return NextResponse.json({ ok: true })
}
