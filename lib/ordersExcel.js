import ExcelJS from 'exceljs'

/* Built to match "added products/upload_ecotrack_v31 (1).xlsx":
   - one sheet named "Sheet1", left-to-right
   - same 18 columns, same headers, same order, same widths
   - header row height 41.25, grey fill FFE7E6E6, thin black borders,
     Calibri 12, centred, text number format
   - data rows height 15.75, Calibri 12, text number format
   Columns with no matching store data are filled with "" on purpose. */

export const HEADERS = [
  'reference commande',
  'nom et prenom du destinataire*',
  'telephone*',
  'telephone 2',
  'code wilaya*',
  'wilaya de livraison',
  'commune de livraison*',
  'adresse de livraison*',
  'produit*',
  'poids (kg)',
  'montant du colis*',
  'remarque',
  'FRAGILE\n( si oui mettez OUI sinon laissez vide )',
  'ECHANGE\n( si oui mettez OUI sinon laissez vide )',
  'PICK UP\n( si oui mettez OUI sinon laissez vide )',
  'RECOUVREMENT\n( si oui mettez OUI sinon laissez vide )',
  'STOP DESK\n( si oui mettez OUI sinon laissez vide )',
  'Lien map',
]

const COLUMN_WIDTHS = [
  21.83203125, 28.6640625, 18.1640625, 18.33203125, 21.1640625, 22.5,
  22.6640625, 26.6640625, 24.33203125, 21.6640625, 20.6640625, 24.33203125,
  31.83203125, 40.83203125, 34.1640625, 40.83203125, 33, 10.5,
]

function thinBorder() {
  const side = { style: 'thin', color: { argb: 'FF000000' } }
  return { top: side, left: side, bottom: side, right: side }
}

const BASE_FONT = { name: 'Calibri', size: 12, family: 2, color: { theme: 1 } }

function cellText(value) {
  return value == null ? '' : String(value)
}

function productsText(order) {
  const items = Array.isArray(order.items) && order.items.length
    ? order.items
    : [{ name: order.product_name || '', quantity: Number(order.quantity) || 1 }]
  return items
    .map((it) => {
      const qty = Number(it.quantity) || 1
      return qty > 1 ? `${it.name} ×${qty}` : `${it.name}`
    })
    .filter(Boolean)
    .join(', ')
}

/* Map one order row to the 18 template columns. */
export function orderToTemplateRow(order) {
  const phone = cellText(order.phone_number).replace(/[^\d+]/g, '')
  const wilayaId = order.wilaya_id != null && Number.isFinite(Number(order.wilaya_id))
    ? Number(order.wilaya_id)
    : ''
  return [
    cellText(order.order_number),          // A reference commande
    cellText(order.customer_name),         // B nom et prenom
    phone,                                 // C telephone (text, keeps leading 0)
    '',                                    // D telephone 2 (no data)
    wilayaId,                              // E code wilaya
    cellText(order.wilaya),                // F wilaya
    cellText(order.commune),               // G commune
    cellText(order.address),               // H adresse
    productsText(order),                   // I produit
    '',                                    // J poids kg (no data)
    Math.max(0, Number(order.total_price) || 0), // K montant du colis
    cellText(order.notes),                 // L remarque
    '',                                    // M FRAGILE (no data)
    '',                                    // N ECHANGE (no data)
    '',                                    // O PICK UP (no data)
    '',                                    // P RECOUVREMENT (no data)
    '',                                    // Q STOP DESK (no data)
    '',                                    // R Lien map (no data)
  ]
}

export function buildOrdersWorkbook(orders) {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Skinova'
  wb.created = new Date()
  const ws = wb.addWorksheet('Sheet1', {
    views: [{ rightToLeft: false, activeCell: 'A1', state: 'normal' }],
    properties: { defaultRowHeight: 15, defaultColWidth: 11.1640625 },
  })
  ws.columns = HEADERS.map((_, i) => ({ width: COLUMN_WIDTHS[i] }))

  const header = ws.getRow(1)
  header.height = 41.25
  HEADERS.forEach((title, i) => {
    const cell = header.getCell(i + 1)
    cell.value = title
    cell.numFmt = '@'
    cell.font = { ...BASE_FONT }
    cell.border = thinBorder()
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE7E6E6' } }
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
  })

  orders.forEach((order, index) => {
    const row = ws.getRow(index + 2)
    row.height = 15.75
    const values = orderToTemplateRow(order)
    values.forEach((value, i) => {
      const cell = row.getCell(i + 1)
      cell.value = value
      cell.numFmt = '@'
      cell.font = { ...BASE_FONT }
    })
  })

  return wb
}

export function exportFileName(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `skinova-orders-${y}-${m}-${d}.xlsx`
}
