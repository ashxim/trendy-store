'use client'

import { useEffect, useRef, useState } from 'react'
import { formatDA } from '@/lib/format'

const TOKEN_KEY = 'skinova_admin_token'

function compressImage(file) {
  return new Promise((resolve) => {
    if (!file.type.startsWith('image/') || file.type === 'image/gif') { resolve(file); return }
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const MAX = 1600
      if (img.width <= MAX && img.height <= MAX && file.size <= 2 * 1024 * 1024) { resolve(file); return }
      const scale = Math.min(1, MAX / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(img.width * scale))
      canvas.height = Math.max(1, Math.round(img.height * scale))
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
      canvas.toBlob((blob) => resolve(blob || file), 'image/jpeg', 0.86)
    }
    img.onerror = () => { URL.revokeObjectURL(url); resolve(file) }
    img.src = url
  })
}

export default function AdminPage() {
  const [token, setToken] = useState('')
  const [checked, setChecked] = useState(false)
  const [loginToken, setLoginToken] = useState('')
  const [loginError, setLoginError] = useState('')
  const [loggingIn, setLoggingIn] = useState(false)
  const [tab, setTab] = useState('products')
  const [toast, setToast] = useState(null)
  const toastTimer = useRef(null)

  const [products, setProducts] = useState([])
  const [productsLoading, setProductsLoading] = useState(false)
  const [productPanel, setProductPanel] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState({
    id: '', name: '', short: '', tagline: '', price: '', regularPrice: '', oldPrice: '',
    badge: '', featured: false, offerActive: false, offerBadge: '', offerStart: '', offerEnd: '',
    active: true, sortOrder: 0, rating: 5, reviews: '', benefits: '', image: '',
  })
  const [images, setImages] = useState([])
  const [primaryImage, setPrimaryImage] = useState('')
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)

  const [offers, setOffers] = useState([])
  const [offerPanel, setOfferPanel] = useState(false)
  const [offerEditingId, setOfferEditingId] = useState(null)
  const [offerForm, setOfferForm] = useState({ productId: '', originalPrice: '', offerPrice: '', badge: '', start: '', end: '', active: true })
  const [orders, setOrders] = useState([])
  const [ordersError, setOrdersError] = useState('')

  function showToast(msg, type = 'success') {
    setToast({ msg, type })
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 2800)
  }

  async function api(path, opts = {}, useToken = token) {
    const headers = { ...(opts.headers || {}) }
    if (useToken) headers['x-admin-token'] = useToken
    if (opts.body && !(opts.body instanceof FormData)) headers['Content-Type'] = 'application/json'
    const res = await fetch(path, { ...opts, headers })
    return res
  }

  async function verifyAndLogin(value) {
    setLoginError('')
    setLoggingIn(true)
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: value }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.valid) {
        setLoginError(json.error || 'الرمز غير صحيح. حاول مجددًا.')
        return false
      }
      sessionStorage.setItem(TOKEN_KEY, value)
      setToken(value)
      return true
    } catch (e) {
      setLoginError('تعذر الاتصال بالخادم.')
      return false
    } finally {
      setLoggingIn(false)
    }
  }

  useEffect(() => {
    const saved = sessionStorage.getItem(TOKEN_KEY)
    if (!saved) { setChecked(true); return }
    verifyAndLogin(saved).finally(() => setChecked(true))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!token) return
    loadProducts()
    loadOrders()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  async function logout() {
    sessionStorage.removeItem(TOKEN_KEY)
    setToken('')
    setProducts([])
    setOffers([])
    setOrders([])
  }

  async function loadProducts() {
    setProductsLoading(true)
    try {
      const res = await api('/api/products')
      if (res.status === 401) { logout(); return }
      const json = await res.json().catch(() => ({}))
      if (!res.ok) { showToast(json.error || 'تعذر تحميل المنتجات', 'error'); return }
      setProducts(json.products || [])
    } catch (e) {
      showToast('تعذر تحميل المنتجات', 'error')
    } finally {
      setProductsLoading(false)
    }
  }

  async function loadOffers() {
    try {
      const res = await api('/api/offers?all=1')
      if (!res.ok) return
      const json = await res.json().catch(() => ({}))
      setOffers(Array.isArray(json.offers) ? json.offers : [])
    } catch (e) { /* ignore */ }
  }

  async function loadOrders() {
    setOrdersError('')
    try {
      const res = await api('/api/orders')
      const json = await res.json().catch(() => ({}))
      if (res.status === 503) { setOrdersError('قاعدة البيانات غير مهيأة بعد. طبّق ملف الترحيل في Supabase.'); return }
      if (!res.ok) { setOrdersError('تعذر تحميل الطلبات.'); return }
      setOrders(json.orders || [])
    } catch (e) {
      setOrdersError('تعذر تحميل الطلبات.')
    }
  }

  useEffect(() => {
    if (tab === 'offers') loadOffers()
    if (tab === 'orders') loadOrders()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab])

  /* ---------- Products ---------- */
  function benefitsToText(benefits) {
    return (benefits || []).map((b) => `${b.t || ''} | ${b.d || ''}`).join('\n')
  }
  function textToBenefits(text) {
    return String(text || '').split('\n').map((l) => l.trim()).filter(Boolean).map((line) => {
      const idx = line.indexOf('|')
      if (idx > -1) return { t: line.slice(0, idx).trim(), d: line.slice(idx + 1).trim() }
      return { t: line, d: '' }
    })
  }

  function openProductForm(p, duplicate = false) {
    setEditingId(p && !duplicate ? p.id : null)
    setForm({
      id: p && !duplicate ? p.id : '',
      name: p ? (duplicate ? p.name + ' (نسخة)' : p.name) : '',
      short: p?.short || '', tagline: p?.tagline || '',
      price: p?.price ?? '', regularPrice: p?.regularPrice ?? '', oldPrice: p?.oldPrice ?? '',
      badge: p?.badge || '', featured: !!p?.featured, offerActive: !!p?.offerActive,
      offerBadge: p?.offerBadge || '', offerStart: p?.offerStart || '', offerEnd: p?.offerEnd || '',
      active: p ? p.active !== false : true, sortOrder: p?.sortOrder || 0, rating: p?.rating || 5,
      reviews: p?.reviews || '', benefits: benefitsToText(p?.benefits), image: p?.image || '',
    })
    const imgs = Array.isArray(p?.images) && p.images.length ? p.images.slice() : (p?.image ? [p.image] : [])
    setImages(imgs)
    setPrimaryImage(p?.image || imgs[0] || '')
    setProductPanel(true)
  }

  function closeProductForm() {
    setProductPanel(false)
    setEditingId(null)
  }

  async function uploadFiles(fileList) {
    if (uploading) return
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'))
    if (!files.length) { showToast('اختر صورًا بصيغة صحيحة', 'error'); return }
    setUploading(true)
    for (let i = 0; i < files.length; i++) {
      try {
        const blob = await compressImage(files[i])
        const fd = new FormData()
        fd.append('file', blob, files[i].name)
        fd.append('folder', 'products')
        const res = await api('/api/upload', { method: 'POST', body: fd })
        const json = await res.json().catch(() => ({}))
        if (!res.ok) { showToast(json.error || 'فشل رفع الصورة', 'error'); continue }
        setImages((prev) => {
          const next = [...prev, json.url]
          if (!primaryImage) setPrimaryImage(json.url)
          return next
        })
      } catch (e) {
        showToast('فشل رفع الصورة', 'error')
      }
    }
    setUploading(false)
    showToast('تم رفع الصور')
  }

  async function deleteImage(url) {
    setImages((prev) => {
      const next = prev.filter((x) => x !== url)
      if (primaryImage === url) setPrimaryImage(next[0] || '')
      return next
    })
    const m = String(url).match(/\/object\/public\/product-images\/([^?#]+)/)
    if (m) {
      try {
        await api('/api/upload?path=' + encodeURIComponent(decodeURIComponent(m[1])), { method: 'DELETE' })
      } catch (e) { /* best-effort */ }
    }
  }

  async function saveProduct() {
    if (saving) return
    let id = form.id.trim().toLowerCase()
    if (!id && form.name.trim()) {
      id = form.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || ('product-' + Date.now())
    }
    if (!form.name.trim()) { showToast('أدخل اسم المنتج', 'error'); return }
    if (!/^[a-z0-9-]+$/.test(id)) { showToast('المعرّف يجب أن يحتوي أحرفًا صغيرة وأرقامًا وشرطات فقط', 'error'); return }
    if (!(Number(form.price) >= 0)) { showToast('أدخل سعرًا صحيحًا', 'error'); return }

    const manualUrl = form.image.trim()
    const finalImages = manualUrl && !images.includes(manualUrl) ? [manualUrl, ...images] : images
    const finalPrimary = primaryImage || finalImages[0] || ''
    const payload = {
      id,
      name: form.name.trim(),
      short: form.short.trim(),
      tagline: form.tagline.trim(),
      price: Number(form.price) || 0,
      regularPrice: form.regularPrice !== '' ? Number(form.regularPrice) : null,
      oldPrice: form.oldPrice !== '' ? Number(form.oldPrice) : null,
      image: finalPrimary,
      images: finalImages,
      badge: form.badge.trim(),
      featured: form.featured,
      offerActive: form.offerActive,
      offerBadge: form.offerBadge.trim(),
      offerStart: form.offerStart || null,
      offerEnd: form.offerEnd || null,
      active: form.active,
      sortOrder: Number(form.sortOrder) || 0,
      rating: Number(form.rating) || 5,
      reviews: form.reviews.trim(),
      benefits: textToBenefits(form.benefits),
    }
    setSaving(true)
    try {
      const res = await api('/api/products', { method: editingId ? 'PUT' : 'POST', body: JSON.stringify(payload) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (res.status === 401) { logout(); return }
        showToast(json.error === 'Validation failed' ? `تحقق من: ${(json.errors || []).join(', ')}` : (json.error || 'فشل الحفظ'), 'error')
        return
      }
      showToast(editingId ? 'تم تحديث المنتج' : 'تمت إضافة المنتج')
      closeProductForm()
      await loadProducts()
    } catch (e) {
      showToast('فشل الحفظ', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function deleteProduct(p) {
    if (!confirm(`حذف المنتج "${p.name}" نهائيًا؟`)) return
    try {
      const res = await api('/api/products?id=' + encodeURIComponent(p.id), { method: 'DELETE' })
      if (!res.ok) { const j = await res.json().catch(() => ({})); showToast(j.error || 'فشل الحذف', 'error'); return }
      showToast('تم حذف المنتج')
      loadProducts()
    } catch (e) { showToast('فشل الحذف', 'error') }
  }

  /* ---------- Offers (discount on one product) ---------- */
  function openOfferForm(o) {
    setOfferEditingId(o ? o.id : null)
    setOfferForm({
      productId: o?.productId || '',
      originalPrice: o?.originalPrice ?? '',
      offerPrice: o?.offerPrice ?? '',
      badge: o?.badge || '', start: o?.start || '', end: o?.end || '',
      active: o ? o.enabled !== false : true,
    })
    setOfferPanel(true)
  }

  async function saveOffer() {
    const original = Number(offerForm.originalPrice) || 0
    const price = Number(offerForm.offerPrice) || 0
    if (!offerForm.productId) { showToast('اختر المنتج', 'error'); return }
    if (!(original > 0) || !(price > 0)) { showToast('أدخل الأسعار', 'error'); return }
    if (!(original > price)) { showToast('السعر الأصلي يجب أن يكون أكبر من سعر البيع', 'error'); return }
    const payload = {
      productId: offerForm.productId,
      originalPrice: original,
      offerPrice: price,
      badge: offerForm.badge.trim(),
      start: offerForm.start || null,
      end: offerForm.end || null,
      active: offerForm.active,
    }
    try {
      const res = await api('/api/offers', {
        method: offerEditingId ? 'PUT' : 'POST',
        body: JSON.stringify(offerEditingId ? { ...payload, id: offerEditingId } : payload),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) { showToast(json.error || 'فشل حفظ العرض', 'error'); return }
      showToast(offerEditingId ? 'تم تحديث العرض' : 'تمت إضافة العرض')
      setOfferPanel(false)
      setOfferEditingId(null)
      loadOffers()
      loadProducts()
    } catch (e) { showToast('فشل حفظ العرض', 'error') }
  }

  async function toggleOffer(o) {
    const res = await api('/api/offers', { method: 'PUT', body: JSON.stringify({ id: o.id, active: o.active !== true }) })
    if (!res.ok) { showToast('فشل تغيير الحالة', 'error'); return }
    loadOffers(); loadProducts()
  }

  async function deleteOffer(o) {
    if (!confirm(`حذف العرض "${o.name}"؟ سيختفي من المتجر فقط.`)) return
    const res = await api('/api/offers?id=' + encodeURIComponent(o.id), { method: 'DELETE' })
    if (!res.ok) { showToast('فشل الحذف', 'error'); return }
    showToast('تم حذف العرض')
    loadOffers(); loadProducts()
  }

  /* ---------- Orders ---------- */
  async function updateOrderStatus(id, status) {
    const res = await api('/api/orders', { method: 'PATCH', body: JSON.stringify({ id, status }) })
    if (!res.ok) { showToast('فشل تحديث حالة الطلب', 'error'); return }
    showToast('تم تحديث حالة الطلب')
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status } : o)))
  }

  if (!checked) {
    return <div className="login-wrap"><div className="skeleton" style={{ width: 260, height: 40 }} /></div>
  }

  if (!token) {
    return (
      <div className="login-wrap">
        <div className="login-card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-skinova.svg" alt="Skinova" height="32" style={{ marginBottom: 14 }} />
          <h1 className="font-display" style={{ fontSize: 20, fontWeight: 800 }}>لوحة تحكم Skinova</h1>
          <p className="text-sm muted mt-2 mb-6">أدخل رمز الإدارة للوصول إلى المتجر.</p>
          <div className="field">
            <label htmlFor="admin-token">رمز الإدارة</label>
            <input id="admin-token" type="password" value={loginToken} onChange={(e) => setLoginToken(e.target.value)} placeholder="ADMIN_TOKEN" onKeyDown={(e) => { if (e.key === 'Enter') verifyAndLogin(loginToken.trim()) }} />
          </div>
          {loginError && <p className="text-sm mb-4" style={{ color: 'var(--danger)' }}>{loginError}</p>}
          <button type="button" className="btn btn-primary btn-block" disabled={loggingIn} onClick={() => {
            const v = loginToken.trim()
            if (!v) { setLoginError('الرجاء إدخال رمز الإدارة.'); return }
            verifyAndLogin(v)
          }}>{loggingIn ? 'جارٍ التحقق...' : 'دخول'}</button>
          <p className="text-xs muted text-center mt-4">الرمز هو قيمة ADMIN_TOKEN في إعدادات المشروع.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-skinova.svg" alt="Skinova" height="28" className="logo" />
        <button type="button" className={`admin-nav-btn ${tab === 'products' ? 'active' : ''}`} onClick={() => setTab('products')}>🛍️ المنتجات</button>
        <button type="button" className={`admin-nav-btn ${tab === 'offers' ? 'active' : ''}`} onClick={() => setTab('offers')}>🏷️ العروض الخاصة</button>
        <button type="button" className={`admin-nav-btn ${tab === 'orders' ? 'active' : ''}`} onClick={() => setTab('orders')}>📦 الطلبات</button>
        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <a href="/" target="_blank" rel="noopener noreferrer" className="admin-nav-btn">↗ فتح المتجر</a>
          <button type="button" className="admin-nav-btn" onClick={logout}>🚪 خروج</button>
        </div>
      </aside>

      <main className="admin-main">
        {tab === 'products' && (
          <>
            <div className="admin-topbar">
              <div>
                <h1 className="admin-title">المنتجات</h1>
                <p className="admin-sub">أضف، عدّل، أو احذف المنتجات. التغييرات تظهر فورًا في المتجر.</p>
              </div>
              <button type="button" className="btn btn-primary" onClick={() => openProductForm(null)}>+ إضافة منتج</button>
            </div>

            {productsLoading ? (
              <div className="space-y"><div className="skeleton" style={{ height: 80, borderRadius: 16 }} /><div className="skeleton" style={{ height: 80, borderRadius: 16 }} /></div>
            ) : !products.length ? (
              <div className="empty-state"><h3>لا توجد منتجات بعد</h3><p className="text-sm">اضغط "إضافة منتج" لبدء الكتالوج.</p></div>
            ) : (
              <div className="space-y">
                {products.map((p) => {
                  const pct = p.offerActive && p.regularPrice > p.price ? Math.round(((p.regularPrice - p.price) / p.regularPrice) * 100) : 0
                  return (
                    <div className={`admin-row ${p.active === false ? 'inactive' : ''}`} key={p.id}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {p.image && <img src={p.image} alt="" className="admin-row-img" />}
                      <div className="admin-row-info">
                        <div className="flex items-center gap-2 flex-wrap">
                          <strong style={{ fontSize: 14 }}>{p.name}</strong>
                          {p.featured && <span className="badge">مميز</span>}
                          {pct > 0 && <span className="badge badge-sale">-{pct}%</span>}
                          {p.active === false && <span className="badge badge-muted">معطل</span>}
                        </div>
                        <div className="text-xs muted mt-2">
                          {p.short || p.name} · <strong style={{ color: 'var(--brand-purple)' }}>{formatDA(p.price)}</strong>
                          {(p.regularPrice || p.oldPrice) ? <s style={{ marginInlineStart: 6 }}>{formatDA(p.regularPrice || p.oldPrice)}</s> : null}
                        </div>
                      </div>
                      <div className="admin-row-actions">
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => openProductForm(p)}>تعديل</button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => openProductForm(p, true)}>نسخ</button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={async () => {
                          const res = await api('/api/products', { method: 'PUT', body: JSON.stringify({ ...p, active: p.active === false }) })
                          if (res.ok) { showToast('تم تحديث حالة المنتج'); loadProducts() } else showToast('فشل التحديث', 'error')
                        }}>{p.active === false ? 'تفعيل' : 'تعطيل'}</button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => deleteProduct(p)}>حذف</button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {productPanel && (
              <div className="admin-card mt-6">
                <h2 className="font-display mb-4" style={{ fontSize: 18 }}>{editingId ? `تعديل: ${form.name}` : 'إضافة منتج'}</h2>
                <div className="admin-grid cols-2">
                  <div className="field">
                    <label>اسم المنتج *</label>
                    <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>المعرّف (id) — أحرف صغيرة وأرقام وشرطات *</label>
                    <input value={form.id} disabled={!!editingId} onChange={(e) => setForm({ ...form, id: e.target.value })} placeholder="مثال: rose-serum" />
                  </div>
                  <div className="field">
                    <label>الاسم المختصر</label>
                    <input value={form.short} onChange={(e) => setForm({ ...form, short: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>العبارة اللاتينية (tagline)</label>
                    <input value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>السعر العادي (د.ج) *</label>
                    <input type="number" min="0" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>السعر قبل الخصم (اختياري)</label>
                    <input type="number" min="0" value={form.regularPrice} onChange={(e) => setForm({ ...form, regularPrice: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>السعر القديم old_price (اختياري)</label>
                    <input type="number" min="0" value={form.oldPrice} onChange={(e) => setForm({ ...form, oldPrice: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>الشارة (badge)</label>
                    <input value={form.badge} onChange={(e) => setForm({ ...form, badge: e.target.value })} placeholder="جديد / الأكثر طلباً" />
                  </div>
                  <div className="field">
                    <label>ترتيب العرض</label>
                    <input type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>التقييم (0-5)</label>
                    <input type="number" min="0" max="5" step="0.1" value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>عدد التقييمات</label>
                    <input value={form.reviews} onChange={(e) => setForm({ ...form, reviews: e.target.value })} placeholder="1,200+" />
                  </div>
                  <div className="field">
                    <label>شارة العرض (اختياري)</label>
                    <input value={form.offerBadge} onChange={(e) => setForm({ ...form, offerBadge: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>بداية العرض (اختياري)</label>
                    <input type="date" value={form.offerStart} onChange={(e) => setForm({ ...form, offerStart: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>نهاية العرض (اختياري)</label>
                    <input type="date" value={form.offerEnd} onChange={(e) => setForm({ ...form, offerEnd: e.target.value })} />
                  </div>
                  <div className="field" style={{ gridColumn: '1 / -1' }}>
                    <label>الفوائد — سطر لكل فائدة بصيغة: العنوان | الوصف</label>
                    <textarea rows={4} value={form.benefits} onChange={(e) => setForm({ ...form, benefits: e.target.value })} />
                  </div>
                  <div className="field" style={{ gridColumn: '1 / -1' }}>
                    <label>صور المنتج — اسحب الصور هنا أو اضغط للاختيار</label>
                    <div
                      className="dropzone"
                      onClick={() => document.getElementById('admin-files')?.click()}
                      onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add('dragover') }}
                      onDragLeave={(e) => e.currentTarget.classList.remove('dragover')}
                      onDrop={(e) => { e.preventDefault(); e.currentTarget.classList.remove('dragover'); if (e.dataTransfer.files?.length) uploadFiles(e.dataTransfer.files) }}
                    >
                      <input id="admin-files" type="file" accept="image/*" multiple hidden onChange={(e) => { if (e.target.files?.length) uploadFiles(e.target.files); e.target.value = '' }} />
                      <div style={{ fontSize: 22, color: 'var(--brand-purple)' }}>+</div>
                      <div style={{ fontSize: 13, fontWeight: 700 }}>{uploading ? 'جارٍ رفع الصور...' : 'اسحب الصور هنا أو اضغط للاختيار'}</div>
                      <div className="text-xs muted mt-2">JPG / PNG / WEBP — الصورة الأولى هي الرئيسية</div>
                    </div>
                    {images.length > 0 && (
                      <div className="gallery-grid">
                        {images.map((url) => (
                          <div key={url} className={`gallery-item ${url === primaryImage ? 'primary' : ''}`}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={url} alt="" />
                            <div className="gallery-actions">
                              {url !== primaryImage && <button type="button" onClick={() => setPrimaryImage(url)}>رئيسية</button>}
                              <button type="button" className="danger" onClick={() => deleteImage(url)}>حذف</button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="field mt-4" style={{ marginBottom: 0 }}>
                      <label>أو رابط صورة مباشر</label>
                      <input value={form.image} onChange={(e) => setForm({ ...form, image: e.target.value })} placeholder="https://..." />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-sm" style={{ cursor: 'pointer' }}>
                    <input type="checkbox" checked={form.offerActive} onChange={(e) => setForm({ ...form, offerActive: e.target.checked })} style={{ width: 'auto' }} />
                    تفعيل العرض / الخصم
                  </label>
                  <label className="flex items-center gap-2 text-sm" style={{ cursor: 'pointer' }}>
                    <input type="checkbox" checked={form.featured} onChange={(e) => setForm({ ...form, featured: e.target.checked })} style={{ width: 'auto' }} />
                    منتج مميز (الأكثر مبيعًا)
                  </label>
                  <label className="flex items-center gap-2 text-sm" style={{ cursor: 'pointer' }}>
                    <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} style={{ width: 'auto' }} />
                    المنتج مفعّل (يظهر في المتجر)
                  </label>
                </div>
                <div className="flex gap-2 mt-6">
                  <button type="button" className="btn btn-primary" disabled={saving} onClick={saveProduct}>{saving ? 'جارٍ الحفظ...' : 'حفظ'}</button>
                  <button type="button" className="btn btn-ghost" onClick={closeProductForm}>إلغاء</button>
                </div>
              </div>
            )}
          </>
        )}

        {tab === 'offers' && (
          <>
            <div className="admin-topbar">
              <div>
                <h1 className="admin-title">العروض الخاصة</h1>
                <p className="admin-sub">خصم على منتج واحد: سعر أصلي مشطوب وسعر بيع أقل.</p>
              </div>
              <button type="button" className="btn btn-primary" onClick={() => openOfferForm(null)}>+ إضافة عرض</button>
            </div>

            {offerPanel && (
              <div className="admin-card mb-6">
                <h2 className="font-display mb-4" style={{ fontSize: 17 }}>{offerEditingId ? 'تعديل العرض' : 'إضافة عرض خاص'}</h2>
                <div className="admin-grid cols-2">
                  <div className="field" style={{ gridColumn: '1 / -1' }}>
                    <label>المنتج *</label>
                    <select value={offerForm.productId} onChange={(e) => setOfferForm({ ...offerForm, productId: e.target.value })}>
                      <option value="">— اختر المنتج —</option>
                      {products.map((p) => <option key={p.id} value={p.id}>{p.short || p.name} — {formatDA(p.price)}</option>)}
                    </select>
                  </div>
                  <div className="field">
                    <label>السعر الأصلي (المشطوب) *</label>
                    <input type="number" min="0" value={offerForm.originalPrice} onChange={(e) => setOfferForm({ ...offerForm, originalPrice: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>سعر البيع (د.ج) *</label>
                    <input type="number" min="0" value={offerForm.offerPrice} onChange={(e) => setOfferForm({ ...offerForm, offerPrice: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>شارة العرض (اختياري)</label>
                    <input value={offerForm.badge} onChange={(e) => setOfferForm({ ...offerForm, badge: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>يبدأ في (اختياري)</label>
                    <input type="date" value={offerForm.start} onChange={(e) => setOfferForm({ ...offerForm, start: e.target.value })} />
                  </div>
                  <div className="field">
                    <label>ينتهي في (اختياري)</label>
                    <input type="date" value={offerForm.end} onChange={(e) => setOfferForm({ ...offerForm, end: e.target.value })} />
                  </div>
                  <label className="flex items-center gap-2 text-sm" style={{ cursor: 'pointer' }}>
                    <input type="checkbox" checked={offerForm.active} onChange={(e) => setOfferForm({ ...offerForm, active: e.target.checked })} style={{ width: 'auto' }} />
                    العرض مفعّل (يظهر في المتجر)
                  </label>
                </div>
                <div className="flex gap-2 mt-6">
                  <button type="button" className="btn btn-primary" onClick={saveOffer}>حفظ العرض</button>
                  <button type="button" className="btn btn-ghost" onClick={() => { setOfferPanel(false); setOfferEditingId(null) }}>إلغاء</button>
                </div>
              </div>
            )}

            {!offers.length ? (
              <div className="empty-state"><h3>لا توجد عروض بعد</h3><p className="text-sm">اضغط "إضافة عرض" لإنشاء أول عرض.</p></div>
            ) : (
              <div className="space-y">
                {offers.map((o) => (
                  <div className={`admin-row ${!o.active ? 'inactive' : ''}`} key={o.id}>
                    {o.image && /* eslint-disable-next-line @next/next/no-img-element */ <img src={o.image} alt="" className="admin-row-img" />}
                    <div className="admin-row-info">
                      <div className="flex items-center gap-2 flex-wrap">
                        <strong style={{ fontSize: 14 }}>{o.name}</strong>
                        {o.discountPct > 0 && <span className="badge badge-sale">-{o.discountPct}%</span>}
                        {o.active ? <span className="badge badge-success">مفعّل</span> : <span className="badge badge-muted">معطّل</span>}
                      </div>
                      <div className="text-xs muted mt-2">
                        <strong style={{ color: 'var(--brand-purple)' }}>{formatDA(o.offerPrice)}</strong>
                        {o.originalPrice > 0 && <s style={{ marginInlineStart: 6 }}>{formatDA(o.originalPrice)}</s>}
                        {o.savings > 0 && <span> · وفّر {formatDA(o.savings)}</span>}
                      </div>
                    </div>
                    <div className="admin-row-actions">
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggleOffer(o)}>{o.active ? 'تعطيل' : 'تفعيل'}</button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => openOfferForm(o)}>تعديل</button>
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => deleteOffer(o)}>حذف</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {tab === 'orders' && (
          <>
            <div className="admin-topbar">
              <div>
                <h1 className="admin-title">الطلبات</h1>
                <p className="admin-sub">كل الطلبات الواردة من المتجر وصفحات الإعلانات.</p>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={loadOrders}>تحديث</button>
            </div>
            {ordersError && <div className="admin-card mb-4 text-sm muted">{ordersError}</div>}
            {!orders.length && !ordersError ? (
              <div className="empty-state"><h3>لا توجد طلبات بعد</h3><p className="text-sm">ستظهر الطلبات الجديدة هنا تلقائيًا.</p></div>
            ) : orders.length > 0 && (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>الطلب</th><th>العميل</th><th>المنتجات</th><th>المجموع</th><th>المصدر</th><th>الحالة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((o) => (
                      <tr key={o.id}>
                        <td dir="ltr" style={{ whiteSpace: 'nowrap' }}>{o.order_number}<div className="text-xs muted">{new Date(o.created_at).toLocaleString('en-GB')}</div></td>
                        <td>{o.customer_name}<div className="text-xs muted" dir="ltr">{o.phone_number}</div><div className="text-xs muted">{o.wilaya}{o.commune ? ` · ${o.commune}` : ''}</div></td>
                        <td>{(Array.isArray(o.items) ? o.items : []).map((it, i) => <div key={i} className="text-xs">{it.name} ×{it.quantity}</div>)}</td>
                        <td style={{ whiteSpace: 'nowrap' }}><strong>{formatDA(o.total_price)}</strong><div className="text-xs muted">توصيل {formatDA(o.delivery_price)}</div></td>
                        <td className="text-xs">{(o.utm_source || o.fbclid) ? <>{o.utm_source || 'meta'}<div className="muted">{o.utm_campaign || o.fbclid}</div></> : <span className="muted">مباشر</span>}</td>
                        <td>
                          <select value={o.status} onChange={(e) => updateOrderStatus(o.id, e.target.value)}>
                            {['Pending', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled'].map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </main>

      {toast && <div className="toast-wrap"><div className={`toast ${toast.type}`}>{toast.msg}</div></div>}
    </div>
  )
}
