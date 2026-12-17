import Link from 'next/link'
import { notFound } from 'next/navigation'
import ProductGallery from '@/components/ProductGallery'
import AddToCartButton from '@/components/AddToCartButton'
import BuyNowButton from '@/components/BuyNowButton'
import { getPackBySlug } from '@/lib/catalog'
import { formatDA } from '@/lib/format'

export const dynamic = 'force-dynamic'

function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')
}

export async function generateMetadata({ params }) {
  const pack = await getPackBySlug(params.slug)
  if (!pack) return { title: 'العرض غير موجود' }
  const description = pack.shortDescription || pack.description || `اطلب ${pack.title} من Skinova بسعر ${pack.price} د.ج.`
  const image = pack.image ? (pack.image.startsWith('http') ? pack.image : `${siteUrl()}${pack.image}`) : undefined
  return {
    title: pack.title,
    description,
    alternates: { canonical: `${siteUrl()}/offer/${pack.slug}` },
    openGraph: {
      title: pack.title,
      description,
      type: 'website',
      url: `${siteUrl()}/offer/${pack.slug}`,
      images: image ? [{ url: image }] : undefined,
    },
    other: {
      'product:price:amount': String(pack.price),
      'product:price:currency': 'DZD',
    },
  }
}

export default async function OfferPage({ params }) {
  const pack = await getPackBySlug(params.slug)
  if (!pack || !pack.live) {
    if (pack && pack.active && pack.expired) {
      return (
        <div className="container section">
          <div className="confirm-card">
            <div className="confirm-icon" aria-hidden="true" style={{ fontSize: 26 }}>⏳</div>
            <h1 className="font-display" style={{ fontSize: 24, fontWeight: 800 }}>انتهى هذا العرض</h1>
            <p className="muted mt-2" style={{ lineHeight: 1.8 }}>انتهت صلاحية العرض «{pack.title}». تفضل بزيارة المتجر لمشاهدة العروض الحالية.</p>
            <div className="flex gap-2 mt-6" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
              <Link href="/offers" className="btn btn-primary">العروض الحالية</Link>
              <Link href="/shop" className="btn btn-outline">المتجر</Link>
            </div>
          </div>
        </div>
      )
    }
    if (pack && !pack.notStarted && pack.active) notFound()
    notFound()
  }

  const cartItem = {
    id: pack.id,
    slug: pack.slug,
    name: pack.title,
    price: pack.price,
    image: pack.image,
    kind: 'offer',
  }

  return (
    <div className="container section">
      <nav className="text-xs muted mb-4" aria-label="مسار التنقل">
        <Link href="/">الرئيسية</Link> / <Link href="/offers">العروض</Link> / <span>{pack.title}</span>
      </nav>

      <div className="product-layout">
        <ProductGallery images={pack.images} name={pack.title} />

        <div>
          <span className="badge badge-gradient">عرض خاص</span>
          {pack.discountPct > 0 && <span className="badge badge-sale" style={{ marginInlineStart: 6 }}>خصم {pack.discountPct}%</span>}
          <h1 className="product-title mt-2">{pack.title}</h1>

          <div className="product-price-row">
            <span className="product-price">{formatDA(pack.price)}</span>
            {pack.originalPrice > pack.price && <span className="product-old">{formatDA(pack.originalPrice)}</span>}
            {pack.savings > 0 && <span className="offer-save">وفّر {formatDA(pack.savings)}</span>}
          </div>

          {(pack.description || pack.shortDescription) && (
            <p style={{ color: 'var(--ink-dim)', fontSize: 14, lineHeight: 1.9 }}>{pack.description || pack.shortDescription}</p>
          )}

          {pack.items.length > 0 && (
            <div className="mt-6">
              <h2 className="font-display mb-4" style={{ fontSize: 16 }}>ماذا تتضمن الباقة؟</h2>
              <div className="space-y">
                {pack.items.map((it, i) => (
                  <div className="cart-row" key={i}>
                    <div className="cart-row-info">
                      <div className="cart-row-name">{it.name}</div>
                      <div className="cart-row-price">{formatDA(it.unitPrice)} × {it.quantity}</div>
                    </div>
                    <strong style={{ whiteSpace: 'nowrap', fontSize: 13.5 }}>{formatDA(it.unitPrice * it.quantity)}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2 mt-6">
            <BuyNowButton item={cartItem} className="btn btn-primary btn-lg" />
            <AddToCartButton item={cartItem} className="btn btn-outline btn-lg">أضف إلى السلة</AddToCartButton>
          </div>

          <div className="trust-grid mt-6" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
            <div className="trust-item"><div className="trust-icon" aria-hidden="true">💵</div><div><div className="trust-title">الدفع عند الاستلام</div><div className="trust-desc">ادفع عند وصول طلبك</div></div></div>
            <div className="trust-item"><div className="trust-icon" aria-hidden="true">🚚</div><div><div className="trust-title">توصيل سريع</div><div className="trust-desc">لكل الولايات</div></div></div>
          </div>
        </div>
      </div>
    </div>
  )
}
