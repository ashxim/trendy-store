import Link from 'next/link'
import ProductCard from '@/components/ProductCard'
import Reveal from '@/components/Reveal'
import { getProducts, getCategories } from '@/lib/catalog'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'المتجر' }

const PAGE_SIZE = 12

function filterAndSort(products, { q, category, sort }) {
  let list = products
  const term = String(q || '').trim().toLowerCase()
  if (term) {
    list = list.filter((p) =>
      p.name.toLowerCase().includes(term) ||
      p.short.toLowerCase().includes(term) ||
      p.shortDescription.toLowerCase().includes(term) ||
      p.tagline.toLowerCase().includes(term)
    )
  }
  if (category) list = list.filter((p) => p.categoryId === category)
  const sorted = list.slice()
  if (sort === 'price-asc') sorted.sort((a, b) => a.price - b.price)
  else if (sort === 'price-desc') sorted.sort((a, b) => b.price - a.price)
  else if (sort === 'name') sorted.sort((a, b) => a.name.localeCompare(b.name, 'ar'))
  return sorted
}

export default async function ShopPage({ searchParams }) {
  const params = searchParams || {}
  const q = params.q || ''
  const category = params.category || ''
  const sort = params.sort || ''
  const page = Math.max(1, parseInt(params.page, 10) || 1)

  const [products, categories] = await Promise.all([getProducts(), getCategories()])
  const filtered = filterAndSort(products, { q, category, sort })
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const current = Math.min(page, totalPages)
  const pageItems = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)

  const buildHref = (overrides) => {
    const sp = new URLSearchParams()
    const next = { q, category, sort, page: current, ...overrides }
    if (next.q) sp.set('q', next.q)
    if (next.category) sp.set('category', next.category)
    if (next.sort) sp.set('sort', next.sort)
    if (next.page && next.page > 1) sp.set('page', String(next.page))
    const s = sp.toString()
    return s ? `/shop?${s}` : '/shop'
  }

  return (
    <div className="container section">
      <div className="section-head">
        <div>
          <h1 className="section-title">كل المنتجات</h1>
          <p className="section-sub">{filtered.length} منتج متوفر</p>
        </div>
      </div>

      <div className="shop-layout">
        <aside className="space-y">
          <div className="filter-card">
            <div className="filter-title">التصنيفات</div>
            <div className="filter-list">
              <Link href={buildHref({ category: '', page: 1 })} className={`filter-link ${!category ? 'active' : ''}`}>كل المنتجات</Link>
              {categories.map((c) => (
                <Link key={c.id} href={buildHref({ category: c.id, page: 1 })} className={`filter-link ${category === c.id ? 'active' : ''}`}>{c.name}</Link>
              ))}
            </div>
          </div>
          <form className="filter-card" action="/shop" method="get">
            <div className="filter-title">بحث وترتيب</div>
            <div className="field">
              <label htmlFor="shop-q">ابحث</label>
              <input id="shop-q" name="q" defaultValue={q} placeholder="اسم المنتج..." />
            </div>
            {category && <input type="hidden" name="category" value={category} />}
            <div className="field">
              <label htmlFor="shop-sort">الترتيب</label>
              <select id="shop-sort" name="sort" defaultValue={sort}>
                <option value="">الأحدث</option>
                <option value="price-asc">السعر: من الأقل</option>
                <option value="price-desc">السعر: من الأعلى</option>
                <option value="name">الاسم</option>
              </select>
            </div>
            <button type="submit" className="btn btn-primary btn-block">تطبيق</button>
          </form>
        </aside>

        <div>
          {pageItems.length ? (
            <>
              <div className="product-grid">
                {pageItems.map((p, i) => (
                  <Reveal key={p.id} delay={Math.min(i, 5) * 40}>
                    <ProductCard product={p} priority={i < 4} />
                  </Reveal>
                ))}
              </div>
              {totalPages > 1 && (
                <div className="flex items-center justify-center mt-6" style={{ gap: 6, flexWrap: 'wrap' }}>
                  {current > 1 ? (
                    <Link href={buildHref({ page: current - 1 })} className="btn btn-outline btn-sm">&lt;</Link>
                  ) : (
                    <span className="btn btn-outline btn-sm" style={{ opacity: 0.4, pointerEvents: 'none' }}>&lt;</span>
                  )}
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
                    <Link
                      key={n}
                      href={buildHref({ page: n })}
                      className={n === current ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}
                      aria-current={n === current ? 'page' : undefined}
                    >
                      {n}
                    </Link>
                  ))}
                  {current < totalPages ? (
                    <Link href={buildHref({ page: current + 1 })} className="btn btn-outline btn-sm">&gt;</Link>
                  ) : (
                    <span className="btn btn-outline btn-sm" style={{ opacity: 0.4, pointerEvents: 'none' }}>&gt;</span>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="empty-state">
              <h3>لا توجد منتجات مطابقة</h3>
              <p className="text-sm">جرّب كلمات بحث أخرى أو اختر تصنيفًا مختلفًا.</p>
              <Link href="/shop" className="btn btn-primary mt-4">مسح الفلاتر</Link>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
