import { MAX_UPLOAD_BYTES, MAX_UPLOAD_MB, uploadToBucket } from './supabase'

/* Where media files live.
   Content (the slides) is stored in Supabase; uploaded files go to the Supabase Storage bucket
   "media" (never into localStorage, which is far too small for video). Because Storage has a size
   limit, there are two ways to use bigger videos:
   1. host the file somewhere else (Cloudinary, Firebase Storage, Supabase signed/public URL, a CDN)
      and paste its direct link in "+ Add Media";
   2. connect another uploader by setting storageHooks.upload, e.g. in main.jsx:
        storageHooks.upload = async (blob, { path, contentType, kind }) => {
          // upload `blob` to Cloudinary / Firebase Storage and return its public https URL
          return url
        }
      Files sent through the hook are not deleted by the app (it only manages its own bucket). */
export const storageHooks = { upload: null }

export const VIDEO_SOFT_MB = 20 // above this a video still uploads, with a warning about mobile data
export const VIDEO_TYPES_HINT = 'MP4, WebM or MOV'
export { MAX_UPLOAD_MB }

// Uploads through the hook when there is one, otherwise into the Supabase bucket.
// Returns { url, path }; path is '' for files the app does not own.
export async function putFile(path, blob, contentType, kind) {
  if (typeof storageHooks.upload === 'function') {
    const url = await storageHooks.upload(blob, { path, contentType, kind })
    if (!url || typeof url !== 'string') throw new Error('The upload hook did not return a URL.')
    return { url, path: '' }
  }
  const url = await uploadToBucket(path, blob, contentType)
  return { url, path }
}

const mb = (bytes) => (bytes / 1048576).toFixed(bytes > 10485760 ? 0 : 1)

// { error } blocks the upload; { warn } is shown but allowed.
export function checkVideoFile(file) {
  if (storageHooks.upload) return {}
  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      error:
        file.name + ' is ' + mb(file.size) + ' MB, over the ' + MAX_UPLOAD_MB +
        ' MB upload limit. Compress it, or host it on Cloudinary, Supabase Storage or Firebase Storage and paste the direct link instead.',
    }
  }
  if (file.size > VIDEO_SOFT_MB * 1048576) {
    return { warn: 'Large video (' + mb(file.size) + ' MB). It will load slowly on mobile data; a shorter or compressed clip works better.' }
  }
  return {}
}

// Page links cannot be played in a <video> element, only direct files can.
export function videoUrlProblem(url) {
  const u = String(url || '').trim()
  if (!u) return ''
  if (!/^https:\/\//i.test(u)) return 'Use a link that starts with https://'
  if (/(^|\.)(youtube\.com|youtu\.be|vimeo\.com|facebook\.com|instagram\.com|tiktok\.com)\b/i.test(u)) {
    return 'That is a web page, not a video file. Use a direct link to an .mp4, .webm or .mov file.'
  }
  if (/drive\.google\.com|dropbox\.com\/s\//i.test(u)) {
    return 'Share pages cannot be played. Use a direct download link to the video file.'
  }
  return ''
}

export function hostLabel(url) {
  try {
    const h = new URL(url).host
    if (/cloudinary/i.test(h)) return 'Cloudinary'
    if (/firebasestorage|googleapis/i.test(h)) return 'Firebase Storage'
    if (/supabase/i.test(h)) return 'Supabase Storage'
    return h
  } catch {
    return ''
  }
}

export function fmtDuration(s) {
  const n = Math.round(Number(s) || 0)
  if (n <= 0) return ''
  const m = Math.floor(n / 60)
  return m + ':' + String(n % 60).padStart(2, '0')
}

// Opens a video only far enough to learn its length, and (for a local file, where the canvas is
// not tainted) to grab one frame as a poster. Never rejects: whatever is known is returned.
export function probeVideo(source, { frame = false, timeout = 9000 } = {}) {
  return new Promise((resolve) => {
    const v = document.createElement('video')
    v.muted = true
    v.playsInline = true
    v.preload = 'metadata'
    let url = ''
    let done = false
    const out = { duration: 0, poster: null, error: false }
    const finish = () => {
      if (done) return
      done = true
      clearTimeout(timer)
      v.removeAttribute('src')
      v.load()
      if (url) URL.revokeObjectURL(url)
      resolve(out)
    }
    const timer = setTimeout(finish, timeout)
    v.onerror = () => {
      out.error = true
      finish()
    }
    v.onloadedmetadata = () => {
      out.duration = Number.isFinite(v.duration) ? v.duration : 0
      if (!frame) return finish()
      try {
        v.currentTime = Math.min(0.5, (out.duration || 1) / 2)
      } catch {
        finish()
      }
    }
    v.onseeked = () => {
      try {
        const w = Math.min(640, v.videoWidth || 640)
        const h = Math.round((w * (v.videoHeight || 360)) / (v.videoWidth || 640))
        const c = document.createElement('canvas')
        c.width = w
        c.height = h
        c.getContext('2d').drawImage(v, 0, 0, w, h)
        c.toBlob(
          (b) => {
            out.poster = b
            finish()
          },
          'image/jpeg',
          0.8
        )
      } catch {
        finish()
      }
    }
    if (typeof source === 'string') {
      v.src = source
    } else {
      url = URL.createObjectURL(source)
      v.src = url
    }
  })
}
