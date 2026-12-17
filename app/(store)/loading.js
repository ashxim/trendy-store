export default function Loading() {
  return (
    <div className="container section">
      <div className="skeleton" style={{ height: 150, borderRadius: 24, marginBottom: 24 }} />
      <div className="product-grid">
        {Array.from({ length: 8 }).map((_, i) => (
          <div className="skeleton-card" key={i}>
            <div className="skeleton skeleton-img" />
            <div className="skeleton skeleton-line" style={{ width: '70%' }} />
            <div className="skeleton skeleton-line" style={{ width: '45%' }} />
            <div className="skeleton skeleton-line" style={{ width: '90%', height: 32, marginBottom: 12, borderRadius: 999 }} />
          </div>
        ))}
      </div>
    </div>
  )
}
