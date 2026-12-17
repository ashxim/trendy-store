import Link from 'next/link'
import { notFound } from 'next/navigation'
import ProductCard from '@/components/ProductCard'
import Reveal from '@/components/Reveal'
import { getCategories, getProducts } from '@/lib/catalog'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }) {
  const categories = await getCategories()
  const cat = categories.find((c) => c.slug === params.slug)
  return { title: cat ? cat.name : 'التصنيف' }
}

export default async function CategoryPage({ params }) {
  const [categories, products] = await Promise.all([getCategories(), getProducts()])
  const category = categories.find((c) => c.slug === params.slug)
  if (!category) notFound()
  const list = products.filter((p) => p.categoryId === category.id)

  return (
    <div className="container section">
      <nav className="text-xs muted mb-4" aria-label="مسار التنقل">
        <Link href="/">الرئيسية</Link> / <Link href="/shop">المتجر</Link> / <span>{category.name}</span>
      </nav>
      <div className="section-head">
        <div>
          <h1 className="section-title">{category.name}</h1>
          {category.description && <p className="section-sub">{category.description}</p>}
        </div>
      </div>
      {list.length ? (
        <div className="product-grid">
          {list.map((p, i) => (
            <Reveal key={p.id} delay={Math.min(i, 5) * 50}>
              <ProductCard product={p} priority={i < 4} />
            </Reveal>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <h3>لا توجد منتجات في هذا التصنيف بعد</h3>
          <Link href="/shop" className="btn btn-primary mt-4">تصفح كل المنتجات</Link>
        </div>
      )}
    </div>
  )
}
