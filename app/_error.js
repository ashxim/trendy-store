'use client'

export default function Error({ error }) {
  return (
    <div style={{ padding: 20, textAlign: 'center' }}>
      <h2 style={{ color: '#dc2628' }}>حدث خطأ</h2>
      <p style={{ margin: '1.5rem 0' }}>حدث خطأ غير متوقع. حاول إعادة تحميل الصفحة.</p>
      <button onClick={() => window.history.back()} style={{ padding: '0.5rem 1rem', background: '#18181b', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer' }}>
        رجوع
      </button>
    </div>
  )
}