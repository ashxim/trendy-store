'use client'

import { useRouter } from 'next/navigation'
import { useStore } from '@/components/StoreProvider'

export default function BuyNowButton({ item, qty = 1, className = 'btn btn-primary btn-lg btn-block', children = 'اطلب الآن' }) {
  const { addItem } = useStore()
  const router = useRouter()
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        addItem(item, qty)
        router.push('/checkout')
      }}
    >
      {children}
    </button>
  )
}
