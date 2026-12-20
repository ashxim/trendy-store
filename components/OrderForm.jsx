'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { readTracking } from '@/components/TrackingCapture'
import { loadDeliveryBase, loadCommunes, wilayaName, desksForWilaya, deskLabel, whatsappOrderUrl, UNSUPPORTED_WILAYA_NOTE } from '@/lib/delivery-client'
import { PriceText } from '@/components/Price'
import { formatPrice } from '@/lib/formatPrice'
import { trackPixel } from '@/lib/pixel'

const TRACK_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid']

function urlTracking() {
  try {
    const params = new URLSearchParams(window.location.search)
    const out = {}
    TRACK_KEYS.forEach((k) => { const v = params.get(k); if (v) out[k] = v.slice(0, 300) })
    return out
  } catch (e) { return {} }
}

export default function OrderForm({ kind = 'product', item, offerSlug = null, source = 'product_landing', landingPath = '' }) {
  const router = useRouter()
  const formRef = useRef(null)
  const checkoutTracked = useRef(false)

  const [qty, setQty] = useState(1)
  const [buyMode, setBuyMode] = useState('box')
  const [fullName, setFullName] = useState('')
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
      .then((data) => {
        if (!alive) return
        setDelivery(data)
        if (!data.wilayas.length) setDeliveryError('تعذر تحميل قائمة الولايات. حاول لاحقًا.')
      })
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
  const feeKnown = Object.keys(delivery.fees).length > 0 && wilaya && !unsupported
  const deliveryPrice = feeKnown ? Number(method === 'home' ? fee.home : fee.stopdesk) || 0 : 0
  const desks = useMemo(() => desksForWilaya(delivery.desks, wilayaId), [delivery.desks, wilayaId])
  const selectedDesk = desks.find((d) => d.name === deskName) || null
  const selectedCommune = communes.find((c) => c.nom === commune) || null
  const effectivePrice = (buyMode === 'unit' && item?.sellByUnit && Number(item?.unitPrice) > 0)
    ? Number(item.unitPrice)
    : (Number(item.price) || 0)
  const subtotal = effectivePrice * qty
  const total = subtotal + deliveryPrice

  function fireInitiateCheckout() {
    if (checkoutTracked.current) return
    checkoutTracked.current = true
    trackPixel('InitiateCheckout', {
      content_ids: [item.id],
      content_name: item.name,
      content_type: kind,
      value: total,
      currency: 'DZD',
      num_items: qty,
    })
  }

  function validate() {
    const e = {}
    if (fullName.trim().length < 3) e.fullName = true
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
    if (submitting) return
    if (!validate()) {
      const first = formRef.current?.querySelector('.field.error input, .field.error select, .field.error textarea')
      if (first) first.focus()
      return
    }
    fireInitiateCheckout()
    setSubmitting(true)
    const isOffice = method === 'stopdesk'
    const tracking = { ...readTracking(), ...urlTracking() }
    const byUnit = kind !== 'offer' && buyMode === 'unit' && !!item?.sellByUnit && Number(item?.unitPrice) > 0
    const lineItem = {
      name: byUnit ? `${item.name} (حبة)` : item.name,
      quantity: qty,
      unitPrice: effectivePrice,
      subtotal,
      productId: kind === 'offer' ? null : item.id,
      offerId: kind === 'offer' ? item.id : null,
      kind: kind === 'offer' ? 'offer' : 'product',
      byUnit,
    }
    const payload = {
      customerName: fullName.trim(),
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
      productName: `${byUnit ? item.name + ' (حبة)' : item.name} ×${qty}`,
      productPrice: subtotal,
      deliveryPrice,
      totalPrice: total,
      quantity: qty,
      items: [lineItem],
      offerId: kind === 'offer' ? item.id : null,
      offerSlug: kind === 'offer' ? offerSlug : null,
      source,
      landingPath: landingPath || (typeof window !== 'undefined' ? window.location.pathname : ''),
      whatsappOptIn,
      tracking,
    }
    try {
      const res = await fetch('/api/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const result = await res.json().catch(() => ({}))
      if (!res.ok || !result.success) {
        const err = new Error(result.message || 'order failed')
        if (result.code === 'ITEM_UNAVAILABLE') err.userMessage = result.message
        else if (res.status === 429) err.userMessage = 'عدد كبير من الطلبات. حاول مجددًا بعد قليل.'
        throw err
      }
      trackPixel('Purchase', {
        content_ids: [item.id],
        content_name: item.name,
        content_type: kind,
        value: total,
        currency: 'DZD',
        num_items: qty,
      })
      router.push(result.orderId ? `/order/${result.orderId}` : '/order/success')
    } catch (err) {
      setSubmitError(err?.userMessage || 'تعذر إرسال الطلب. تحقق من اتصالك وحاول مجددًا.')
      setSubmitting(false)
    }
  }

  return (
    <form
      ref={formRef}
      className="form-card"
      onSubmit={handleSubmit}
      onFocus={fireInitiateCheckout}
      noValidate
      id="order"
    >
      <div className="flex items-center justify-between gap-2" style={{ marginBottom: 14 }}>
        <h2 className="font-display" style={{ fontSize: 18 }}>اطلب الآن — الدفع عند الاستلام</h2>
        <div className="qty-control" aria-label="الكمية">
          <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="تقليل">−</button>
          <span>{qty}</span>
          <button type="button" onClick={() => setQty((q) => Math.min(99, q + 1))} aria-label="زيادة">+</button>
        </div>
      </div>

      <div className={`field ${errors.fullName ? 'error' : ''}`}>
        <label htmlFor="lf-name">الاسم الكامل *</label>
        <input id="lf-name" value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" placeholder="الاسم واللقب" />
        <div className="err-msg">الرجاء إدخال الاسم الكامل.</div>
      </div>

      <div className={`field ${errors.phone ? 'error' : ''}`}>
        <label htmlFor="lf-phone">رقم الهاتف *</label>
        <input id="lf-phone" type="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" placeholder="0555 000 000" />
        <div className="err-msg">أدخل رقم هاتف صحيح (8 أرقام على الأقل).</div>
      </div>

      <div className="field">
        <label>طريقة الاستلام *</label>
        <div className="delivery-grid" style={{ marginBottom: 0 }}>
          <label className={`delivery-card ${method === 'home' ? 'selected' : ''}`}>
            <input type="radio" name="lf-method" checked={method === 'home'} onChange={() => { setMethod('home'); setDeskName('') }} />
            <div>
              <div className="delivery-card-label">🏠 إلى المنزل</div>
              <div className="delivery-card-desc">نوصل طلبك لعنوانك</div>
            </div>
          </label>
          <label className={`delivery-card ${method === 'stopdesk' ? 'selected' : ''}`}>
            <input type="radio" name="lf-method" checked={method === 'stopdesk'} onChange={() => { setMethod('stopdesk'); setCommune('') }} />
            <div>
              <div className="delivery-card-label">🏢 من المكتب</div>
              <div className="delivery-card-desc">استلم من أقرب مكتب</div>
            </div>
          </label>
        </div>
      </div>

      <div className={`field ${errors.wilaya ? 'error' : ''}`}>
        <label htmlFor="lf-wilaya">الولاية *</label>
        <select id="lf-wilaya" value={wilayaId} onChange={(e) => { setWilayaId(e.target.value); setCommune(''); setDeskName('') }}>
          <option value="">{delivery.wilayas.length ? 'اختر ولايتك' : 'جارٍ التحميل...'}</option>
          {delivery.wilayas.map((w) => (
            <option key={w.wilaya_id} value={w.wilaya_id}>{wilayaName(w)}{w.supported === false ? ' — غير متاح حاليًا' : ''}</option>
          ))}
        </select>
        <div className="err-msg">الرجاء اختيار الولاية.</div>
        {unsupported && (
          <div className="text-xs" role="alert" style={{ marginTop: 8, padding: '8px 10px', borderRadius: 8, background: 'var(--warning-soft, #fff7e6)', color: 'var(--ink)', lineHeight: 1.8 }}>
            <p>{UNSUPPORTED_WILAYA_NOTE}</p>
            <a href={whatsappOrderUrl(`مرحبًا، أريد طلب ${item.name}`)} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--brand-pink)', fontWeight: 700, textDecoration: 'underline' }}>راسلنا على واتساب</a>
          </div>
        )}
        {deliveryError && <p className="text-xs" style={{ color: 'var(--warning)', marginTop: 6 }}>{deliveryError}</p>}
      </div>

      {method === 'home' && (
        <div className={`field ${errors.commune ? 'error' : ''}`}>
          <label htmlFor="lf-commune">البلدية *</label>
          <select id="lf-commune" value={commune} onChange={(e) => setCommune(e.target.value)} disabled={!wilayaId || communesLoading}>
            <option value="">{communesLoading ? 'جارٍ تحميل البلديات...' : 'اختر بلديتك'}</option>
            {communes.map((c) => <option key={c.nom} value={c.nom}>{c.nom}</option>)}
          </select>
          <div className="err-msg">الرجاء اختيار البلدية.</div>
        </div>
      )}

      {method === 'stopdesk' && (
        <div className={`field ${errors.desk ? 'error' : ''}`}>
          <label htmlFor="lf-desk">مكتب الاستلام *</label>
          <select id="lf-desk" value={deskName} onChange={(e) => setDeskName(e.target.value)} disabled={!wilayaId}>
            <option value="">{wilayaId ? (desks.length ? 'اختر المكتب' : 'لا توجد مكاتب لهذه الولاية') : 'اختر الولاية أولًا'}</option>
            {desks.map((d) => <option key={d.name} value={d.name}>{deskLabel(d)}</option>)}
          </select>
          <div className="err-msg">الرجاء اختيار المكتب.</div>
        </div>
      )}

      {method === 'home' && (
        <div className={`field ${errors.address ? 'error' : ''}`}>
          <label htmlFor="lf-address">العنوان / البلدية *</label>
          <textarea id="lf-address" rows={2} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="الحي، الشارع، رقم المنزل، نقطة قريبة" />
          <div className="err-msg">الرجاء إدخال العنوان (5 أحرف على الأقل).</div>
        </div>
      )}

      <div className="field">
        <label htmlFor="lf-notes">ملاحظات (اختياري)</label>
        <input id="lf-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="مثال: اتصل بعد الخامسة" />
      </div>

      {kind !== 'offer' && item?.sellByUnit && Number(item?.unitPrice) > 0 && (
        <div className="field" style={{ marginBottom: 14 }}>
          <label>نوع الطلب</label>
          <div className="delivery-grid" style={{ marginBottom: 0 }}>
            <label className={`delivery-card ${buyMode === 'box' ? 'selected' : ''}`}>
              <input type="radio" name="buy-mode" checked={buyMode === 'box'} onChange={() => setBuyMode('box')} />
              <div>
                <div className="delivery-card-label">📦 علبة</div>
                <div className="delivery-card-desc"><PriceText value={Number(item.price) || 0} /></div>
              </div>
            </label>
            <label className={`delivery-card ${buyMode === 'unit' ? 'selected' : ''}`}>
              <input type="radio" name="buy-mode" checked={buyMode === 'unit'} onChange={() => setBuyMode('unit')} />
              <div>
                <div className="delivery-card-label">🔹 حبة واحدة</div>
                <div className="delivery-card-desc"><PriceText value={Number(item.unitPrice) || 0} /></div>
              </div>
            </label>
          </div>
        </div>
      )}

      <div className="summary" style={{ marginBottom: 14 }}>
        <div className="sum-row">
          <span className="sum-label">{item.name} × {qty}</span>
          <span className="sum-value"><PriceText value={subtotal} /></span>
        </div>
        <div className="sum-row">
          <span className="sum-label">التوصيل</span>
          <span className="sum-value">{unsupported ? 'غير متاح' : feeKnown ? <PriceText value={deliveryPrice} /> : 'اختر الولاية'}</span>
        </div>
        <div className="sum-row">
          <span className="sum-label" style={{ fontWeight: 700, color: 'var(--ink)' }}>الإجمالي</span>
          <span className="sum-total"><PriceText value={feeKnown ? total : subtotal} /></span>
        </div>
      </div>

      <label className="check-label mb-4" style={{ alignItems: 'flex-start', cursor: 'pointer' }}>
        <input type="checkbox" checked={whatsappOptIn} onChange={(e) => setWhatsappOptIn(e.target.checked)} />
        <span style={{ lineHeight: 1.7 }}>أوافق على استلام تحديثات الطلب عبر واتساب</span>
      </label>

      {submitError && <p className="text-sm mb-4" style={{ color: 'var(--danger)' }}>{submitError}</p>}

      <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={submitting || unsupported}>
        {submitting ? 'جارٍ إرسال الطلب...' : unsupported ? 'التوصيل غير متاح لهذه الولاية' : <span className="btn-price">اطلب الآن — <bdi dir="ltr" style={{ unicodeBidi: 'isolate', whiteSpace: 'nowrap' }}>{formatPrice(feeKnown ? total : subtotal)}</bdi></span>}
      </button>
      <p className="text-xs muted text-center mt-4">الدفع عند الاستلام · سنتصل بك لتأكيد الطلب</p>
    </form>
  )
}
