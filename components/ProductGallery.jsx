'use client'

import { useState } from 'react'
import Image from 'next/image'

export default function ProductGallery({ images = [], name = '' }) {
  const list = images.length ? images : ['']
  const [active, setActive] = useState(0)
  const current = list[Math.min(active, list.length - 1)]

  return (
    <div>
      <div className="gallery-main">
        {current ? (
          <Image src={current} alt={name} fill sizes="(max-width: 900px) 100vw, 50vw" style={{ objectFit: 'cover' }} priority />
        ) : (
          <span style={{ position: 'absolute', inset: 0, background: 'var(--brand-gradient-soft)' }} />
        )}
      </div>
      {list.length > 1 && (
        <div className="gallery-thumbs">
          {list.map((src, i) => (
            <button key={`${src}-${i}`} type="button" className={`gallery-thumb ${i === Math.min(active, list.length - 1) ? 'active' : ''}`} onClick={() => setActive(i)} aria-label={`صورة ${i + 1}`}>
              <Image src={src} alt="" width={68} height={68} style={{ objectFit: 'cover' }} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
