import Link from 'next/link'
import { notFound } from 'next/navigation'
import ProductGallery from '@/components/ProductGallery'
import OrderForm from '@/components/OrderForm'
import AddToCartButton from '@/components/AddToCartButton'
import PixelTracker from '@/components/PixelTracker'
import { getPackBySlug } from '@/lib/catalog'
import Price, { PriceText, DiscountBadge } from '@/components/Price'
import MobileOrderBar from '@/components/MobileOrderBar'
import { formatPrice } from '@/lib/formatPrice'

export const dynamic = 'force-dynamic'

function siteUrl() {
  const base = process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '')
  return base.replace(/\/$/, '')
}

export async function generateMetadata({ params }) {
  const pack = await getPackBySlug(params.slug)
  if (!pack || !pack.live) return { title: 'العرض غير متوفر' }
  const description = pack.shortDescription || pack.description || `اطلب ${pack.title} من Skinova بسعر ${formatPrice(pack.price)}. الدفع عند الاستلام.`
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
    twitter: {
      card: 'summary_large_image',
      title: pack.title,
      description,
      images: image ? [image] : undefined,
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
    notFound()
  }

  return (
    <div className="container section" style={{ paddingTop: 24 }}>
      <PixelTracker
        event="ViewContent"
        params={{
          content_ids: [pack.id],
          content_name: pack.title,
          content_type: 'offer',
          value: pack.price,
          currency: 'DZD',
        }}
      />

      <nav className="text-xs muted mb-4" aria-label="مسار التنقل">
        <Link href="/">الرئيسية</Link> / <Link href="/offers">العروض</Link> / <span>{pack.title}</span>
      </nav>

      <div className="product-layout">
        <div>
          <ProductGallery images={pack.images} name={pack.title} />
        </div>

        <div>
          <span className="badge badge-gradient">عرض خاص</span>
          {pack.discountPct > 0 && <DiscountBadge percent={pack.discountPct} prefix="خصم " className="badge badge-sale" />}
          <h1 className="product-title mt-2">{pack.title}</h1>

          <div className="product-price-wrap">
            <Price className="product-price-row" nowClassName="product-price" oldClassName="product-old" value={pack.price} compare={pack.originalPrice} />
            {pack.savings > 0 && <span className="offer-save">وفّر <PriceText value={pack.savings} /></span>}
          </div>

          {(pack.description || pack.shortDescription) && (
            <p style={{ color: 'var(--ink-dim)', fontSize: 14, lineHeight: 1.9 }}>{pack.description || pack.shortDescription}</p>
          )}

          {pack.items.length > 0 && (
            <div className="summary" style={{ marginBottom: 20 }}>
              <div style={{ fontWeight: 700, marginBottom: 8, fontSize: 13.5 }}>هذه الباقة تتضمن:</div>
              {pack.items.map((it, i) => (
                <div className="sum-row" key={i}>
                  <span className="sum-label">{it.name} × {it.quantity}</span>
                  <span className="sum-value">{it.unitPrice * it.quantity > 0 ? <PriceText value={it.unitPrice * it.quantity} /> : <span className="badge badge-success">مجانًا</span>}</span>
                </div>
              ))}
              <div className="sum-row">
                <span className="sum-label">مجموع المنتجات</span>
                <span className="sum-value"><PriceText value={pack.itemsTotal} /></span>
              </div>
              <div className="sum-row">
                <span className="sum-label" style={{ fontWeight: 700, color: 'var(--ink)' }}>سعر العرض</span>
                <span className="sum-total"><PriceText value={pack.price} /></span>
              </div>
            </div>
          )}

          <div className="flex gap-2 mt-2 mb-4" style={{ flexWrap: 'wrap' }}>
            <AddToCartButton
              item={{ id: pack.id, slug: pack.slug, name: pack.title, price: pack.price, image: pack.image, kind: 'offer' }}
              className="btn btn-primary"
            >
              أضف إلى السلة
            </AddToCartButton>
            <a href="#order" className="btn btn-outline">اطلب الآن</a>
          </div>

          <OrderForm
            kind="offer"
            item={{ id: pack.id, slug: pack.slug, name: pack.title, price: pack.price, image: pack.image }}
            offerSlug={pack.slug}
            source="offer_landing"
            landingPath={`/offer/${pack.slug}`}
          />

          <div className="trust-grid mt-6" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
            <div className="trust-item"><div className="trust-icon" aria-hidden="true">💵</div><div><div className="trust-title">الدفع عند الاستلام</div><div className="trust-desc">ادفع عند وصول طلبك</div></div></div>
            <div className="trust-item"><div className="trust-icon" aria-hidden="true">🚚</div><div><div className="trust-title">توصيل سريع</div><div className="trust-desc">لكل الولايات</div></div></div>
          </div>
        </div>
      </div>

      <p className="text-center text-xs muted mt-6">
        <Link href="/" style={{ color: 'var(--brand-purple)', fontWeight: 700 }}>← العودة إلى متجر Skinova</Link>
      </p>
      <MobileOrderBar price={pack.price} compare={pack.originalPrice} label="اطلب العرض" />
    </div>
  )
}
