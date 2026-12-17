import Image from 'next/image'

export default function SmartImage({ src, alt = '', sizes = '(max-width: 768px) 50vw, 25vw', className = '', priority = false }) {
  if (!src) {
    return <span className={className} aria-hidden="true" style={{ display: 'block', width: '100%', height: '100%', background: 'var(--brand-gradient-soft)' }} />
  }
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      className={className}
      priority={priority}
      style={{ objectFit: 'cover' }}
    />
  )
}
