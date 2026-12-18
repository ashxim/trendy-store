import Link from 'next/link'
import { notFound } from 'next/navigation'
import ProductGallery from '@/components/ProductGallery'
import ProductCard from '@/components/ProductCard'
import OrderForm from '@/components/OrderForm'
import PixelTracker from '@/components/PixelTracker'
import { getProductBySlug, getProducts, isOfferLive } from '@/lib/catalog'
import Price, { PriceText, DiscountBadge } from '@/components/Price'
import MobileOrderBar from '@/components/MobileOrderBar'
import WhatsAppButton from '@/components/WhatsAppButton'
import { discountPercent } from '@/lib/formatPrice'

export const dynamic = 'force-dynamic'

function siteUrl() {
  const base = process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '')
  return base.replace(/\/$/, '')
}

export async function generateMetadata({ params }) {
  const product = await getProductBySlug(params.slug)
  if (!product || !product.active) return { title: 'المنتج غير موجود' }
  const title = product.name
  const description = product.shortDescription || product.short || `اطلب ${product.name} من Skinova. الدفع عند الاستلام والتوصيل لكل الولايات.`
  const image = product.image ? (product.image.startsWith('http') ? product.image : `${siteUrl()}${product.image}`) : undefined
  return {
    title,
    description,
    alternates: { canonical: `${siteUrl()}/p/${product.slug}` },
    openGraph: {
      title,
      description,
      type: 'website',
      url: `${siteUrl()}/p/${product.slug}`,
      images: image ? [{ url: image }] : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: image ? [image] : undefined,
    },
    other: {
      'product:price:amount': String(product.price),
      'product:price:currency': 'DZD',
    },
  }
}

export default async function ProductPage({ params }) {
  const product = await getProductBySlug(params.slug)
  if (!product || !product.active) notFound()

  const all = await getProducts()
  const related = all.filter((p) => p.id !== product.id && p.categoryId && p.categoryId === product.categoryId).slice(0, 4)
  const onOffer = isOfferLive(product)
  const compare = (onOffer || (product.oldPrice && product.oldPrice > product.price)) ? product.oldPrice : null
  const pct = discountPercent(product.price, compare)
  const outOfStock = product.stock != null && Number(product.stock) <= 0

  return (
    <div className="container section" style={{ paddingTop: 24 }}>
      <PixelTracker
        event="ViewContent"
        params={{
          content_ids: [product.id],
          content_name: product.name,
          content_type: 'product',
          value: product.price,
          currency: 'DZD',
        }}
      />

      <nav className="text-xs muted mb-4" aria-label="مسار التنقل">
        <Link href="/">الرئيسية</Link> / <Link href="/shop">المتجر</Link> / <span>{product.name}</span>
      </nav>

      <div className="product-layout">
        <div>
          <ProductGallery images={product.images} name={product.name} />
        </div>

        <div>
          {pct > 0 && <DiscountBadge percent={pct} prefix="خصم " />}
          {product.badge && <span className="badge badge-muted" style={{ marginInlineStart: 6 }}>{product.badge}</span>}
          <h1 className="product-title mt-2">{product.name}</h1>
          {product.tagline && <p className="eyebrow mt-2">{product.tagline}</p>}

          <div className="product-price-wrap">
            <Price className="product-price-row" nowClassName="product-price" oldClassName="product-old" value={product.price} compare={compare} />
            {pct > 0 && <span className="offer-save">وفّر <PriceText value={compare - product.price} /></span>}
          </div>

          {product.reviews && (
            <div className="text-sm" style={{ marginBottom: 12 }}>
              <span className="review-stars">★★★★★</span>{' '}
              <span className="muted">{product.reviews} تقييم</span>
            </div>
          )}

          {product.shortDescription && (
            <p style={{ color: 'var(--ink-dim)', fontSize: 14, lineHeight: 1.9 }}>{product.shortDescription}</p>
          )}

          {product.benefits.length > 0 && (
            <ul className="benefit-list" style={{ marginBottom: 20 }}>
              {product.benefits.map((b, i) => (
                <li key={i}>
                  <span className="badge badge-gradient" style={{ height: 22, width: 22, padding: 0, justifyContent: 'center', flexShrink: 0 }}>{i + 1}</span>
                  <div>
                    <strong>{b.t}</strong>
                    {b.d && <span>{b.d}</span>}
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="product-wa-row">
            <WhatsAppButton
              className="btn btn-outline btn-block"
              label="اسأل عن المنتج على واتساب"
              message={`مرحبًا، أريد طلب ${product.name}\n${siteUrl()}/p/${product.slug}`}
            />
          </div>

          {outOfStock ? (
            <div className="form-card text-center">
              <span className="badge badge-danger">نفد المخزون حاليًا</span>
              <p className="muted mt-4 text-sm">هذا المنتج غير متوفر حاليًا. تصفح منتجات أخرى من المتجر.</p>
              <Link href="/shop" className="btn btn-outline mt-4">تصفح المتجر</Link>
            </div>
          ) : (
            <OrderForm
              kind="product"
              item={{ id: product.id, slug: product.slug, name: product.name, price: product.price, image: product.image }}
              source="product_landing"
              landingPath={`/p/${product.slug}`}
            />
          )}

          <div className="trust-grid mt-6" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
            <div className="trust-item"><div className="trust-icon" aria-hidden="true">💵</div><div><div className="trust-title">الدفع عند الاستلام</div><div className="trust-desc">ادفع عند وصول طلبك</div></div></div>
            <div className="trust-item"><div className="trust-icon" aria-hidden="true">🚚</div><div><div className="trust-title">توصيل سريع</div><div className="trust-desc">لكل الولايات</div></div></div>
          </div>
        </div>
      </div>

      {related.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2 className="section-title">منتجات مشابهة</h2>
          </div>
          <div className="product-grid">
            {related.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      )}
      <p className="text-center text-xs muted mt-6">
        <Link href="/" style={{ color: 'var(--brand-purple)', fontWeight: 700 }}>← العودة إلى متجر Skinova</Link>
      </p>
      <MobileOrderBar price={product.price} compare={compare} label="اطلب الآن" />
    </div>
  )
}
