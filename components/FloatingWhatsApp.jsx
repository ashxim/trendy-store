'use client'

import { useEffect, useState } from 'react'
import { whatsappUrl } from '@/lib/siteConfig'

export default function FloatingWhatsApp() {
  const [message, setMessage] = useState('مرحبًا، أريد الاستفسار عن منتجات Skinova')

  useEffect(() => {
    try {
      setMessage(`مرحبًا، أريد الاستفسار عن منتجات Skinova\n${window.location.href}`)
    } catch (e) { /* keep default message */ }
  }, [])

  return (
    <a
      href={whatsappUrl(message)}
      target="_blank"
      rel="noopener noreferrer"
      className="wa-float"
      aria-label="تواصل معنا على واتساب"
      title="واتساب"
    >
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 21l2.2-5.2A8.5 8.5 0 1 1 21 11.5Z" />
        <path d="M8.5 9.5c1.5 3 3 4.5 6 6" />
      </svg>
    </a>
  )
}
