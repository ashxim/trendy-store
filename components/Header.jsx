'use client'

import Link from 'next/link'
import { useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import SmartImage from '@/components/SmartImage'
import { useStore } from '@/components/StoreProvider'
import { formatDA } from '@/lib/format'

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
  const { cart, count, subtotal, updateQty, removeItem, drawerOpen, setDrawerOpen } = useStore()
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
              <h3>السلة فارغة</h3>
              <p className="text-sm">أضف منتجاتك المفضلة وابدأ التسوق.</p>
              <Link href="/shop" className="btn btn-primary mt-4" onClick={() => setDrawerOpen(false)}>تسوق الآن</Link>
            </div>
          ) : (
            <div className="space-y">
              {cart.map((item) => (
                <div className="cart-row" key={item.key}>
                  <div className="cart-row-img"><SmartImage src={item.image} alt={item.name} sizes="64px" /></div>
                  <div className="cart-row-info">
                    <div className="cart-row-name">{item.name}</div>
                    <div className="cart-row-price">{formatDA(item.price)}</div>
                    <div className="flex items-center gap-2 mt-2">
                      <div className="qty-control">
                        <button type="button" onClick={() => updateQty(item.key, item.qty - 1)} aria-label="تقليل">−</button>
                        <span>{item.qty}</span>
                        <button type="button" onClick={() => updateQty(item.key, item.qty + 1)} aria-label="زيادة">+</button>
                      </div>
                      <button type="button" className="link-danger" onClick={() => removeItem(item.key)}>إزالة</button>
                    </div>
                  </div>
                  <strong style={{ whiteSpace: 'nowrap', fontSize: 13.5 }}>{formatDA(item.price * item.qty)}</strong>
                </div>
              ))}
            </div>
          )}
        </div>
        {cart.length > 0 && (
          <div className="drawer-foot">
            <div className="sum-row" style={{ paddingBottom: 12 }}>
              <span className="sum-label">المجموع الفرعي</span>
              <strong>{formatDA(subtotal)}</strong>
            </div>
            <div className="flex gap-2">
              <Link href="/checkout" className="btn btn-primary btn-block" onClick={() => setDrawerOpen(false)}>إتمام الطلب</Link>
              <Link href="/cart" className="btn btn-outline" onClick={() => setDrawerOpen(false)}>السلة</Link>
            </div>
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
  const router = useRouter()
  const pathname = usePathname()

  function submitSearch(e) {
    e.preventDefault()
    const q = query.trim()
    router.push(q ? `/shop?q=${encodeURIComponent(q)}` : '/shop')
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
          <form className="header-search" onSubmit={submitSearch} role="search">
            <Icon name="search" size={17} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن منتج..." aria-label="بحث" />
          </form>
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
            {categories.map((c) => (
              <Link key={c.id} href={`/category/${c.slug}`} className="nav-link">{c.name}</Link>
            ))}
            <Link href="/offers" className="nav-link">العروض والباقات</Link>
            <Link href="/about" className="nav-link">من نحن</Link>
            <Link href="/contact" className="nav-link">اتصل بنا</Link>
          </div>
        </nav>
      </header>

      <div className={`overlay ${menuOpen ? 'open' : ''}`} onClick={() => setMenuOpen(false)} aria-hidden="true" />
      <aside className={`menu-panel ${menuOpen ? 'open' : ''}`} aria-label="قائمة التنقل">
        <div className="flex items-center justify-between">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-skinova.svg" alt="Skinova" height="28" />
          <button type="button" className="btn btn-icon" onClick={() => setMenuOpen(false)} aria-label="إغلاق"><Icon name="close" size={18} /></button>
        </div>
        <form className="header-search mt-4" style={{ display: 'flex', maxWidth: 'none' }} onSubmit={submitSearch}>
          <Icon name="search" size={17} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن منتج..." aria-label="بحث" />
        </form>
        <div className="mobile-menu-list">
          <Link href="/" onClick={() => setMenuOpen(false)}>الرئيسية</Link>
          <Link href="/shop" onClick={() => setMenuOpen(false)}>كل المنتجات</Link>
          {categories.map((c) => (
            <Link key={c.id} href={`/category/${c.slug}`} onClick={() => setMenuOpen(false)}>{c.name}</Link>
          ))}
          <Link href="/offers" onClick={() => setMenuOpen(false)}>العروض والباقات</Link>
          <Link href="/cart" onClick={() => setMenuOpen(false)}>السلة ({count})</Link>
          <Link href="/about" onClick={() => setMenuOpen(false)}>من نحن</Link>
          <Link href="/contact" onClick={() => setMenuOpen(false)}>اتصل بنا</Link>
        </div>
      </aside>

      <CartDrawer />
    </>
  )
}
