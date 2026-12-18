/* ONE mapping table: carrier raw status -> store order status.
   Add aliases when your carrier's docs use different words. */

export const CARRIER_STATUS_MAP = [
  // Failed delivery / no answer
  { status: 'failed', keywords: ['failed', 'failure', 'echec', 'échoué', 'refuse', 'refusé', 'refused', 'no_answer', 'no answer', 'injoignable', 'abs', 'absent', 'annul_livraison'] },
  // Returned to sender
  { status: 'returned', keywords: ['returned', 'return', 'retour', 'retourné', 'retourne', 'rts'] },
  // Cancelled
  { status: 'cancelled', keywords: ['cancelled', 'canceled', 'cancel', 'annule', 'annulé', 'annulee', 'annulée'] },
  // Delivered
  { status: 'delivered', keywords: ['delivered', 'livre', 'livré', 'livree', 'livrée', 'recouvert', 'colis_livre', 'distributed'] },
  // Handed over / in transit
  { status: 'shipped', keywords: ['shipped', 'expedie', 'expédié', 'expediee', 'en_cours', 'en cours', 'in_transit', 'transit', 'dispatch', 'dispatched', 'sorti', 'ramassage', 'picked_up', 'pickup'] },
  // Created at carrier, waiting for pickup
  { status: 'ready_to_ship', keywords: ['ready', 'pret', 'prêt', 'prete', 'prête', 'created', 'cree', 'créé', 'nouveau', 'new', 'pending', 'en_attente', 'en attente', 'a_expedier', 'à expédier', 'attente'] },
]

/* Map a raw carrier status string to a store status.
   Returns fallback when nothing matches. */
export function mapCarrierStatus(raw, fallback = null) {
  const value = String(raw || '').trim().toLowerCase()
  if (!value) return fallback
  for (const row of CARRIER_STATUS_MAP) {
    if (row.keywords.some((k) => value === k || value.includes(k))) return row.status
  }
  return fallback
}

/* Human-readable copy of the mapping table for the dashboard / docs. */
export function statusMapRows() {
  const labels = {
    failed: 'فشل التسليم / لا إجابة',
    returned: 'مرتجع',
    cancelled: 'ملغى',
    delivered: 'تم التسليم',
    shipped: 'تم الشحن',
    ready_to_ship: 'جاهز للإرسال',
  }
  return CARRIER_STATUS_MAP.map((row) => ({
    storeStatus: row.status,
    label: labels[row.status] || row.status,
    carrierValues: row.keywords,
  }))
}
