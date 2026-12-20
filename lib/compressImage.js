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

function canvasToJpeg(canvas, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality)
  })
}

const STEPS = [
  { max: 1600, quality: 0.86 },
  { max: 1400, quality: 0.8 },
  { max: 1200, quality: 0.75 },
  { max: 1000, quality: 0.7 },
  { max: 800, quality: 0.65 },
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
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await canvasToJpeg(canvas, step.quality)
    if (!blob) continue
    lastBlob = blob
    if (blob.size <= MAX_UPLOAD_BYTES) return { blob }
  }
  if (lastBlob && lastBlob.size <= MAX_UPLOAD_BYTES) return { blob: lastBlob }
  return { error: 'too-large' }
}
