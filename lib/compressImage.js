// Client-side image compression for admin uploads.
// Vercel rejects request bodies larger than 4.5 MB before the API route runs,
// so keep every upload well below that limit and downscale until it fits.
export const MAX_UPLOAD_BYTES = 3.5 * 1024 * 1024

function loadImage(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => { URL.revokeObjectURL(url); resolve(img) }
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null) }
    img.src = url
  })
}

function supportsWebP() {
  if (typeof document === 'undefined') return false
  try {
    const canvas = document.createElement('canvas')
    canvas.width = 1
    canvas.height = 1
    return canvas.toDataURL('image/webp').indexOf('data:image/webp') === 0
  } catch (e) {
    return false
  }
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality)
  })
}

// Prefer WebP when the browser can create it; otherwise fall back to JPEG.
const OUTPUT_TYPE = supportsWebP() ? 'image/webp' : 'image/jpeg'

const STEPS = [
  { max: 1200, quality: 0.82 },
  { max: 1000, quality: 0.78 },
  { max: 800, quality: 0.72 },
  { max: 640, quality: 0.68 },
]

// Resolves to { blob } on success, or { error: 'unreadable' | 'too-large' }.
export async function compressImage(file) {
  if (file.type === 'image/gif') {
    return file.size <= MAX_UPLOAD_BYTES ? { blob: file } : { error: 'too-large' }
  }
  const img = await loadImage(file)
  if (!img) return { error: 'unreadable' }
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  let lastBlob = null
  for (const step of STEPS) {
    const scale = Math.min(1, step.max / Math.max(img.width, img.height))
    canvas.width = Math.max(1, Math.round(img.width * scale))
    canvas.height = Math.max(1, Math.round(img.height * scale))
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (OUTPUT_TYPE === 'image/jpeg') {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await canvasToBlob(canvas, OUTPUT_TYPE, step.quality)
    if (!blob) continue
    lastBlob = blob
    if (blob.size <= MAX_UPLOAD_BYTES) return { blob }
  }
  if (lastBlob && lastBlob.size <= MAX_UPLOAD_BYTES) return { blob: lastBlob }
  return { error: 'too-large' }
}