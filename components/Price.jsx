import { formatPrice } from '@/lib/formatPrice'

/* Price: current price + optional crossed-out old price, in one stable order
   (current first, old second). The whole group is LTR-isolated so it never
   flips or wraps in RTL text. */
export default function Price({ value, compare = null, className = '', nowClassName = 'price-now', oldClassName = 'price-old' }) {
  const hasOld = compare != null && Number(compare) > Number(value) && Number(compare) > 0
  return (
    <span className={`price ${className}`.trim()} dir="ltr" style={{ unicodeBidi: 'isolate' }}>
      <span className={nowClassName}>{formatPrice(value)}</span>
      {hasOld && <s className={oldClassName}>{formatPrice(compare)}</s>}
    </span>
  )
}

/* PriceText: a single isolated price for use inside sentences and labels. */
export function PriceText({ value, className = '' }) {
  return (
    <span className={className} dir="ltr" style={{ unicodeBidi: 'isolate', whiteSpace: 'nowrap' }}>
      {formatPrice(value)}
    </span>
  )
}

/* DiscountBadge: "-X%" always renders minus, number, percent left-to-right. */
export function DiscountBadge({ percent, className = 'badge badge-sale', prefix = '' }) {
  if (!(Number(percent) > 0)) return null
  return (
    <span className={className}>
      {prefix}
      <bdi dir="ltr" style={{ unicodeBidi: 'isolate' }}>-{Number(percent)}%</bdi>
    </span>
  )
}
