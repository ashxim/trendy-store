'use client'

import { useEffect } from 'react'
import { PIXEL_ID } from '@/lib/pixel'

export default function MetaPixel() {
  useEffect(() => {
    if (!PIXEL_ID) return
    if (window.fbq) {
      window.fbq('track', 'PageView')
      return
    }
    /* Standard Meta Pixel bootstrap, only loaded when the env var is set. */
    const fbq = function () {
      fbq.callMethod ? fbq.callMethod.apply(fbq, arguments) : fbq.queue.push(arguments)
    }
    if (!window._fbq) window._fbq = fbq
    fbq.push = fbq
    fbq.loaded = true
    fbq.version = '2.0'
    fbq.queue = []
    window.fbq = fbq

    const script = document.createElement('script')
    script.async = true
    script.src = 'https://connect.facebook.net/en_US/fbevents.js'
    script.onload = () => {
      window.fbq('init', PIXEL_ID)
      window.fbq('track', 'PageView')
    }
    document.head.appendChild(script)

    const img = document.createElement('img')
    img.height = 1
    img.width = 1
    img.style.display = 'none'
    img.src = `https://www.facebook.com/tr?id=${encodeURIComponent(PIXEL_ID)}&ev=PageView&noscript=1`
    img.alt = ''
    document.body.appendChild(img)
  }, [])

  return null
}
