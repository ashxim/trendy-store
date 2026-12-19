'use client'

import { useCallback, useEffect, useState } from 'react'

const TRIGGER_LABELS = {
  shipped_office: 'وصول الطلب إلى مكتب الاستلام (Stop desk)',
  shipped_home: 'خرج الطلب للتوصيل إلى المنزل',
  confirmed: 'تأكيد الطلب',
  failed: 'فشل التسليم / لا إجابة',
  returned: 'إرجاع الطلب',
}

const VARIABLES = [
  '{customer_name}', '{order_number}', '{tracking_number}', '{total}',
  '{office_name}', '{office_address}', '{maps_link}',
  '{driver_name}', '{driver_phone}', '{store_name}',
]

function fmt(value) {
  if (!value) return ''
  try { return new Date(value).toLocaleString('en-GB') } catch (e) { return String(value) }
}

export default function AdminNotifications({ token, api, showToast }) {
  const [settings, setSettings] = useState(null)
  const [providerStatus, setProviderStatus] = useState(null)
  const [templates, setTemplates] = useState({})
  const [triggers, setTriggers] = useState({})
  const [provider, setProvider] = useState('manual')
  const [saving, setSaving] = useState(false)
  const [queue, setQueue] = useState([])
  const [queueLoading, setQueueLoading] = useState(false)
  const [sendingKey, setSendingKey] = useState('')
  const [testPhone, setTestPhone] = useState('')
  const [testTemplate, setTestTemplate] = useState('office_pickup')
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState(null)

  const applySettings = useCallback((s, ps) => {
    if (!s) return
    setSettings(s)
    setProviderStatus(ps || null)
    setProvider(s.provider || 'manual')
    const t = {}
    ;(s.templates || []).forEach((tpl) => { t[tpl.key] = tpl.body || '' })
    setTemplates(t)
    setTriggers(s.triggers || {})
  }, [])

  const loadSettings = useCallback(async () => {
    try {
      const res = await api('/api/notifications/settings')
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.ok) { showToast(json.error || 'فشل تحميل إعدادات الإشعارات.', 'error'); return }
      applySettings(json.settings, json.providerStatus)
    } catch (e) {
      showToast('فشل تحميل إعدادات الإشعارات.', 'error')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  const loadQueue = useCallback(async () => {
    setQueueLoading(true)
    try {
      const res = await api('/api/notifications/queue?limit=50')
      const json = await res.json().catch(() => ({}))
      if (json.ok) setQueue(Array.isArray(json.items) ? json.items : [])
      else if (json.error) showToast(json.error, 'error')
    } catch (e) {
      showToast('فشل تحميل قائمة الرسائل.', 'error')
    } finally {
      setQueueLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  useEffect(() => {
    if (!token) return
    loadSettings()
    loadQueue()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  async function saveAll(patch = {}) {
    if (saving) return
    setSaving(true)
    try {
      const payload = {
        provider,
        templates: Object.fromEntries(Object.entries(templates).map(([k, v]) => [k, { body: v }])),
        triggers,
        ...patch,
      }
      const res = await api('/api/notifications/settings', { method: 'PUT', body: JSON.stringify(payload) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.ok) { showToast(json.error || 'فشل حفظ الإعدادات.', 'error'); return }
      applySettings(json.settings, json.providerStatus)
      showToast('تم حفظ إعدادات الإشعارات')
      loadQueue()
    } catch (e) {
      showToast('فشل حفظ الإعدادات.', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function changeProvider(next) {
    setProvider(next)
    await saveAll({ provider: next })
  }

  async function sendTest() {
    if (testing) return
    if (!testPhone.trim()) { showToast('أدخل رقم الهاتف أولًا.', 'error'); return }
    setTesting(true)
    setTestResult(null)
    try {
      const res = await api('/api/notifications/test', {
        method: 'POST',
        body: JSON.stringify({ phone: testPhone.trim(), templateKey: testTemplate }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.ok) {
        setTestResult({ ok: false, message: json.error || 'فشل إرسال رسالة الاختبار.', content: json.messageContent || '' })
        showToast(json.error || 'فشل إرسال رسالة الاختبار.', 'error')
        return
      }
      if (json.manual && json.waUrl) {
        window.open(json.waUrl, '_blank', 'noopener,noreferrer')
        setTestResult({ ok: true, message: json.note || 'افتح واتساب وأرسل رسالة الاختبار.', content: json.message || '' })
      } else {
        setTestResult({ ok: true, message: json.message || 'تم إرسال رسالة الاختبار.', content: json.messageContent || '' })
      }
    } catch (e) {
      setTestResult({ ok: false, message: 'فشل الاتصال بالخادم.' })
    } finally {
      setTesting(false)
    }
  }

  async function sendQueueItem(item) {
    const key = `${item.orderId}:${item.templateKey}`
    if (sendingKey) return
    const currentProvider = effectiveProvider
    if (currentProvider === 'manual') {
      if (!item.waUrl) { showToast('رقم هاتف العميل غير صحيح.', 'error'); return }
      window.open(item.waUrl, '_blank', 'noopener,noreferrer')
    }
    setSendingKey(key)
    try {
      const body = currentProvider === 'manual'
        ? { orderId: item.orderId, templateKey: item.templateKey, markManualSent: true, resend: false, notificationId: item.notificationId || null }
        : { orderId: item.orderId, templateKey: item.templateKey, resend: Boolean(item.notificationId) }
      const res = await api('/api/notifications/send', { method: 'POST', body: JSON.stringify(body) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.ok) {
        showToast(json.error || 'فشل إرسال الرسالة.', 'error')
        return
      }
      showToast(currentProvider === 'manual' ? 'تم تسجيل الرسالة كمرسلة يدويًا' : 'تم إرسال الرسالة')
      await loadQueue()
    } catch (e) {
      showToast('فشل إرسال الرسالة.', 'error')
    } finally {
      setSendingKey('')
    }
  }

  const effectiveProvider = settings?.provider || provider
  const cloud = providerStatus?.cloud || null
  const templatesList = settings?.templates || []

  return (
    <>
      <div className="admin-topbar">
        <div>
          <h1 className="admin-title">إشعارات واتساب للعملاء</h1>
          <p className="admin-sub">قوالب الرسائل، المحفزات، المزوّد، وقائمة الرسائل الجاهزة للإرسال. رسائل الطلبات تُرسل من الرقم 213772627280 فقط.</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => { loadSettings(); loadQueue() }}>تحديث</button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => saveAll()} disabled={saving || !settings}>
            {saving ? 'جارٍ الحفظ...' : '💾 حفظ الإعدادات'}
          </button>
        </div>
      </div>

      {/* Provider */}
      <div className="admin-card mb-4">
        <h2 className="font-display" style={{ fontSize: 16 }}>مزوّد الإرسال</h2>
        <p className="text-xs muted mt-1">
          الحالي: <b>{effectiveProvider === 'cloud_api' ? 'WhatsApp Business Cloud API (Meta)' : 'يدوي (wa.me)'}</b>
          {settings?.providerSource === 'dashboard' ? ' — محدد من اللوحة' : settings?.providerSource === 'env' ? ' — من WHATSAPP_PROVIDER' : ' — الافتراضي'}
        </p>
        <div className="flex gap-2 flex-wrap mt-3">
          <button type="button" className={`btn btn-sm ${provider === 'manual' ? 'btn-primary' : 'btn-outline'}`} onClick={() => changeProvider('manual')} disabled={saving}>يدوي (wa.me)</button>
          <button type="button" className={`btn btn-sm ${provider === 'cloud_api' ? 'btn-primary' : 'btn-outline'}`} onClick={() => changeProvider('cloud_api')} disabled={saving}>WhatsApp Cloud API</button>
        </div>
        <div className="text-xs muted mt-3" style={{ lineHeight: 1.9 }}>
          {effectiveProvider === 'manual' ? (
            <p>الوضع اليدوي: زر الإرسال يفتح wa.me بالرسالة جاهزة. تُرسل من حساب واتساب المسجّل على الجهاز الذي تستخدمه. لتكون الرسالة من 0772627280 يجب أن يكون هذا الرقم هو المسجّل هناك.</p>
          ) : (
            <div>
              <div>حالة Cloud API: <b style={{ color: cloud?.configured ? 'var(--success, #15803D)' : 'var(--danger)' }}>{cloud?.configured ? 'مفعّل' : 'غير مفعّل'}</b></div>
              <div>Token: {cloud?.hasToken ? 'موجود' : 'ناقص'} · Phone Number ID: {cloud?.hasPhoneNumberId ? 'موجود' : 'ناقص'} · Business Account ID: {cloud?.hasBusinessAccountId ? 'موجود' : 'ناقص'}</div>
              <div>App Secret: {cloud?.hasAppSecret ? 'موجود' : 'ناقص'} · Webhook Verify Token: {cloud?.hasVerifyToken ? 'موجود' : 'ناقص'} · Sender Number: {cloud?.hasSenderNumber ? 'مضبوط' : 'ناقص'}</div>
              <div>Webhook: <span dir="ltr">/api/notifications/webhook</span></div>
              {!cloud?.configured && <p style={{ color: 'var(--danger)' }}>أكمل متغيرات البيئة في Vercel قبل استخدام Cloud API.</p>}
            </div>
          )}
        </div>
      </div>

      {/* Queue */}
      <div className="admin-card mb-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="font-display" style={{ fontSize: 16 }}>قائمة الرسائل للإرسال ({queue.length})</h2>
          <button type="button" className="btn btn-outline btn-sm" onClick={loadQueue} disabled={queueLoading}>{queueLoading ? 'جارٍ التحميل...' : 'تحديث القائمة'}</button>
        </div>
        <p className="text-xs muted mt-1">رسائل قيد الانتظار أو طلبات حالتها تستوجب إشعارًا ولم يُرسل لها شيء بعد. اضغط إرسال لإرسالها.</p>
        {!queue.length ? (
          <p className="text-sm muted mt-3">{queueLoading ? 'جارٍ التحميل...' : 'لا توجد رسائل معلّقة حاليًا.'}</p>
        ) : (
          <div className="table-wrap mt-3">
            <table className="table">
              <thead>
                <tr>
                  <th>الطلب</th>
                  <th>العميل</th>
                  <th>القالب</th>
                  <th>الرسالة</th>
                  <th>إجراء</th>
                </tr>
              </thead>
              <tbody>
                {queue.map((item) => {
                  const key = `${item.orderId}:${item.templateKey}`
                  return (
                    <tr key={key}>
                      <td className="text-xs" dir="ltr" style={{ textAlign: 'start', fontWeight: 700 }}>{item.orderNumber}</td>
                      <td className="text-xs">
                        <div>{item.customerName || '—'}</div>
                        <div className="muted" dir="ltr" style={{ textAlign: 'start' }}>{item.phone}</div>
                      </td>
                      <td className="text-xs">
                        {item.templateName}
                        {Array.isArray(item.missingFields) && item.missingFields.length > 0 && (
                          <div style={{ color: 'var(--danger)', marginTop: 3 }}>ناقص: {item.missingFields.join('، ')}</div>
                        )}
                      </td>
                      <td className="text-xs" style={{ maxWidth: 340, whiteSpace: 'pre-wrap' }}>{item.message}</td>
                      <td>
                        <button type="button" className="btn btn-primary btn-sm" disabled={Boolean(sendingKey) || (effectiveProvider === 'manual' && !item.waUrl)} onClick={() => sendQueueItem(item)}>
                          {sendingKey === key ? 'جارٍ الإرسال...' : (effectiveProvider === 'manual' ? '📲 إرسال عبر واتساب' : '📤 إرسال')}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Templates */}
      <div className="admin-card mb-4">
        <h2 className="font-display" style={{ fontSize: 16 }}>قوالب الرسائل</h2>
        <p className="text-xs muted mt-1">عدّل النص بالعربية. المتغيرات المتاحة: <span dir="ltr">{VARIABLES.join(' ')}</span>. المتغير الفارغ يُحذف تلقائيًا.</p>
        <div className="mt-3" style={{ display: 'grid', gap: 14 }}>
          {templatesList.map((tpl) => (
            <div key={tpl.key} className="field" style={{ margin: 0 }}>
              <label htmlFor={`tpl-${tpl.key}`}>
                <b>{tpl.name}</b> <span className="muted" style={{ fontWeight: 400 }}>— {tpl.description}</span>
              </label>
              <textarea
                id={`tpl-${tpl.key}`}
                rows={6}
                value={templates[tpl.key] || ''}
                onChange={(e) => setTemplates((prev) => ({ ...prev, [tpl.key]: e.target.value }))}
              />
              <span className="text-xs muted" dir="ltr" style={{ textAlign: 'start' }}>Meta: {tpl.metaName} · {tpl.language}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Triggers */}
      <div className="admin-card mb-4">
        <h2 className="font-display" style={{ fontSize: 16 }}>متى تُرسل الرسالة تلقائيًا؟</h2>
        <p className="text-xs muted mt-1">يعتمد الإرسال التلقائي على حالة الطلب القادمة من شركة التوصيل. يمكنك اختيار القالب لكل حالة.</p>
        <div className="mt-3" style={{ display: 'grid', gap: 10 }}>
          {Object.entries(triggers).map(([key, value]) => (
            <div key={key} className="flex items-center gap-2 flex-wrap" style={{ padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 10 }}>
              <label className="check-label" style={{ margin: 0 }}>
                <input
                  type="checkbox"
                  checked={Boolean(value.enabled)}
                  onChange={(e) => setTriggers((prev) => ({ ...prev, [key]: { ...prev[key], enabled: e.target.checked } }))}
                />
                <span>{TRIGGER_LABELS[key] || key}</span>
              </label>
              <select
                value={value.template || ''}
                onChange={(e) => setTriggers((prev) => ({ ...prev, [key]: { ...prev[key], template: e.target.value } }))}
                style={{ marginInlineStart: 'auto' }}
                aria-label={`قالب ${TRIGGER_LABELS[key] || key}`}
              >
                {(settings?.templates || []).map((tpl) => (
                  <option key={tpl.key} value={tpl.key}>{tpl.name}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>

      {/* Test */}
      <div className="admin-card mb-4">
        <h2 className="font-display" style={{ fontSize: 16 }}>إرسال رسالة اختبار</h2>
        <div className="admin-grid cols-2 mt-3">
          <div className="field">
            <label htmlFor="wa-test-phone">رقم الهاتف</label>
            <input id="wa-test-phone" type="tel" dir="ltr" value={testPhone} onChange={(e) => setTestPhone(e.target.value)} placeholder="0555 000 000" />
          </div>
          <div className="field">
            <label htmlFor="wa-test-template">القالب</label>
            <select id="wa-test-template" value={testTemplate} onChange={(e) => setTestTemplate(e.target.value)}>
              {(settings?.templates || []).map((tpl) => (
                <option key={tpl.key} value={tpl.key}>{tpl.name}</option>
              ))}
            </select>
          </div>
        </div>
        <button type="button" className="btn btn-primary btn-sm mt-2" onClick={sendTest} disabled={testing}>
          {testing ? 'جارٍ الإرسال...' : '📨 إرسال اختبار'}
        </button>
        {testResult && (
          <div className="mt-3 text-sm" style={{ color: testResult.ok ? 'var(--success, #15803D)' : 'var(--danger)' }}>
            <div>{testResult.message}</div>
            {testResult.content && <pre dir="auto" style={{ marginTop: 8, whiteSpace: 'pre-wrap', background: 'var(--bg-lavender)', padding: 10, borderRadius: 10, fontSize: 12 }}>{testResult.content}</pre>}
          </div>
        )}
      </div>

      {/* Env */}
      <div className="admin-card">
        <h2 className="font-display" style={{ fontSize: 16 }}>متغيرات البيئة المطلوبة (الأسماء فقط)</h2>
        <div className="text-xs muted mt-2" style={{ lineHeight: 2 }}>
          <div dir="ltr" style={{ textAlign: 'start' }}>WHATSAPP_PROVIDER · WHATSAPP_SENDER_NUMBER</div>
          <div dir="ltr" style={{ textAlign: 'start' }}>WHATSAPP_CLOUD_TOKEN · WHATSAPP_PHONE_NUMBER_ID · WHATSAPP_BUSINESS_ACCOUNT_ID · WHATSAPP_APP_SECRET · WHATSAPP_WEBHOOK_VERIFY_TOKEN</div>
        </div>
        <p className="text-xs muted mt-2">رقم WHATSAPP_SENDER_NUMBER (213772627280) يُستخدم فقط لرسائل الطلبات. رقم المتجر العام يبقى 0554976515. لا تضع أي مفاتيح سرية في الكود أو المستودع.</p>
      </div>
    </>
  )
}
