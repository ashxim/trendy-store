import Link from 'next/link'
import { notFound } from 'next/navigation'
import ProductGallery from '@/components/ProductGallery'
import AddToCartButton from '@/components/AddToCartButton'
import BuyNowButton from '@/components/BuyNowButton'
import ProductCard from '@/components/ProductCard'
import SmartImage from '@/components/SmartImage'
import { getProductBySlug, getProducts, isOfferLive } from '@/lib/catalog'
import { formatDA, discountPercent } from '@/lib/format'

export const dynamic = 'force-dynamic'

function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')
}

export async function generateMetadata({ params }) {
  const product = await getProductBySlug(params.slug)
  if (!product) return { title: 'المنتج غير موجود' }
  const title = product.name
  const description = product.shortDescription || product.short || `تسوق ${product.name} من Skinova. الدفع عند الاستلام والتوصيل لكل الولايات.`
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
  const cartItem = {
    id: product.id, slug: product.slug, name: product.name, price: product.price,
    image: product.image, kind: 'product',
  }

  return (
    <div className="container section">
      <nav className="text-xs muted mb-4" aria-label="مسار التنقل">
        <Link href="/">الرئيسية</Link> / <Link href="/shop">المتجر</Link> / <span>{product.name}</span>
      </nav>

      <div className="product-layout">
        <ProductGallery images={product.images} name={product.name} />

        <div>
          {pct > 0 && <span className="badge badge-sale">خصم {pct}%</span>}
          {product.badge && <span className="badge badge-muted" style={{ marginInlineStart: 6 }}>{product.badge}</span>}
          <h1 className="product-title mt-2">{product.name}</h1>
          {product.tagline && <p className="eyebrow mt-2">{product.tagline}</p>}

          <div className="product-price-row">
            <span className="product-price">{formatDA(product.price)}</span>
            {compare && compare > product.price && <span className="product-old">{formatDA(compare)}</span>}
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

          {outOfStock ? (
            <div className="mt-4"><span className="badge badge-danger">نفد المخزون حاليًا</span></div>
          ) : (
            <div className="flex flex-wrap gap-2 mt-4">
              <BuyNowButton item={cartItem} className="btn btn-primary btn-lg" />
              <AddToCartButton item={cartItem} className="btn btn-outline btn-lg">أضف إلى السلة</AddToCartButton>
            </div>
          )}

          {product.benefits.length > 0 && (
            <ul className="benefit-list">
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
    </div>
  )
}
