export const metadata = { title: 'من نحن' }

export default function AboutPage() {
  return (
    <div className="container section" style={{ maxWidth: 760 }}>
      <span className="eyebrow">About Skinova</span>
      <h1 className="section-title mt-2">من نحن</h1>
      <div className="form-card mt-6" style={{ lineHeight: 1.9, color: 'var(--ink-dim)', fontSize: 14.5 }}>
        <p>
          <strong style={{ color: 'var(--ink)' }}>Skinova</strong> هو متجر إلكتروني جزائري متخصص في منتجات العناية والجمال الأصلية.
          نختار منتجاتنا بعناية ونوفرها لك بأسعار واضحة، مع خدمة توصيل لكل ولايات الوطن.
        </p>
        <p className="mt-4">
          نؤمن بالتسوق البسيط: تختار منتجك، تترك معلوماتك، ونتصل بك لتأكيد الطلب. الدفع يتم عند الاستلام،
          حتى تكون مرتاحًا قبل أن تدفع.
        </p>
        <p className="mt-4">
          رضاك هدفنا الأول. لأي سؤال أو استفسار، فريقنا في خدمتك.
        </p>
      </div>
    </div>
  )
}
