'use client'

import { useEffect, useState } from 'react'

export default function AdminSettings({ token, api, showToast }) {
  const [status, setStatus] = useState(null)
  const [testing, setTesting] = useState(false)
  const [result, setResult] = useState(null)

  useEffect(() => {
    if (!token) return
    let cancelled = false
    async function load() {
      try {
        const res = await api('/api/telegram/test')
        if (!res.ok) return
        const json = await res.json().catch(() => ({}))
        if (!cancelled) setStatus(json.status || null)
      } catch (e) { /* ignore */ }
    }
    load()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  async function sendTest() {
    if (testing) return
    setTesting(true)
    setResult(null)
    try {
      const res = await api('/api/telegram/test', { method: 'POST', body: '{}' })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.ok) {
        setResult({ ok: false, message: json.error || 'فشل إرسال رسالة الاختبار.' })
        showToast(json.error || 'فشل إرسال رسالة الاختبار.', 'error')
        return
      }
      setResult({ ok: true, message: json.message || 'تم إرسال رسالة الاختبار.' })
      showToast('تم إرسال رسالة الاختبار إلى تلغرام')
    } catch (e) {
      setResult({ ok: false, message: 'فشل الاتصال بالخادم.' })
      showToast('فشل الاتصال بالخادم.', 'error')
    } finally {
      setTesting(false)
    }
  }

  return (
    <>
      <div className="admin-topbar">
        <div>
          <h1 className="admin-title">الإعدادات والإشعارات</h1>
          <p className="admin-sub">إشعارات تلغرام، وربط شركة التوصيل، ومعلومات الإعداد.</p>
        </div>
      </div>

      <div className="admin-card mb-4">
        <h2 className="font-display" style={{ fontSize: 16 }}>إشعارات تلغرام</h2>
        <p className="text-sm muted mt-2">تصل الإشعارات إلى المجموعة عند طلب جديد، تأكيد الطلب، الإرسال لشركة التوصيل، التسليم، الإرجاع/الإلغاء، وأخطاء API الشحن. فشل تلغرام لا يمنع حفظ الطلب.</p>
        {status && (
          <div className="mt-3 text-xs" style={{ lineHeight: 1.9 }}>
            <div>حالة الإعداد: <b style={{ color: status.configured ? 'var(--success, #15803D)' : 'var(--danger)' }}>{status.configured ? 'مفعّل' : 'غير مفعّل (أضف متغيرات البيئة)'}</b></div>
            <div>معرّف موضوع المجموعة (Thread ID): {status.hasThreadId ? 'مضبوط' : 'غير مضبوط (اختياري)'}</div>
            <div>سر Webhook: {status.hasWebhookSecret ? 'مضبوط' : 'غير مضبوط (مطلوب لأزرار التأكيد/الإلغاء)'}</div>
            <div>المستخدمون المسموح لهم بالأزرار: {status.allowedUsersCount || 0}</div>
          </div>
        )}
        <div className="flex gap-2 flex-wrap mt-4">
          <button type="button" className="btn btn-primary btn-sm" onClick={sendTest} disabled={testing}>
            {testing ? 'جارٍ الإرسال...' : '📨 إرسال إشعار اختباري'}
          </button>
        </div>
        {result && (
          <p className="text-sm mt-3" style={{ color: result.ok ? 'var(--success, #15803D)' : 'var(--danger)' }}>{result.message}</p>
        )}
      </div>

      <div className="admin-card mb-4">
        <h2 className="font-display" style={{ fontSize: 16 }}>ربط شركة التوصيل</h2>
        <ul className="text-sm muted mt-2" style={{ lineHeight: 1.9, paddingInlineStart: 18 }}>
          <li>ربط Delivery Express (Ecotrack): عند ضبط <span dir="ltr">DELIVERY_API_URL</span> و<span dir="ltr">DELIVERY_API_TOKEN</span> يتم استخدام API تلقائيًا. زر «إرسال للشركة» ينشئ شحنة حقيقية ويعيد رقم التتبع.</li>
          <li>يمكن تحديد المحوّل يدويًا عبر <span dir="ltr">SHIPPING_CARRIER=ecotrack</span>، أو <span dir="ltr">manual</span> للعمل دون API.</li>
          <li>يمكن استقبال تحديثات الحالة عبر Webhook (<span dir="ltr">/api/shipping/webhook</span>) مع <span dir="ltr">CARRIER_WEBHOOK_SECRET</span>، أو عبر المزامنة الدورية (Vercel Cron) وزر «تحديث الحالات» في صفحة الطلبات.</li>
          <li>الطلبات المرسلة لا يمكن إرسالها مرتين: يُحفظ رقم التتبع ومرجع الشركة ويُقفل الطلب أثناء الإرسال.</li>
        </ul>
      </div>

      <div className="admin-card">
        <h2 className="font-display" style={{ fontSize: 16 }}>متغيرات البيئة (الأسماء فقط)</h2>
        <div className="text-xs muted mt-2" style={{ lineHeight: 2 }}>
          <div dir="ltr" style={{ textAlign: 'start' }}>TELEGRAM_BOT_TOKEN · TELEGRAM_CHAT_ID · TELEGRAM_MESSAGE_THREAD_ID · TELEGRAM_ALLOWED_USER_IDS · TELEGRAM_WEBHOOK_SECRET</div>
          <div dir="ltr" style={{ textAlign: 'start' }}>DELIVERY_API_URL · DELIVERY_API_TOKEN · NEXT_PUBLIC_WHATSAPP_NUMBER · DEFAULT_PARCEL_WEIGHT_KG · SHIPPING_CARRIER · CARRIER_WEBHOOK_SECRET · CRON_SECRET</div>
          <div dir="ltr" style={{ textAlign: 'start' }}>WHATSAPP_PROVIDER · WHATSAPP_SENDER_NUMBER · WHATSAPP_CLOUD_TOKEN · WHATSAPP_PHONE_NUMBER_ID · WHATSAPP_BUSINESS_ACCOUNT_ID · WHATSAPP_APP_SECRET · WHATSAPP_WEBHOOK_VERIFY_TOKEN</div>
          <div dir="ltr" style={{ textAlign: 'start' }}>NEXT_PUBLIC_SITE_URL</div>
        </div>
        <p className="text-xs muted mt-2">لا تضع أي مفاتيح سرية داخل الكود أو المستودع.</p>
      </div>
    </>
  )
}
