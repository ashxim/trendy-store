'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

const CART_KEY = 'skinova_cart_v1'
const StoreContext = createContext(null)

export function useStore() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used inside StoreProvider')
  return ctx
}

export function StoreProvider({ children }) {
  const [cart, setCart] = useState([])
  const [ready, setReady] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [toast, setToast] = useState(null)
  const toastTimer = useRef(null)

  useEffect(() => {
    try {
      const raw = localStorage.getItem(CART_KEY)
      const parsed = raw ? JSON.parse(raw) : []
      if (Array.isArray(parsed)) setCart(parsed)
    } catch (e) { /* ignore corrupt storage */ }
    setReady(true)
  }, [])

  useEffect(() => {
    if (!ready) return
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart)) } catch (e) { /* ignore */ }
  }, [cart, ready])

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type })
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 2600)
  }, [])

  const addItem = useCallback((item, qty = 1) => {
    const key = item.key || (item.kind === 'offer' ? `offer:${item.id}` : `product:${item.id}`)
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.key === key)
      const nextQty = Math.min(99, (idx >= 0 ? prev[idx].qty : 0) + qty)
      if (idx >= 0) {
        const next = prev.slice()
        next[idx] = { ...next[idx], ...item, key, qty: nextQty }
        return next
      }
      return [...prev, { ...item, key, qty: Math.max(1, qty) }]
    })
    setDrawerOpen(true)
  }, [])

  const updateQty = useCallback((key, qty) => {
    setCart((prev) => {
      if (qty <= 0) return prev.filter((c) => c.key !== key)
      return prev.map((c) => (c.key === key ? { ...c, qty: Math.min(99, qty) } : c))
    })
  }, [])

  const removeItem = useCallback((key) => {
    setCart((prev) => prev.filter((c) => c.key !== key))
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
