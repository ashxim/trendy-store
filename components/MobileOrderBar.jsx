import { PriceText } from '@/components/Price'

/* Sticky bottom bar on small screens. It links to the order form on the page. */
export default function MobileOrderBar({ price, compare = null, label = 'اطلب الآن' }) {
  return (
    <div className="mobile-order-bar" role="region" aria-label="طلب سريع">
      <div className="mobile-order-price">
        <PriceText value={price} />
        {compare != null && Number(compare) > Number(price) && (
          <s className="price-old"><PriceText value={compare} /></s>
        )}
      </div>
      <a href="#order" className="btn btn-primary">{label}</a>
    </div>
  )
}
