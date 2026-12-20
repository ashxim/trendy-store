import { StoreProvider } from '@/components/StoreProvider'
import Header from '@/components/Header'
import Footer from '@/components/Footer'
import TrackingCapture from '@/components/TrackingCapture'
import { getCategories } from '@/lib/catalog'

export const dynamic = 'force-dynamic'

export default async function StoreLayout({ children }) {
  const categories = await getCategories()
  const navCategories = categories.map((c) => ({ id: c.id, name: c.name, slug: c.slug }))
  return (
    <StoreProvider>
      <TrackingCapture />
      <Header categories={navCategories} />
      <main>{children}</main>
      <Footer categories={navCategories} />
    </StoreProvider>
  )
}
