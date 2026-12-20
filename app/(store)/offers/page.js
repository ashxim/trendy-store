import Link from 'next/link'
import ProductCard from '@/components/ProductCard'
import PackCollage from '@/components/PackCollage'
import AddToCartButton from '@/components/AddToCartButton'
import Reveal from '@/components/Reveal'
import { getPacks, getLiveProductOffers } from '@/lib/catalog'
import Price, { PriceText, DiscountBadge } from '@/components/Price'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'العروض والباقات' }

export default async function OffersPage() {
  const [packs, productOffers] = await Promise.all([getPacks(), getLiveProductOffers()])

  return (
    <div className="container section">
      <div className="section-head">
        <div>
          <span className="eyebrow">Skinova Offers</span>
          <h1 className="section-title mt-2">العروض والباقات</h1>
          <p className="section-sub">وفّر أكثر مع باقاتنا وعروضنا الحالية</p>
        </div>
      </div>

      {packs.length > 0 && (
        <>
          <h2 className="font-display mb-4" style={{ fontSize: 18 }}>الباقات</h2>
          <div className="offer-grid mb-6">
            {packs.map((pack, i) => (
              <Reveal key={pack.id} delay={i * 60}>
                <article className="offer-card">
                  <Link href={`/offer/${pack.slug}`} className="offer-media">
                    <PackCollage images={pack.itemImages} fallback={pack.image} name={pack.title} sizes="(max-width: 768px) 90vw, 33vw" />
                    {pack.discountPct > 0 && <DiscountBadge percent={pack.discountPct} className="badge badge-gradient" />}
                  </Link>
                  <div className="offer-body">
                    <Link href={`/offer/${pack.slug}`} className="offer-title">{pack.title}</Link>
                    <p className="offer-desc">{pack.shortDescription || pack.items.map((it) => `${it.name} ×${it.quantity}`).join(' + ')}</p>
                    <div className="offer-price-wrap">
                      <Price className="offer-price-row" nowClassName="offer-price" oldClassName="offer-old" value={pack.price} compare={pack.originalPrice} />
                      {pack.savings > 0 && <span className="offer-save">وفّر <PriceText value={pack.savings} /></span>}
                    </div>
                    <div className="flex gap-2 mt-2" style={{ flexWrap: 'wrap' }}>
                      <AddToCartButton
                        item={{ id: pack.id, slug: pack.slug, name: pack.title, price: pack.price, image: pack.image, kind: 'offer' }}
                        className="btn btn-primary"
                        style={{ flex: 1 }}
                      >
                        أضف إلى السلة
                      </AddToCartButton>
                      <Link href={`/offer/${pack.slug}`} className="btn btn-outline" style={{ flex: 1, textAlign: 'center' }}>تفاصيل</Link>
                    </div>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </>
      )}

      {productOffers.length > 0 && (
        <>
          <h2 className="font-display mb-4" style={{ fontSize: 18 }}>عروض خاصة</h2>
          <div className="product-grid">
            {productOffers.map((p, i) => (
              <Reveal key={p.id} delay={Math.min(i, 5) * 50}>
                <ProductCard product={p} />
              </Reveal>
            ))}
          </div>
        </>
      )}

      {!packs.length && !productOffers.length && (
        <div className="empty-state">
          <h3>لا توجد عروض حاليًا</h3>
          <p className="text-sm">تفقد المتجر لاكتشاف المنتجات الجديدة.</p>
          <Link href="/shop" className="btn btn-primary mt-4">تسوق الآن</Link>
        </div>
      )}
    </div>
  )
}
