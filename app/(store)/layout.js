import { StoreProvider } from '@/components/StoreProvider'
import Header from '@/components/Header'
import Footer from '@/components/Footer'
import TrackingCapture from '@/components/TrackingCapture'
import FloatingWhatsApp from '@/components/FloatingWhatsApp'
import { getCategories } from '@/lib/catalog'

export const dynamic = 'force-dynamic'

export default async function StoreLayout({ children }) {
  const categories = await getCategories()
  return (
    <StoreProvider>
      <TrackingCapture />
      <Header categories={categories.map((c) => ({ id: c.id, name: c.name, slug: c.slug }))} />
      <main>{children}</main>
      <Footer />
      <FloatingWhatsApp />
    </StoreProvider>
  )
}
