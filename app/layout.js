import './globals.css'
import MetaPixel from '@/components/MetaPixel'

export const metadata = {
  title: {
    default: 'Skinova — متجر العناية والجمال',
    template: '%s | Skinova',
  },
  description: 'Skinova — متجر إلكتروني للعناية والجمال في الجزائر. الدفع عند الاستلام وتوصيل لكل الولايات.',
  applicationName: 'Skinova',
  icons: { icon: '/icon.svg' },
}

export default function RootLayout({ children }) {
  return (
    <html lang="ar" dir="rtl">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cairo:wght@500;600;700;800&family=Tajawal:wght@400;500;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <MetaPixel />
        {children}
      </body>
    </html>
  )
}
