import Link from 'next/link'

export const metadata = { title: 'الصفحة غير موجودة' }

export default function NotFound() {
  return (
    <div className="container section" style={{ minHeight: '62vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="notfound-card">
        <div className="notfound-code" aria-hidden="true">404</div>
        <span className="eyebrow">Skinova</span>
        <h1 className="font-display" style={{ fontSize: 28, fontWeight: 800, marginTop: 8 }}>الصفحة غير موجودة</h1>
        <p className="muted mt-2" style={{ lineHeight: 1.9 }}>
          الرابط الذي فتحته غير صحيح أو المنتج لم يعد متوفرًا.
        </p>
        <div className="flex gap-2 mt-6" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link href="/" className="btn btn-primary">الصفحة الرئيسية</Link>
          <Link href="/shop" className="btn btn-outline">تصفح المتجر</Link>
          <Link href="/offers" className="btn btn-ghost">العروض</Link>
        </div>
      </div>
    </div>
  )
}
