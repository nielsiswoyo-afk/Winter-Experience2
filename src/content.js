// Shared content model (version 2). The same shape is stored as JSON in
// public.site_content.content (rows 'draft' and 'live', see supabase/schema.sql).
//
//   { version: 2, settings: {...}, pages: [ page, page, ... ] }
//
// Every page carries its own text, its own photo OR video, and its own music.
// merge() always returns a complete, safe object, whatever is stored in the
// database, and upgrades content saved by the first version of this project.

// Shown on the /admin sign-in screen and on error screens, so you can tell which build is live.
export const APP_VERSION = '3.0'

export const uid = () => Math.random().toString(36).slice(2, 10)

export const LAYOUTS = [
  { value: 'cover', label: 'Cover', hint: 'Giant title, badge and a hero photo. Best for the first page.' },
  { value: 'stat', label: 'Big number', hint: 'One huge number or word, plus small stat tiles underneath.' },
  { value: 'list', label: 'List', hint: 'Rows with a heading and a line of text. Can be numbered.' },
  { value: 'quote', label: 'Quote', hint: 'One large statement in a serif voice.' },
  { value: 'media', label: 'Photo or video', hint: 'The picture or clip is the star, with a short caption.' },
  { value: 'gallery', label: 'Photo collage', hint: 'A canvas of many photos. Place and resize each photo freely, or start from a preset.' },
  { value: 'letter', label: 'Letter', hint: 'A scrollable paper card for long text.' },
  { value: 'finale', label: 'Finale', hint: 'A closing statement with a Replay button.' },
]

export const THEMES = [
  { value: 'berry', label: 'Berry', colors: ['#B81D3A', '#FFD36E'] },
  { value: 'pine', label: 'Pine', colors: ['#0F4A38', '#FF8FA0'] },
  { value: 'gold', label: 'Gold', colors: ['#F3B748', '#0F4A37'] },
  { value: 'frost', label: 'Frost', colors: ['#E4EEE8', '#C4203F'] },
  { value: 'night', label: 'Night', colors: ['#0A1A15', '#F4B942'] },
]

export const MEDIA_STYLES = [
  { value: 'card', label: 'Framed card' },
  { value: 'full', label: 'Full screen background' },
]

// Per-slide animation presets. The six signature effects (group "signature") add a light
// overlay of decorative elements and animate only transform and opacity, so they stay on the
// GPU on phones and laptops. The classic effects below them are the earlier presets.
export const ANIMATIONS = [
  { value: 'shatter', group: 'signature', icon: '\u{1F52E}', label: 'Ornament Shatter Reveal', hint: 'A glittering Christmas bauble drops, cracks and bursts into shards of light, then the text and photos appear.' },
  { value: 'frost', group: 'signature', icon: '\u2744\uFE0F', label: 'Frost Curtain & Warm Glow', hint: 'Dewy frosted curtains slide apart and golden light unfolds before the photos and text arrive.' },
  { value: 'polaroid', group: 'signature', icon: '\u{1F4F7}', label: 'Polaroid Scatter & Snap', hint: 'Photos fly in from different sides at slight angles, then snap neatly into the grid.' },
  { value: 'gift', group: 'signature', icon: '\u{1F381}', label: 'Gift Ribbon & Box Pop', hint: 'A gift box pops open, ribbons unfurl, then photos and text spring in.' },
  { value: 'snowdrift', group: 'signature', icon: '\u{1F328}\uFE0F', label: 'Snowfall Drift & Stagger Cascade', hint: 'Soft snow drifts down while text and photos rise in one after another from the sides.' },
  { value: 'spotlight', group: 'signature', icon: '\u{1F526}', label: 'Spotlight Lens & Parallax Zoom', hint: 'A spotlight widens with a gentle parallax zoom and uncovers the slide. Photos shift with the mouse.' },
  { value: 'random', group: 'random', icon: '\u{1F3B2}', label: 'Surprise me', hint: 'One of the six signature effects, chosen at random every time the slide opens.' },
  { value: 'reveal', group: 'classic', label: 'Circle Reveal', hint: 'The original sweep from the corner. Heavier on older phones.' },
  { value: 'fade', group: 'classic', label: 'Fade & Scale', hint: 'A soft cross-fade with a gentle zoom.' },
  { value: 'slide-h', group: 'classic', label: 'Slide Horizontal', hint: 'Pushes the previous slide out sideways.' },
  { value: 'slide-v', group: 'classic', label: 'Slide Vertical', hint: 'Rises from the bottom.' },
  { value: 'flip', group: 'classic', label: 'Tilt / Perspective Flip', hint: 'A 3D turn between slides.' },
  { value: 'cascade', group: 'classic', label: 'Staggered Cascade', hint: 'Text and every photo drop in one after another.' },
  { value: 'kenburns', group: 'classic', label: 'Ken Burns / Parallax', hint: 'Photos drift slowly and shift with the pointer.' },
]
// The pool used by "Surprise me" and by the shuffle buttons: the six signature effects.
export const ANIM_POOL = ['shatter', 'frost', 'polaroid', 'gift', 'snowdrift', 'spotlight']
const ANIM_IDS = ANIMATIONS.map((a) => a.value)

// Optional mini-games. A slide with one enabled keeps its photos and text hidden until the
// visitor finishes (or skips) the game; the slide's own entrance animation then plays.
export const GAMES = [
  { value: 'crack', icon: '\u{1F52E}', label: 'Tap-to-Crack Ornament', hint: 'Tap the bauble 4 times. It cracks, glows and bursts into gold.' },
  { value: 'frost', icon: '\u2744\uFE0F', label: 'Scratch Frost to Reveal', hint: 'Rub the frost away with a finger or the mouse. At about 60% the rest melts. Needs a photo for the best effect.' },
  { value: 'puzzle', icon: '\u{1F4F7}', label: 'Polaroid Puzzle / Slide Snap', hint: 'Scattered photos are dragged or tapped back into the grid. Needs 2 or more photos in the collage, or one photo (it is cut into 4 pieces).' },
  { value: 'catch', icon: '\u{1F9E6}', label: 'Snowball & Gift Catch (30 s)', hint: 'Catch gifts and stars with the stocking, dodge the ice. Reach 10 points to unlock the slide and a secret message.' },
]
export const GAME_IDS = GAMES.map((g) => g.value)

// A random concrete effect, different from `not` when possible.
export function pickAnim(not) {
  const pool = ANIM_POOL.filter((a) => a !== not)
  return pool[Math.floor(Math.random() * pool.length)]
}

const LAYOUT_IDS = LAYOUTS.map((l) => l.value)
const THEME_IDS = THEMES.map((t) => t.value)
const VIDEO_EXT = ['mp4', 'webm', 'mov', 'm4v', 'ogv']

const str = (v, d = '') => (typeof v === 'string' ? v : d)
const num = (v, d, lo, hi) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d
}
const oneOf = (v, list, d) => (list.includes(v) ? v : d)
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v)

export function detectMediaType(url) {
  const clean = String(url || '').split('#')[0].split('?')[0].toLowerCase()
  const ext = clean.split('.').pop()
  return VIDEO_EXT.includes(ext) ? 'video' : 'image'
}

export const emptyMedia = () => ({ type: 'none', url: '', path: '', caption: '', style: 'card' })
export const emptyAudio = () => ({ url: '', path: '', title: '', artist: '', volume: 0.8, silent: false })

// ---------------------------------------------------------------------------
// Photo collage canvas. Every slide can hold many photos on a grid of
// `cols` x `rows` cells. Each photo sits at an explicit cell (x, y) and spans
// w x h cells, so compositions are free-form, never overlap, and look the same
// at every screen size.
// ---------------------------------------------------------------------------
export const GALLERY_MAX_ROWS = 24
const MAX_SPAN_ROWS = 8 // a single photo is never taller than this many cells
export const GALLERY_SIZES = [
  { w: 1, h: 1, label: 'Small', tag: '1 \u00D7 1' },
  { w: 2, h: 1, label: 'Wide', tag: '2 \u00D7 1' },
  { w: 1, h: 2, label: 'Tall', tag: '1 \u00D7 2' },
  { w: 2, h: 2, label: 'Large', tag: '2 \u00D7 2' },
]
export const GALLERY_RATIOS = [
  { value: 'square', label: 'Square', short: '1:1' },
  { value: 'portrait', label: 'Portrait', short: '4:5' },
  { value: 'landscape', label: 'Landscape', short: '16:9' },
]
export const GALLERY_FOCUS = [
  { value: 'top', label: 'Top' },
  { value: 'center', label: 'Center' },
  { value: 'bottom', label: 'Bottom' },
]
// Ready-made compositions. slots are [x, y, w, h].
export const GALLERY_PRESETS = [
  { id: 'hero2', label: '1 Large + 2 Small', cols: 4, rows: 3, slots: [[0, 0, 4, 2], [0, 2, 2, 1], [2, 2, 2, 1]] },
  { id: 'grid4', label: '4-Photo Grid', cols: 4, rows: 4, slots: [[0, 0, 2, 2], [2, 0, 2, 2], [0, 2, 2, 2], [2, 2, 2, 2]] },
  { id: 'collage5', label: '5-Photo Collage', cols: 6, rows: 4, slots: [[0, 0, 3, 2], [3, 0, 3, 2], [0, 2, 2, 2], [2, 2, 2, 2], [4, 2, 2, 2]] },
  { id: 'custom', label: 'Custom', cols: 0, rows: 0, slots: [] },
]

// Kept only so an older Admin.jsx still builds while files are being replaced one by one.
export const GALLERY_SPANS = [
  { value: '1x1', label: 'Small', size: '1 \u00D7 1' },
  { value: '2x1', label: 'Wide', size: '2 \u00D7 1' },
  { value: '1x2', label: 'Tall', size: '1 \u00D7 2' },
  { value: '2x2', label: 'Large', size: '2 \u00D7 2' },
]

const RATIO_IDS = GALLERY_RATIOS.map((x) => x.value)
const FOCUS_IDS = GALLERY_FOCUS.map((x) => x.value)
const PRESET_IDS = GALLERY_PRESETS.map((x) => x.id)
// Photos saved by the first gallery version used size names instead of cells.
const LEGACY_SPANS = { '1x1': [1, 1], '2x1': [2, 1], '1x2': [1, 2], '2x2': [2, 2] }

const clampInt = (n, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number.isFinite(n) ? n : lo)))
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

export const emptyGallery = () => ({ cols: 4, rows: 3, gap: 6, ratio: 'square', preset: 'custom', photos: [] })

export const newPhoto = (patch = {}) => ({
  id: uid(),
  url: '',
  path: '',
  caption: '',
  w: 1,
  h: 1,
  x: null,
  y: null,
  focus: 'center',
  type: 'image',
  poster: '',
  posterPath: '',
  duration: 0,
  ...patch,
})

export const usedRows = (photos) => photos.reduce((m, p) => Math.max(m, p.y + p.h), 0)

// Row-reading order, used by visitors (tab order and the photo viewer).
export const sortPhotos = (photos) => [...photos].sort((a, b) => a.y - b.y || a.x - b.x)

// First free spot that fits w x h. With `near` it returns the free spot closest to it.
function findFree(placed, w, h, cols, near) {
  let best = null
  let bestD = Infinity
  for (let y = 0; y + h <= GALLERY_MAX_ROWS; y++) {
    for (let x = 0; x + w <= cols; x++) {
      const rect = { x, y, w, h }
      if (placed.some((p) => overlaps(p, rect))) continue
      if (!near) return rect
      const d = Math.abs(x - near.x) + Math.abs(y - near.y)
      if (d < bestD) {
        best = rect
        bestD = d
      }
    }
  }
  return best
}

// Keeps valid positions, and places everything else in the first free spot.
function resolvePhotos(raw, cols) {
  const placed = []
  const pending = []
  raw.forEach((p) => {
    const w = clampInt(p.w, 1, cols)
    const h = clampInt(p.h, 1, MAX_SPAN_ROWS)
    const ok =
      Number.isInteger(p.x) &&
      Number.isInteger(p.y) &&
      p.x >= 0 &&
      p.y >= 0 &&
      p.x + w <= cols &&
      p.y + h <= GALLERY_MAX_ROWS &&
      !placed.some((q) => overlaps(q, { x: p.x, y: p.y, w, h }))
    if (ok) placed.push({ ...p, w, h })
    else pending.push({ ...p, w, h })
  })
  pending.forEach((p) => {
    // Never overlap: if the full size cannot be placed, fall back to a single cell.
    const spot = findFree(placed, p.w, p.h, cols)
    if (spot) placed.push({ ...p, x: spot.x, y: spot.y })
    else {
      const one = findFree(placed, 1, 1, cols)
      if (one) placed.push({ ...p, w: 1, h: 1, x: one.x, y: one.y })
    }
  })
  return raw.map((p) => placed.find((q) => q.id === p.id)).filter(Boolean)
}

export function normalizeGallery(g) {
  const s = isObj(g) ? g : {}
  const cols = clampInt(s.cols != null ? s.cols : s.columns, 2, 6)
  const raw = (Array.isArray(s.photos) ? s.photos : [])
    .filter((p) => isObj(p) && typeof p.url === 'string' && p.url)
    .map((p) => {
      const legacy = LEGACY_SPANS[p.span]
      return {
        id: str(p.id) || uid(),
        url: str(p.url),
        path: str(p.path),
        caption: str(p.caption),
        w: clampInt(p.w != null ? p.w : legacy ? legacy[0] : 1, 1, cols),
        h: clampInt(p.h != null ? p.h : legacy ? legacy[1] : 1, 1, MAX_SPAN_ROWS),
        x: Number.isInteger(p.x) ? p.x : null,
        y: Number.isInteger(p.y) ? p.y : null,
        focus: oneOf(p.focus, FOCUS_IDS, 'center'),
        // a tile is a photo or a video; older content has no type and is detected from its link
        type: p.type === 'video' || (p.type !== 'image' && detectMediaType(p.url) === 'video') ? 'video' : 'image',
        poster: str(p.poster),
        posterPath: str(p.posterPath),
        duration: Number.isFinite(Number(p.duration)) ? Math.min(86400, Math.max(0, Number(p.duration))) : 0,
      }
    })
  const photos = resolvePhotos(raw, cols)
  return {
    cols,
    rows: Math.max(clampInt(s.rows != null ? s.rows : 3, 1, GALLERY_MAX_ROWS), usedRows(photos)),
    gap: clampInt(s.gap != null ? s.gap : 6, 0, 20),
    ratio: oneOf(s.ratio, RATIO_IDS, 'square'),
    preset: oneOf(s.preset, PRESET_IDS, 'custom'),
    photos,
  }
}

// ---- Editing operations. Each returns a new gallery, or null when impossible. ----

// Adds a photo. Uses its (x, y) when that spot is free, otherwise the first free spot.
export function addPhoto(g, photo) {
  const w = clampInt(photo.w, 1, g.cols)
  const h = clampInt(photo.h, 1, MAX_SPAN_ROWS)
  let spot = null
  if (Number.isInteger(photo.x) && Number.isInteger(photo.y)) {
    const want = { x: clampInt(photo.x, 0, g.cols - w), y: clampInt(photo.y, 0, GALLERY_MAX_ROWS - h), w, h }
    if (!g.photos.some((p) => overlaps(p, want))) spot = want
  }
  if (!spot) spot = findFree(g.photos, w, h, g.cols)
  if (!spot) return null
  const placed = { ...photo, ...spot }
  return { ...g, photos: [...g.photos, placed], rows: Math.max(g.rows, spot.y + spot.h) }
}

export function removePhoto(g, id) {
  return { ...g, photos: g.photos.filter((p) => p.id !== id) }
}

export function updatePhoto(g, id, patch) {
  return { ...g, photos: g.photos.map((p) => (p.id === id ? { ...p, ...patch } : p)) }
}

// Moves a photo so its top-left corner is at (x, y). Dropping on another photo swaps them.
export function tryMove(g, id, x, y) {
  const me = g.photos.find((p) => p.id === id)
  if (!me) return null
  const nx = clampInt(x, 0, g.cols - me.w)
  const ny = clampInt(y, 0, Math.max(0, g.rows - me.h))
  if (nx === me.x && ny === me.y) return g
  const moved = { ...me, x: nx, y: ny }
  const others = g.photos.filter((p) => p.id !== id)
  const hits = others.filter((p) => overlaps(p, moved))
  const finish = (list) => ({
    ...g,
    preset: 'custom',
    photos: g.photos.map((p) => list.find((q) => q.id === p.id) || p),
  })
  if (!hits.length) return finish([moved])
  if (hits.length === 1) {
    const other = hits[0]
    const swapped = {
      ...other,
      x: clampInt(me.x, 0, g.cols - other.w),
      y: clampInt(me.y, 0, Math.max(0, g.rows - other.h)),
    }
    const rest = others.filter((p) => p.id !== other.id)
    if (!overlaps(swapped, moved) && !rest.some((p) => overlaps(p, swapped) || overlaps(p, moved))) {
      return finish([moved, swapped])
    }
  }
  return null
}

// Changes a photo's size. If it no longer fits where it is, it moves to the nearest free spot.
export function tryResize(g, id, w, h) {
  const me = g.photos.find((p) => p.id === id)
  if (!me) return null
  const nw = clampInt(w, 1, g.cols)
  const nh = clampInt(h, 1, MAX_SPAN_ROWS)
  const others = g.photos.filter((p) => p.id !== id)
  let spot = { x: clampInt(me.x, 0, g.cols - nw), y: me.y, w: nw, h: nh }
  if (others.some((p) => overlaps(p, spot)) || spot.y + nh > GALLERY_MAX_ROWS) {
    spot = findFree(others, nw, nh, g.cols, { x: me.x, y: me.y })
  }
  if (!spot) return null
  return {
    ...g,
    preset: 'custom',
    rows: Math.max(g.rows, spot.y + spot.h),
    photos: g.photos.map((p) => (p.id === id ? { ...p, x: spot.x, y: spot.y, w: nw, h: nh } : p)),
  }
}

// Changes the canvas size. Photos that no longer fit are moved to free spots.
export function setCanvas(g, cols, rows) {
  const c = clampInt(cols, 2, 6)
  const photos = resolvePhotos(g.photos, c)
  return { ...g, cols: c, photos, rows: Math.max(clampInt(rows, 1, GALLERY_MAX_ROWS), usedRows(photos)) }
}

// Puts the photos, in their current order, into the slots of a preset.
export function applyPreset(g, presetId) {
  const pr = GALLERY_PRESETS.find((x) => x.id === presetId)
  if (!pr) return g
  if (pr.id === 'custom') return { ...g, preset: 'custom' }
  const placed = []
  const rest = []
  g.photos.forEach((p, i) => {
    const slot = pr.slots[i]
    if (slot) placed.push({ ...p, x: slot[0], y: slot[1], w: slot[2], h: slot[3] })
    else rest.push(p)
  })
  rest.forEach((p) => {
    const spot = findFree(placed, 1, 1, pr.cols) || { x: 0, y: 0 }
    placed.push({ ...p, ...spot, w: 1, h: 1 })
  })
  return {
    ...g,
    preset: pr.id,
    cols: pr.cols,
    rows: Math.max(pr.rows, usedRows(placed)),
    photos: g.photos.map((p) => placed.find((q) => q.id === p.id)),
  }
}

export function newPage(layout = 'quote', patch = {}) {
  return {
    id: uid(),
    enabled: true,
    layout,
    theme: 'pine',
    kicker: '',
    title: '',
    body: '',
    stat: '',
    statLabel: '',
    badge: '',
    items: [],
    ranked: false,
    duration: 10,
    anim: 'reveal',
    game: { enabled: false, type: 'crack', secret: '' },
    media: emptyMedia(),
    audio: emptyAudio(),
    gallery: emptyGallery(),
    ...patch,
  }
}

const item = (label, text = '') => ({ id: uid(), label, text })

export const DEFAULT_SETTINGS = {
  siteTitle: 'Our Christmas Wrapped',
  startDate: '',
  gateLine: 'To my favorite person this Christmas\u2026',
  gateButton: 'Open your Christmas gift',
  autoAdvance: true,
  crossfade: 1.6,
  finaleEnabled: true,
  finaleQuestion: 'Do u enjoy this Christmas?',
  finaleRating: '	Rate Our 2026 Adventure ⭐ \u2728',
  finaleThanks: 'Thank you for rating {rating}/10! Merry Christmas Boo! 💖 \u{1F384}',
  photoFx: true,
  snow: {
    enabled: true,
    density: 1,
    speed: 1,
    size: 1,
    wind: 1,
    color: '#f7f0e5',
    sparkle: true,
    interactive: true,
  },
}

// Index 9 is the letter and 10 the finale. Legacy slide 10 ("The Final Chapter")
// maps to these two pages.
export const defaultPages = () => [
  newPage('cover', {
    id: 'p-opening',
    anim: 'shatter',
    theme: 'berry',
    kicker: 'Christmas 2026',
    title: 'Our Christmas Wrapped',
    body: 'An entire year of us, wrapped in Christmas.\nNathan & Eunice',
    badge: '2026',
    duration: 9,
  }),
  newPage('list', {
    id: 'p-characters',
    anim: 'frost',
    theme: 'pine',
    title: 'Meet the two of you.',
    items: [
      item('Nathan', 'Loves deeply and feels everything. Learning to pause before reacting, and to be the safe place she deserves.'),
      item('Eunice', 'Kind, humble and sincere. Gives her best in everything, and is a gentle reminder to rest.'),
    ],
    duration: 12,
  }),
  newPage('stat', {
    id: 'p-numbers',
    anim: 'gift',
    theme: 'gold',
    title: 'Our year, by the numbers.',
    stat: '{days}',
    statLabel: 'days together',
    items: [
      item('memories collected', '000'),
      item('special dates', '00'),
      item('photos together', '000'),
      item('favorite word', 'our favorite word'),
      item('most repeated phrase', 'our most repeated phrase'),
    ],
    duration: 12,
  }),
  newPage('list', {
    id: 'p-memories',
    anim: 'polaroid',
    theme: 'frost',
    title: 'The memories we keep.',
    ranked: true,
    items: [
      item('Our first date', 'Add the story, the place, what you remember.'),
      item('The one that still makes us laugh', 'What happened, and why was it funny?'),
      item('A moment that felt special', 'Describe it in a few lines.'),
      item('The talk that brought us closer', 'What did you understand about each other?'),
      item('Our first Christmas together', 'The first of many.'),
    ],
    duration: 14,
  }),
  newPage('quote', {
    id: 'p-love',
    anim: 'snowdrift',
    theme: 'berry',
    kicker: 'Love language',
    title: 'How we say \u201CI love you.\u201D',
    body: 'Learning each other\u2019s language is the whole point.',
    duration: 10,
  }),
  newPage('media', {
    id: 'p-soundtrack',
    anim: 'spotlight',
    theme: 'night',
    kicker: 'Our soundtrack',
    title: 'The songs that sound like this year.',
    body: 'Add the song that is yours, and it plays on this page.',
    duration: 12,
  }),
  newPage('list', {
    id: 'p-twists',
    anim: 'frost',
    theme: 'pine',
    title: 'Not every chapter was easy.',
    body: 'We did not have a perfect year, but we kept learning how to love each other better.',
    items: [
      item('Misunderstandings', 'We are learning to ask before we assume.'),
      item('Different perspectives', 'We listen to understand, not to win.'),
      item('Hard conversations', 'Uncomfortable, and worth it. Each one made us more honest.'),
    ],
    duration: 13,
  }),
  newPage('list', {
    id: 'p-faith',
    anim: 'snowdrift',
    theme: 'night',
    title: 'A quiet center.',
    body: 'We want to grow closer to God, together.',
    items: [item('Growing closer to God'), item('Respecting each other\u2019s traditions'), item('Praying for each other')],
    duration: 11,
  }),
  newPage('gallery', {
    id: 'p-archive',
    anim: 'polaroid',
    theme: 'berry',
    title: 'Our little Christmas archive',
    body: 'Every photo is a small gift.',
    duration: 14,
  }),
  newPage('letter', {
    id: 'p-letter',
    anim: 'spotlight',
    theme: 'night',
    kicker: 'A letter',
    title: 'For you.',
    body: [
      'Eunice,',
      'I am not always the calmest person. Sometimes I overthink, and sometimes I react too fast. You have seen that side of me, and you stayed. Thank you for that.',
      'This year taught me that love is not only the happy moments. It is also the hard talks, the patience, and the choice to keep trying. I want to keep choosing that, every day.',
      'You are kind, humble and sincere. You work hard for your dreams, and I am proud of you. I want you to always feel safe with me.',
      'I want us to keep growing together, with honesty, trust, and God at the center of our story. I cannot wait for our first Christmas together, and for every chapter after it.',
      'Thank you for being part of my 2026.',
      'Always yours,\nNathan',
    ].join('\n\n'),
    duration: 0,
  }),
  newPage('finale', {
    id: 'p-finale',
    anim: 'shatter',
    theme: 'berry',
    kicker: 'Merry Christmas',
    title: 'Whatever comes next, I will keep choosing you.',
    body: '',
    duration: 0,
  }),
]

function normalizeGame(g) {
  const o = isObj(g) ? g : {}
  return { enabled: !!o.enabled, type: oneOf(o.type, GAME_IDS, 'crack'), secret: str(o.secret).slice(0, 400) }
}

export function normalizePage(p) {
  const s = isObj(p) ? p : {}
  const m = isObj(s.media) ? s.media : {}
  const a = isObj(s.audio) ? s.audio : {}
  const url = str(m.url)
  return {
    id: str(s.id) || uid(),
    enabled: s.enabled !== false,
    layout: oneOf(s.layout, LAYOUT_IDS, 'quote'),
    theme: oneOf(s.theme, THEME_IDS, 'pine'),
    kicker: str(s.kicker),
    title: str(s.title),
    body: str(s.body),
    stat: str(s.stat),
    statLabel: str(s.statLabel),
    badge: str(s.badge),
    items: Array.isArray(s.items)
      ? s.items.filter(isObj).map((it) => ({ id: str(it.id) || uid(), label: str(it.label), text: str(it.text) }))
      : [],
    ranked: !!s.ranked,
    duration: num(s.duration, 10, 0, 120),
    anim: oneOf(s.anim, ANIM_IDS, 'reveal'),
    game: normalizeGame(s.game),
    media: {
      type: url ? oneOf(m.type, ['image', 'video'], detectMediaType(url)) : 'none',
      url,
      path: str(m.path),
      caption: str(m.caption),
      style: oneOf(m.style, ['card', 'full'], 'card'),
    },
    audio: {
      url: str(a.url),
      path: str(a.path),
      title: str(a.title),
      artist: str(a.artist),
      volume: num(a.volume, 0.8, 0, 1),
      silent: !!a.silent,
    },
    gallery: normalizeGallery(s.gallery),
  }
}

// The closing question slide is not an editable page: Experience appends it as the very last
// slide while settings.finaleEnabled is on, so it also appears for content saved before it existed.
export const FINAL_ID = '__final'
export function finalPage() {
  return { ...normalizePage({ id: FINAL_ID, theme: 'night', title: 'Final question', duration: 0, anim: 'frost' }), layout: 'survey' }
}

function normalizeSettings(raw) {
  const src = isObj(raw) ? raw : {}
  const sn = isObj(src.snow) ? src.snow : {}
  const d = DEFAULT_SETTINGS
  return {
    siteTitle: str(src.siteTitle, d.siteTitle),
    startDate: str(src.startDate, ''),
    gateLine: str(src.gateLine, d.gateLine),
    gateButton: str(src.gateButton, d.gateButton),
    autoAdvance: src.autoAdvance !== false,
    finaleEnabled: src.finaleEnabled !== false,
    finaleQuestion: str(src.finaleQuestion, d.finaleQuestion).trim() || d.finaleQuestion,
    finaleRating: str(src.finaleRating, d.finaleRating).trim() || d.finaleRating,
    finaleThanks: str(src.finaleThanks, d.finaleThanks).trim() || d.finaleThanks,
    crossfade: num(src.crossfade, d.crossfade, 0, 8),
    photoFx: src.photoFx !== false,
    snow: {
      enabled: sn.enabled !== false,
      density: num(sn.density, d.snow.density, 0.1, 3),
      speed: num(sn.speed, d.snow.speed, 0.2, 4),
      size: num(sn.size, d.snow.size, 0.4, 3),
      wind: num(sn.wind, d.snow.wind, 0, 4),
      color: typeof sn.color === 'string' && /^#[0-9a-f]{6}$/i.test(sn.color) ? sn.color : d.snow.color,
      sparkle: sn.sparkle !== false,
      interactive: sn.interactive !== false,
    },
  }
}

// Upgrades content saved by version 1 (global photos/songs/assign + 10 fixed slides).
function migrateLegacy(src) {
  const pages = defaultPages()
  const settings = {}
  if (typeof src.startDate === 'string') settings.startDate = src.startDate

  if (isObj(src.stats)) {
    const keys = ['memories', 'dates', 'photos', 'word', 'phrase']
    keys.forEach((k, i) => {
      if (typeof src.stats[k] === 'string') pages[2].items[i].text = src.stats[k]
    })
  }
  if (Array.isArray(src.letter) && src.letter.length) {
    pages[9].body = src.letter.filter((x) => typeof x === 'string').join('\n\n')
  }
  if (typeof src.lastMessage === 'string' && src.lastMessage) pages[10].title = src.lastMessage
  if (Array.isArray(src.moments) && src.moments.length) {
    pages[3].items = src.moments
      .filter((m) => Array.isArray(m))
      .map((m) => item(str(m[1]), str(m[2])))
  }

  const photos = Array.isArray(src.photos) ? src.photos.filter(isObj) : []
  const songs = Array.isArray(src.songs) ? src.songs.filter(isObj) : []
  const assign = isObj(src.assign) ? src.assign : {}

  photos.forEach((ph) => {
    ;(Array.isArray(ph.slides) ? ph.slides : []).forEach((n) => {
      if (Number(n) === 8 && typeof ph.url === 'string' && ph.url) {
        pages[8].gallery.photos.push(newPhoto({ url: ph.url, path: str(ph.path), caption: str(ph.caption) }))
        return
      }
      const target = Number(n) === 9 ? pages[10] : pages[Number(n)]
      if (target && !target.media.url && typeof ph.url === 'string' && ph.url) {
        target.media = {
          type: 'image',
          url: ph.url,
          path: str(ph.path),
          caption: str(ph.caption),
          style: 'card',
        }
      }
    })
  })

  Object.keys(assign).forEach((k) => {
    const song = songs.find((s) => s.id === assign[k])
    const target = k === 'last' ? pages[10] : pages[Number(k)]
    if (song && target && typeof song.url === 'string' && song.url) {
      target.audio = {
        url: song.url,
        path: str(song.path),
        title: str(song.title),
        artist: str(song.artist),
        volume: 0.8,
        silent: false,
      }
    }
  })

  return { settings, pages }
}

// Always returns a complete, safe content object.
export function merge(content) {
  const src = isObj(content) ? content : {}
  const hasPages = Array.isArray(src.pages) && src.pages.length > 0
  const base = hasPages ? src : migrateLegacy(src)
  const settings = normalizeSettings(hasPages ? src.settings : { ...(src.settings || {}), ...base.settings })
  return { version: 2, settings, pages: base.pages.map(normalizePage) }
}

export function daysSince(startDate) {
  if (!startDate) return null
  const t = new Date(startDate + 'T00:00:00')
  if (Number.isNaN(t.getTime())) return null
  return Math.max(0, Math.floor((Date.now() - t.getTime()) / 864e5))
}

// Replaces {days} with the number of days since the start date.
export function fillText(text, ctx) {
  const days = ctx && ctx.days != null ? ctx.days : 0
  return String(text == null ? '' : text).replace(/\{days\}/g, days.toLocaleString())
}

// Storage paths referenced by version 2 content (used to clean up replaced files on publish).
export function collectPaths(content) {
  const out = new Set()
  const pages = content && Array.isArray(content.pages) ? content.pages : []
  pages.forEach((p) => {
    if (!isObj(p)) return
    if (isObj(p.media) && typeof p.media.path === 'string' && p.media.path) out.add(p.media.path)
    if (isObj(p.audio) && typeof p.audio.path === 'string' && p.audio.path) out.add(p.audio.path)
    if (isObj(p.gallery) && Array.isArray(p.gallery.photos)) {
      p.gallery.photos.forEach((ph) => {
        if (isObj(ph) && typeof ph.path === 'string' && ph.path) out.add(ph.path)
        if (isObj(ph) && typeof ph.posterPath === 'string' && ph.posterPath) out.add(ph.posterPath)
      })
    }
  })
  return out
}
