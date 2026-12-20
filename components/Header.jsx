'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import SmartImage from '@/components/SmartImage'
import { useStore } from '@/components/StoreProvider'
import Price, { PriceText } from '@/components/Price'

function Icon({ name, size = 20 }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }
  if (name === 'search') return <svg {...common}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
  if (name === 'cart') return <svg {...common}><path d="M6 6h15l-1.5 9h-12z" /><path d="M6 6 5 3H2" /><circle cx="9.5" cy="20" r="1.3" /><circle cx="17.5" cy="20" r="1.3" /></svg>
  if (name === 'menu') return <svg {...common}><path d="M4 6h16M4 12h16M4 18h16" /></svg>
  if (name === 'close') return <svg {...common}><path d="M6 6l12 12M18 6 6 18" /></svg>
  if (name === 'trash') return <svg {...common}><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13" /></svg>
  return null
}

function CartDrawer() {
  const { cart, count, subtotal, updateQty, removeItem, clearCart, drawerOpen, setDrawerOpen } = useStore()
  return (
    <>
      <div className={`overlay ${drawerOpen ? 'open' : ''}`} onClick={() => setDrawerOpen(false)} aria-hidden="true" />
      <aside className={`drawer ${drawerOpen ? 'open' : ''}`} aria-label="سلة المشتريات">
        <div className="drawer-head">
          <strong className="font-display" style={{ fontSize: 16 }}>سلة المشتريات ({count})</strong>
          <button type="button" className="btn btn-icon" onClick={() => setDrawerOpen(false)} aria-label="إغلاق"><Icon name="close" size={18} /></button>
        </div>
        <div className="drawer-body">
          {!cart.length ? (
            <div className="empty-state">
              <div className="cart-empty-icon" aria-hidden="true">🛍️</div>
              <h3>السلة فارغة</h3>
              <p className="text-sm">أضف منتجاتك المفضلة وابدأ التسوق.</p>
              <Link href="/shop" className="btn btn-primary mt-4" onClick={() => setDrawerOpen(false)}>تسوق الآن</Link>
            </div>
          ) : (
            <div className="space-y">
              {cart.map((item) => {
                const qty = Number(item.qty) || 1
                const unit = Number(item.price) || 0
                return (
                  <div className="cart-item cart-item-sm" key={item.key}>
                    <div className="cart-item-img">
                      <SmartImage src={item.image} alt={item.name} sizes="72px" />
                    </div>
                    <div className="cart-item-body">
                      <div className="cart-item-top">
                        <div style={{ minWidth: 0 }}>
                          <span className={`cart-kind ${item.kind === 'offer' ? 'offer' : 'product'}`}>
                            {item.kind === 'offer' ? '🎁 باقة' : 'منتج'}
                          </span>
                          <div className="cart-item-name">{item.name}</div>
                          <div className="cart-item-unit"><PriceText value={unit} /></div>
                        </div>
                        <Price className="cart-item-total" value={unit * qty} />
                      </div>
                      <div className="cart-item-actions">
                        <div className="qty-control" aria-label={`كمية ${item.name}`}>
                          <button type="button" onClick={() => updateQty(item.key, qty - 1)} aria-label="تقليل">−</button>
                          <span>{qty}</span>
                          <button type="button" onClick={() => updateQty(item.key, qty + 1)} aria-label="زيادة">+</button>
                        </div>
                        <button type="button" className="cart-item-remove" onClick={() => removeItem(item.key)} aria-label="إزالة">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13" /></svg>
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
        {cart.length > 0 && (
          <div className="drawer-foot">
            <div className="sum-row" style={{ paddingBottom: 8 }}>
              <span className="sum-label">المجموع الفرعي</span>
              <Price className="drawer-subtotal" value={subtotal} />
            </div>
            <div className="flex gap-2">
              <Link href="/checkout" className="btn btn-primary btn-block" onClick={() => setDrawerOpen(false)}>إتمام الطلب</Link>
              <Link href="/cart" className="btn btn-outline" onClick={() => setDrawerOpen(false)}>السلة</Link>
            </div>
            <button type="button" className="cart-clear" style={{ marginTop: 10, width: '100%' }} onClick={() => {
              if (window.confirm('إفراغ السلة بالكامل؟')) clearCart()
            }}>إفراغ السلة</button>
          </div>
        )}
      </aside>
    </>
  )
}

export default function Header({ categories = [] }) {
  const { count, setDrawerOpen } = useStore()
  const [menuOpen, setMenuOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [products, setProducts] = useState([])
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    fetch('/api/products?active=1')
      .then((r) => r.json())
      .then((d) => setProducts(Array.isArray(d?.products) ? d.products : []))
      .catch(() => {})
  }, [])

  const qTrim = query.trim()
  const qLower = qTrim.toLowerCase()
  const matches = qLower.length >= 2
    ? products.filter((p) =>
        (p.name || '').toLowerCase().includes(qLower) ||
        (p.short || '').toLowerCase().includes(qLower) ||
        (p.shortDescription || '').toLowerCase().includes(qLower) ||
        (p.tagline || '').toLowerCase().includes(qLower)
      ).slice(0, 8)
    : []

  function submitSearch(e) {
    e.preventDefault()
    const q = query.trim()
    router.push(q ? `/shop?q=${encodeURIComponent(q)}` : '/shop')
    setQuery('')
  }

  function goToProduct(p) {
    router.push(`/p/${p.slug || p.id}`)
    setQuery('')
  }

  return (
    <>
      <header className="site-header">
        <div className="container header-inner">
          <button type="button" className="header-icon mobile-only" onClick={() => setMenuOpen(true)} aria-label="القائمة">
            <Icon name="menu" />
          </button>
          <Link href="/" className="logo" aria-label="Skinova — الصفحة الرئيسية">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-skinova.svg" alt="Skinova" width="130" height="32" />
          </Link>
          <div className="header-search-wrap">
            <form className="header-search" onSubmit={submitSearch} role="search">
              <Icon name="search" size={17} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن منتج..." aria-label="بحث" />
            </form>
            {qTrim.length >= 2 && (
              <div className="search-results" role="listbox">
                {matches.length ? matches.map((p) => (
                  <button key={p.id} type="button" className="search-result-item" onClick={() => goToProduct(p)}>
                    <span className="search-result-img-wrap">
                      <SmartImage src={p.image} alt={p.name} sizes="40px" />
                    </span>
                    <span className="search-result-text">
                      <span className="search-result-name">{p.name}</span>
                      {p.shortDescription && <span className="search-result-sub">{p.shortDescription}</span>}
                    </span>
                  </button>
                )) : <div className="search-result-empty">لا توجد نتائج</div>}
              </div>
            )}
          </div>
          <div className="header-actions">
            <Link href="/offers" className="nav-link hide-desktop" style={{ fontWeight: 700 }}>العروض</Link>
            <Link href="/shop" className="nav-link hide-desktop" style={{ fontWeight: 700 }}>المتجر</Link>
            <button type="button" className="header-icon" onClick={() => setDrawerOpen(true)} aria-label="سلة المشتريات">
              <Icon name="cart" />
              {count > 0 && <span className="cart-count">{count}</span>}
            </button>
          </div>
        </div>
        <nav className="header-cats" aria-label="التصنيفات">
          <div className="container header-cats-inner">
            <Link href="/" className={`nav-link ${pathname === '/' ? 'active' : ''}`}>الرئيسية</Link>
            <Link href="/shop" className="nav-link">كل المنتجات</Link>
            <Link href="/offers" className="nav-link">العروض والباقات</Link>
            <Link href="/about" className="nav-link">من نحن</Link>
            <Link href="/contact" className="nav-link">اتصل بنا</Link>
          </div>
        </nav>
      </header>

      <div className="mobile-search-bar">
        <div className="container">
          <div className="header-search-wrap">
            <form className="header-search" onSubmit={submitSearch} role="search">
              <Icon name="search" size={17} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن منتج..." aria-label="بحث" />
            </form>
            {qTrim.length >= 2 && (
              <div className="search-results" role="listbox">
                {matches.length ? matches.map((p) => (
                  <button key={p.id} type="button" className="search-result-item" onClick={() => goToProduct(p)}>
                    <span className="search-result-img-wrap">
                      <SmartImage src={p.image} alt={p.name} sizes="40px" />
                    </span>
                    <span className="search-result-text">
                      <span className="search-result-name">{p.name}</span>
                      {p.shortDescription && <span className="search-result-sub">{p.shortDescription}</span>}
                    </span>
                  </button>
                )) : <div className="search-result-empty">لا توجد نتائج</div>}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className={`overlay ${menuOpen ? 'open' : ''}`} onClick={() => setMenuOpen(false)} aria-hidden="true" />
      <aside className={`menu-panel ${menuOpen ? 'open' : ''}`} aria-label="قائمة التنقل">
        <div className="flex items-center justify-between">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-skinova.svg" alt="Skinova" height="28" />
          <button type="button" className="btn btn-icon" onClick={() => setMenuOpen(false)} aria-label="إغلاق"><Icon name="close" size={18} /></button>
        </div>
        <div className="mobile-menu-list">
          <Link href="/" onClick={() => setMenuOpen(false)}>الرئيسية</Link>
          <Link href="/shop" onClick={() => setMenuOpen(false)}>كل المنتجات</Link>
          <Link href="/offers" onClick={() => setMenuOpen(false)}>العروض والباقات</Link>
          <Link href="/cart" onClick={() => setMenuOpen(false)}>السلة ({count})</Link>
          <Link href="/about" onClick={() => setMenuOpen(false)}>من نحن</Link>
          <Link href="/contact" onClick={() => setMenuOpen(false)}>اتصل بنا</Link>
          {categories.length > 0 && (
            <>
              <div className="mobile-menu-label">التصنيفات</div>
              {categories.map((c) => (
                <Link key={c.id} href={`/category/${c.slug}`} onClick={() => setMenuOpen(false)}>{c.name}</Link>
              ))}
            </>
          )}
        </div>
      </aside>

      <CartDrawer />
    </>
  )
}
