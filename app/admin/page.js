'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { formatDA, slugify } from '@/lib/format'
import AdminPacks from '@/components/AdminPacks'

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

const EMPTY_FORM = {
  id: '', name: '', slug: '', short: '', tagline: '', shortDescription: '',
  price: '', oldPrice: '', categoryId: '', stock: '', badge: '',
  featured: false, showNew: true, showBestSeller: false,
  offerActive: false, offerBadge: '', offerStart: '', offerEnd: '',
  active: true, sortOrder: 0, rating: 5, reviews: '', benefits: '', image: '',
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
  const [categories, setCategories] = useState([])
  const [productsLoading, setProductsLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [filterCategory, setFilterCategory] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [productPanel, setProductPanel] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [slugTouched, setSlugTouched] = useState(false)
  const [images, setImages] = useState([])
  const [primaryImage, setPrimaryImage] = useState('')
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState('')
  const [dragIndex, setDragIndex] = useState(null)
  const [formErrors, setFormErrors] = useState({})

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
    loadCategories()
    loadOrders()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  async function logout() {
    sessionStorage.removeItem(TOKEN_KEY)
    setToken('')
    setProducts([])
    setOffers([])
    setOrders([])
    setCategories([])
  }

  async function loadCategories() {
    try {
      const res = await fetch('/api/categories')
      if (!res.ok) return
      const json = await res.json().catch(() => ({}))
      setCategories(Array.isArray(json.categories) ? json.categories : [])
    } catch (e) { /* ignore */ }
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

  const visibleProducts = useMemo(() => {
    const term = search.trim().toLowerCase()
    return products.filter((p) => {
      if (term && !(p.name || '').toLowerCase().includes(term) && !(p.short || '').toLowerCase().includes(term) && !(p.slug || '').toLowerCase().includes(term)) return false
      if (filterCategory === 'none' && p.categoryId) return false
      if (filterCategory && filterCategory !== 'none' && p.categoryId !== filterCategory) return false
      if (filterStatus === 'active' && p.active === false) return false
      if (filterStatus === 'inactive' && p.active !== false) return false
      return true
    })
  }, [products, search, filterCategory, filterStatus])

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
    const editing = p && !duplicate
    setEditingId(editing ? p.id : null)
    setFormErrors({})
    setSlugTouched(!!editing)
    if (p) {
      setForm({
        id: editing ? p.id : '',
        name: duplicate ? `${p.name} (نسخة)` : p.name,
        slug: editing ? (p.slug || p.id) : '',
        short: p.short || '', tagline: p.tagline || '', shortDescription: p.shortDescription || '',
        price: p.price ?? '', oldPrice: (p.regularPrice ?? p.oldPrice) ?? '',
        categoryId: p.categoryId || '', stock: p.stock == null ? '' : p.stock,
        badge: p.badge || '', featured: !!p.featured,
        showNew: p.showNew !== false, showBestSeller: !!p.showBestSeller,
        offerActive: editing ? !!p.offerActive : false,
        offerBadge: p.offerBadge || '', offerStart: p.offerStart || '', offerEnd: p.offerEnd || '',
        active: duplicate ? false : p.active !== false,
        sortOrder: p.sortOrder || 0, rating: p.rating || 5, reviews: p.reviews || '',
        benefits: benefitsToText(p.benefits), image: p.image || '',
      })
    } else {
      setForm({ ...EMPTY_FORM })
    }
    const imgs = Array.isArray(p?.images) && p.images.length ? p.images.slice() : (p?.image ? [p.image] : [])
    setImages(imgs)
    setPrimaryImage(p?.image || imgs[0] || '')
    setProductPanel(true)
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function closeProductForm() {
    setProductPanel(false)
    setEditingId(null)
    setFormErrors({})
  }

  function updateName(value) {
    setForm((prev) => {
      const next = { ...prev, name: value }
      if (!slugTouched && !editingId) {
        next.slug = slugify(value)
      }
      return next
    })
  }

  async function createCategoryInline() {
    const name = newCategoryName.trim()
    if (name.length < 2) { showToast('اكتب اسم التصنيف', 'error'); return }
    try {
      const res = await api('/api/categories', { method: 'POST', body: JSON.stringify({ name }) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) { showToast(json.error || 'فشل إنشاء التصنيف', 'error'); return }
      setCategories((prev) => [...prev, json.category])
      setForm((prev) => ({ ...prev, categoryId: json.category.id }))
      setNewCategoryName('')
      showToast('تم إنشاء التصنيف')
    } catch (e) { showToast('فشل إنشاء التصنيف', 'error') }
  }

  async function uploadFiles(fileList) {
    if (uploading) return
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'))
    if (!files.length) { showToast('اختر صورًا بصيغة صحيحة', 'error'); return }
    setUploading(true)
    let added = 0
    for (let i = 0; i < files.length; i++) {
      try {
        const blob = await compressImage(files[i])
        const fd = new FormData()
        fd.append('file', blob, files[i].name)
        fd.append('folder', 'products')
        const res = await api('/api/upload', { method: 'POST', body: fd })
        const json = await res.json().catch(() => ({}))
        if (!res.ok) { showToast(json.error || 'فشل رفع الصورة', 'error'); continue }
        added++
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
    if (added) showToast(`تم رفع ${added} صورة`)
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

  function moveImage(from, to) {
    if (from == null || to == null || from === to) return
    setImages((prev) => {
      if (from < 0 || to < 0 || from >= prev.length || to >= prev.length) return prev
      const next = prev.slice()
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return next
    })
  }

  async function saveProduct() {
    if (saving) return
    const errs = {}
    if (!form.name.trim()) errs.name = true
    if (form.price === '' || !(Number(form.price) >= 0)) errs.price = true
    if (form.oldPrice !== '' && !(Number(form.oldPrice) > Number(form.price))) errs.oldPrice = true
    setFormErrors(errs)
    if (Object.keys(errs).length) {
      showToast(errs.oldPrice ? 'السعر القديم يجب أن يكون أكبر من السعر الحالي' : 'أكمل الحقول المطلوبة', 'error')
      return
    }

    const manualUrl = form.image.trim()
    const finalImages = manualUrl && !images.includes(manualUrl) ? [manualUrl, ...images] : images
    const finalPrimary = primaryImage || finalImages[0] || ''
    const oldPriceNum = form.oldPrice !== '' ? Number(form.oldPrice) : null
    const priceNum = Number(form.price) || 0
    const hasDiscount = oldPriceNum != null && oldPriceNum > priceNum

    const payload = {
      name: form.name.trim(),
      slug: form.slug.trim() ? slugify(form.slug) : '',
      short: form.short.trim(),
      shortDescription: form.shortDescription.trim(),
      tagline: form.tagline.trim(),
      price: priceNum,
      oldPrice: oldPriceNum,
      regularPrice: oldPriceNum,
      image: finalPrimary,
      images: finalImages,
      badge: form.badge.trim(),
      featured: Boolean(form.featured),
      showNew: Boolean(form.showNew),
      showBestSeller: Boolean(form.showBestSeller),
      categoryId: form.categoryId || null,
      stock: form.stock === '' ? null : Number(form.stock),
      offerActive: form.offerActive || hasDiscount,
      offerBadge: form.offerBadge.trim(),
      offerStart: form.offerStart || null,
      offerEnd: form.offerEnd || null,
      active: form.active,
      sortOrder: Number(form.sortOrder) || 0,
      rating: Number(form.rating) || 5,
      reviews: form.reviews.trim(),
      benefits: textToBenefits(form.benefits),
    }
    if (editingId) payload.id = editingId
    else if (form.id.trim()) payload.id = form.id.trim().toLowerCase()

    setSaving(true)
    try {
      const res = await api('/api/products', { method: editingId ? 'PUT' : 'POST', body: JSON.stringify(payload) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (res.status === 401) { logout(); return }
        if (res.status === 409) showToast('هذا المعرف مستخدم بالفعل. غيّر الرابط (slug).', 'error')
        else showToast(json.error === 'Validation failed' ? `تحقق من: ${(json.errors || []).join(', ')}` : (json.error || 'فشل الحفظ'), 'error')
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

  async function toggleProduct(p) {
    try {
      const res = await api('/api/products', { method: 'PUT', body: JSON.stringify({ ...p, active: p.active === false }) })
      if (!res.ok) { showToast('فشل تحديث حالة المنتج', 'error'); return }
      showToast(p.active === false ? 'تم تفعيل المنتج' : 'تم تعطيل المنتج')
      loadProducts()
    } catch (e) { showToast('فشل تحديث حالة المنتج', 'error') }
  }

  async function deleteProduct(p) {
    if (!confirm(`حذف المنتج "${p.name}" نهائيًا؟ لا يمكن التراجع.`)) return
    try {
      const res = await api('/api/products?id=' + encodeURIComponent(p.id), { method: 'DELETE' })
      if (!res.ok) { const j = await res.json().catch(() => ({})); showToast(j.error || 'فشل الحذف', 'error'); return }
      showToast('تم حذف المنتج')
      loadProducts()
    } catch (e) { showToast('فشل الحذف', 'error') }
  }

  async function copyLink(path) {
    const url = `${window.location.origin}${path}`
    try {
      await navigator.clipboard.writeText(url)
      showToast('تم نسخ الرابط')
    } catch (e) {
      window.prompt('انسخ الرابط:', url)
    }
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

  const categoryName = (id) => categories.find((c) => c.id === id)?.name || ''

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
        <button type="button" className={`admin-nav-btn ${tab === 'packs' ? 'active' : ''}`} onClick={() => setTab('packs')}>🎁 العروض والباقات</button>
        <button type="button" className={`admin-nav-btn ${tab === 'offers' ? 'active' : ''}`} onClick={() => setTab('offers')}>🏷️ خصومات المنتجات</button>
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

            {productPanel && (
              <div className="admin-card mb-6">
                <div className="flex items-center justify-between mb-4" style={{ flexWrap: 'wrap', gap: 10 }}>
                  <h2 className="font-display" style={{ fontSize: 18 }}>{editingId ? `تعديل: ${form.name}` : 'إضافة منتج جديد'}</h2>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={closeProductForm}>إغلاق</button>
                </div>

                <div className="admin-grid cols-2">
                  <div className={`field ${formErrors.name ? 'error' : ''}`}>
                    <label>اسم المنتج *</label>
                    <input value={form.name} onChange={(e) => updateName(e.target.value)} placeholder="مثال: سيروم فيتامين سي" />
                    <div className="err-msg">اسم المنتج مطلوب.</div>
                  </div>
                  <div className="field">
                    <label>الرابط (slug) — يُولَّد تلقائيًا من الاسم</label>
                    <input value={form.slug} onChange={(e) => { setSlugTouched(true); setForm({ ...form, slug: e.target.value }) }} placeholder="rose-glow-serum" dir="ltr" />
                    <p className="text-xs muted mt-2" dir="ltr">/p/{form.slug || '...'}</p>
                  </div>
                  <div className={`field ${formErrors.price ? 'error' : ''}`}>
                    <label>السعر (د.ج) *</label>
                    <input type="number" min="0" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
                    <div className="err-msg">السعر مطلوب.</div>
                  </div>
                  <div className={`field ${formErrors.oldPrice ? 'error' : ''}`}>
                    <label>السعر القديم (اختياري — يظهر الخصم)</label>
                    <input type="number" min="0" value={form.oldPrice} onChange={(e) => setForm({ ...form, oldPrice: e.target.value })} placeholder="مثال: 3000" />
                    <div className="err-msg">يجب أن يكون أكبر من السعر الحالي.</div>
                    {form.oldPrice !== '' && Number(form.oldPrice) > Number(form.price) && Number(form.oldPrice) > 0 && (
                      <p className="text-xs mt-2" style={{ color: 'var(--brand-purple)', fontWeight: 700 }}>
                        الخصم: -{Math.round(((Number(form.oldPrice) - Number(form.price)) / Number(form.oldPrice)) * 100)}% · وفّر {formatDA(Number(form.oldPrice) - Number(form.price))}
                      </p>
                    )}
                  </div>
                  <div className="field">
                    <label>التصنيف</label>
                    <select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
                      <option value="">بدون تصنيف</option>
                      {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                    <div className="flex gap-2 mt-2">
                      <input value={newCategoryName} onChange={(e) => setNewCategoryName(e.target.value)} placeholder="أو أنشئ تصنيفًا جديدًا" style={{ flex: 1 }} />
                      <button type="button" className="btn btn-ghost btn-sm" onClick={createCategoryInline}>إضافة</button>
                    </div>
                  </div>
                  <div className="field">
                    <label>المخزون (اختياري — اتركه فارغًا إذا غير محدود)</label>
                    <input type="number" min="0" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} placeholder="مثال: 25" />
                  </div>
                  <div className="field" style={{ gridColumn: '1 / -1' }}>
                    <label>وصف قصير</label>
                    <textarea rows={2} value={form.shortDescription} onChange={(e) => setForm({ ...form, shortDescription: e.target.value })} placeholder="جملة أو جملتان عن المنتج" />
                  </div>
                  <div className="field" style={{ gridColumn: '1 / -1' }}>
                    <label>صور المنتج — اسحب الصور هنا أو اضغط للاختيار (يمكن إعادة الترتيب بالسحب)</label>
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
                        {images.map((url, i) => (
                          <div
                            key={url}
                            className={`gallery-item ${url === primaryImage ? 'primary' : ''}`}
                            draggable
                            onDragStart={() => setDragIndex(i)}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => { e.preventDefault(); moveImage(dragIndex, i); setDragIndex(null) }}
                            title="اسحب لإعادة الترتيب"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={url} alt="" />
                            <div className="gallery-actions">
                              {url !== primaryImage && <button type="button" onClick={() => setPrimaryImage(url)}>رئيسية</button>}
                              {i > 0 && <button type="button" onClick={() => moveImage(i, i - 1)}>→</button>}
                              {i < images.length - 1 && <button type="button" onClick={() => moveImage(i, i + 1)}>←</button>}
                              <button type="button" className="danger" onClick={() => deleteImage(url)}>حذف</button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="field" style={{ gridColumn: '1 / -1' }}>
                    <div className="flex gap-3" style={{ flexWrap: 'wrap' }}>
                      <label className="delivery-card" style={{ flex: 1, minWidth: 180 }}>
                        <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
                        <div><div className="delivery-card-label">المنتج مفعّل</div><div className="delivery-card-desc">يظهر في المتجر</div></div>
                      </label>
                      <label className="delivery-card" style={{ flex: 1, minWidth: 180 }}>
                        <input type="checkbox" checked={form.showNew} onChange={(e) => setForm({ ...form, showNew: e.target.checked })} />
                        <div><div className="delivery-card-label">يظهر في «وصل حديثًا»</div><div className="delivery-card-desc">قسم الصفحة الرئيسية</div></div>
                      </label>
                      <label className="delivery-card" style={{ flex: 1, minWidth: 180 }}>
                        <input type="checkbox" checked={form.showBestSeller} onChange={(e) => setForm({ ...form, showBestSeller: e.target.checked })} />
                        <div><div className="delivery-card-label">يظهر في «الأكثر مبيعًا»</div><div className="delivery-card-desc">قسم الصفحة الرئيسية</div></div>
                      </label>
                    </div>
                  </div>
                </div>

                <details className="mt-4">
                  <summary style={{ cursor: 'pointer', fontWeight: 700, fontSize: 13.5, color: 'var(--brand-purple)' }}>خيارات إضافية (الوصف، الفوائد، العروض...)</summary>
                  <div className="admin-grid cols-2 mt-4">
                    <div className="field">
                      <label>الاسم المختصر</label>
                      <input value={form.short} onChange={(e) => setForm({ ...form, short: e.target.value })} />
                    </div>
                    <div className="field">
                      <label>العبارة اللاتينية (tagline)</label>
                      <input value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} />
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
                    <div className="field">
                      <label>المعرّف id (اختياري)</label>
                      <input value={form.id} disabled={!!editingId} onChange={(e) => setForm({ ...form, id: e.target.value })} placeholder="يُولَّد تلقائيًا" dir="ltr" />
                    </div>
                    <div className="field" style={{ gridColumn: '1 / -1' }}>
                      <label>الفوائد — سطر لكل فائدة بصيغة: العنوان | الوصف</label>
                      <textarea rows={3} value={form.benefits} onChange={(e) => setForm({ ...form, benefits: e.target.value })} />
                    </div>
                    <div className="field" style={{ gridColumn: '1 / -1' }}>
                      <label>أو رابط صورة مباشر</label>
                      <input value={form.image} onChange={(e) => setForm({ ...form, image: e.target.value })} placeholder="https://..." dir="ltr" />
                    </div>
                  </div>
                </details>

                <div className="flex gap-2 mt-6">
                  <button type="button" className="btn btn-primary" disabled={saving} onClick={saveProduct}>{saving ? 'جارٍ الحفظ...' : (editingId ? 'حفظ التعديلات' : 'إضافة المنتج')}</button>
                  <button type="button" className="btn btn-ghost" onClick={closeProductForm}>إلغاء</button>
                </div>
              </div>
            )}

            <div className="admin-toolbar">
              <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحث بالاسم أو الرابط..." />
              <select className="input" style={{ maxWidth: 180 }} value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}>
                <option value="">كل التصنيفات</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                <option value="none">بدون تصنيف</option>
              </select>
              <select className="input" style={{ maxWidth: 160 }} value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
                <option value="">كل الحالات</option>
                <option value="active">مفعّل</option>
                <option value="inactive">معطّل</option>
              </select>
              <span className="text-xs muted">{visibleProducts.length} منتج</span>
            </div>

            {productsLoading ? (
              <div className="space-y"><div className="skeleton" style={{ height: 80, borderRadius: 16 }} /><div className="skeleton" style={{ height: 80, borderRadius: 16 }} /></div>
            ) : !visibleProducts.length ? (
              <div className="empty-state"><h3>{products.length ? 'لا توجد نتائج' : 'لا توجد منتجات بعد'}</h3><p className="text-sm">{products.length ? 'جرّب تغيير البحث أو الفلاتر.' : 'اضغط "إضافة منتج" لبدء الكتالوج.'}</p></div>
            ) : (
              <div className="space-y">
                {visibleProducts.map((p) => {
                  const pct = (p.regularPrice || p.oldPrice) > p.price ? Math.round((((p.regularPrice || p.oldPrice) - p.price) / (p.regularPrice || p.oldPrice)) * 100) : 0
                  const outOfStock = p.stock != null && Number(p.stock) <= 0
                  return (
                    <div className={`admin-row ${p.active === false ? 'inactive' : ''}`} key={p.id}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {p.image && <img src={p.image} alt="" className="admin-row-img" />}
                      <div className="admin-row-info">
                        <div className="flex items-center gap-2 flex-wrap">
                          <strong style={{ fontSize: 14 }}>{p.name}</strong>
                          {pct > 0 && <span className="badge badge-sale">-{pct}%</span>}
                          {p.showBestSeller && <span className="badge">الأكثر مبيعًا</span>}
                          {p.showNew && <span className="badge">جديد</span>}
                          {p.active === false && <span className="badge badge-muted">معطّل</span>}
                          {outOfStock && <span className="badge badge-danger">نفد المخزون</span>}
                        </div>
                        <div className="text-xs muted mt-2">
                          {categoryName(p.categoryId) && <span>{categoryName(p.categoryId)} · </span>}
                          <strong style={{ color: 'var(--brand-purple)' }}>{formatDA(p.price)}</strong>
                          {(p.regularPrice || p.oldPrice) > p.price && <s style={{ marginInlineStart: 6 }}>{formatDA(p.regularPrice || p.oldPrice)}</s>}
                          {p.stock != null && <span> · المخزون: {p.stock}</span>}
                        </div>
                        <div className="text-xs muted" dir="ltr" style={{ textAlign: 'start' }}>/p/{p.slug}</div>
                      </div>
                      <div className="admin-row-actions">
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => copyLink(`/p/${p.slug}`)}>نسخ الرابط</button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => openProductForm(p)}>تعديل</button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => openProductForm(p, true)}>نسخ المنتج</button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggleProduct(p)}>{p.active === false ? 'تفعيل' : 'تعطيل'}</button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => deleteProduct(p)}>حذف</button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}

        {tab === 'packs' && (
          <AdminPacks token={token} products={products} api={api} showToast={showToast} />
        )}

        {tab === 'offers' && (
          <>
            <div className="admin-topbar">
              <div>
                <h1 className="admin-title">خصومات المنتجات</h1>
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
              <div className="empty-state"><h3>لا توجد عروض بعد</h3><p className="text-sm">اضغط «إضافة عرض» لإنشاء أول عرض.</p></div>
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
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => copyLink(`/p/${o.productId}`)}>نسخ الرابط</button>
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
