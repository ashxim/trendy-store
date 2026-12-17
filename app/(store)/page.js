import Link from 'next/link'
import SmartImage from '@/components/SmartImage'
import ProductCard from '@/components/ProductCard'
import Reveal from '@/components/Reveal'
import { getProducts, getCategories, getPacks, getLiveProductOffers } from '@/lib/catalog'
import { FEEDBACK_IMAGES, REVIEW_QUOTES } from '@/lib/feedbacks'
import { formatDA } from '@/lib/format'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Skinova — متجر العناية والجمال',
  description: 'تسوق منتجات العناية والجمال الأصلية من Skinova. عروض وباقات، الدفع عند الاستلام، وتوصيل لكل الولايات الجزائرية.',
}

const TRUST = [
  { icon: '💵', title: 'الدفع عند الاستلام', desc: 'ادفع نقدًا عند وصول طلبك' },
  { icon: '🚚', title: 'توصيل سريع', desc: 'لكلولايات الجزائر' },
  { icon: '🔄', title: 'استبدال سهل', desc: 'تواصل معنا لأي مشكلة' },
  { icon: '💬', title: 'دعم العملاء', desc: 'نرافقك قبل وبعد الطلب' },
]

export default async function HomePage() {
  const [products, categories, packs, productOffers] = await Promise.all([
    getProducts(),
    getCategories(),
    getPacks(),
    getLiveProductOffers(),
  ])

  const newArrivals = products.filter((p) => p.showNew).slice(0, 8)
  const bestSellers = products.filter((p) => p.showBestSeller).slice(0, 8)
  const newList = newArrivals.length ? newArrivals : products.slice(0, 8)
  const bestList = bestSellers.length ? bestSellers : products.slice(0, 8)
  const hasOffers = packs.length > 0 || productOffers.length > 0

  return (
    <>
      {/* Brand hero — not tied to any product */}
      <section className="hero">
        <div className="container hero-inner">
          <span className="eyebrow">Skinova Store</span>
          <h1>جمالك يبدأ مع <span className="grad">Skinova</span></h1>
          <p className="hero-sub">
            منتجات العناية والجمال الأصلية، مختارة بعناية لتصل إليك أينما كنت في الجزائر. تسوق بسهولة وادفع عند الاستلام.
          </p>
          <div className="hero-cta-row">
            <Link href="/shop" className="btn btn-primary btn-lg">تسوق الآن</Link>
            <Link href="/offers" className="btn btn-outline btn-lg">شاهد العروض</Link>
          </div>
          <div className="hero-chips">
            <span className="hero-chip">💵 الدفع عند الاستلام</span>
            <span className="hero-chip">🚚 توصيل لكل الولايات</span>
            <span className="hero-chip">✨ منتجات أصلية</span>
          </div>
        </div>
      </section>

      {/* Categories */}
      {categories.length > 0 && (
        <section className="section" style={{ paddingBottom: 0 }}>
          <div className="container">
            <Reveal>
              <div className="section-head">
                <div>
                  <h2 className="section-title">تسوق حسب التصنيف</h2>
                  <p className="section-sub">اختر التصنيف المناسب لك</p>
                </div>
              </div>
            </Reveal>
            <div className="cat-strip">
              {categories.map((c) => (
                <Link key={c.id} href={`/category/${c.slug}`} className="cat-card">
                  <div className="cat-card-img">
                    {c.image
                      ? <SmartImage src={c.image} alt={c.name} sizes="128px" />
                      : <span className="cat-letter">{c.name.slice(0, 1)}</span>}
                  </div>
                  <div className="cat-card-name">{c.name}</div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* New arrivals */}
      <section className="section">
        <div className="container">
          <Reveal>
            <div className="section-head">
              <div>
                <h2 className="section-title">وصل حديثًا</h2>
                <p className="section-sub">أحدث منتجاتنا في المتجر</p>
              </div>
              <Link href="/shop" className="text-link">عرض الكل ←</Link>
            </div>
          </Reveal>
          {newList.length ? (
            <div className="product-grid">
              {newList.map((p, i) => (
                <Reveal key={p.id} delay={Math.min(i, 5) * 50}>
                  <ProductCard product={p} priority={i < 4} />
                </Reveal>
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <h3>لا توجد منتجات بعد</h3>
              <p className="text-sm">أضف المنتجات من لوحة التحكم لتظهر هنا تلقائيًا.</p>
            </div>
          )}
        </div>
      </section>

      {/* Best sellers */}
      {bestList.length > 0 && (
        <section className="section section-soft">
          <div className="container">
            <Reveal>
              <div className="section-head">
                <div>
                  <h2 className="section-title">الأكثر مبيعًا</h2>
                  <p className="section-sub">المنتجات التي يحبها عملاؤنا</p>
                </div>
                <Link href="/shop" className="text-link">عرض الكل ←</Link>
              </div>
            </Reveal>
            <div className="product-grid">
              {bestList.map((p, i) => (
                <Reveal key={p.id} delay={Math.min(i, 5) * 50}>
                  <ProductCard product={p} />
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Offers / Packs */}
      {hasOffers && (
        <section className="section">
          <div className="container">
            <Reveal>
              <div className="section-head">
                <div>
                  <h2 className="section-title">العروض والباقات</h2>
                  <p className="section-sub">وفّر أكثر مع عروضنا الحالية</p>
                </div>
                <Link href="/offers" className="text-link">كل العروض ←</Link>
              </div>
            </Reveal>
            <div className="offer-grid">
              {packs.map((pack, i) => (
                <Reveal key={pack.id} delay={i * 60}>
                  <article className="offer-card">
                    <Link href={`/offer/${pack.slug}`} className="offer-media">
                      <SmartImage src={pack.image} alt={pack.title} sizes="(max-width: 768px) 90vw, 33vw" />
                      {pack.discountPct > 0 && <span className="badge badge-gradient" style={{ position: 'absolute', top: 12, insetInlineStart: 12 }}>-{pack.discountPct}%</span>}
                    </Link>
                    <div className="offer-body">
                      <Link href={`/offer/${pack.slug}`} className="offer-title">{pack.title}</Link>
                      <p className="offer-desc">{pack.shortDescription || pack.items.map((it) => `${it.name} ×${it.quantity}`).join(' + ')}</p>
                      <div className="offer-price-row">
                        <span className="offer-price">{formatDA(pack.price)}</span>
                        {pack.originalPrice > pack.price && <span className="offer-old">{formatDA(pack.originalPrice)}</span>}
                        {pack.savings > 0 && <span className="offer-save">وفّر {formatDA(pack.savings)}</span>}
                      </div>
                      <Link href={`/offer/${pack.slug}`} className="btn btn-primary btn-block mt-2">اطلب العرض الآن</Link>
                    </div>
                  </article>
                </Reveal>
              ))}
              {productOffers.slice(0, Math.max(0, 4 - packs.length)).map((p) => {
                const pct = p.oldPrice > p.price ? Math.round(((p.oldPrice - p.price) / p.oldPrice) * 100) : 0
                return (
                  <Reveal key={p.id}>
                    <article className="offer-card">
                      <Link href={`/p/${p.slug}`} className="offer-media">
                        <SmartImage src={p.image} alt={p.name} sizes="(max-width: 768px) 90vw, 33vw" />
                        {pct > 0 && <span className="badge badge-sale" style={{ position: 'absolute', top: 12, insetInlineStart: 12 }}>-{pct}%</span>}
                      </Link>
                      <div className="offer-body">
                        <Link href={`/p/${p.slug}`} className="offer-title">{p.name}</Link>
                        <p className="offer-desc">{p.shortDescription}</p>
                        <div className="offer-price-row">
                          <span className="offer-price">{formatDA(p.price)}</span>
                          {p.oldPrice > p.price && <span className="offer-old">{formatDA(p.oldPrice)}</span>}
                        </div>
                        <Link href={`/p/${p.slug}`} className="btn btn-primary btn-block mt-2">اطلب الآن</Link>
                      </div>
                    </article>
                  </Reveal>
                )
              })}
            </div>
          </div>
        </section>
      )}

      {/* Trust badges */}
      <section className="section section-blush">
        <div className="container">
          <div className="trust-grid">
            {TRUST.map((t, i) => (
              <Reveal key={t.title} delay={i * 60}>
                <div className="trust-item">
                  <div className="trust-icon" style={{ fontSize: 20 }} aria-hidden="true">{t.icon}</div>
                  <div>
                    <div className="trust-title">{t.title}</div>
                    <div className="trust-desc">{t.desc}</div>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Customer feedback */}
      <section className="section">
        <div className="container">
          <Reveal>
            <div className="section-head">
              <div>
                <h2 className="section-title">آراء عملائنا</h2>
                <p className="section-sub">تقييمات حقيقية من عملاء Skinova</p>
              </div>
            </div>
          </Reveal>
          <div className="reviews-layout">
            <Reveal>
              <div className="space-y">
                {REVIEW_QUOTES.map((r) => (
                  <div className="review-quote" key={r.name}>
                    <p>«{r.text}»</p>
                    <div className="review-author">
                      <span className="review-avatar">{r.initial}</span>
                      <div>
                        <strong style={{ fontSize: 13.5 }}>{r.name}</strong>
                        <div className="review-stars">★★★★★</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Reveal>
            <Reveal delay={100}>
              <div className="feedback-grid">
                {FEEDBACK_IMAGES.map((file) => (
                  <div className="feedback-photo" key={file}>
                    <SmartImage src={`/images/feedbacks/${file}`} alt="صورة تقييم من عميل" sizes="(max-width: 640px) 50vw, 33vw" />
                  </div>
                ))}
              </div>
            </Reveal>
          </div>
        </div>
      </section>
    </>
  )
}
