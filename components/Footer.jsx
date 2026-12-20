import Link from 'next/link'
import { STORE_PHONE_DISPLAY, STORE_PHONE_TEL, whatsappUrl } from '@/lib/siteConfig'

export default function Footer({ categories = [] }) {
  return (
    <footer className="site-footer">
      <div className={`container footer-inner ${categories.length ? 'has-cats' : ''}`.trim()}>
        <div>
          <div className="footer-title">Skinova</div>
          <p className="footer-text">
            متجرك الإلكتروني للعناية والجمال في الجزائر. منتجات أصلية، الدفع عند الاستلام، وتوصيل سريع لكل الولايات.
          </p>
        </div>
        <div>
          <div className="footer-title" style={{ fontSize: 15 }}>روابط سريعة</div>
          <div className="footer-links">
            <Link href="/shop">كل المنتجات</Link>
            <Link href="/offers">العروض والباقات</Link>
            <Link href="/cart">السلة</Link>
            <Link href="/about">من نحن</Link>
            <Link href="/contact">اتصل بنا</Link>
          </div>
        </div>
        {categories.length > 0 && (
          <div>
            <div className="footer-title" style={{ fontSize: 15 }}>التصنيفات</div>
            <div className="footer-links">
              {categories.map((c) => (
                <Link key={c.id} href={`/category/${c.slug}`}>{c.name}</Link>
              ))}
            </div>
          </div>
        )}
        <div>
          <div className="footer-title" style={{ fontSize: 15 }}>خدمة العملاء</div>
          <div className="footer-links">
            <span>الدفع عند الاستلام</span>
            <span>توصيل لكل الولايات</span>
            <span>سنتصل بك لتأكيد الطلب</span>
            <a href={STORE_PHONE_TEL} dir="ltr" style={{ textAlign: 'start' }}>📞 {STORE_PHONE_DISPLAY}</a>
            <a href={whatsappUrl('مرحبًا، أريد الاستفسار عن منتجات Skinova')} target="_blank" rel="noopener noreferrer">💬 واتساب</a>
          </div>
        </div>
      </div>
      <div className="container footer-bottom">
        © {new Date().getFullYear()} Skinova · جميع الحقوق محفوظة
      </div>
    </footer>
  )
}
