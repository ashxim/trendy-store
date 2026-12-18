import ExcelJS from 'exceljs'
import { statusLabel } from '@/lib/orderStatuses'

const HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDE7F6' } }

function styleHeader(ws) {
  const row = ws.getRow(1)
  row.font = { bold: true, color: { argb: 'FF3B1E63' } }
  row.eachCell((cell) => {
    cell.fill = HEADER_FILL
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
  })
  row.commit()
  ws.views = [{ rightToLeft: true, state: 'frozen', ySplit: 1 }]
}

function addSheet(wb, name, headers, rows, widths) {
  const ws = wb.addWorksheet(name)
  ws.columns = headers.map((h, i) => ({ header: h, width: widths?.[i] || 18 }))
  rows.forEach((r) => ws.addRow(r))
  styleHeader(ws)
  ws.getRow(1).height = 26
  return ws
}

export function buildAccountingWorkbook(data) {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Skinova'
  wb.created = new Date()
  const m = data.metrics
  const r = data.range

  const summary = [
    ['الفترة', `${r.label}${r.from ? ` (${r.from} → ${r.to || ''})` : ''}`],
    ['إجمالي الطلبات', m.totalOrders],
    ['الطلبات المسلّمة', m.deliveredOrders],
    ['الطلبات المرسلة لشركة التوصيل', m.sentOrders],
    ['الإيرادات (المسلّمة فقط)', m.revenue],
    ['تكلفة المنتجات', m.productCosts],
    ['رسوم التوصيل المدفوعة', m.deliveryFees],
    ['رسوم الإرجاع/الإلغاء', m.returnFees],
    ['مصاريف الإعلانات', m.adSpend],
    ['مصاريف أخرى', m.expenses],
    ['صافي الربح', m.netProfit],
    ['نسبة التسليم %', Number(m.deliveryRate.toFixed(2))],
    ['نسبة الإرجاع %', Number(m.returnRate.toFixed(2))],
    ['متوسط الربح لكل طلب', Math.round(m.avgProfitPerOrder)],
    ...Object.entries(m.counts).map(([s, c]) => [`عدد الطلبات — ${statusLabel(s)}`, c]),
  ]
  const wsSum = addSheet(wb, 'الملخص', ['البند', 'القيمة'], summary, [38, 22])

  const notesStart = summary.length + 3
  wsSum.getCell(`A${notesStart}`).value = 'كيف يُحسب كل رقم (الافتراضات)'
  wsSum.getCell(`A${notesStart}`).font = { bold: true }
  data.assumptions.forEach((line, i) => {
    wsSum.getCell(`A${notesStart + 1 + i}`).value = `• ${line}`
    wsSum.getCell(`A${notesStart + 1 + i}`).alignment = { wrapText: true }
  })

  addSheet(wb, 'الربح اليومي', ['التاريخ', 'الطلبات المسلّمة', 'الإيرادات', 'تكلفة المنتجات', 'رسوم التوصيل', 'رسوم الإرجاع', 'الإعلانات', 'مصاريف أخرى', 'صافي الربح'],
    data.daily.map((d) => [d.date, d.deliveredOrders, d.revenue, d.productCosts, d.deliveryFees, d.returnFees, d.adSpend, d.expenses, d.profit]),
    [14, 16, 14, 16, 14, 14, 12, 14, 14])

  addSheet(wb, 'المنتجات الأفضل', ['المنتج', 'الكمية', 'الإيرادات', 'التكلفة', 'الربح', 'عدد الطلبات'],
    data.bestProducts.map((p) => [p.name, p.quantity, p.revenue, p.cost, p.profit, p.orders]), [34, 10, 14, 14, 14, 12])

  addSheet(wb, 'العروض الأفضل', ['العرض', 'الكمية', 'الإيرادات', 'التكلفة', 'الربح', 'عدد الطلبات'],
    data.bestOffers.map((p) => [p.name, p.quantity, p.revenue, p.cost, p.profit, p.orders]), [34, 10, 14, 14, 14, 12])

  addSheet(wb, 'الحملات', ['الحملة', 'طلبات مسلّمة', 'الإيرادات', 'تكلفة المنتجات', 'رسوم التوصيل', 'الإعلانات', 'صافي الربح'],
    data.campaigns.map((c) => [c.campaign, c.deliveredOrders, c.revenue, c.productCosts, c.deliveryFees, c.adSpend, c.netProfit]), [24, 14, 14, 16, 14, 12, 14])

  addSheet(wb, 'مصاريف الإعلانات', ['التاريخ', 'المصدر', 'الحملة', 'المبلغ', 'ملاحظة'],
    data.adSpend.map((e) => [e.date, e.source || 'meta', e.campaign || '', e.amount, e.note || '']), [14, 12, 26, 12, 30])

  addSheet(wb, 'مصاريف أخرى', ['التاريخ', 'البيان', 'المبلغ'],
    data.expenses.map((e) => [e.date, e.label, e.amount]), [14, 34, 12])

  addSheet(wb, 'الطلبات', ['رقم الطلب', 'التاريخ', 'العميل', 'الهاتف', 'الحالة', 'الإجمالي', 'تكلفة المنتجات', 'رسوم التوصيل', 'رسوم الإرجاع', 'رقم التتبع', 'الحملة'],
    data.orders.map((o) => [
      o.order_number,
      o.created_at ? new Date(o.created_at).toISOString().slice(0, 10) : '',
      o.customer_name || '',
      o.phone_number || '',
      statusLabel(o.status),
      Number(o.total_price) || 0,
      Number(o.product_cost_total) || 0,
      o.carrier_delivery_fee != null ? Number(o.carrier_delivery_fee) : (Number(o.delivery_price) || 0),
      Number(o.carrier_return_fee) || 0,
      o.tracking_number || '',
      o.utm_campaign || '',
    ]), [22, 12, 24, 16, 22, 12, 16, 14, 14, 20, 20])

  return wb
}

export function accountingFileName(range = {}) {
  const y = new Date().getFullYear()
  const m = String(new Date().getMonth() + 1).padStart(2, '0')
  const d = String(new Date().getDate()).padStart(2, '0')
  const suffix = range.from || range.to ? `_${range.from || 'start'}_${range.to || 'end'}` : '_all'
  return `skinova-accounting-${y}-${m}-${d}${suffix}.xlsx`
}
