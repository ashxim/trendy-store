import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="container section" style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="confirm-card">
        <div className="confirm-icon" aria-hidden="true" style={{ fontSize: 26 }}>؟</div>
        <h1 className="font-display" style={{ fontSize: 26, fontWeight: 800 }}>الصفحة غير موجودة</h1>
        <p className="muted mt-2" style={{ lineHeight: 1.8 }}>
          الرابط الذي فتحته غير صحيح أو المنتج لم يعد متوفرًا.
        </p>
        <div className="flex gap-2 mt-6" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link href="/" className="btn btn-primary">الصفحة الرئيسية</Link>
          <Link href="/shop" className="btn btn-outline">تصفح المتجر</Link>
        </div>
      </div>
    </div>
  )
}
