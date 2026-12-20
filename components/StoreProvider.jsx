'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

const CART_KEY = 'skinova_cart_v2'
const LEGACY_KEYS = ['skinova_cart_v1']
const StoreContext = createContext(null)

export function useStore() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used inside StoreProvider')
  return ctx
}

/* One stable key per cart line. Old carts could store items without a key or
   with a key that no longer matches, so the key is always rebuilt from kind+id. */
function itemKey(item) {
  const kind = item?.kind === 'offer' ? 'offer' : 'product'
  const id = item?.id != null ? String(item.id).trim() : ''
  if (!id) return ''
  const variant = item?.byUnit ? 'unit' : 'box'
  return kind === 'product' ? `${kind}:${id}:${variant}` : `${kind}:${id}`
}

/* Clean a stored cart: drop broken rows, rebuild keys, merge duplicates. */
function normalizeCart(raw) {
  if (!Array.isArray(raw)) return []
  const out = []
  const seen = new Map()
  raw.forEach((it) => {
    if (!it || typeof it !== 'object') return
    const key = itemKey(it)
    const name = typeof it.name === 'string' ? it.name.trim() : ''
    const price = Number(it.price)
    if (!key || !name || !Number.isFinite(price) || price < 0) return
    const qty = Math.min(99, Math.max(1, parseInt(it.qty, 10) || 1))
    const clean = {
      ...it,
      id: String(it.id),
      kind: it.kind === 'offer' ? 'offer' : 'product',
      byUnit: it.kind !== 'offer' && Boolean(it.byUnit),
      name,
      price,
      qty,
      key,
    }
    if (seen.has(key)) {
      const prev = out[seen.get(key)]
      prev.qty = Math.min(99, prev.qty + qty)
    } else {
      seen.set(key, out.length)
      out.push(clean)
    }
  })
  return out
}

export function StoreProvider({ children }) {
  const [cart, setCart] = useState([])
  const [ready, setReady] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [toast, setToast] = useState(null)
  const toastTimer = useRef(null)

  useEffect(() => {
    try {
      let raw = localStorage.getItem(CART_KEY)
      if (raw == null) {
        /* Migrate once from the old cart key, then delete it so broken old
           items can never come back. */
        for (const oldKey of LEGACY_KEYS) {
          const legacy = localStorage.getItem(oldKey)
          if (legacy != null) {
            raw = legacy
            localStorage.removeItem(oldKey)
            break
          }
        }
      }
      const parsed = raw ? JSON.parse(raw) : []
      const clean = normalizeCart(parsed)
      setCart(clean)
      localStorage.setItem(CART_KEY, JSON.stringify(clean))
    } catch (e) { /* ignore corrupt storage */
      try { localStorage.removeItem(CART_KEY) } catch (err) { /* ignore */ }
    }
    setReady(true)
  }, [])

  useEffect(() => {
    if (!ready) return
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart)) } catch (e) { /* ignore */ }
  }, [cart, ready])

  /* Keep the cart in sync when another tab changes it. */
  useEffect(() => {
    function onStorage(e) {
      if (e.key !== CART_KEY || e.newValue == null) return
      try { setCart(normalizeCart(JSON.parse(e.newValue))) } catch (err) { /* ignore */ }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type })
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 2600)
  }, [])

  const addItem = useCallback((item, qty = 1) => {
    const key = itemKey(item) || (item.key ? String(item.key) : '')
    if (!key) return
    const addQty = Math.min(99, Math.max(1, parseInt(qty, 10) || 1))
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.key === key)
      if (idx >= 0) {
        const next = prev.slice()
        next[idx] = {
          ...next[idx],
          ...item,
          id: String(item.id),
          kind: item.kind === 'offer' ? 'offer' : 'product',
          byUnit: item.kind !== 'offer' && Boolean(item.byUnit),
          key,
          qty: Math.min(99, (Number(next[idx].qty) || 0) + addQty),
        }
        return next
      }
      return [...prev, {
        ...item,
        id: String(item.id),
        kind: item.kind === 'offer' ? 'offer' : 'product',
        byUnit: item.kind !== 'offer' && Boolean(item.byUnit),
        key,
        qty: addQty,
      }]
    })
    setDrawerOpen(true)
  }, [])

  const updateQty = useCallback((key, qty) => {
    const id = key != null ? String(key) : ''
    if (!id) return
    setCart((prev) => {
      const nextQty = parseInt(qty, 10)
      if (!Number.isFinite(nextQty) || nextQty <= 0) return prev.filter((c) => c.key !== id)
      return prev.map((c) => (c.key === id ? { ...c, qty: Math.min(99, nextQty) } : c))
    })
  }, [])

  const removeItem = useCallback((key) => {
    const id = key != null ? String(key) : ''
    if (!id) return
    setCart((prev) => prev.filter((c) => c.key !== id))
  }, [])

  const clearCart = useCallback(() => setCart([]), [])

  const value = useMemo(() => {
    const count = cart.reduce((s, c) => s + (Number(c.qty) || 0), 0)
    const subtotal = cart.reduce((s, c) => s + (Number(c.price) || 0) * (Number(c.qty) || 0), 0)
    return {
      cart, count, subtotal, ready,
      addItem, updateQty, removeItem, clearCart,
      drawerOpen, setDrawerOpen,
      toast, showToast,
    }
  }, [cart, ready, addItem, updateQty, removeItem, clearCart, drawerOpen, toast, showToast])

  return (
    <StoreContext.Provider value={value}>
      {children}
      {toast && (
        <div className="toast-wrap">
          <div className={`toast ${toast.type || ''}`}>{toast.message}</div>
        </div>
      )}
    </StoreContext.Provider>
  )
}
