'use client'

import { useEffect } from 'react'
import { trackPixel } from '@/lib/pixel'

export default function PixelTracker({ event = 'ViewContent', params = {} }) {
  useEffect(() => {
    trackPixel(event, params)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return null
}
