import Link from 'next/link'
import { supabaseAdmin, isSupabaseConfigured } from '@/lib/supabase'
import { PriceText } from '@/components/Price'
import WhatsAppButton from '@/components/WhatsAppButton'
import { STORE_PHONE_DISPLAY, STORE_PHONE_TEL } from '@/lib/siteConfig'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'تأكيد الطلب', robots: { index: false } }

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function getOrder(id) {
  if (!isSupabaseConfigured() || !UUID_RE.test(id)) return null
  try {
    const { data, error } = await supabaseAdmin
      .from('orders')
      .select('id, order_number, customer_name, wilaya, commune, delivery_method, total_price, delivery_price, product_price, status, items, created_at')
      .eq('id', id)
      .maybeSingle()
    if (error) throw error
    return data
  } catch (error) {
    console.error('[OrderPage] load error:', error.message)
    return null
  }
}

export default async function OrderConfirmationPage({ params }) {
  if (params.id === 'success') {
    return (
      <div className="container section">
        <div className="confirm-card">
          <div className="confirm-icon" aria-hidden="true">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
          </div>
          <h1 className="font-display" style={{ fontSize: 24, fontWeight: 800 }}>تم استلام طلبك!</h1>
          <p className="muted mt-2" style={{ lineHeight: 1.8 }}>سنتصل بك قريبًا لتأكيد تفاصيل التوصيل. الدفع عند الاستلام.</p>
          <Link href="/shop" className="btn btn-primary mt-6">متابعة التسوق</Link>
        </div>
      </div>
    )
  }

  const order = await getOrder(params.id)

  if (!order) {
    return (
      <div className="container section">
        <div className="confirm-card">
          <div className="confirm-icon" aria-hidden="true"><span style={{ fontSize: 26 }}>✓</span></div>
          <h1 className="font-display" style={{ fontSize: 24, fontWeight: 800 }}>تم استلام طلبك!</h1>
          <p className="muted mt-2" style={{ lineHeight: 1.8 }}>سنتصل بك قريبًا لتأكيد تفاصيل التوصيل. الدفع عند الاستلام.</p>
          <Link href="/shop" className="btn btn-primary mt-6">متابعة التسوق</Link>
        </div>
      </div>
    )
  }

  const items = Array.isArray(order.items) && order.items.length ? order.items : []
  return (
    <div className="container section">
      <div className="confirm-card">
        <div className="confirm-icon" aria-hidden="true">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
        </div>
        <h1 className="font-display" style={{ fontSize: 24, fontWeight: 800 }}>شكرًا لك! تم استلام طلبك</h1>
        <p className="muted mt-2" style={{ lineHeight: 1.8 }}>سنتصل بك قريبًا لتأكيد تفاصيل التوصيل. الدفع عند الاستلام.</p>
        <p className="badge badge-success mt-4">رقم الطلب: {order.order_number}</p>

        <div className="summary mt-6" style={{ textAlign: 'start' }}>
          {items.map((it, i) => (
            <div className="sum-row" key={i}>
              <span className="sum-label">{it.name} × {it.quantity}</span>
              <span className="sum-value"><PriceText value={it.subtotal} /></span>
            </div>
          ))}
          <div className="sum-row"><span className="sum-label">المنتجات</span><span className="sum-value"><PriceText value={order.product_price} /></span></div>
          <div className="sum-row"><span className="sum-label">التوصيل</span><span className="sum-value"><PriceText value={order.delivery_price} /></span></div>
          <div className="sum-row"><span className="sum-label" style={{ fontWeight: 700, color: 'var(--ink)' }}>الإجمالي</span><span className="sum-total"><PriceText value={order.total_price} /></span></div>
        </div>

        <p className="text-sm muted mt-4">
          {order.customer_name} · {order.wilaya}{order.commune ? ` · ${order.commune}` : ''}
        </p>
        <Link href="/shop" className="btn btn-primary mt-6">متابعة التسوق</Link>
        <p className="text-xs muted mt-4">
          لأي استفسار: <a href={STORE_PHONE_TEL} dir="ltr" style={{ fontWeight: 700, color: 'var(--ink)' }}>{STORE_PHONE_DISPLAY}</a>
        </p>
        <div className="mt-4">
          <WhatsAppButton className="btn btn-outline btn-sm" label="تواصل معنا على واتساب" message={`مرحبًا، لدي استفسار عن الطلب ${order.order_number}`} />
        </div>
      </div>
    </div>
  )
}
