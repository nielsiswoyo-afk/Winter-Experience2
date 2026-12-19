import { createClient } from '@supabase/supabase-js'

const unquote = (v) => String(v || '').trim().replace(/^["']+|["']+$/g, '')

// Accepts the Project URL even if it has a trailing slash, an extra path such as
// /rest/v1, or stray quotes and spaces. Returns '' when it is not a valid URL.
function cleanUrl(raw) {
  try {
    const u = new URL(unquote(raw))
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.origin : ''
  } catch {
    return ''
  }
}

const url = cleanUrl(import.meta.env.VITE_SUPABASE_URL)
const key = unquote(import.meta.env.VITE_SUPABASE_ANON_KEY)

// Storage bucket created by supabase/schema.sql
export const BUCKET = 'media'

// Keep in sync with file_size_limit in supabase/schema.sql (50 MB).
export const MAX_UPLOAD_MB = 50
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024

function makeClient() {
  if (!url || !key) return null
  try {
    return createClient(url, key)
  } catch {
    return null
  }
}

// null when the env vars are missing or invalid, so the public page still renders
// the built-in content and /admin can show a helpful message instead of crashing.
export const supabase = makeClient()

// Non-secret facts about the configuration, shown on the /admin sign-in screen so a
// wrong value is obvious. The key itself is never shown.
export const supabaseInfo = {
  host: url ? new URL(url).host : '',
  urlGiven: !!unquote(import.meta.env.VITE_SUPABASE_URL),
  keyGiven: !!key,
  keyLooksRight: key.length > 40 && !/\s/.test(key),
  keyIsServiceRole: (() => {
    try {
      return JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role'
    } catch {
      return false
    }
  })(),
}

const IMAGE_EXT = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif']
const VIDEO_EXT = ['mp4', 'm4v', 'webm', 'mov']
const AUDIO_EXT = ['mp3', 'm4a', 'aac', 'wav', 'ogg']

const MIME_BY_EXT = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
}

export const extOf = (name) => (String(name || '').split('.').pop() || '').toLowerCase()

// 'image' | 'video' | 'audio' | null
export function kindOfFile(file) {
  const type = (file.type || '').toLowerCase()
  const ext = extOf(file.name)
  if (type.startsWith('image/') || IMAGE_EXT.includes(ext)) return 'image'
  if (type.startsWith('audio/') || AUDIO_EXT.includes(ext)) return 'audio'
  if (type.startsWith('video/') || VIDEO_EXT.includes(ext)) return 'video'
  return null
}

export function mimeOfFile(file) {
  return MIME_BY_EXT[extOf(file.name)] || file.type || 'application/octet-stream'
}

// Uploads a Blob/File and returns its public URL.
export async function uploadToBucket(path, blob, contentType) {
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
    contentType,
    cacheControl: '31536000',
  })
  if (error) throw error
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}

export async function removeFromBucket(paths) {
  const list = (paths || []).filter(Boolean)
  if (!list.length) return
  const { error } = await supabase.storage.from(BUCKET).remove(list)
  if (error) throw error
}
