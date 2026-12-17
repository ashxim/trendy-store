import Link from 'next/link'
import SmartImage from '@/components/SmartImage'
import AddToCartButton from '@/components/AddToCartButton'
import { formatDA, discountPercent } from '@/lib/format'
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
          {pct > 0 && <span className="badge badge-sale">-{pct}%</span>}
          {outOfStock && <span className="badge badge-danger">نفد المخزون</span>}
          {product.badge && <span className="badge badge-muted">{product.badge}</span>}
        </div>
      </Link>
      <div className="pc-body">
        <Link href={href} className="pc-name">{product.name}</Link>
        {product.shortDescription && <span className="pc-short">{product.shortDescription}</span>}
        <div className="pc-price-row">
          <span className="pc-price">{formatDA(product.price)}</span>
          {compare && compare > product.price && <span className="pc-old">{formatDA(compare)}</span>}
        </div>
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
