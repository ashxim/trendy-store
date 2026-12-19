import manualProvider from '@/lib/notifications/whatsapp/providers/manual'
import cloudApiProvider from '@/lib/notifications/whatsapp/providers/cloudApi'
import { normalizeProvider } from '@/lib/notifications/templates'

export function getWhatsAppProvider(providerName) {
  const name = normalizeProvider(providerName || process.env.WHATSAPP_PROVIDER || 'manual')
  return name === 'cloud_api' ? cloudApiProvider : manualProvider
}

export function whatsappProvidersStatus() {
  return {
    manual: { configured: true, label: 'يدوي (wa.me)' },
    cloud_api: { configured: cloudApiProvider.configured, label: 'WhatsApp Business Cloud API' },
  }
}
