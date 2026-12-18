'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { PriceText } from '@/components/Price'
import { formatPrice } from '@/lib/formatPrice'

const PRESETS = [
  { key: 'today', label: 'اليوم' },
  { key: 'yesterday', label: 'أمس' },
  { key: '7d', label: 'آخر 7 أيام' },
  { key: 'this_month', label: 'هذا الشهر' },
  { key: 'custom', label: 'فترة مخصّصة' },
  { key: 'all', label: 'كل الفترات' },
]

function todayStr() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function pct(value) {
  return `${Number(value || 0).toFixed(1)}%`
}

export default function AdminAccounting({ token, api, showToast }) {
  const [preset, setPreset] = useState('this_month')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(false)

  const [adForm, setAdForm] = useState({ date: todayStr(), campaign: '', amount: '', note: '' })
  const [expForm, setExpForm] = useState({ date: todayStr(), label: '', amount: '' })
  const [savingEntry, setSavingEntry] = useState(false)

  const query = useCallback(() => {
    const sp = new URLSearchParams()
    sp.set('preset', preset)
    if (preset === 'custom') {
      if (from) sp.set('from', from)
      if (to) sp.set('to', to)
    }
    return sp.toString()
  }, [preset, from, to])

  const load = useCallback(async () => {
    if (!token) return
    setError('')
    setLoading(true)
    try {
      const res = await api('/api/accounting?' + query())
      const json = await res.json().catch(() => ({}))
      if (res.status === 503) { setError('قاعدة البيانات غير مهيأة.'); return }
      if (!res.ok) { setError(json.error || 'فشل حساب الأرباح. تأكد من تطبيق ملف SQL الخاص بالمحاسبة.'); return }
      setData(json)
    } catch (e) {
      setError('فشل حساب الأرباح.')
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, query])

  useEffect(() => { load() }, [load])

  async function addEntry(type) {
    if (savingEntry) return
    setSavingEntry(true)
    try {
      const payload = type === 'ad'
        ? { type: 'ad', date: adForm.date, amount: Number(adForm.amount), campaign: adForm.campaign, note: adForm.note }
        : { type: 'expense', date: expForm.date, amount: Number(expForm.amount), label: expForm.label }
      const res = await api('/api/accounting/entries', { method: 'POST', body: JSON.stringify(payload) })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) { showToast(json.error || 'فشل حفظ القيد', 'error'); return }
      showToast(type === 'ad' ? 'تمت إضافة مصروف الإعلان' : 'تمت إضافة المصروف')
      if (type === 'ad') setAdForm({ date: todayStr(), campaign: '', amount: '', note: '' })
      else setExpForm({ date: todayStr(), label: '', amount: '' })
      await load()
    } catch (e) {
      showToast('فشل حفظ القيد', 'error')
    } finally {
      setSavingEntry(false)
    }
  }

  async function deleteEntry(type, id) {
    if (!window.confirm('حذف هذا القيد؟')) return
    try {
      const res = await api(`/api/accounting/entries?type=${type}&id=${id}`, { method: 'DELETE' })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) { showToast(json.error || 'فشل الحذف', 'error'); return }
      showToast('تم حذف القيد')
      await load()
    } catch (e) {
      showToast('فشل الحذف', 'error')
    }
  }

  async function exportExcel() {
    if (exporting) return
    setExporting(true)
    try {
      const res = await api('/api/accounting/export', {
        method: 'POST',
        body: JSON.stringify({ preset, from: preset === 'custom' ? from : '', to: preset === 'custom' ? to : '' }),
      })
      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        showToast(json.error || 'فشل تصدير التقرير', 'error')
        return
      }
      const blob = await res.blob()
      const cd = res.headers.get('Content-Disposition') || ''
      const match = cd.match(/filename="([^"]+)"/)
      const filename = match ? match[1] : 'skinova-accounting.xlsx'
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
      showToast(`تم تصدير التقرير إلى ${filename}`)
    } catch (e) {
      showToast('فشل تصدير التقرير', 'error')
    } finally {
      setExporting(false)
    }
  }

  const m = data?.metrics
  const daily = useMemo(() => data?.daily || [], [data])
  const chart = useMemo(() => {
    if (!daily.length) return { bars: [], min: 0, max: 0 }
    const max = Math.max(0, ...daily.map((d) => d.profit))
    const min = Math.min(0, ...daily.map((d) => d.profit))
    const span = (max - min) || 1
    const width = 640
    const height = 160
    const step = width / daily.length
    const zeroY = 10 + (max / span) * (height - 20)
    const bars = daily.map((d, i) => {
      const y = max - (d.profit / span) * (height - 20) + 10
      const top = Math.min(y, zeroY)
      const barHeight = Math.max(1, Math.abs(zeroY - y))
      return { date: d.date, profit: d.profit, x: i * step + 1, y: top, h: barHeight, w: Math.max(1, step - 2), negative: d.profit < 0 }
    })
    return { bars, zeroY, width, height }
  }, [daily])

  return (
    <>
      <div className="admin-topbar">
        <div>
          <h1 className="admin-title">المحاسبة وصافي الربح</h1>
          <p className="admin-sub">الإيرادات من الطلبات المسلّمة فقط، مع تكلفة المنتجات ورسوم التوصيل والإرجاع والإعلانات والمصاريف.</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button type="button" className="btn btn-outline btn-sm" onClick={load} disabled={loading}>{loading ? 'جارٍ الحساب...' : 'تحديث'}</button>
          <button type="button" className="btn btn-primary btn-sm" onClick={exportExcel} disabled={exporting || !data}>{exporting ? 'جارٍ التصدير...' : '⬇ تصدير التقرير إلى Excel'}</button>
        </div>
      </div>

      {/* Date filter */}
      <div className="admin-card mb-4">
        <div className="flex gap-2 flex-wrap items-center">
          {PRESETS.map((p) => (
            <button key={p.key} type="button" className={`btn btn-sm ${preset === p.key ? 'btn-primary' : 'btn-outline'}`} onClick={() => setPreset(p.key)}>{p.label}</button>
          ))}
        </div>
        {preset === 'custom' && (
          <div className="flex gap-3 flex-wrap mt-3">
            <div className="field"><label htmlFor="acc-from">من تاريخ</label><input id="acc-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
            <div className="field"><label htmlFor="acc-to">إلى تاريخ</label><input id="acc-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
          </div>
        )}
        {data?.range && (
          <p className="text-xs muted mt-3">
            الفترة: <b>{data.range.label}</b>
            {data.range.from ? ` (${data.range.from} → ${data.range.to || data.range.from})` : ' — كل الطلبات'}
          </p>
        )}
        {data?.warning && <p className="text-xs mt-2" style={{ color: 'var(--danger)' }}>⚠ {data.warning} — طبّق ملف SQL الأخير.</p>}
      </div>

      {error && <div className="admin-card mb-4 text-sm" style={{ color: 'var(--danger)' }}>{error}</div>}

      {loading && !data ? (
        <div className="skeleton" style={{ height: 160, borderRadius: 16 }} />
      ) : m && (
        <>
          {/* KPIs */}
          <div className="stat-grid mb-4">
            <div className="stat-card">
              <span className="stat-label">صافي الربح</span>
              <strong className="stat-value" style={{ color: m.netProfit < 0 ? 'var(--danger)' : 'var(--success, #15803D)' }}><PriceText value={m.netProfit} /></strong>
              <span className="stat-hint">الإيرادات − كل التكاليف والمصاريف</span>
            </div>
            <div className="stat-card stat-purple">
              <span className="stat-label">الإيرادات (المسلّمة فقط)</span>
              <strong className="stat-value"><PriceText value={m.revenue} /></strong>
              <span className="stat-hint">{m.deliveredOrders} طلب مسلّم من {m.totalOrders}</span>
            </div>
            <div className="stat-card stat-pink">
              <span className="stat-label">تكلفة المنتجات</span>
              <strong className="stat-value"><PriceText value={m.productCosts} /></strong>
              <span className="stat-hint">من لقطة التكلفة وقت الطلب</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">رسوم التوصيل المدفوعة</span>
              <strong className="stat-value"><PriceText value={m.deliveryFees} /></strong>
              <span className="stat-hint">رسوم شركة التوصيل الفعلية إن وُجدت</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">رسوم الإرجاع / الإلغاء</span>
              <strong className="stat-value"><PriceText value={m.returnFees} /></strong>
              <span className="stat-hint">من الطلبات المرتجعة/الملغاة/الفاشلة</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">مصاريف الإعلانات</span>
              <strong className="stat-value"><PriceText value={m.adSpend} /></strong>
              <span className="stat-hint">إدخال يدوي (Meta وغيرها)</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">مصاريف أخرى</span>
              <strong className="stat-value"><PriceText value={m.expenses} /></strong>
              <span className="stat-hint">إدخال يدوي</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">نسبة التسليم / الإرجاع</span>
              <strong className="stat-value">{pct(m.deliveryRate)}</strong>
              <span className="stat-hint">إرجاع: {pct(m.returnRate)} · متوسط ربح الطلب: <PriceText value={m.avgProfitPerOrder} /></span>
            </div>
          </div>

          {/* Counts per status */}
          <div className="admin-card mb-4">
            <strong style={{ fontSize: 14 }}>عدد الطلبات حسب الحالة</strong>
            <div className="status-chips mt-3">
              {Object.entries(m.counts).map(([status, count]) => (
                <span key={status} className="status-chip"><span>{status}</span> <b>{count}</b></span>
              ))}
            </div>
          </div>

          {/* Profit per day chart */}
          <div className="admin-card mb-4">
            <strong style={{ fontSize: 14 }}>الربح اليومي</strong>
            {daily.length === 0 ? (
              <p className="text-xs muted mt-2">لا توجد بيانات في هذه الفترة.</p>
            ) : (
              <div style={{ overflowX: 'auto', marginTop: 12 }}>
                <svg viewBox={`0 0 ${chart.width} ${chart.height}`} width="100%" height={chart.height} role="img" aria-label="الربح اليومي" style={{ minWidth: 320 }}>
                  <line x1="0" x2={chart.width} y1={chart.zeroY} y2={chart.zeroY} stroke="#CBD5E1" strokeWidth="1" />
                  {chart.bars.map((b) => (
                    <rect key={b.date} x={b.x} y={b.y} width={b.w} height={b.h} rx="2" fill={b.negative ? '#DC2626' : '#7C3AED'}>
                      <title>{`${b.date}: ${formatPrice(b.profit)}`}</title>
                    </rect>
                  ))}
                </svg>
                <div className="flex justify-between text-xs muted" style={{ gap: 8 }}>
                  <span dir="ltr">{daily[0].date}</span>
                  <span dir="ltr">{daily[daily.length - 1].date}</span>
                </div>
              </div>
            )}
          </div>

          {/* Best products / offers */}
          <div className="admin-grid cols-2 mb-4">
            <div className="admin-card">
              <strong style={{ fontSize: 14 }}>أفضل المنتجات بالربح</strong>
              {data.bestProducts.length === 0 ? <p className="text-xs muted mt-2">لا توجد مبيعات مسلّمة.</p> : (
                <div className="table-wrap mt-3">
                  <table className="table">
                    <thead><tr><th>المنتج</th><th>الكمية</th><th>الإيراد</th><th>الربح</th></tr></thead>
                    <tbody>
                      {data.bestProducts.map((p) => (
                        <tr key={p.name}>
                          <td className="text-xs">{p.name}</td>
                          <td className="text-xs">{p.quantity}</td>
                          <td className="text-xs"><PriceText value={p.revenue} /></td>
                          <td className="text-xs"><b><PriceText value={p.profit} /></b></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div className="admin-card">
              <strong style={{ fontSize: 14 }}>أفضل العروض / الباقات بالربح</strong>
              {data.bestOffers.length === 0 ? <p className="text-xs muted mt-2">لا توجد عروض مسلّمة.</p> : (
                <div className="table-wrap mt-3">
                  <table className="table">
                    <thead><tr><th>العرض</th><th>الكمية</th><th>الإيراد</th><th>الربح</th></tr></thead>
                    <tbody>
                      {data.bestOffers.map((p) => (
                        <tr key={p.name}>
                          <td className="text-xs">{p.name}</td>
                          <td className="text-xs">{p.quantity}</td>
                          <td className="text-xs"><PriceText value={p.revenue} /></td>
                          <td className="text-xs"><b><PriceText value={p.profit} /></b></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Campaigns */}
          <div className="admin-card mb-4">
            <strong style={{ fontSize: 14 }}>ربحية الحملات (utm_campaign)</strong>
            {data.campaigns.length === 0 ? <p className="text-xs muted mt-2">لا توجد حملات مسجّلة في هذه الفترة.</p> : (
              <div className="table-wrap mt-3">
                <table className="table">
                  <thead><tr><th>الحملة</th><th>طلبات مسلّمة</th><th>الإيراد</th><th>تكلفة المنتجات</th><th>رسوم التوصيل</th><th>الإعلانات</th><th>صافي الربح</th></tr></thead>
                  <tbody>
                    {data.campaigns.map((c) => (
                      <tr key={c.campaign}>
                        <td className="text-xs">{c.campaign}</td>
                        <td className="text-xs">{c.deliveredOrders}</td>
                        <td className="text-xs"><PriceText value={c.revenue} /></td>
                        <td className="text-xs"><PriceText value={c.productCosts} /></td>
                        <td className="text-xs"><PriceText value={c.deliveryFees} /></td>
                        <td className="text-xs"><PriceText value={c.adSpend} /></td>
                        <td className="text-xs"><b><PriceText value={c.netProfit} /></b></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Manual entries */}
          <div className="admin-grid cols-2 mb-4">
            <div className="admin-card">
              <strong style={{ fontSize: 14 }}>مصاريف الإعلانات (يدوي)</strong>
              <div className="admin-grid cols-2 mt-3">
                <div className="field"><label htmlFor="ad-date">التاريخ</label><input id="ad-date" type="date" value={adForm.date} onChange={(e) => setAdForm({ ...adForm, date: e.target.value })} /></div>
                <div className="field"><label htmlFor="ad-amount">المبلغ (د.ج)</label><input id="ad-amount" type="number" min="0" value={adForm.amount} onChange={(e) => setAdForm({ ...adForm, amount: e.target.value })} /></div>
                <div className="field"><label htmlFor="ad-campaign">الحملة (اختياري — يطابق utm_campaign)</label><input id="ad-campaign" value={adForm.campaign} onChange={(e) => setAdForm({ ...adForm, campaign: e.target.value })} placeholder="مثال: winter_sale" dir="ltr" /></div>
                <div className="field"><label htmlFor="ad-note">ملاحظة (اختياري)</label><input id="ad-note" value={adForm.note} onChange={(e) => setAdForm({ ...adForm, note: e.target.value })} /></div>
              </div>
              <button type="button" className="btn btn-primary btn-sm mt-2" disabled={savingEntry || adForm.amount === ''} onClick={() => addEntry('ad')}>+ إضافة مصروف إعلان</button>
              <div className="mt-3">
                {(data.adSpend || []).length === 0 ? <p className="text-xs muted">لا توجد مصاريف إعلانات في هذه الفترة.</p> : (
                  <ul className="entry-list">
                    {data.adSpend.map((e) => (
                      <li key={e.id}>
                        <span className="text-xs" dir="ltr">{e.date}</span>
                        <span className="text-xs">{e.campaign || e.note || e.source || 'إعلان'}</span>
                        <b className="text-xs"><PriceText value={e.amount} /></b>
                        <button type="button" className="icon-danger" aria-label="حذف" onClick={() => deleteEntry('ad', e.id)}>✕</button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="admin-card">
              <strong style={{ fontSize: 14 }}>مصاريف أخرى (يدوي)</strong>
              <div className="admin-grid cols-2 mt-3">
                <div className="field"><label htmlFor="exp-date">التاريخ</label><input id="exp-date" type="date" value={expForm.date} onChange={(e) => setExpForm({ ...expForm, date: e.target.value })} /></div>
                <div className="field"><label htmlFor="exp-amount">المبلغ (د.ج)</label><input id="exp-amount" type="number" min="0" value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })} /></div>
                <div className="field" style={{ gridColumn: '1 / -1' }}><label htmlFor="exp-label">البيان</label><input id="exp-label" value={expForm.label} onChange={(e) => setExpForm({ ...expForm, label: e.target.value })} placeholder="مثال: تغليف / شحن / راتب" /></div>
              </div>
              <button type="button" className="btn btn-primary btn-sm mt-2" disabled={savingEntry || !expForm.label.trim() || expForm.amount === ''} onClick={() => addEntry('expense')}>+ إضافة مصروف</button>
              <div className="mt-3">
                {(data.expenses || []).length === 0 ? <p className="text-xs muted">لا توجد مصاريف أخرى في هذه الفترة.</p> : (
                  <ul className="entry-list">
                    {data.expenses.map((e) => (
                      <li key={e.id}>
                        <span className="text-xs" dir="ltr">{e.date}</span>
                        <span className="text-xs">{e.label}</span>
                        <b className="text-xs"><PriceText value={e.amount} /></b>
                        <button type="button" className="icon-danger" aria-label="حذف" onClick={() => deleteEntry('expense', e.id)}>✕</button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>

          {/* How calculated */}
          <div className="admin-card">
            <details>
              <summary style={{ cursor: 'pointer', fontWeight: 700, fontSize: 14 }}>كيف يُحسب كل رقم؟ (الافتراضات)</summary>
              <ul className="text-xs muted" style={{ marginTop: 10, paddingInlineStart: 18, lineHeight: 1.9 }}>
                {(data.assumptions || []).map((line, i) => <li key={i}>{line}</li>)}
              </ul>
            </details>
          </div>
        </>
      )}
    </>
  )
}
