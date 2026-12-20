import SmartImage from '@/components/SmartImage'

/**
 * Shows all product photos of a pack in one merged thumbnail (a grid),
 * so the customer sees every product inside the pack.
 */
export default function PackCollage({ images = [], fallback = '', name = '', sizes = '(max-width: 768px) 90vw, 33vw', priority = false }) {
  const list = [...new Set((images || []).filter(Boolean))]
  const src = list.length ? list : (fallback ? [fallback] : [])
  if (!src.length) return <SmartImage src="" alt={name} sizes={sizes} />
  const count = src.length
  const cols = count >= 5 ? 3 : 2
  const layout = count === 1 ? 'single' : count === 3 ? 'three' : ''
  return (
    <div className={`pack-collage ${layout}`.trim()} style={{ '--pack-cols': cols }}>
      {src.map((url, i) => (
        <span className={`pack-collage-cell cell-${i}`} key={`${url}-${i}`}>
          <SmartImage src={url} alt={count > 1 ? `${name} — ${i + 1}` : name} sizes={sizes} priority={priority && i < 2} />
        </span>
      ))}
    </div>
  )
}
