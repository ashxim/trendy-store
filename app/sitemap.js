import { getProducts, getCategories, getPacks } from '@/lib/catalog'

export const revalidate = 3600

export default async function sitemap() {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '')
  const [products, categories, packs] = await Promise.all([
    getProducts(),
    getCategories(),
    getPacks(),
  ])
  const now = new Date()
  const staticPages = ['', '/shop', '/offers', '/about', '/contact'].map((path) => ({
    url: `${base}${path || '/'}`,
    lastModified: now,
    changeFrequency: 'daily',
    priority: path === '' ? 1 : 0.7,
  }))
  const productPages = products.map((p) => ({
    url: `${base}/p/${p.slug}`,
    lastModified: p.createdAt ? new Date(p.createdAt) : now,
    changeFrequency: 'weekly',
    priority: 0.8,
  }))
  const categoryPages = categories.map((c) => ({
    url: `${base}/category/${c.slug}`,
    lastModified: now,
    changeFrequency: 'weekly',
    priority: 0.6,
  }))
  const offerPages = packs.map((p) => ({
    url: `${base}/offer/${p.slug}`,
    lastModified: now,
    changeFrequency: 'weekly',
    priority: 0.8,
  }))
  return [...staticPages, ...productPages, ...categoryPages, ...offerPages]
}
