import Link from 'next/link'
import SmartImage from '@/components/SmartImage'
import AddToCartButton from '@/components/AddToCartButton'
import Price, { DiscountBadge } from '@/components/Price'
import { discountPercent } from '@/lib/formatPrice'
import { isOfferLive } from '@/lib/catalog'

export default function ProductCard({ product, priority = false }) {
  const onOffer = isOfferLive(product)
  const compare = onOffer ? product.oldPrice : (product.oldPrice && product.oldPrice > product.price ? product.oldPrice : null)
  const pct = discountPercent(product.price, compare)
  const href = `/p/${product.slug}`
  const outOfStock = product.stock != null && Number(product.stock) <= 0
  const cartItem = {
    id: product.id,
    slug: product.slug,
    name: product.name,
    price: product.price,
    image: product.image,
    kind: 'product',
  }
  return (
    <article className="product-card">
      <Link href={href} className="pc-img" aria-label={product.name}>
        <SmartImage src={product.image} alt={product.name} priority={priority} />
        <div className="pc-badges">
          {pct > 0 && <DiscountBadge percent={pct} />}
          {outOfStock && <span className="badge badge-danger">نفد المخزون</span>}
          {product.badge && <span className="badge badge-muted">{product.badge}</span>}
        </div>
        {!outOfStock && (
          <span className="pc-quick-add" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6h15l-1.5 9h-12z" /><path d="M6 6 5 3H2" /></svg>
          </span>
        )}
      </Link>
      <div className="pc-body">
        <Link href={href} className="pc-name">{product.name}</Link>
        {product.shortDescription && <span className="pc-short">{product.shortDescription}</span>}
        <Price className="pc-price-row" nowClassName="pc-price" oldClassName="pc-old" value={product.price} compare={compare} />
        {product.sellByUnit && product.unitPrice > 0 && <span className="text-xs" style={{ color: 'var(--brand-purple)', fontWeight: 700 }}>يُباع بالحبة: {product.unitPrice} د.ج</span>}
        <div className="pc-actions">
          {outOfStock
            ? <span className="btn btn-ghost" style={{ flex: 1, opacity: 0.7 }}>غير متوفر</span>
            : <AddToCartButton item={cartItem} className="btn btn-primary" showToast={false}>أضف للسلة</AddToCartButton>}
          <Link href={href} className="btn btn-outline">تفاصيل</Link>
        </div>
      </div>
    </article>
  )
}
