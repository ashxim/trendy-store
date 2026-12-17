'use client'

import { useEffect } from 'react'

const KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid']
const STORAGE_KEY = 'skinova_tracking'

export function readTracking() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch (e) {
    return {}
  }
}

export default function TrackingCapture() {
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search)
      const found = {}
      KEYS.forEach((k) => {
        const v = params.get(k)
        if (v) found[k] = v.slice(0, 300)
      })
      if (!Object.keys(found).length) return
      const existing = readTracking()
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ...existing, ...found }))
    } catch (e) { /* ignore */ }
  }, [])
  return null
}
