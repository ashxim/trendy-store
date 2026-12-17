import Link from 'next/link'

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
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
        <div>
          <div className="footer-title" style={{ fontSize: 15 }}>خدمة العملاء</div>
          <div className="footer-links">
            <span>الدفع عند الاستلام</span>
            <span>توصيل لكل الولايات</span>
            <span>سنتصل بك لتأكيد الطلب</span>
          </div>
        </div>
      </div>
      <div className="container footer-bottom">
        © {new Date().getFullYear()} Skinova · جميع الحقوق محفوظة
      </div>
    </footer>
  )
}
