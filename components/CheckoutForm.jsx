'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useStore } from '@/components/StoreProvider'
import { readTracking } from '@/components/TrackingCapture'
import { loadDeliveryBase, loadCommunes, wilayaName, desksForWilaya, deskLabel, whatsappOrderUrl, UNSUPPORTED_WILAYA_NOTE } from '@/lib/delivery-client'
import { PriceText } from '@/components/Price'
import { trackPixel } from '@/lib/pixel'

export default function CheckoutForm() {
  const { cart, subtotal, updateQty, removeItem, clearCart, showToast, ready } = useStore()
  const router = useRouter()

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [phone, setPhone] = useState('')
  const [method, setMethod] = useState('home')
  const [wilayaId, setWilayaId] = useState('')
  const [commune, setCommune] = useState('')
  const [deskName, setDeskName] = useState('')
  const [address, setAddress] = useState('')
  const [notes, setNotes] = useState('')
  const [whatsappOptIn, setWhatsappOptIn] = useState(true)
  const [errors, setErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')

  const [delivery, setDelivery] = useState({ wilayas: [], fees: {}, desks: [] })
  const [deliveryError, setDeliveryError] = useState('')
  const [communes, setCommunes] = useState([])
  const [communesLoading, setCommunesLoading] = useState(false)
  const wilaya = delivery.wilayas.find((w) => String(w.wilaya_id) === String(wilayaId))

  useEffect(() => {
    let alive = true
    loadDeliveryBase()
      .then((data) => { if (alive) { setDelivery(data); if (!data.wilayas.length) setDeliveryError('تعذر تحميل بيانات التوصيل.'); else setDeliveryError('') } })
      .catch(() => { if (alive) setDeliveryError('تعذر تحميل بيانات التوصيل. حاول لاحقًا.') })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!wilayaId || method !== 'home' || wilaya?.supported === false) { setCommunes([]); return }
    let alive = true
    setCommunesLoading(true)
    loadCommunes(wilayaId).then((list) => {
      if (!alive) return
      setCommunes(list)
      setCommunesLoading(false)
    })
    return () => { alive = false }
  }, [wilayaId, method, wilaya?.supported])

  const fee = delivery.fees[wilayaId] || { home: 0, stopdesk: 0 }
  const unsupported = Boolean(wilaya && wilaya.supported === false)
  const feeKeys = Object.keys(delivery.fees).length > 0
  const deliveryPrice = feeKeys && wilaya && !unsupported ? Number(method === 'home' ? fee.home : fee.stopdesk) || 0 : 0
  const desks = useMemo(() => desksForWilaya(delivery.desks, wilayaId), [delivery.desks, wilayaId])
  const selectedDesk = desks.find((d) => d.name === deskName) || null
  const selectedCommune = communes.find((c) => c.nom === commune) || null
  const total = subtotal + deliveryPrice

  function validate() {
    const e = {}
    if (firstName.trim().length < 2) e.firstName = true
    if (lastName.trim().length < 2) e.lastName = true
    if (phone.replace(/\D/g, '').length < 8) e.phone = true
    if (!wilayaId || !wilaya) e.wilaya = true
    if (unsupported) e.wilaya = true
    if (method === 'home' && !commune) e.commune = true
    if (method === 'stopdesk' && !deskName) e.desk = true
    if (method === 'home' && address.trim().length < 5) e.address = true
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function handleSubmit(ev) {
    ev.preventDefault()
    setSubmitError('')
    if (submitting || !cart.length) return
    if (!validate()) {
      showToast('يرجى إكمال الحقول المطلوبة', 'error')
      return
    }
    setSubmitting(true)
    trackPixel('InitiateCheckout', { value: total, currency: 'DZD', num_items: cart.reduce((s, c) => s + c.qty, 0) })
    const isOffice = method === 'stopdesk'
    const items = cart.map((item) => ({
      name: item.name,
      quantity: item.qty,
      unitPrice: item.price,
      subtotal: item.price * item.qty,
      productId: item.kind === 'offer' ? null : item.id,
      offerId: item.kind === 'offer' ? item.id : null,
      kind: item.kind === 'offer' ? 'offer' : 'product',
      byUnit: item.kind !== 'offer' && Boolean(item.byUnit),
    }))
    const payload = {
      customerName: `${firstName.trim()} ${lastName.trim()}`,
      phoneNumber: phone.trim(),
      wilaya: wilayaName(wilaya) || '',
      wilayaId: wilaya ? Number(wilaya.wilaya_id) : null,
      commune: isOffice ? (selectedDesk?.commune || '') : (selectedCommune?.nom || ''),
      communeId: isOffice ? '' : (selectedCommune?.code_postal || ''),
      deliveryMethod: method,
      desk: isOffice && selectedDesk ? selectedDesk.name : '',
      deskId: isOffice && selectedDesk ? (selectedDesk.map || selectedDesk.name) : '',
      address: isOffice && selectedDesk ? (selectedDesk.adresse || selectedDesk.name) : address.trim(),
      notes: notes.trim(),
      productName: items.map((it) => `${it.name} ×${it.quantity}`).join(', '),
      productPrice: subtotal,
      deliveryPrice,
      totalPrice: total,
      quantity: items.reduce((s, it) => s + it.quantity, 0),
      items,
      source: 'store',
      landingPath: window.location.pathname,
      whatsappOptIn,
      tracking: readTracking(),
    }
    if (cart.length === 1 && cart[0].kind === 'offer') {
      payload.offerId = cart[0].id
      payload.offerSlug = cart[0].slug || null
    }
    try {
      const res = await fetch('/api/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const result = await res.json().catch(() => ({}))
      if (!res.ok || !result.success) {
        const err = new Error(result.message || 'فشل إرسال الطلب')
        if (result.code === 'ITEM_UNAVAILABLE') err.userMessage = result.message
        else if (res.status === 429) err.userMessage = 'عدد كبير من الطلبات. حاول مجددًا بعد قليل.'
        throw err
      }
      trackPixel('Purchase', { value: total, currency: 'DZD', num_items: cart.reduce((s, c) => s + c.qty, 0) })
      clearCart()
      if (result.orderId) {
        router.push(`/order/${result.orderId}`)
      } else {
        router.push('/order/success')
      }
    } catch (err) {
      setSubmitError(err?.userMessage || 'تعذر إرسال الطلب. تحقق من اتصالك وحاول مجددًا.')
      setSubmitting(false)
    }
  }

  if (ready && !cart.length) {
    return (
      <div className="empty-state">
        <h3>سلة المشتريات فارغة</h3>
        <p className="text-sm">أضف منتجات إلى السلة قبل إتمام الطلب.</p>
        <Link href="/shop" className="btn btn-primary mt-4">تسوق الآن</Link>
      </div>
    )
  }

  return (
    <div className="shop-layout" style={{ gridTemplateColumns: '1fr' }}>
      <form className="form-card" onSubmit={handleSubmit} noValidate>
        <h2 className="font-display mb-4" style={{ fontSize: 18 }}>معلومات التوصيل</h2>
        <div className="admin-grid cols-2">
          <div className={`field ${errors.firstName ? 'error' : ''}`}>
            <label htmlFor="co-first">الاسم الأول *</label>
            <input id="co-first" value={firstName} onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name" />
            <div className="err-msg">الرجاء إدخال الاسم الأول.</div>
          </div>
          <div className={`field ${errors.lastName ? 'error' : ''}`}>
            <label htmlFor="co-last">اسم العائلة *</label>
            <input id="co-last" value={lastName} onChange={(e) => setLastName(e.target.value)} autoComplete="family-name" />
            <div className="err-msg">الرجاء إدخال اسم العائلة.</div>
          </div>
        </div>

        <div className={`field ${errors.phone ? 'error' : ''}`}>
          <label htmlFor="co-phone">رقم الهاتف *</label>
          <input id="co-phone" type="tel" dir="ltr" placeholder="0555 000 000" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
          <div className="err-msg">أدخل رقم هاتف صحيح (8 أرقام على الأقل).</div>
        </div>

        <div className="field">
          <label>طريقة الاستلام *</label>
          <div className="delivery-grid" style={{ marginBottom: 0 }}>
            <label className={`delivery-card ${method === 'home' ? 'selected' : ''}`}>
              <input type="radio" name="method" checked={method === 'home'} onChange={() => { setMethod('home'); setDeskName('') }} />
              <div>
                <div className="delivery-card-label">🏠 التوصيل إلى المنزل</div>
                <div className="delivery-card-desc">نوصل طلبك إلى عنوانك</div>
              </div>
            </label>
            <label className={`delivery-card ${method === 'stopdesk' ? 'selected' : ''}`}>
              <input type="radio" name="method" checked={method === 'stopdesk'} onChange={() => { setMethod('stopdesk'); setCommune('') }} />
              <div>
                <div className="delivery-card-label">🏢 الاستلام من المكتب</div>
                <div className="delivery-card-desc">استلم من أقرب مكتب</div>
              </div>
            </label>
          </div>
        </div>

        <div className={`field ${errors.wilaya ? 'error' : ''}`}>
          <label htmlFor="co-wilaya">الولاية *</label>
          <select id="co-wilaya" value={wilayaId} onChange={(e) => { setWilayaId(e.target.value); setCommune(''); setDeskName('') }}>
            <option value="">{delivery.wilayas.length ? 'اختر ولايتك' : 'جارٍ التحميل...'}</option>
            {delivery.wilayas.map((w) => (
              <option key={w.wilaya_id} value={w.wilaya_id}>{wilayaName(w)}{w.supported === false ? ' — غير متاح حاليًا' : ''}</option>
            ))}
          </select>
          <div className="err-msg">الرجاء اختيار الولاية.</div>
          {unsupported && (
            <div className="text-xs" role="alert" style={{ marginTop: 8, padding: '8px 10px', borderRadius: 8, background: 'var(--warning-soft, #fff7e6)', color: 'var(--ink)', lineHeight: 1.8 }}>
              <p>{UNSUPPORTED_WILAYA_NOTE}</p>
              <a href={whatsappOrderUrl(`مرحبًا، أريد طلب: ${cart.map((it) => `${it.name} ×${it.qty}`).join(', ')}`)} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--brand-pink)', fontWeight: 700, textDecoration: 'underline' }}>راسلنا على واتساب</a>
            </div>
          )}
          {deliveryError && <p className="text-xs" style={{ color: 'var(--warning)', marginTop: 6 }}>{deliveryError}</p>}
        </div>

        {method === 'home' && (
          <div className={`field ${errors.commune ? 'error' : ''}`}>
            <label htmlFor="co-commune">البلدية *</label>
            <select id="co-commune" value={commune} onChange={(e) => setCommune(e.target.value)} disabled={!wilayaId || communesLoading}>
              <option value="">{communesLoading ? 'جارٍ تحميل البلديات...' : 'اختر بلديتك'}</option>
              {communes.map((c) => <option key={c.nom} value={c.nom}>{c.nom}</option>)}
            </select>
            <div className="err-msg">الرجاء اختيار البلدية.</div>
          </div>
        )}

        {method === 'stopdesk' && (
          <div className={`field ${errors.desk ? 'error' : ''}`}>
            <label htmlFor="co-desk">مكتب الاستلام *</label>
            <select id="co-desk" value={deskName} onChange={(e) => setDeskName(e.target.value)} disabled={!wilayaId}>
              <option value="">{wilayaId ? (desks.length ? 'اختر المكتب' : 'لا توجد مكاتب لهذه الولاية') : 'اختر الولاية أولًا'}</option>
              {desks.map((d) => <option key={d.name} value={d.name}>{deskLabel(d)}</option>)}
            </select>
            <div className="err-msg">الرجاء اختيار المكتب.</div>
          </div>
        )}

        {method === 'home' && (
          <div className={`field ${errors.address ? 'error' : ''}`}>
            <label htmlFor="co-address">العنوان الكامل *</label>
            <textarea id="co-address" rows={2} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="الحي، الشارع، رقم المنزل، نقطة قريبة" />
            <div className="err-msg">الرجاء إدخال العنوان (5 أحرف على الأقل).</div>
          </div>
        )}

        <div className="field">
          <label htmlFor="co-notes">ملاحظات (اختياري)</label>
          <textarea id="co-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="وقت التوصيل المفضل أو أي تفاصيل إضافية" />
        </div>

        <div className="summary">
          {cart.map((item) => (
            <div className="sum-row" key={item.key}>
              <span className="sum-label">{item.name} × {item.qty}</span>
              <span className="sum-value"><PriceText value={item.price * item.qty} /></span>
            </div>
          ))}
          <div className="sum-row">
            <span className="sum-label">المجموع الفرعي</span>
            <span className="sum-value"><PriceText value={subtotal} /></span>
          </div>
          <div className="sum-row">
            <span className="sum-label">التوصيل {unsupported ? '' : feeKeys && wilaya ? '' : '(يُحسب عند اختيار الولاية)'}</span>
            <span className="sum-value">{unsupported ? 'غير متاح' : feeKeys && wilaya ? <PriceText value={deliveryPrice} /> : '—'}</span>
          </div>
          <div className="sum-row">
            <span className="sum-label" style={{ fontWeight: 700, color: 'var(--ink)' }}>الإجمالي</span>
            <span className="sum-total"><PriceText value={feeKeys && wilaya ? total : subtotal} /></span>
          </div>
        </div>

        <label className="check-label mt-4" style={{ alignItems: 'flex-start', cursor: 'pointer' }}>
          <input type="checkbox" checked={whatsappOptIn} onChange={(e) => setWhatsappOptIn(e.target.checked)} />
          <span style={{ lineHeight: 1.7 }}>أوافق على استلام تحديثات الطلب عبر واتساب (مثل وصول الطلب للمكتب أو خروجه للتوصيل).</span>
        </label>

        {submitError && <p className="text-sm mt-4" style={{ color: 'var(--danger)' }}>{submitError}</p>}

        <button type="submit" className="btn btn-primary btn-lg btn-block mt-4" disabled={submitting || unsupported}>
          {submitting ? 'جارٍ إرسال الطلب...' : unsupported ? 'التوصيل غير متاح لهذه الولاية' : 'إتمام الطلب — الدفع عند الاستلام'}
        </button>
        <p className="text-xs muted text-center mt-4">سنتصل بك لتأكيد الطلب قبل التوصيل.</p>
      </form>
    </div>
  )
}
