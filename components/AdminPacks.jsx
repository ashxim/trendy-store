'use client'

import { useEffect, useState } from 'react'
import { slugify } from '@/lib/format'
import { formatPrice } from '@/lib/formatPrice'
import { PriceText } from '@/components/Price'

function compressImage(file) {
  return new Promise((resolve) => {
    if (!file.type.startsWith('image/') || file.type === 'image/gif') { resolve(file); return }
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const MAX = 1600
      const scale = Math.min(1, MAX / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(img.width * scale))
      canvas.height = Math.max(1, Math.round(img.height * scale))
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      canvas.toBlob((blob) => resolve(blob || file), 'image/jpeg', 0.86)
    }
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null) }
    img.src = url
  })
}

const EMPTY = {
  title: '', slug: '', description: '', shortDescription: '', price: '', originalPrice: '',
  badge: '', startDate: '', endDate: '', active: true, sortOrder: 0, image: '',
}

export default function AdminPacks({ token, products, api, showToast }) {
  const [packs, setPacks] = useState([])
  const [loading, setLoading] = useState(false)
  const [panel, setPanel] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [items, setItems] = useState([]) // [{ productId, quantity }]
  const [pickProduct, setPickProduct] = useState('')
  const [pickQty, setPickQty] = useState(1)
  const [pickSearch, setPickSearch] = useState('')
  const [images, setImages] = useState([])
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [slugTouched, setSlugTouched] = useState(false)

  const productById = (id) => products.find((p) => p.id === id)
  const isFreeItem = (id) => id === 'medicube-pdrn-pink-collagen-jelly-eye-mask' || id === 'drdent-whitening-strips'
  const itemsTotal = items.reduce((s, it) => {
    const p = productById(it.productId)
    if (isFreeItem(it.productId)) return s
    return s + (Number(p?.price) || 0) * it.quantity
  }, 0)
  const offerPrice = Number(form.price) || 0
  const comparePrice = form.originalPrice !== '' ? Number(form.originalPrice) || 0 : itemsTotal
  const savings = Math.max(0, comparePrice - offerPrice)
  const pct = comparePrice > offerPrice && comparePrice > 0 ? Math.round((savings / comparePrice) * 100) : 0

  useEffect(() => {
    if (token) loadPacks()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  async function loadPacks() {
    setLoading(true)
    try {
      const res = await api('/api/packs?all=1')
      const json = await res.json().catch(() => ({}))
      if (res.status === 503 || !res.ok) { setPacks([]); return }
      setPacks(Array.isArray(json.packs) ? json.packs : [])
    } catch (e) { setPacks([]) } finally { setLoading(false) }
  }

  function openForm(pack) {
    setEditingId(pack ? pack.id : null)
    setSlugTouched(!!pack)
    if (pack) {
      setForm({
        title: pack.title, slug: pack.slug, description: pack.description || '',
        shortDescription: pack.shortDescription || '', price: pack.price ?? '',
        originalPrice: pack.originalPrice || '', badge: pack.badge || '',
        startDate: pack.startDate || '', endDate: pack.endDate || '',
        active: pack.active !== false, sortOrder: pack.sortOrder || 0, image: pack.image || '',
      })
      setItems((pack.items || []).map((it) => ({ productId: it.productId, quantity: it.quantity })))
      setImages(pack.images || [])
    } else {
      setForm({ ...EMPTY })
      setItems([])
      setImages([])
    }
    setPickProduct('')
    setPickQty(1)
    setPickSearch('')
    setPanel(true)
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function addItem() {
    if (!pickProduct) return
    const qty = Math.max(1, Number(pickQty) || 1)
    setItems((prev) => {
      const idx = prev.findIndex((it) => it.productId === pickProduct)
      if (idx >= 0) {
        const next = prev.slice()
        next[idx] = { ...next[idx], quantity: next[idx].quantity + qty }
        return next
      }
      return [...prev, { productId: pickProduct, quantity: qty }]
    })
    setPickProduct('')
    setPickQty(1)
  }

  async function uploadFiles(fileList) {
    if (uploading) return
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif|avif)$/i.test(f.name || ''))
    if (!files.length) { showToast('اختر صورًا بصيغة صحيحة', 'error'); return }
    setUploading(true)
    for (const f of files) {
      try {
        const blob = await compressImage(f)
        if (!blob) { showToast(`تعذر قراءة الصورة: ${f.name}. جرّب صورة JPG أو PNG.`, 'error'); continue }
        const fd = new FormData()
        fd.append('file', blob, `${(f.name || 'image').replace(/\.[^.]+$/, '')}.jpg`)
        fd.append('folder', 'offers')
        const res = await api('/api/upload', { method: 'POST', body: fd })
        const json = await res.json().catch(() => ({}))
        if (!res.ok) { showToast(json.error || 'فشل رفع الصورة', 'error'); continue }
        setImages((prev) => [...prev, json.url])
      } catch (e) { showToast('فشل رفع الصورة', 'error') }
    }
    setUploading(false)
    if (files.length) showToast('تم رفع الصور')
  }

  async function save() {
    if (saving) return
    if (!form.title.trim()) { showToast('أدخل عنوان العرض', 'error'); return }
    if (form.price === '' || !(Number(form.price) >= 0)) { showToast('أدخل سعر العرض', 'error'); return }
    if (!items.length) { showToast('أضف منتجًا واحدًا على الأقل للعرض', 'error'); return }
    if (form.startDate && form.endDate && form.endDate < form.startDate) { showToast('تاريخ النهاية يجب أن يكون بعد تاريخ البداية', 'error'); return }
    const finalImages = form.image.trim() && !images.includes(form.image.trim()) ? [form.image.trim(), ...images] : images
    const payload = {
      title: form.title.trim(),
      slug: form.slug.trim() ? slugify(form.slug) : '',
      description: form.description.trim(),
      shortDescription: form.shortDescription.trim(),
      price: Number(form.price) || 0,
      originalPrice: form.originalPrice !== '' ? Number(form.originalPrice) : null,
      badge: form.badge.trim(),
      startDate: form.startDate || null,
      endDate: form.endDate || null,
      active: form.active,
      sortOrder: Number(form.sortOrder) || 0,
      images: finalImages,
      image: finalImages[0] || '',
      items,
    }
    setSaving(true)
    try {
      const res = await api('/api/packs', { method: editingId ? 'PUT' : 'POST', body: JSON.stringify(editingId ? { ...payload, id: editingId } : payload) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) { showToast(json.error || 'فشل حفظ العرض', 'error'); return }
      showToast(editingId ? 'تم تحديث العرض' : 'تم إنشاء العرض')
      setPanel(false)
      setEditingId(null)
      await loadPacks()
    } catch (e) { showToast('فشل حفظ العرض', 'error') } finally { setSaving(false) }
  }

  async function toggle(pack) {
    const res = await api('/api/packs', { method: 'PUT', body: JSON.stringify({ id: pack.id, active: !pack.active }) })
    if (!res.ok) { showToast('فشل تغيير الحالة', 'error'); return }
    showToast(!pack.active ? 'تم تفعيل العرض' : 'تم تعطيل العرض')
    loadPacks()
  }

  async function remove(pack) {
    if (!confirm(`حذف العرض "${pack.title}" نهائيًا؟`)) return
    const res = await api('/api/packs?id=' + encodeURIComponent(pack.id), { method: 'DELETE' })
    if (!res.ok) { showToast('فشل الحذف', 'error'); return }
    showToast('تم حذف العرض')
    loadPacks()
  }

  async function copyLink(pack) {
    const url = `${window.location.origin}/offer/${pack.slug}`
    try { await navigator.clipboard.writeText(url); showToast('تم نسخ الرابط') }
    catch (e) { window.prompt('انسخ الرابط:', url) }
  }

  return (
    <>
      <div className="admin-topbar">
        <div>
          <h1 className="admin-title">العروض والباقات</h1>
          <p className="admin-sub">أنشئ باقة من عدة منتجات بسعر خاص، وشارك رابطها المباشر في إعلاناتك.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => openForm(null)}>+ إنشاء عرض / باقة</button>
      </div>

      {panel && (
        <div className="admin-card mb-6">
          <div className="flex items-center justify-between mb-4" style={{ flexWrap: 'wrap', gap: 10 }}>
            <h2 className="font-display" style={{ fontSize: 18 }}>{editingId ? `تعديل العرض: ${form.title}` : 'عرض / باقة جديدة'}</h2>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setPanel(false); setEditingId(null) }}>إغلاق</button>
          </div>
          <div className="admin-grid cols-2">
            <div className="field">
              <label>عنوان العرض *</label>
              <input value={form.title} onChange={(e) => {
                const title = e.target.value
                setForm((prev) => ({ ...prev, title, slug: !slugTouched && !editingId ? slugify(title) : prev.slug }))
              }} placeholder="مثال: باقة العناية الكاملة" />
            </div>
            <div className="field">
              <label>الرابط (slug)</label>
              <input value={form.slug} onChange={(e) => { setSlugTouched(true); setForm({ ...form, slug: e.target.value }) }} dir="ltr" placeholder="skincare-bundle" />
              <p className="text-xs muted mt-2" dir="ltr">/offer/{form.slug || '...'}</p>
            </div>
            <div className="field">
              <label>سعر العرض (د.ج) *</label>
              <input type="number" min="0" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            </div>
            <div className="field">
              <label>السعر الأصلي (اختياري — يُحسب من المنتجات تلقائيًا)</label>
              <input type="number" min="0" value={form.originalPrice} onChange={(e) => setForm({ ...form, originalPrice: e.target.value })} placeholder={itemsTotal ? String(itemsTotal) : 'مجموع المنتجات'} />
            </div>
            <div className="field" style={{ gridColumn: '1 / -1' }}>
              <label>وصف قصير</label>
              <input value={form.shortDescription} onChange={(e) => setForm({ ...form, shortDescription: e.target.value })} placeholder="جملة تظهر على بطاقة العرض" />
            </div>
            <div className="field" style={{ gridColumn: '1 / -1' }}>
              <label>الوصف الكامل</label>
              <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>

            <div className="field" style={{ gridColumn: '1 / -1' }}>
              <label>المنتجات المشمولة *</label>
              <div className="flex gap-2 flex-wrap">
                <input
                  type="search"
                  value={pickSearch}
                  onChange={(e) => setPickSearch(e.target.value)}
                  placeholder="ابحث عن منتج..."
                  style={{ flex: 1, minWidth: 160 }}
                />
                <select value={pickProduct} onChange={(e) => setPickProduct(e.target.value)} style={{ flex: 2, minWidth: 200 }}>
                  <option value="">— اختر منتجًا —</option>
                  {products
                    .filter((p) => {
                      const q = pickSearch.trim().toLowerCase()
                      if (!q) return true
                      return (p.name || '').toLowerCase().includes(q) || (p.short || '').toLowerCase().includes(q) || (p.slug || '').toLowerCase().includes(q)
                    })
                    .map((p) => (
                      <option key={p.id} value={p.id}>{p.short || p.name} — {formatPrice(p.price)}</option>
                    ))}
                </select>
                <input type="number" min="1" value={pickQty} onChange={(e) => setPickQty(e.target.value)} style={{ width: 80 }} aria-label="الكمية" />
                <button type="button" className="btn btn-ghost btn-sm" onClick={addItem}>+ إضافة</button>
              </div>
              <p className="text-xs muted mt-2">يمكنك دمج عدة منتجات في باقة واحدة. إضافة نفس المنتج مرتين تزيد كميته تلقائيًا.</p>
              {items.length > 0 && (
                <div className="space-y mt-4">
                  {items.map((it, idx) => {
                    const p = productById(it.productId)
                    return (
                      <div className="cart-row" key={it.productId}>
                        <div className="cart-row-info">
                          <div className="cart-row-name">{p ? (p.short || p.name) : it.productId}</div>
                          <div className="cart-row-price">{isFreeItem(it.productId) ? 'مجانًا (حبة واحدة مع الباقة)' : <><PriceText value={p?.price || 0} /> × {it.quantity}</>}</div>
                        </div>
                        <div className="qty-control">
                          <button type="button" onClick={() => setItems((prev) => prev.map((x, i) => i === idx ? { ...x, quantity: Math.max(1, x.quantity - 1) } : x))}>−</button>
                          <span>{it.quantity}</span>
                          <button type="button" onClick={() => setItems((prev) => prev.map((x, i) => i === idx ? { ...x, quantity: x.quantity + 1 } : x))}>+</button>
                        </div>
                        <strong style={{ whiteSpace: 'nowrap', fontSize: 13 }}>{isFreeItem(it.productId) ? 'مجانًا' : <PriceText value={(p?.price || 0) * it.quantity} />}</strong>
                        <button type="button" className="link-danger" onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}>إزالة</button>
                      </div>
                    )
                  })}
                </div>
              )}
              <div className="summary mt-4">
                <div className="sum-row"><span className="sum-label">مجموع المنتجات</span><span className="sum-value"><PriceText value={itemsTotal} /></span></div>
                <div className="sum-row"><span className="sum-label">سعر العرض</span><span className="sum-value"><PriceText value={offerPrice} /></span></div>
                <div className="sum-row">
                  <span className="sum-label" style={{ fontWeight: 700, color: 'var(--ink)' }}>التوفير</span>
                  <span className="sum-total">{savings > 0 ? <><PriceText value={savings} /> (<bdi dir="ltr">-{pct}%</bdi>)</> : '—'}</span>
                </div>
              </div>
              <p className="text-xs muted mt-2">الباقة تُسجَّل في الطلبات كطلب باقة/عرض، منفصلة عن مبيعات المنتجات الفردية.</p>
            </div>

            <div className="field" style={{ gridColumn: '1 / -1' }}>
              <label>صور العرض</label>
              <div
                className="dropzone"
                onClick={() => document.getElementById('pack-files')?.click()}
                onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add('dragover') }}
                onDragLeave={(e) => e.currentTarget.classList.remove('dragover')}
                onDrop={(e) => { e.preventDefault(); e.currentTarget.classList.remove('dragover'); if (e.dataTransfer.files?.length) uploadFiles(e.dataTransfer.files) }}
              >
                <input id="pack-files" type="file" accept="image/*" multiple hidden onChange={(e) => { if (e.target.files?.length) uploadFiles(e.target.files); e.target.value = '' }} />
                <div style={{ fontSize: 13, fontWeight: 700 }}>{uploading ? 'جارٍ رفع الصور...' : 'اسحب الصور هنا أو اضغط للاختيار'}</div>
              </div>
              {images.length > 0 && (
                <div className="gallery-grid">
                  {images.map((url, i) => (
                    <div key={url} className={`gallery-item ${i === 0 ? 'primary' : ''}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt="" />
                      <div className="gallery-actions">
                        {i > 0 && <button type="button" onClick={() => setImages((prev) => { const n = prev.slice(); const [m] = n.splice(i, 1); n.unshift(m); return n })}>رئيسية</button>}
                        <button type="button" className="danger" onClick={() => setImages((prev) => prev.filter((x) => x !== url))}>حذف</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="field"><label>شارة العرض (اختياري)</label><input value={form.badge} onChange={(e) => setForm({ ...form, badge: e.target.value })} /></div>
            <div className="field"><label>ترتيب العرض</label><input type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} /></div>
            <div className="field"><label>يبدأ في (اختياري)</label><input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></div>
            <div className="field"><label>ينتهي في (اختياري)</label><input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></div>
            <label className="delivery-card" style={{ gridColumn: '1 / -1' }}>
              <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
              <div><div className="delivery-card-label">العرض مفعّل</div><div className="delivery-card-desc">يظهر في المتجر خلال فترة العرض</div></div>
            </label>
          </div>
          <div className="flex gap-2 mt-6">
            <button type="button" className="btn btn-primary" disabled={saving} onClick={save}>{saving ? 'جارٍ الحفظ...' : (editingId ? 'حفظ التعديلات' : 'إنشاء العرض')}</button>
            <button type="button" className="btn btn-ghost" onClick={() => { setPanel(false); setEditingId(null) }}>إلغاء</button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="space-y"><div className="skeleton" style={{ height: 80, borderRadius: 16 }} /></div>
      ) : !packs.length ? (
        <div className="empty-state"><h3>لا توجد عروض أو باقات بعد</h3><p className="text-sm">اضغط «إنشاء عرض / باقة» لبدء أول عرض.</p></div>
      ) : (
        <div className="space-y">
          {packs.map((pack) => (
            <div className={`admin-row ${!pack.live ? 'inactive' : ''}`} key={pack.id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {pack.image && <img src={pack.image} alt="" className="admin-row-img" />}
              <div className="admin-row-info">
                <div className="flex items-center gap-2 flex-wrap">
                  <strong style={{ fontSize: 14 }}>{pack.title}</strong>
                  {pack.discountPct > 0 && <span className="badge badge-sale"><bdi dir="ltr">-{pack.discountPct}%</bdi></span>}
                  {pack.expired ? <span className="badge badge-muted">منتهي</span> : pack.notStarted ? <span className="badge badge-muted">لم يبدأ</span> : !pack.active ? <span className="badge badge-muted">معطّل</span> : <span className="badge badge-success">مفعّل</span>}
                </div>
                <div className="text-xs muted mt-2">
                  <strong style={{ color: 'var(--brand-purple)' }}><PriceText value={pack.price} /></strong>
                  {pack.originalPrice > pack.price && <s style={{ marginInlineStart: 6 }}><PriceText value={pack.originalPrice} /></s>}
                  {pack.savings > 0 && <span> · وفّر <PriceText value={pack.savings} /></span>}
                  <span> · {pack.items.map((it) => `${it.name} ×${it.quantity}`).join(' + ')}</span>
                </div>
                <div className="text-xs muted" dir="ltr" style={{ textAlign: 'start' }}>/offer/{pack.slug}</div>
              </div>
              <div className="admin-row-actions">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => copyLink(pack)}>نسخ الرابط</button>
                <a href={`/offer/${pack.slug}`} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">معاينة ↗</a>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => openForm(pack)}>تعديل</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggle(pack)}>{pack.active ? 'تعطيل' : 'تفعيل'}</button>
                <button type="button" className="btn btn-danger btn-sm" onClick={() => remove(pack)}>حذف</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
