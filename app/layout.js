import './globals.css'
import { El_Messiri, IBM_Plex_Sans_Arabic } from 'next/font/google'
import MetaPixel from '@/components/MetaPixel'

/* Self-hosted Google fonts (no external request at runtime, display=swap). */
const displayFont = El_Messiri({
  subsets: ['arabic', 'latin'],
  weight: ['500', '600', '700'],
  display: 'swap',
  variable: '--font-display-src',
})
const bodyFont = IBM_Plex_Sans_Arabic({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-body-src',
})

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '')

export const metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'Skinova — متجر العناية والجمال',
    template: '%s | Skinova',
  },
  description: 'Skinova — متجر إلكتروني للعناية والجمال في الجزائر. عروض وباقات، الدفع عند الاستلام وتوصيل لكل الولايات.',
  applicationName: 'Skinova',
  icons: { icon: '/icon.svg' },
  openGraph: {
    type: 'website',
    locale: 'ar_DZ',
    siteName: 'Skinova',
    title: 'Skinova — متجر العناية والجمال',
    description: 'منتجات العناية والجمال الأصلية في الجزائر. الدفع عند الاستلام وتوصيل لكل الولايات.',
    url: siteUrl,
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Skinova — متجر العناية والجمال',
    description: 'منتجات العناية والجمال الأصلية في الجزائر. الدفع عند الاستلام.',
  },
  alternates: { canonical: siteUrl },
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#EC4899',
}

export default function RootLayout({ children }) {
  return (
    <html lang="ar" dir="rtl" className={`${displayFont.variable} ${bodyFont.variable}`}>
      <body>
        <MetaPixel />
        {children}
      </body>
    </html>
  )
}
