/* Manual / offline adapter.
   Used until the real carrier adapter is connected. It marks an order as
   ready_to_ship locally so the dashboard workflow works, but it does not call
   any carrier API. No tracking number is created. */

const manualAdapter = {
  name: 'manual',
  isManual: true,
  configured: true,

  async createShipment(order) {
    return {
      ok: true,
      manual: true,
      trackingNumber: null,
      carrierReference: null,
      carrierId: null,
      carrierStatus: 'ready_to_ship',
      status: 'ready_to_ship',
      trackingUrl: null,
      labelUrl: null,
      message: 'تم وضع الطلب كجاهز للإرسال (وضع يدوي — لم يتم الاتصال بشركة التوصيل).',
    }
  },

  async getStatus(order) {
    return {
      ok: true,
      manual: true,
      carrierStatus: order.carrier_status || null,
      status: order.status,
      trackingUrl: order.carrier_tracking_url || null,
    }
  },

  async cancelShipment(order) {
    return { ok: false, code: 'NOT_SUPPORTED', error: 'الإلغاء عبر API غير متاح في الوضع اليدوي.' }
  },

  async getLabel(order) {
    return { ok: false, code: 'NOT_SUPPORTED', error: 'طباعة الملصق غير متاحة في الوضع اليدوي.' }
  },
}

export default manualAdapter
