import { waMeUrl, normalizeAlgerianPhone } from '@/lib/notifications/phone'

/* Manual WhatsApp provider.
   It does not send by itself. The dashboard opens wa.me with the message
   prefilled and marks the message as sent manually after the click.
   This opens from whichever WhatsApp account is logged in on that device. */
const manualProvider = {
  name: 'manual',
  configured: true,
  isManual: true,

  async send({ order, message }) {
    const phone = normalizeAlgerianPhone(order?.phone_number)
    if (!phone) return { ok: false, error: 'رقم هاتف العميل غير صحيح.' }
    const url = waMeUrl(phone, message)
    return {
      ok: true,
      manual: true,
      pending: true,
      waUrl: url,
      phone,
      message: 'افتح واتساب وأرسل الرسالة، ثم تُسجّل كمرسلة يدويًا.',
    }
  },
}

export default manualProvider
