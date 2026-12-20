'use client'

import { useStore } from '@/components/StoreProvider'

export default function AddToCartButton({ item, qty = 1, className = 'btn btn-primary', style, children = 'أضف إلى السلة', showToast = true }) {
  const { addItem, showToast: notify } = useStore()
  return (
    <button
      type="button"
      className={className}
      style={style}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        addItem(item, qty)
        if (showToast) notify('تمت الإضافة إلى السلة')
      }}
    >
      {children}
    </button>
  )
}
