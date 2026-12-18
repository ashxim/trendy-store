export default function StoreLoading() {
  return (
    <div className="container section" aria-busy="true" aria-live="polite">
      <div className="skeleton" style={{ height: 28, width: 180, borderRadius: 10 }} />
      <div className="product-grid" style={{ marginTop: 24 }}>
        {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <div className="skeleton-card" key={i}>
            <div className="skeleton skeleton-img" />
            <div className="skeleton skeleton-line" style={{ width: '70%' }} />
            <div className="skeleton skeleton-line" style={{ width: '45%' }} />
            <div className="skeleton skeleton-line" style={{ width: '55%', height: 22 }} />
          </div>
        ))}
      </div>
    </div>
  )
}
