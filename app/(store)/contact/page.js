import WhatsAppButton from '@/components/WhatsAppButton'
import { STORE_PHONE_DISPLAY, STORE_PHONE_TEL, whatsappUrl } from '@/lib/siteConfig'

export const metadata = { title: 'اتصل بنا' }

export default function ContactPage() {
  const phone = STORE_PHONE_DISPLAY
  const wa = whatsappUrl('مرحبًا، أريد الاستفسار عن منتجات Skinova')
  return (
    <div className="container section" style={{ maxWidth: 760 }}>
      <span className="eyebrow">Contact</span>
      <h1 className="section-title mt-2">اتصل بنا</h1>
      <p className="section-sub mb-6">فريق Skinova جاهز للإجابة عن أسئلتك.</p>
      <div className="admin-grid cols-2">
        <div className="form-card">
          <div className="trust-icon" style={{ fontSize: 20 }} aria-hidden="true">📞</div>
          <h2 className="font-display mt-2" style={{ fontSize: 16 }}>الهاتف</h2>
          <p className="text-sm muted mt-2" dir="ltr"><a href={STORE_PHONE_TEL} style={{ color: 'var(--ink)', fontWeight: 700 }}>{phone}</a></p>
        </div>
        <div className="form-card">
          <div className="trust-icon" style={{ fontSize: 20 }} aria-hidden="true">💬</div>
          <h2 className="font-display mt-2" style={{ fontSize: 16 }}>واتساب</h2>
          <p className="text-sm muted mt-2">راسلنا مباشرة على واتساب.</p>
          <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm mt-2">مراسلة واتساب</a>
          <p className="text-xs muted mt-2">أو اتصل بنا مباشرة على <span dir="ltr">{phone}</span></p>
        </div>
      </div>
    </div>
  )
}
