import CheckoutForm from '@/components/CheckoutForm'

export const metadata = { title: 'إتمام الطلب' }

export default function CheckoutPage() {
  return (
    <div className="container section" style={{ maxWidth: 760 }}>
      <div className="section-head">
        <div>
          <span className="eyebrow">Skinova Checkout</span>
          <h1 className="section-title mt-2">إتمام الطلب</h1>
          <p className="section-sub">الدفع عند الاستلام · التوصيل لكل الولايات</p>
        </div>
      </div>
      <ol className="checkout-steps" aria-label="خطوات الطلب">
        <li className="done"><span>1</span> السلة</li>
        <li className="active"><span>2</span> معلومات التوصيل</li>
        <li><span>3</span> التأكيد</li>
      </ol>
      <CheckoutForm />
    </div>
  )
}
