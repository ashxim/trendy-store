'use client'

import Link from 'next/link'
import { useStore } from '@/components/StoreProvider'
import SmartImage from '@/components/SmartImage'
import Price, { PriceText } from '@/components/Price'

function itemHref(item) {
  if (!item.slug) return null
  return item.kind === 'offer' ? `/offer/${item.slug}` : `/p/${item.slug}`
}

export default function CartPage() {
  const { cart, subtotal, updateQty, removeItem, clearCart, ready } = useStore()
  const count = cart.reduce((s, c) => s + (Number(c.qty) || 0), 0)
  const packsCount = cart.filter((c) => c.kind === 'offer').reduce((s, c) => s + (Number(c.qty) || 0), 0)

  return (
    <div className="container section">
      <div className="section-head">
        <div>
          <span className="eyebrow">Skinova Cart</span>
          <h1 className="section-title mt-2">سلة المشتريات</h1>
          <p className="section-sub">
            {cart.length ? `${count} قطعة في السلة` : 'سلتك جاهزة للتسوق'}
            {packsCount > 0 ? ` · تشمل ${packsCount} باقة عرض` : ''}
          </p>
        </div>
        {cart.length > 0 && (
          <button type="button" className="cart-clear" onClick={() => {
            if (window.confirm('إفراغ السلة بالكامل؟')) clearCart()
          }}>إفراغ السلة</button>
        )}
      </div>

      {!ready ? (
        <div className="space-y">
          {[1, 2].map((i) => <div className="skeleton" key={i} style={{ height: 112, borderRadius: 20 }} />)}
        </div>
      ) : !cart.length ? (
        <div className="empty-state cart-empty">
          <div className="cart-empty-icon" aria-hidden="true">🛍️</div>
          <h3>السلة فارغة</h3>
          <p className="text-sm">لم تضيف أي منتج بعد. ابدأ التسوق الآن واستفد من العروض.</p>
          <div className="flex gap-2 mt-4" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link href="/shop" className="btn btn-primary">تصفح المتجر</Link>
            <Link href="/offers" className="btn btn-outline">شاهد العروض</Link>
          </div>
        </div>
      ) : (
        <div className="cart-layout">
          <div className="cart-items">
            {cart.map((item) => {
              const href = itemHref(item)
              const unit = Number(item.price) || 0
              const qty = Number(item.qty) || 1
              return (
                <div className="cart-item" key={item.key}>
                  <div className="cart-item-img">
                    {href
                      ? <Link href={href} aria-label={item.name}><SmartImage src={item.image} alt={item.name} sizes="96px" /></Link>
                      : <SmartImage src={item.image} alt={item.name} sizes="96px" />}
                  </div>
                  <div className="cart-item-body">
                    <div className="cart-item-top">
                      <div style={{ minWidth: 0 }}>
                        <span className={`cart-kind ${item.kind === 'offer' ? 'offer' : 'product'}`}>
                          {item.kind === 'offer' ? '🎁 باقة عرض' : 'منتج'}
                        </span>
                        {href
                          ? <Link href={href} className="cart-item-name">{item.name}{item.byUnit ? ' (حبة)' : ''}</Link>
                          : <div className="cart-item-name">{item.name}{item.byUnit ? ' (حبة)' : ''}</div>}
                        <div className="cart-item-unit"><PriceText value={unit} /> للقطعة</div>
                      </div>
                      <Price className="cart-item-total" value={unit * qty} />
                    </div>
                    <div className="cart-item-actions">
                      <div className="qty-control" aria-label={`كمية ${item.name}`}>
                        <button type="button" onClick={() => updateQty(item.key, qty - 1)} aria-label="تقليل">−</button>
                        <span>{qty}</span>
                        <button type="button" onClick={() => updateQty(item.key, qty + 1)} aria-label="زيادة">+</button>
                      </div>
                      <button type="button" className="cart-item-remove" onClick={() => removeItem(item.key)}>
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13" /></svg>
                        إزالة
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          <aside className="cart-summary">
            <h2 className="cart-summary-title">ملخص الطلب</h2>
            <div className="sum-row">
              <span className="sum-label">عدد القطع</span>
              <span className="sum-value">{count}</span>
            </div>
            <div className="sum-row">
              <span className="sum-label">المجموع الفرعي</span>
              <Price className="sum-value" value={subtotal} />
            </div>
            <div className="sum-row">
              <span className="sum-label">التوصيل</span>
              <span className="sum-value text-sm muted">يُحسب في صفحة الطلب</span>
            </div>
            <div className="sum-row cart-sum-total">
              <span className="sum-label">الإجمالي</span>
              <Price className="sum-total" value={subtotal} />
            </div>
            <Link href="/checkout" className="btn btn-primary btn-lg btn-block mt-4">إتمام الطلب</Link>
            <Link href="/shop" className="btn btn-ghost btn-block mt-2">متابعة التسوق</Link>
            <div className="cart-notes">
              <span>💵 الدفع عند الاستلام</span>
              <span>🚚 توصيل لكل الولايات</span>
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
