import CheckoutForm from '@/components/CheckoutForm'

export const metadata = { title: 'إتمام الطلب' }

export default function CheckoutPage() {
  return (
    <div className="container section" style={{ maxWidth: 760 }}>
      <div className="section-head">
        <div>
          <h1 className="section-title">إتمام الطلب</h1>
          <p className="section-sub">الدفع عند الاستلام · التوصيل لكل الولايات</p>
        </div>
      </div>
      <CheckoutForm />
    </div>
  )
}
