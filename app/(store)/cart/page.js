'use client'

import Link from 'next/link'
import { useStore } from '@/components/StoreProvider'
import SmartImage from '@/components/SmartImage'
import { formatDA } from '@/lib/format'

export default function CartPage() {
  const { cart, subtotal, updateQty, removeItem, ready } = useStore()

  return (
    <div className="container section">
      <div className="section-head">
        <div>
          <h1 className="section-title">سلة المشتريات</h1>
          <p className="section-sub">{cart.reduce((s, c) => s + c.qty, 0)} قطعة في السلة</p>
        </div>
      </div>

      {!ready ? (
        <div className="space-y">
          {[1, 2].map((i) => <div className="skeleton" key={i} style={{ height: 90, borderRadius: 16 }} />)}
        </div>
      ) : !cart.length ? (
        <div className="empty-state">
          <h3>السلة فارغة</h3>
          <p className="text-sm">لم تضيف أي منتج بعد. ابدأ التسوق الآن.</p>
          <Link href="/shop" className="btn btn-primary mt-4">تصفح المتجر</Link>
        </div>
      ) : (
        <div className="shop-layout" style={{ gridTemplateColumns: '1fr' }}>
          <div className="space-y">
            {cart.map((item) => (
              <div className="cart-row" key={item.key}>
                <div className="cart-row-img"><SmartImage src={item.image} alt={item.name} sizes="64px" /></div>
                <div className="cart-row-info">
                  <div className="cart-row-name">{item.name}</div>
                  <div className="cart-row-price">{formatDA(item.price)}</div>
                  <div className="flex items-center gap-2 mt-2">
                    <div className="qty-control">
                      <button type="button" onClick={() => updateQty(item.key, item.qty - 1)} aria-label="تقليل">−</button>
                      <span>{item.qty}</span>
                      <button type="button" onClick={() => updateQty(item.key, item.qty + 1)} aria-label="زيادة">+</button>
                    </div>
                    <button type="button" className="link-danger" onClick={() => removeItem(item.key)}>إزالة</button>
                  </div>
                </div>
                <strong style={{ whiteSpace: 'nowrap' }}>{formatDA(item.price * item.qty)}</strong>
              </div>
            ))}
          </div>

          <div className="form-card" style={{ maxWidth: 420, width: '100%', justifySelf: 'end' }}>
            <div className="sum-row">
              <span className="sum-label">المجموع الفرعي</span>
              <span className="sum-value">{formatDA(subtotal)}</span>
            </div>
            <div className="sum-row">
              <span className="sum-label">التوصيل</span>
              <span className="sum-value text-sm muted">يُحسب في صفحة الطلب</span>
            </div>
            <div className="sum-row">
              <span className="sum-label" style={{ fontWeight: 700, color: 'var(--ink)' }}>الإجمالي</span>
              <span className="sum-total">{formatDA(subtotal)}</span>
            </div>
            <Link href="/checkout" className="btn btn-primary btn-lg btn-block mt-4">إتمام الطلب</Link>
            <Link href="/shop" className="btn btn-ghost btn-block mt-2">متابعة التسوق</Link>
          </div>
        </div>
      )}
    </div>
  )
}
