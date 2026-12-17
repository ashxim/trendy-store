export const metadata = { title: 'اتصل بنا' }

export default function ContactPage() {
  const phone = '+213 795 064 805'
  const wa = 'https://wa.me/213795064805'
  return (
    <div className="container section" style={{ maxWidth: 760 }}>
      <span className="eyebrow">Contact</span>
      <h1 className="section-title mt-2">اتصل بنا</h1>
      <p className="section-sub mb-6">فريق Skinova جاهز للإجابة عن أسئلتك.</p>
      <div className="admin-grid cols-2">
        <div className="form-card">
          <div className="trust-icon" style={{ fontSize: 20 }} aria-hidden="true">📞</div>
          <h2 className="font-display mt-2" style={{ fontSize: 16 }}>الهاتف</h2>
          <p className="text-sm muted mt-2" dir="ltr">{phone}</p>
        </div>
        <div className="form-card">
          <div className="trust-icon" style={{ fontSize: 20 }} aria-hidden="true">💬</div>
          <h2 className="font-display mt-2" style={{ fontSize: 16 }}>واتساب</h2>
          <p className="text-sm muted mt-2">راسلنا مباشرة على واتساب.</p>
          <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm mt-2">مراسلة واتساب</a>
        </div>
      </div>
    </div>
  )
}
