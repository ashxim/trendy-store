'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { WILAYA_AR } from '@/lib/delivery-client'
import { PriceText } from '@/components/Price'
import { ORDER_STATUSES, ORDER_STATUS_META } from '@/lib/orderStatuses'

const EMPTY_FILTERS = { from: '', to: '', status: '', wilaya: '', q: '', kind: 'all' }

const WILAYAS = Object.entries(WILAYA_AR)
  .map(([id, name]) => ({ id: Number(id), name }))
  .sort((a, b) => a.id - b.id)

function lineKind(it, o) {
  return (it?.kind === 'offer' || it?.offerId || it?.offer_id || o?.offer_id) ? 'offer' : 'product'
}

function filtersQuery(filters) {
  const sp = new URLSearchParams()
  if (filters.from) sp.set('from', filters.from)
  if (filters.to) sp.set('to', filters.to)
  if (filters.status) sp.set('status', filters.status)
  if (filters.wilaya) sp.set('wilaya', filters.wilaya)
  if (filters.q) sp.set('q', filters.q)
  if (filters.kind && filters.kind !== 'all') sp.set('kind', filters.kind)
  const s = sp.toString()
  return s ? `?${s}` : ''
}

function hasActiveFilter(f) {
  return Boolean(f.from || f.to || f.status || f.wilaya || f.q.trim() || (f.kind && f.kind !== 'all'))
}

function fmtDate(value) {
  if (!value) return ''
  try { return new Date(value).toLocaleString('en-GB') } catch (e) { return '' }
}

function defaultShipLabel(o) {
  const items = Array.isArray(o?.items) ? o.items : []
  const parts = items
    .filter((it) => it && it.name)
    .map((it) => `${String(it.name).trim()}${Number(it.quantity) > 1 ? ` x${Number(it.quantity)}` : ''}`)
    .filter(Boolean)
  return (parts.join(' + ') || String(o?.product_name || '').trim() || '').slice(0, 255)
}

function deliveryFormFromOrder(o) {
  return {
    delivery_type: o?.delivery_type || (o?.delivery_method === 'stopdesk' ? 'office' : 'home'),
    office_name: o?.office_name || o?.desk || '',
    office_address: o?.office_address || o?.address || '',
    office_maps_url: o?.office_maps_url || '',
    driver_name: o?.driver_name || '',
    driver_phone: o?.driver_phone || '',
    whatsapp_opt_in: o?.whatsapp_opt_in === true,
  }
}

export default function AdminOrders({ token, api, showToast }) {
  const [orders, setOrders] = useState([])
  const [stats, setStats] = useState({ total: 0, todayCount: 0, revenue: 0, pending: 0, counts: {} })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [debouncedQ, setDebouncedQ] = useState('')
  const [selected, setSelected] = useState([])
  const [exporting, setExporting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [busyIds, setBusyIds] = useState([])
  const [shipping, setShipping] = useState(false)
  const [shipResults, setShipResults] = useState(null)
  const [shipDialog, setShipDialog] = useState(null)
  const [notifyDialog, setNotifyDialog] = useState(null)
  const [lastExport, setLastExport] = useState(null)
  const [historyOpen, setHistoryOpen] = useState(null)
  const [logs, setLogs] = useState([])
  const [carrier, setCarrier] = useState(null)
  const [showLogs, setShowLogs] = useState(false)
  const [statusMap, setStatusMap] = useState([])

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(filters.q), 400)
    return () => clearTimeout(t)
  }, [filters.q])

  const loadOrders = useCallback(async (activeFilters = filters, qValue = debouncedQ) => {
    setError('')
    setLoading(true)
    try {
      const res = await api('/api/orders' + filtersQuery({ ...activeFilters, q: qValue }))
      const json = await res.json().catch(() => ({}))
      if (res.status === 503) {
        setError('قاعدة البيانات غير مهيأة بعد. طبّق ملفات SQL في Supabase.')
        setOrders([])
        return
      }
      if (res.status === 401) { setError('انتهت الجلسة. أعد الدخول.'); return }
      if (!res.ok) { setError('تعذر تحميل الطلبات.'); return }
      setOrders(Array.isArray(json.orders) ? json.orders : [])
      if (json.stats) setStats(json.stats)
    } catch (e) {
      setError('تعذر تحميل الطلبات.')
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  const loadLogs = useCallback(async () => {
    try {
      const res = await api('/api/shipping/logs?limit=25')
      if (!res.ok) return
      const json = await res.json().catch(() => ({}))
      if (Array.isArray(json.logs)) setLogs(json.logs)
      if (json.carrier) setCarrier(json.carrier)
      if (Array.isArray(json.statusMap)) setStatusMap(json.statusMap)
    } catch (e) { /* best-effort */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  useEffect(() => {
    if (!token) return
    loadOrders(filters, debouncedQ)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, filters.from, filters.to, filters.status, filters.wilaya, filters.kind, debouncedQ])

  useEffect(() => {
    if (!token) return
    loadLogs()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  const orderIds = useMemo(() => orders.map((o) => o.id), [orders])
  const allSelected = orderIds.length > 0 && selected.length === orderIds.length

  function setFilter(key, value) {
    setFilters((prev) => ({ ...prev, [key]: value }))
  }

  function toggleAll() {
    setSelected(allSelected ? [] : orderIds)
  }

  function toggleOne(id) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  function replaceOrder(updated) {
    if (!updated?.id) return
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? { ...o, ...updated } : o)))
  }

  async function refreshAfterChange() {
    await loadOrders(filters, debouncedQ)
    await loadLogs()
  }

  async function updateOrderStatus(id, status, note = '') {
    const prevOrder = orders.find((o) => o.id === id)
    const res = await api('/api/orders', { method: 'PATCH', body: JSON.stringify({ id, status, note }) })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) { showToast(json.error || 'فشل تحديث حالة الطلب', 'error'); return false }
    showToast('تم تحديث حالة الطلب')
    if (json.order) {
      replaceOrder(json.order)
      setStats((prev) => {
        const counts = { ...(prev.counts || {}) }
        if (prevOrder) {
          const oldS = prevOrder.status
          if (counts[oldS] != null) counts[oldS] = Math.max(0, counts[oldS] - 1)
        }
        counts[status] = (counts[status] || 0) + 1
        return { ...prev, counts, pending: counts.new || 0 }
      })
    } else {
      setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status } : o)))
    }
    return true
  }

  async function confirmOrder(o) {
    await updateOrderStatus(o.id, 'confirmed', 'تم التأكيد من لوحة التحكم')
  }

  async function refreshOrderStatus(o, silent = false) {
    setBusyIds((prev) => [...new Set([...prev, o.id])])
    try {
      const res = await api('/api/shipping/sync', { method: 'POST', body: JSON.stringify({ orderId: o.id }) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.ok) {
        if (!silent) showToast(json.error || json.message || 'فشل تحديث حالة الطلب.', 'error')
        return false
      }
      if (json.order) replaceOrder(json.order)
      if (!silent) showToast(json.changed ? 'تم تحديث حالة الطلب من شركة التوصيل' : (json.message || 'لا يوجد تغيير في حالة الطلب'))
      await loadLogs()
      return true
    } catch (e) {
      if (!silent) showToast('فشل تحديث حالة الطلب.', 'error')
      return false
    } finally {
      setBusyIds((prev) => prev.filter((id) => id !== o.id))
    }
  }

  async function refreshAllInTransit() {
    setShipping(true)
    try {
      const res = await api('/api/shipping/sync', { method: 'POST', body: JSON.stringify({}) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.ok) {
        showToast(json.error || json.message || 'فشل تحديث الحالات.', 'error')
        return
      }
      if (json.manual) showToast(json.message)
      else showToast(`تم فحص ${json.checked || 0} طلب — ${json.changed || 0} تغيير${json.failed ? ` · ${json.failed} فشل` : ''}`)
      await refreshAfterChange()
    } catch (e) {
      showToast('فشل تحديث الحالات.', 'error')
    } finally {
      setShipping(false)
    }
  }

  function openShipDialog(ids, label = 'إرسال الطلبات إلى شركة التوصيل') {
    const list = Array.from(new Set(ids || [])).filter(Boolean)
    if (!list.length) { showToast('لا توجد طلبات محددة', 'error'); return }
    const labels = {}
    list.forEach((id) => {
      const order = orders.find((o) => o.id === id)
      labels[id] = defaultShipLabel(order)
    })
    setShipDialog({ title: label, ids: list, labels })
  }

  async function sendToCarrier(ids, labels = {}) {
    const list = Array.from(new Set(ids || [])).filter(Boolean)
    if (!list.length) { showToast('لا توجد طلبات محددة', 'error'); return }
    setShipping(true)
    setShipResults(null)
    try {
      const res = await api('/api/shipping/ship', { method: 'POST', body: JSON.stringify({ ids: list, productLabels: labels }) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) { showToast(json.error || 'فشل الإرسال إلى شركة التوصيل', 'error'); return }
      const ordersById = Object.fromEntries(orders.map((o) => [o.id, o]))
      const results = (json.results || []).map((r) => ({ ...r, orderNumber: ordersById[r.id]?.order_number || r.id }))
      setShipResults({ results, summary: json.summary, carrier: json.carrier, configured: json.configured })
      if (json.summary?.success) showToast(`تم إرسال ${json.summary.success} طلب بنجاح${json.summary.failed ? ` · فشل ${json.summary.failed}` : ''}`)
      else showToast(json.results?.[0]?.error || 'لم يتم إرسال أي طلب', 'error')
      await refreshAfterChange()
    } catch (e) {
      showToast('فشل الإرسال إلى شركة التوصيل', 'error')
    } finally {
      setShipping(false)
    }
  }

  async function openNotifications(o) {
    if (!o?.id) return
    setNotifyDialog({
      orderId: o.id,
      loading: true,
      error: '',
      data: null,
      templateKey: '',
      form: deliveryFormFromOrder(o),
      savingFields: false,
      sending: false,
    })
    try {
      const res = await api('/api/notifications?orderId=' + encodeURIComponent(o.id))
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.ok) {
        setNotifyDialog((prev) => (prev && prev.orderId === o.id ? { ...prev, loading: false, error: json.error || 'فشل تحميل إشعارات الطلب.' } : prev))
        return
      }
      setNotifyDialog((prev) => (prev && prev.orderId === o.id ? {
        ...prev,
        loading: false,
        data: json,
        templateKey: prev.templateKey && json.previews?.[prev.templateKey] ? prev.templateKey : (json.suggestedTemplate || 'home_delivery'),
        form: deliveryFormFromOrder(json.order || o),
      } : prev))
    } catch (e) {
      setNotifyDialog((prev) => (prev && prev.orderId === o.id ? { ...prev, loading: false, error: 'فشل الاتصال بالخادم.' } : prev))
    }
  }

  async function reloadNotifications(orderId, preferredTemplate = null) {
    try {
      const res = await api('/api/notifications?orderId=' + encodeURIComponent(orderId))
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.ok) return null
      if (json.order) replaceOrder(json.order)
      setNotifyDialog((prev) => {
        if (!prev || prev.orderId !== orderId) return prev
        const nextTemplate = preferredTemplate && json.previews?.[preferredTemplate]
          ? preferredTemplate
          : (prev.templateKey && json.previews?.[prev.templateKey] ? prev.templateKey : (json.suggestedTemplate || 'home_delivery'))
        return {
          ...prev,
          loading: false,
          error: '',
          data: json,
          templateKey: nextTemplate,
          form: deliveryFormFromOrder(json.order || prev.data?.order || {}),
        }
      })
      return json
    } catch (e) {
      return null
    }
  }

  async function saveDeliveryFields() {
    const dialog = notifyDialog
    if (!dialog || dialog.savingFields) return
    setNotifyDialog((prev) => ({ ...prev, savingFields: true }))
    try {
      const res = await api('/api/orders', {
        method: 'PATCH',
        body: JSON.stringify({
          id: dialog.orderId,
          delivery_type: dialog.form.delivery_type,
          office_name: dialog.form.office_name,
          office_address: dialog.form.office_address,
          office_maps_url: dialog.form.office_maps_url,
          driver_name: dialog.form.driver_name,
          driver_phone: dialog.form.driver_phone,
          whatsapp_opt_in: dialog.form.whatsapp_opt_in,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) { showToast(json.error || 'فشل حفظ بيانات التوصيل.', 'error'); return }
      if (json.order) replaceOrder(json.order)
      showToast('تم حفظ بيانات التوصيل')
      await reloadNotifications(dialog.orderId)
    } catch (e) {
      showToast('فشل حفظ بيانات التوصيل.', 'error')
    } finally {
      setNotifyDialog((prev) => (prev && prev.orderId === dialog.orderId ? { ...prev, savingFields: false } : prev))
    }
  }

  async function sendNotification(resend = false) {
    const dialog = notifyDialog
    if (!dialog || dialog.sending || !dialog.data) return
    const preview = dialog.data.previews?.[dialog.templateKey]
    if (!preview) { showToast('اختر القالب أولًا.', 'error'); return }
    if (!preview.consent) { showToast('العميل لم يوافق على استقبال تحديثات واتساب.', 'error'); return }
    const provider = dialog.data.settings?.provider || 'manual'
    if (provider === 'manual') {
      if (!preview.waUrl) { showToast('رقم هاتف العميل غير صحيح.', 'error'); return }
      window.open(preview.waUrl, '_blank', 'noopener,noreferrer')
    }
    setNotifyDialog((prev) => ({ ...prev, sending: true }))
    try {
      const body = provider === 'manual'
        ? { orderId: dialog.orderId, templateKey: dialog.templateKey, markManualSent: true, resend }
        : { orderId: dialog.orderId, templateKey: dialog.templateKey, resend }
      const res = await api('/api/notifications/send', { method: 'POST', body: JSON.stringify(body) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.ok) {
        showToast(json.error || 'فشل إرسال الرسالة.', 'error')
        await reloadNotifications(dialog.orderId)
        return
      }
      showToast(provider === 'manual' ? (resend ? 'تم تسجيل إعادة الإرسال يدويًا' : 'تم تسجيل الرسالة كمرسلة يدويًا') : 'تم إرسال الرسالة عبر واتساب')
      await reloadNotifications(dialog.orderId)
    } catch (e) {
      showToast('فشل إرسال الرسالة.', 'error')
    } finally {
      setNotifyDialog((prev) => (prev && prev.orderId === dialog.orderId ? { ...prev, sending: false } : prev))
    }
  }

  async function printLabel(o) {
    setBusyIds((prev) => [...new Set([...prev, o.id])])
    try {
      const res = await api('/api/shipping/label?orderId=' + encodeURIComponent(o.id))
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.ok || (!json.url && !json.pdfBase64)) {
        showToast(json.error || 'طباعة الملصق غير متاحة.', 'error')
        return
      }
      if (json.url) {
        window.open(json.url, '_blank', 'noopener,noreferrer')
      } else {
        const binary = atob(json.pdfBase64)
        const bytes = new Uint8Array(binary.length)
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
        const blob = new Blob([bytes], { type: json.contentType || 'application/pdf' })
        const blobUrl = URL.createObjectURL(blob)
        window.open(blobUrl, '_blank', 'noopener,noreferrer')
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60000)
      }
    } catch (e) {
      showToast('فشل جلب ملصق الشحن.', 'error')
    } finally {
      setBusyIds((prev) => prev.filter((id) => id !== o.id))
    }
  }

  async function deleteOrders(ids, label) {
    const list = Array.from(new Set(ids || [])).filter(Boolean)
    if (!list.length) { showToast('لا توجد طلبات محددة', 'error'); return }
    const ok = window.confirm(`${label}\nسيتم حذف ${list.length} طلب نهائيًا مع عناصره. لا يمكن التراجع.`)
    if (!ok) return
    setDeleting(true)
    try {
      const res = await api('/api/orders', { method: 'DELETE', body: JSON.stringify({ ids: list }) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) { showToast(json.error || 'فشل حذف الطلبات', 'error'); return }
      showToast(`تم حذف ${json.deleted ?? list.length} طلب`)
      setLastExport((prev) => {
        if (!prev) return prev
        const remaining = prev.ids.filter((id) => !list.includes(id))
        return remaining.length ? { ...prev, ids: remaining } : null
      })
      setSelected([])
      await loadOrders(filters, debouncedQ)
      await loadLogs()
    } catch (e) {
      showToast('فشل حذف الطلبات', 'error')
    } finally {
      setDeleting(false)
    }
  }

  async function exportExcel() {
    if (exporting) return
    const ids = selected.length ? selected : orderIds
    if (!ids.length) { showToast('لا توجد طلبات للتصدير', 'error'); return }
    setExporting(true)
    try {
      const res = await api('/api/orders/export', { method: 'POST', body: JSON.stringify({ ids }) })
      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        showToast(json.error || 'فشل تصدير الطلبات', 'error')
        return
      }
      const blob = await res.blob()
      const cd = res.headers.get('Content-Disposition') || ''
      const match = cd.match(/filename="([^"]+)"/)
      const filename = match ? match[1] : 'skinova-orders.xlsx'
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
      const exportedIds = ids.slice()
      setLastExport({ ids: exportedIds, filename })
      const count = res.headers.get('X-Exported-Count') || String(exportedIds.length)
      showToast(`تم تصدير ${count} طلب إلى ${filename}`)
    } catch (e) {
      showToast('فشل تصدير الطلبات', 'error')
    } finally {
      setExporting(false)
    }
  }

  const counts = stats.counts || {}
  const selectedConfirmed = selected.filter((id) => orders.find((o) => o.id === id)?.status === 'confirmed')
  const failedResults = (shipResults?.results || []).filter((r) => !r.ok && r.code !== 'ALREADY_SENT')

  return (
    <>
      <div className="admin-topbar">
        <div>
          <h1 className="admin-title">الطلبات</h1>
          <p className="admin-sub">دورة الطلب: جديد ← مؤكد ← جاهز للإرسال ← تم الشحن ← تم التسليم. أرسل الطلبات المؤكدة إلى شركة التوصيل وتابع حالتها.</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => { refreshAfterChange() }} disabled={loading || shipping}>
            {loading ? 'جارٍ التحديث...' : 'تحديث'}
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={refreshAllInTransit} disabled={shipping || loading}>
            🔄 تحديث الحالات
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={exportExcel} disabled={exporting || !orderIds.length}>
            {exporting ? 'جارٍ التصدير...' : `⬇ تصدير إلى Excel (${selected.length || orderIds.length})`}
          </button>
        </div>
      </div>

      {/* Stat cards */}
      <div className="stat-grid mb-4">
        <div className="stat-card">
          <span className="stat-label">طلبات اليوم</span>
          <strong className="stat-value">{stats.todayCount}</strong>
          <span className="stat-hint">إجمالي الطلبات: {stats.total}</span>
        </div>
        <div className="stat-card stat-purple">
          <span className="stat-label">إيرادات الطلبات المسلّمة</span>
          <strong className="stat-value"><PriceText value={stats.revenue} /></strong>
          <span className="stat-hint">الطلبات المسلّمة فقط (مثل صفحة المحاسبة)</span>
        </div>
        <div className="stat-card stat-pink">
          <span className="stat-label">طلبات جديدة</span>
          <strong className="stat-value">{stats.pending}</strong>
          <span className="stat-hint">بانتظار التأكيد</span>
        </div>
      </div>

      {/* Status chips + filters */}
      <div className="admin-card mb-4">
        <div className="status-chips">
          <button type="button" className={`status-chip ${filters.status === '' ? 'active' : ''}`} onClick={() => setFilter('status', '')}>
            الكل <b>{stats.total}</b>
          </button>
          {ORDER_STATUSES.map((s) => {
            const meta = ORDER_STATUS_META[s]
            return (
              <button
                key={s}
                type="button"
                className={`status-chip ${meta.cls} ${filters.status === s ? 'active' : ''}`}
                onClick={() => setFilter('status', filters.status === s ? '' : s)}
              >
                {meta.label} <b>{counts[s] ?? 0}</b>
              </button>
            )
          })}
        </div>
        <div className="orders-filters" style={{ marginTop: 12 }}>
          <div className="field">
            <label htmlFor="fo-from">من تاريخ</label>
            <input id="fo-from" type="date" value={filters.from} onChange={(e) => setFilter('from', e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="fo-to">إلى تاريخ</label>
            <input id="fo-to" type="date" value={filters.to} onChange={(e) => setFilter('to', e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="fo-status">الحالة</label>
            <select id="fo-status" value={filters.status} onChange={(e) => setFilter('status', e.target.value)}>
              <option value="">كل الحالات</option>
              {ORDER_STATUSES.map((value) => (
                <option key={value} value={value}>{ORDER_STATUS_META[value].label}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="fo-wilaya">الولاية</label>
            <select id="fo-wilaya" value={filters.wilaya} onChange={(e) => setFilter('wilaya', e.target.value)}>
              <option value="">كل الولايات</option>
              {WILAYAS.map((w) => <option key={w.id} value={w.name}>{w.id} — {w.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="fo-q">بحث (الاسم / الهاتف)</label>
            <input id="fo-q" type="search" value={filters.q} onChange={(e) => setFilter('q', e.target.value)} placeholder="اسم العميل أو رقم الهاتف" />
          </div>
          <div className="field">
            <label htmlFor="fo-kind">نوع الطلب</label>
            <select id="fo-kind" value={filters.kind} onChange={(e) => setFilter('kind', e.target.value)}>
              <option value="all">الكل</option>
              <option value="product">منتجات</option>
              <option value="offer">باقات / عروض</option>
            </select>
          </div>
        </div>
        <div className="flex gap-2 flex-wrap items-center" style={{ marginTop: 6 }}>
          {hasActiveFilter(filters) && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFilters(EMPTY_FILTERS)}>مسح الفلاتر</button>
          )}
          <span className="text-xs muted">{orders.length} طلب مطابق</span>
          {carrier && (
            <span className="text-xs muted">
              شركة التوصيل: <b>{carrier.name}</b>
              {!carrier.configured ? ' — API غير مربوط بعد (وضع يدوي)' : carrier.manual ? ' — وضع يدوي' : ' — API مربوط'}
            </span>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="orders-actions mb-4">
        <label className="check-label">
          <input type="checkbox" checked={allSelected} onChange={toggleAll} disabled={!orderIds.length} />
          <span>تحديد الكل ({orderIds.length})</span>
        </label>
        <div className="flex gap-2 flex-wrap">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!selectedConfirmed.length || shipping}
            onClick={() => openShipDialog(selectedConfirmed, 'إرسال الطلبات المؤكدة المحددة إلى شركة التوصيل')}
            title="يتم إرسال الطلبات المؤكدة فقط"
          >
            📤 إرسال المحدد المؤكد ({selectedConfirmed.length}) إلى شركة التوصيل
          </button>
          <button type="button" className="btn btn-danger btn-sm" disabled={!selected.length || deleting} onClick={() => deleteOrders(selected, 'حذف الطلبات المحددة')}>
            🗑 حذف المحدد ({selected.length})
          </button>
          <button type="button" className="btn btn-danger btn-sm" disabled={!orderIds.length || deleting} onClick={() => deleteOrders(orderIds, 'حذف كل الطلبات المطابقة للفلاتر الحالية')}>
            🗑 حذف كل النتائج ({orderIds.length})
          </button>
          {lastExport && lastExport.ids.length > 0 && (
            <button type="button" className="btn btn-danger btn-sm" disabled={deleting} onClick={() => deleteOrders(lastExport.ids, `حذف الطلبات المصدّرة (${lastExport.filename})`)}>
              🗑 حذف الطلبات المصدّرة ({lastExport.ids.length})
            </button>
          )}
        </div>
      </div>

      {/* Bulk send results */}
      {shipResults && (
        <div className="admin-card mb-4">
          <div className="flex items-center justify-between mb-2" style={{ flexWrap: 'wrap', gap: 8 }}>
            <strong>نتيجة الإرسال إلى شركة التوصيل</strong>
            <div className="flex gap-2 flex-wrap items-center">
              <span className="text-xs muted">
                نجح {shipResults.summary?.success || 0} · فشل {shipResults.summary?.failed || 0}
              </span>
              {failedResults.length > 0 && (
                <button type="button" className="btn btn-outline btn-sm" disabled={shipping} onClick={() => openShipDialog(failedResults.map((r) => r.id), 'إعادة محاولة إرسال الطلبات الفاشلة')}>
                  ↻ إعادة المحاولة للفاشلة ({failedResults.length})
                </button>
              )}
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShipResults(null)}>إغلاق</button>
            </div>
          </div>
          <div className="ship-results">
            {shipResults.results.map((r) => (
              <div key={r.id} className={`ship-result ${r.ok ? 'ok' : 'fail'}`}>
                <span dir="ltr">{r.orderNumber}</span>
                <span>{r.ok ? (r.manual ? 'جاهز للإرسال (وضع يدوي)' : `تم الإرسال${r.trackingNumber ? ` — تتبع: ${r.trackingNumber}` : ''}`) : (r.error || 'فشل')}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && <div className="admin-card mb-4 text-sm" style={{ color: 'var(--danger)' }}>{error}</div>}

      {loading && !orders.length ? (
        <div className="space-y">
          <div className="skeleton" style={{ height: 64, borderRadius: 16 }} />
          <div className="skeleton" style={{ height: 64, borderRadius: 16 }} />
        </div>
      ) : !orders.length && !error ? (
        <div className="empty-state">
          <div className="cart-empty-icon" aria-hidden="true">📦</div>
          <h3>{hasActiveFilter(filters) ? 'لا توجد طلبات مطابقة' : 'لا توجد طلبات بعد'}</h3>
          <p className="text-sm">{hasActiveFilter(filters) ? 'جرّب تغيير الفلاتر أو مسحها.' : 'ستظهر الطلبات الجديدة هنا تلقائيًا.'}</p>
        </div>
      ) : orders.length > 0 && (
        <div className="table-wrap orders-table-wrap">
          <table className="table orders-table">
            <thead>
              <tr>
                <th className="col-check">
                  <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="تحديد كل الطلبات" />
                </th>
                <th>الطلب</th>
                <th>العميل</th>
                <th>المنتجات</th>
                <th>المجموع</th>
                <th>المصدر</th>
                <th>الحالة / الشحن</th>
                <th>إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const items = Array.isArray(o.items) ? o.items : []
                const meta = ORDER_STATUS_META[o.status] || ORDER_STATUS_META.new
                const busy = busyIds.includes(o.id)
                const history = Array.isArray(o.status_history) ? o.status_history : []
                const hasTracking = Boolean(o.tracking_number || o.carrier_reference)
                return (
                  <tr key={o.id} className={selected.includes(o.id) ? 'row-selected' : ''}>
                    <td className="col-check">
                      <input type="checkbox" checked={selected.includes(o.id)} onChange={() => toggleOne(o.id)} aria-label={`تحديد الطلب ${o.order_number}`} />
                    </td>
                    <td dir="ltr" style={{ whiteSpace: 'nowrap', textAlign: 'start' }}>
                      <strong>{o.order_number}</strong>
                      <div className="text-xs muted">{fmtDate(o.created_at)}</div>
                    </td>
                    <td>
                      <strong style={{ fontSize: 13 }}>{o.customer_name}</strong>
                      <div className="text-xs muted" dir="ltr" style={{ textAlign: 'start' }}>{o.phone_number}</div>
                      <div className="text-xs muted">{o.wilaya}{o.commune ? ` · ${o.commune}` : ''}</div>
                      {o.address && <div className="text-xs muted" style={{ maxWidth: 220 }}>{o.address}</div>}
                      <div className="text-xs muted">{o.delivery_method === 'stopdesk' ? `مكتب: ${o.desk || '—'}` : 'توصيل للمنزل'}</div>
                    </td>
                    <td>
                      {items.map((it, i) => (
                        <div key={i} className="text-xs" style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                          <span className={`badge ${lineKind(it, o) === 'offer' ? 'badge-sale' : 'badge'}`}>{lineKind(it, o) === 'offer' ? 'باقة' : 'منتج'}</span>
                          <span>{it.name} ×{it.quantity}</span>
                        </div>
                      ))}
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <strong><PriceText value={o.total_price} /></strong>
                      <div className="text-xs muted">توصيل <PriceText value={o.delivery_price} /></div>
                      {o.product_cost_total > 0 && <div className="text-xs muted">تكلفة <PriceText value={o.product_cost_total} /></div>}
                    </td>
                    <td className="text-xs">
                      {(o.utm_source || o.fbclid) ? (
                        <>{o.utm_source || 'meta'}<div className="muted">{o.utm_campaign || o.fbclid}</div></>
                      ) : <span className="muted">مباشر</span>}
                    </td>
                    <td style={{ minWidth: 210 }}>
                      <select
                        className={`status-select ${meta.cls}`}
                        value={o.status}
                        onChange={(e) => updateOrderStatus(o.id, e.target.value)}
                        aria-label={`حالة الطلب ${o.order_number}`}
                      >
                        {ORDER_STATUSES.map((value) => (
                          <option key={value} value={value}>{ORDER_STATUS_META[value].label}</option>
                        ))}
                      </select>
                      <div style={{ marginTop: 6, display: 'grid', gap: 3 }}>
                        {o.tracking_number && (
                          <div className="text-xs" dir="ltr" style={{ textAlign: 'start' }}>
                            🔢 {o.carrier_tracking_url ? (
                              <a href={o.carrier_tracking_url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--brand-purple)', fontWeight: 700, textDecoration: 'underline' }}>{o.tracking_number}</a>
                            ) : <strong>{o.tracking_number}</strong>}
                          </div>
                        )}
                        {o.carrier_status && <div className="text-xs muted">حالة الشركة: {o.carrier_status}</div>}
                        {o.carrier_reference && <div className="text-xs muted">مرجع: <span dir="ltr">{o.carrier_reference}</span></div>}
                        {o.shipped_at && <div className="text-xs muted">أُرسل: {fmtDate(o.shipped_at)}</div>}
                        {o.delivered_at && <div className="text-xs muted">سُلّم: {fmtDate(o.delivered_at)}</div>}
                        {o.carrier_delivery_fee != null && <div className="text-xs muted">رسوم الشركة: <PriceText value={o.carrier_delivery_fee} /></div>}
                        {o.carrier_return_fee != null && <div className="text-xs muted">رسوم إرجاع: <PriceText value={o.carrier_return_fee} /></div>}
                        {o.shipment_error && <div className="text-xs" style={{ color: 'var(--danger)' }}>⚠ {o.shipment_error}</div>}
                        {history.length > 0 && (
                          <button type="button" className="btn btn-ghost btn-sm" style={{ padding: '2px 6px', fontSize: 11 }} onClick={() => setHistoryOpen(historyOpen === o.id ? null : o.id)}>
                            📜 السجل ({history.length})
                          </button>
                        )}
                        {historyOpen === o.id && (
                          <ul className="history-list">
                            {history.slice().reverse().map((h, i) => (
                              <li key={i}>
                                <b>{ORDER_STATUS_META[h.to]?.label || h.to}</b> — {h.by || '—'}
                                <div className="muted">{fmtDate(h.at)}{h.note ? ` · ${h.note}` : ''}</div>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="row-actions">
                        {o.status === 'new' && (
                          <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => confirmOrder(o)}>✅ تأكيد</button>
                        )}
                        {o.status === 'confirmed' && (
                          <button type="button" className="btn btn-primary btn-sm" disabled={shipping} onClick={() => openShipDialog([o.id], `إرسال الطلب ${o.order_number} إلى شركة التوصيل`)}>
                            📤 إرسال للشركة
                          </button>
                        )}
                        {hasTracking && (
                          <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => refreshOrderStatus(o)}>
                            🔄 تحديث الحالة
                          </button>
                        )}
                        {hasTracking && (
                          <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => printLabel(o)}>
                            🖨 ملصق
                          </button>
                        )}
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => openNotifications(o)}>
                          🔔 إشعارات العميل
                        </button>
                        <button
                          type="button"
                          className="icon-danger"
                          title="حذف الطلب"
                          aria-label={`حذف الطلب ${o.order_number}`}
                          disabled={deleting}
                          onClick={() => deleteOrders([o.id], `حذف الطلب ${o.order_number}`)}
                        >
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13" /></svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Edit product text before sending to carrier */}
      {shipDialog && (
        <div
          role="dialog"
          aria-modal="true"
          style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(31, 18, 53, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
          onClick={() => { if (!shipping) setShipDialog(null) }}
        >
          <div className="admin-card" style={{ width: 'min(640px, 100%)', maxHeight: '85vh', overflowY: 'auto', margin: 0 }} onClick={(e) => e.stopPropagation()}>
            <strong style={{ fontSize: 15 }}>تأكيد الإرسال إلى شركة التوصيل</strong>
            <p className="text-xs muted mt-1">{shipDialog.title} — عدّل أسماء المنتجات المرسلة إلى Delivery Express ثم اضغط إرسال.</p>
            {shipDialog.ids.map((id) => {
              const order = orders.find((o) => o.id === id)
              return (
                <div key={id} className="field" style={{ marginTop: 12 }}>
                  <label htmlFor={`ship-label-${id}`}>
                    الطلب <span dir="ltr">{order?.order_number || id}</span> — المنتجات المرسلة
                  </label>
                  <textarea
                    id={`ship-label-${id}`}
                    rows={2}
                    maxLength={255}
                    value={shipDialog.labels[id] || ''}
                    onChange={(e) => setShipDialog((prev) => ({ ...prev, labels: { ...prev.labels, [id]: e.target.value } }))}
                    placeholder="مثال: Arencia + Medicube"
                  />
                  <span className="text-xs muted">{String(shipDialog.labels[id] || '').length}/255</span>
                </div>
              )
            })}
            <div className="flex gap-2 flex-wrap mt-4">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={shipping}
                onClick={() => {
                  const current = shipDialog
                  setShipDialog(null)
                  sendToCarrier(current.ids, current.labels)
                }}
              >
                {shipping ? 'جارٍ الإرسال...' : `📤 إرسال (${shipDialog.ids.length})`}
              </button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={shipping} onClick={() => setShipDialog(null)}>إلغاء</button>
            </div>
          </div>
        </div>
      )}

      {/* Customer WhatsApp notifications block */}
      {notifyDialog && (
        <div
          role="dialog"
          aria-modal="true"
          style={{ position: 'fixed', inset: 0, zIndex: 105, background: 'rgba(31, 18, 53, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
          onClick={() => { if (!notifyDialog.sending && !notifyDialog.savingFields) setNotifyDialog(null) }}
        >
          <div className="admin-card" style={{ width: 'min(760px, 100%)', maxHeight: '88vh', overflowY: 'auto', margin: 0 }} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-2" style={{ flexWrap: 'wrap' }}>
              <div>
                <strong style={{ fontSize: 15 }}>🔔 إشعارات العميل — واتساب</strong>
                <div className="text-xs muted" dir="ltr" style={{ textAlign: 'start' }}>
                  {notifyDialog.data?.order?.order_number || orders.find((o) => o.id === notifyDialog.orderId)?.order_number || notifyDialog.orderId}
                </div>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" disabled={notifyDialog.sending || notifyDialog.savingFields} onClick={() => setNotifyDialog(null)}>إغلاق</button>
            </div>

            {notifyDialog.loading ? (
              <p className="text-sm muted mt-4">جارٍ التحميل...</p>
            ) : notifyDialog.error ? (
              <p className="text-sm mt-4" style={{ color: 'var(--danger)' }}>{notifyDialog.error}</p>
            ) : notifyDialog.data && (() => {
              const data = notifyDialog.data
              const order = data.order
              const preview = data.previews?.[notifyDialog.templateKey]
              const notifications = Array.isArray(data.notifications) ? data.notifications : []
              const alreadySent = notifications.some((n) => n.template_key === notifyDialog.templateKey && n.status === 'sent')
              const provider = data.settings?.provider || 'manual'
              const cloud = data.providerStatus?.cloud || null
              return (
                <>
                  <div className="text-xs muted mt-3" style={{ lineHeight: 1.9 }}>
                    <div>المزوّد: <b>{provider === 'cloud_api' ? 'WhatsApp Cloud API' : 'يدوي (wa.me)'}</b>{provider === 'manual' ? ' — يفتح واتساب من الحساب المسجّل على جهازك. استخدم الرقم 213772627280.' : ` — الحالة: ${cloud?.configured ? 'مفعّل' : 'غير مفعّل (أكمل متغيرات البيئة)'}`}</div>
                    <div>موافقة العميل على واتساب: <b style={{ color: order.whatsapp_opt_in ? 'var(--success, #15803D)' : 'var(--danger)' }}>{order.whatsapp_opt_in ? 'موافق' : 'غير موافق — لا يمكن الإرسال'}</b></div>
                  </div>

                  <div className="mt-4" style={{ paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                    <strong style={{ fontSize: 13 }}>بيانات التوصيل (تُحدَّث تلقائيًا من شركة التوصيل، أو عدّلها يدويًا)</strong>
                    <div className="admin-grid cols-2 mt-2">
                      <div className="field" style={{ margin: 0 }}>
                        <label htmlFor={`nd-type-${order.id}`}>نوع التوصيل</label>
                        <select id={`nd-type-${order.id}`} value={notifyDialog.form.delivery_type} onChange={(e) => setNotifyDialog((prev) => ({ ...prev, form: { ...prev.form, delivery_type: e.target.value } }))}>
                          <option value="home">إلى المنزل</option>
                          <option value="office">مكتب الاستلام</option>
                        </select>
                      </div>
                      <div className="field" style={{ margin: 0 }}>
                        <label htmlFor={`nd-opt-${order.id}`}>موافقة واتساب</label>
                        <label className="check-label" style={{ minHeight: 42 }}>
                          <input type="checkbox" checked={notifyDialog.form.whatsapp_opt_in} onChange={(e) => setNotifyDialog((prev) => ({ ...prev, form: { ...prev.form, whatsapp_opt_in: e.target.checked } }))} />
                          <span>العميل يوافق على التحديثات</span>
                        </label>
                      </div>
                      <div className="field" style={{ margin: 0 }}>
                        <label htmlFor={`nd-office-name-${order.id}`}>اسم المكتب</label>
                        <input id={`nd-office-name-${order.id}`} value={notifyDialog.form.office_name} onChange={(e) => setNotifyDialog((prev) => ({ ...prev, form: { ...prev.form, office_name: e.target.value } }))} />
                      </div>
                      <div className="field" style={{ margin: 0 }}>
                        <label htmlFor={`nd-office-addr-${order.id}`}>عنوان المكتب</label>
                        <input id={`nd-office-addr-${order.id}`} value={notifyDialog.form.office_address} onChange={(e) => setNotifyDialog((prev) => ({ ...prev, form: { ...prev.form, office_address: e.target.value } }))} />
                      </div>
                      <div className="field" style={{ margin: 0 }}>
                        <label htmlFor={`nd-office-map-${order.id}`}>رابط موقع المكتب</label>
                        <input id={`nd-office-map-${order.id}`} dir="ltr" value={notifyDialog.form.office_maps_url} onChange={(e) => setNotifyDialog((prev) => ({ ...prev, form: { ...prev.form, office_maps_url: e.target.value } }))} placeholder="https://maps.google.com/?q=..." />
                      </div>
                      <div className="field" style={{ margin: 0 }}>
                        <label htmlFor={`nd-driver-name-${order.id}`}>اسم عامل التوصيل</label>
                        <input id={`nd-driver-name-${order.id}`} value={notifyDialog.form.driver_name} onChange={(e) => setNotifyDialog((prev) => ({ ...prev, form: { ...prev.form, driver_name: e.target.value } }))} />
                      </div>
                      <div className="field" style={{ margin: 0 }}>
                        <label htmlFor={`nd-driver-phone-${order.id}`}>هاتف عامل التوصيل</label>
                        <input id={`nd-driver-phone-${order.id}`} dir="ltr" value={notifyDialog.form.driver_phone} onChange={(e) => setNotifyDialog((prev) => ({ ...prev, form: { ...prev.form, driver_phone: e.target.value } }))} />
                      </div>
                    </div>
                    <button type="button" className="btn btn-outline btn-sm mt-2" onClick={saveDeliveryFields} disabled={notifyDialog.savingFields || notifyDialog.sending}>
                      {notifyDialog.savingFields ? 'جارٍ الحفظ...' : '💾 حفظ بيانات التوصيل'}
                    </button>
                  </div>

                  <div className="mt-4" style={{ paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                    <div className="field" style={{ margin: 0 }}>
                      <label htmlFor={`nd-template-${order.id}`}>القالب / الرسالة</label>
                      <select id={`nd-template-${order.id}`} value={notifyDialog.templateKey} onChange={(e) => setNotifyDialog((prev) => ({ ...prev, templateKey: e.target.value }))}>
                        {(data.settings?.templates || []).map((tpl) => (
                          <option key={tpl.key} value={tpl.key}>{tpl.name}</option>
                        ))}
                      </select>
                    </div>
                    {preview?.missingFields?.length > 0 && (
                      <p className="text-xs mt-2" style={{ color: 'var(--danger)' }}>حقول ناقصة: {preview.missingFields.join('، ')}</p>
                    )}
                    {preview?.message && (
                      <pre dir="auto" style={{ marginTop: 10, whiteSpace: 'pre-wrap', background: 'var(--bg-lavender)', padding: 12, borderRadius: 12, fontSize: 13, lineHeight: 1.9 }}>{preview.message}</pre>
                    )}
                    <div className="flex gap-2 flex-wrap mt-3">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={notifyDialog.sending || !preview || !order.whatsapp_opt_in}
                        onClick={() => sendNotification(alreadySent)}
                      >
                        {notifyDialog.sending ? 'جارٍ الإرسال...' : alreadySent ? '↻ إعادة الإرسال عبر واتساب' : (provider === 'manual' ? '📲 إرسال عبر واتساب' : '📤 إرسال عبر واتساب')}
                      </button>
                    </div>
                    <p className="text-xs muted mt-2">إذا عدّلت بيانات التوصيل، اضغط «حفظ بيانات التوصيل» أولًا ثم أرسل.</p>
                  </div>

                  <div className="mt-4" style={{ paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                    <strong style={{ fontSize: 13 }}>سجل الرسائل ({notifications.length})</strong>
                    {notifications.length === 0 ? (
                      <p className="text-xs muted mt-2">لا توجد رسائل لهذا الطلب بعد.</p>
                    ) : (
                      <div className="mt-2" style={{ display: 'grid', gap: 8 }}>
                        {notifications.map((n) => {
                          const statusLabel = n.status === 'sent' ? 'تم الإرسال' : n.status === 'failed' ? 'فشل' : n.status === 'skipped' ? 'تم التخطي' : 'قيد الانتظار'
                          const color = n.status === 'sent' ? 'var(--success, #15803D)' : n.status === 'failed' ? 'var(--danger)' : n.status === 'skipped' ? 'var(--warning, #B45309)' : 'var(--muted, #6B7280)'
                          return (
                            <div key={n.id} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '8px 10px', fontSize: 12 }}>
                              <div className="flex items-center justify-between gap-2" style={{ flexWrap: 'wrap' }}>
                                <b style={{ color }}>{statusLabel}</b>
                                <span className="muted">{fmtDate(n.sent_at || n.created_at)} · {n.provider || '—'} · {n.template_key}</span>
                              </div>
                              {n.error && <div style={{ color: 'var(--danger)', marginTop: 4 }}>⚠ {n.error}</div>}
                              {n.message_text && <div dir="auto" style={{ whiteSpace: 'pre-wrap', marginTop: 6, lineHeight: 1.8 }}>{n.message_text}</div>}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </>
              )
            })()}
          </div>
        </div>
      )}

      {/* Shipping logs + status map */}
      <div className="admin-card mt-6">
        <div className="flex items-center justify-between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <strong>سجل أخطاء وعمليات الشحن</strong>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowLogs((v) => !v)}>
            {showLogs ? 'إخفاء' : `عرض (${logs.length})`}
          </button>
        </div>
        {showLogs && (
          <>
            {logs.length === 0 ? (
              <p className="text-xs muted mt-2">لا توجد عمليات شحن مسجّلة بعد. (يتطلب تطبيق ملف SQL الأخير)</p>
            ) : (
              <div className="table-wrap mt-3">
                <table className="table">
                  <thead>
                    <tr>
                      <th>الوقت</th>
                      <th>الطلب</th>
                      <th>العملية</th>
                      <th>النتيجة</th>
                      <th>الرسالة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((l) => (
                      <tr key={l.id}>
                        <td className="text-xs" dir="ltr">{fmtDate(l.created_at)}</td>
                        <td className="text-xs" dir="ltr">{l.order_number || '—'}</td>
                        <td className="text-xs">{l.action}</td>
                        <td className="text-xs" style={{ color: l.ok ? 'var(--success, #15803D)' : 'var(--danger)', fontWeight: 700 }}>{l.ok ? 'نجح' : 'فشل'}</td>
                        <td className="text-xs" style={{ maxWidth: 320 }}>{l.message || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {statusMap.length > 0 && (
              <details className="mt-4">
                <summary className="text-xs" style={{ cursor: 'pointer', fontWeight: 700 }}>جدول مطابقة حالات شركة التوصيل</summary>
                <div className="table-wrap mt-2">
                  <table className="table">
                    <thead><tr><th>حالة المتجر</th><th>قيم حالة شركة التوصيل</th></tr></thead>
                    <tbody>
                      {statusMap.map((row) => (
                        <tr key={row.storeStatus}>
                          <td className="text-xs"><b>{row.label}</b></td>
                          <td className="text-xs" dir="ltr" style={{ textAlign: 'start' }}>{row.carrierValues.join(', ')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}
          </>
        )}
      </div>
    </>
  )
}
