import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { ANIM_POOL, daysSince, fillText, finalPage, merge } from './content'
import { NOOP_ENGINE, createMusicEngine } from './audio'
import { Celebrate, GameLayer } from './Games'
import FinalSurvey from './Survey'
import { fmtDuration } from './storage'

// Local copies, so this file builds even if content.js has not been replaced yet.
const usedRows = (photos) => photos.reduce((m, p) => Math.max(m, p.y + p.h), 0)
const sortPhotos = (photos) => [...photos].sort((a, b) => a.y - b.y || a.x - b.x)
import Snow from './Snow'

/* -------------------------------------------------------------------------- */
/* Small visual pieces                                                        */
/* -------------------------------------------------------------------------- */

const ICONS = {
  play: { d: 'M8 5v14l11-7z', fill: true },
  pause: { d: 'M7 5h4v14H7zM13 5h4v14h-4z', fill: true },
  next: { d: 'M9 5l7 7-7 7' },
  prev: { d: 'M15 5l-7 7 7 7' },
  sound: { d: 'M4 9v6h4l5 4V5L8 9H4z', fill: true, extra: 'M16.5 8.5a5 5 0 0 1 0 7' },
  mute: { d: 'M4 9v6h4l5 4V5L8 9H4z', fill: true, extra: 'M16 9.5l4.5 5m0-5l-4.5 5' },
  close: { d: 'M6 6l12 12M18 6L6 18' },
  edit: { d: 'M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4' },
  replay: { d: 'M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5' },
}

function Icon({ name }) {
  const i = ICONS[name]
  return (
    <svg
      viewBox="0 0 24 24"
      width="1.25em"
      height="1.25em"
      aria-hidden="true"
      fill={i.fill ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={i.fill ? 0.8 : 2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={i.d} />
      {i.extra ? <path d={i.extra} fill="none" strokeWidth="2.2" /> : null}
    </svg>
  )
}

// A hanging glass bauble, colored by the page theme. Shown when a page has no media.
function Ornament({ className = '' }) {
  const gid = useId().replace(/:/g, '')
  return (
    <svg className={'orn ' + className} viewBox="0 0 200 250" aria-hidden="true">
      <defs>
        <radialGradient id={'g' + gid} cx="34%" cy="30%" r="80%">
          <stop offset="0" stopColor="var(--accent)" />
          <stop offset="0.5" stopColor="var(--shape)" />
          <stop offset="1" stopColor="rgba(0,0,0,.55)" />
        </radialGradient>
      </defs>
      <path d="M100 0v38" stroke="var(--accent)" strokeWidth="3" />
      <rect x="82" y="34" width="36" height="22" rx="5" fill="var(--accent)" />
      <circle cx="100" cy="150" r="92" fill={'url(#g' + gid + ')'} />
      <path d="M12 150a88 88 0 0 0 176 0" fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="2" />
      <path d="M26 128c20-14 128-14 148 0M24 160c26 14 126 14 152 0" fill="none" stroke="var(--accent)" strokeWidth="5" opacity=".75" />
      <ellipse cx="68" cy="96" rx="22" ry="12" fill="#fff" opacity=".4" transform="rotate(-32 68 96)" />
      <path d="M160 52l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="var(--accent)" />
      <path d="M36 40l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="var(--accent)" opacity=".8" />
    </svg>
  )
}

// A string of colored lights that hangs under the top bar.
const BULBS = (() => {
  const out = []
  const arcs = 4
  const per = 5
  for (let a = 0; a < arcs; a++) {
    for (let j = 0; j < per; j++) {
      const t = (j + 0.5) / per
      out.push({
        x: ((a + t) / arcs) * 100,
        y: Math.sin(Math.PI * t) * 14 + 2,
        c: (a * per + j) % 4,
        d: ((a * per + j) % 7) * 0.31,
      })
    }
  }
  return out
})()

const WIRE = (() => {
  const arcs = 4
  let d = 'M0 2'
  for (let a = 0; a < arcs; a++) {
    const x0 = (a / arcs) * 100
    const x1 = ((a + 1) / arcs) * 100
    d += ` Q${(x0 + x1) / 2} 30 ${x1} 2`
  }
  return d
})()

function Lights() {
  return (
    <div className="lights" aria-hidden="true">
      <svg viewBox="0 0 100 18" preserveAspectRatio="none">
        <path d={WIRE} />
      </svg>
      {BULBS.map((b, i) => (
        <i key={i} className={'bulb c' + b.c} style={{ left: b.x + '%', top: b.y + 'px', animationDelay: b.d + 's' }} />
      ))}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Media                                                                      */
/* -------------------------------------------------------------------------- */

function VideoPlayer({ src, still, paused, onSound }) {
  const ref = useRef(null)
  const [soundOn, setSoundOn] = useState(false)
  const [userPaused, setUserPaused] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)
  const shouldPlay = !still && !paused && !userPaused

  // Release the network connection and decoder when the page changes.
  useEffect(() => {
    const v = ref.current
    return () => {
      if (!v) return
      v.pause()
      v.removeAttribute('src')
      v.load()
    }
  }, [])

  useEffect(() => {
    const v = ref.current
    if (!v) return
    if (shouldPlay) {
      const r = v.play()
      if (r && typeof r.catch === 'function') {
        r.catch(() => setPlaying(false))
      }
    } else {
      v.pause()
    }
  }, [shouldPlay, src])

  useEffect(() => {
    if (onSound) onSound(soundOn)
  }, [soundOn, onSound])

  const togglePlay = () => {
    const v = ref.current
    if (!v) return
    if (v.paused) {
      setUserPaused(false)
      const r = v.play()
      if (r && typeof r.catch === 'function') r.catch(() => {})
    } else {
      setUserPaused(true)
      v.pause()
    }
  }

  const toggleSound = () => {
    const v = ref.current
    const next = !soundOn
    if (v) v.muted = !next
    setSoundOn(next)
  }

  if (failed) return <Ornament className="mfail" />

  return (
    <>
      <video
        ref={ref}
        src={still ? src + '#t=0.1' : src}
        muted
        loop
        playsInline
        webkit-playsinline="true"
        preload={still ? 'metadata' : 'auto'}
        disablePictureInPicture
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setFailed(true)}
      />
      {!still && (
        <div className="vctl">
          <button type="button" onClick={togglePlay} aria-label={playing ? 'Pause video' : 'Play video'}>
            <Icon name={playing ? 'pause' : 'play'} />
          </button>
          <button type="button" onClick={toggleSound} aria-label={soundOn ? 'Mute video' : 'Unmute video'}>
            <Icon name={soundOn ? 'sound' : 'mute'} />
          </button>
        </div>
      )}
    </>
  )
}

function MediaView({ media, alt, ghost, still, paused, onSound }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    setFailed(false)
  }, [media.url])

  if (failed) return <Ornament className="mfail" />
  if (media.type === 'video') {
    if (ghost) return <div className="vghost" />
    return <VideoPlayer src={media.url} still={still} paused={paused} onSound={onSound} />
  }
  return <img src={media.url} alt={alt} draggable="false" decoding="async" onError={() => setFailed(true)} />
}

/* -------------------------------------------------------------------------- */
/* Photo collage canvas                                                       */
/* Shared by the visitor page and the /admin editor.                          */
/* -------------------------------------------------------------------------- */

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

const CANVAS_RATIOS = { square: 1, portrait: 4 / 5, landscape: 16 / 9 }
const FOCUS_POSITION = { top: 'center top', center: 'center center', bottom: 'center bottom' }

function computeCanvas(g, rows, width, fontSize) {
  const gapPx = g.gap * 0.1 * fontSize
  const ratio = CANVAS_RATIOS[g.ratio] || 1
  const cellW = width ? (width - (g.cols - 1) * gapPx) / g.cols : 0
  const cellH = cellW / ratio
  return {
    gapPx,
    cellH,
    sig: [g.cols, rows, g.gap, g.ratio, ...g.photos.map((p) => [p.id, p.x, p.y, p.w, p.h].join(':'))].join('|'),
  }
}

// gallery: { cols, rows, gap, ratio, photos: [{ id, url, caption, x, y, w, h, focus }] }
// Visitors: onOpen(index) fires when a photo is tapped (index follows reading order).
// editor: { selectedId, onSelect(id), onEdit(id), onDelete(id), onDropAt(id, x, y), onSlot(x, y) }
//         turns the canvas into an editing surface: empty slots, drag and drop, hover actions.
// How the photos of a slide arrive, depending on the slide's animation preset.
// frames(i) returns the keyframes for the i-th photo; photos start after `base` ms plus `step` ms each.
const END = { opacity: 1, transform: 'none' }
const two = (from) => () => [from, END]
const SCATTER = [
  [-130, -70, -13],
  [120, -90, 10],
  [-100, 100, 8],
  [130, 80, -11],
  [10, -140, 14],
  [-20, 140, -9],
]
function introFor(anim) {
  switch (anim) {
    case 'shatter':
      return { frames: two({ opacity: 0, transform: 'translate3d(0, 12px, 0) scale(0.92)' }), dur: 800, step: 120, base: 3050 }
    case 'frost':
      return { frames: two({ opacity: 0, transform: 'translate3d(0, 20px, 0) scale(0.95)' }), dur: 820, step: 95, base: 1000 }
    case 'polaroid':
      return {
        frames: (i) => {
          const [x, y, r] = SCATTER[(i * 5 + 1) % SCATTER.length]
          return [
            { opacity: 0, transform: `translate3d(${x}px, ${y}px, 0) rotate(${r}deg) scale(0.8)` },
            { opacity: 1, offset: 0.72, transform: `translate3d(${x * 0.03}px, ${y * 0.03}px, 0) rotate(${-r * 0.2}deg) scale(1.05)` },
            END,
          ]
        },
        dur: 1050,
        step: 150,
        base: 180,
        ease: 'cubic-bezier(0.2, 0.85, 0.25, 1)',
      }
    case 'gift':
      return {
        frames: () => [
          { opacity: 0, transform: 'scale(0.4)' },
          { opacity: 1, offset: 0.55, transform: 'scale(1.1)' },
          { opacity: 1, offset: 0.78, transform: 'scale(0.97)' },
          END,
        ],
        dur: 820,
        step: 100,
        base: 1500,
        ease: 'ease-out',
      }
    case 'snowdrift':
      return {
        frames: (i) => [{ opacity: 0, transform: `translate3d(${i % 2 ? 40 : -40}px, 64px, 0) scale(0.94)` }, END],
        dur: 1100,
        step: 130,
        base: 300,
      }
    case 'spotlight':
      return { frames: two({ opacity: 0, transform: 'scale(1.3)' }), dur: 1100, step: 75, base: 800 }
    case 'cascade':
      return { frames: two({ opacity: 0, transform: 'translate3d(0, 38px, 0) rotate(3deg) scale(0.88)' }), dur: 680, step: 90, base: 260 }
    case 'kenburns':
      return { frames: two({ opacity: 0, transform: 'scale(1.1)' }), dur: 950, step: 70, base: 200 }
    case 'slide-h':
      return { frames: two({ opacity: 0, transform: 'translate3d(46px, 0, 0)' }), dur: 600, step: 55, base: 220 }
    case 'slide-v':
      return { frames: two({ opacity: 0, transform: 'translate3d(0, 46px, 0)' }), dur: 600, step: 55, base: 220 }
    case 'flip':
      return { frames: two({ opacity: 0, transform: 'perspective(600px) rotateY(48deg) scale(0.9)' }), dur: 680, step: 70, base: 240 }
    default:
      return { frames: two({ opacity: 0, transform: 'translateY(14px) scale(0.94)' }), dur: 560, step: 45, base: 0 }
  }
}

// Mouse only: the photo leans toward the pointer. Touch and pen never tilt, so swiping and
// scrolling are never fought by a photo.
function tiltMove(e) {
  if (e.pointerType !== 'mouse') return
  const t = e.currentTarget
  const r = t.getBoundingClientRect()
  const px = (e.clientX - r.left) / r.width - 0.5
  const py = (e.clientY - r.top) / r.height - 0.5
  t.style.transform = `perspective(700px) rotateX(${(-py * 9).toFixed(2)}deg) rotateY(${(px * 9).toFixed(2)}deg) scale(1.025)`
}
function tiltReset(e) {
  e.currentTarget.style.transform = ''
}


// At most this many video tiles play at once; the rest wait on their first frame.
const MAX_AUTOPLAY = 4

// A video tile inside the collage. It is muted, looping and inline (no fullscreen on iOS), and plays
// only while its slide is the active one, its entrance animation is over and it is on screen.
function TileVideo({ ph, label, ghost, play, delay, rank }) {
  const ref = useRef(null)
  const [ready, setReady] = useState(!delay)
  const [inView, setInView] = useState(true)
  const [dur, setDur] = useState(ph.duration || 0)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!delay) return undefined
    const t = setTimeout(() => setReady(true), delay)
    return () => clearTimeout(t)
  }, [delay])

  useEffect(() => {
    const v = ref.current
    if (!v || typeof IntersectionObserver === 'undefined') return undefined
    const io = new IntersectionObserver(([en]) => setInView(en.isIntersecting), { threshold: 0.2 })
    io.observe(v)
    return () => io.disconnect()
  }, [ghost])

  const want = play && ready && inView && !failed && rank < MAX_AUTOPLAY
  useEffect(() => {
    const v = ref.current
    if (!v) return
    if (want) {
      const r = v.play()
      if (r && typeof r.catch === 'function') r.catch(() => {}) // blocked (battery saver): the first frame stays
    } else v.pause()
  }, [want])

  // Free the decoder and the connection when the tile goes away.
  useEffect(() => {
    const v = ref.current
    return () => {
      if (!v) return
      v.pause()
      v.removeAttribute('src')
      v.load()
    }
  }, [])

  if (failed) return <span className="gfail">Video unavailable</span>
  return (
    <>
      {ghost ? (
        ph.poster ? <img src={ph.poster} alt="" draggable="false" style={{ objectFit: 'cover', objectPosition: FOCUS_POSITION[ph.focus] || 'center center' }} /> : <span className="vghost" />
      ) : (
        <video
          ref={ref}
          src={ph.url + '#t=0.1'}
          poster={ph.poster || undefined}
          aria-label={label}
          muted
          loop
          playsInline
          webkit-playsinline="true"
          preload="metadata"
          disablePictureInPicture
          disableRemotePlayback
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration
            if (Number.isFinite(d) && d > 0) setDur(d)
          }}
          onError={() => setFailed(true)}
          style={{ objectFit: 'cover', objectPosition: FOCUS_POSITION[ph.focus] || 'center center' }}
        />
      )}
      <span className="gbadge" aria-hidden="true">
        <Icon name="play" />
        {dur ? <em>{fmtDuration(dur)}</em> : null}
      </span>
    </>
  )
}

// Full-size video in the lightbox, with its own controls. It starts muted; unmuting (a tap, so the
// browser allows it) lowers the background music, and closing or muting brings the music back.
function LightboxVideo({ item, onSound }) {
  const ref = useRef(null)
  const [muted, setMuted] = useState(true)
  const [playing, setPlaying] = useState(false)
  const [t, setT] = useState(0)
  const [dur, setDur] = useState(item.duration || 0)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    onSound(!muted && playing)
  }, [muted, playing, onSound])
  useEffect(() => () => onSound(false), [onSound])
  useEffect(() => {
    const v = ref.current
    return () => {
      if (!v) return
      v.pause()
      v.removeAttribute('src')
      v.load()
    }
  }, [])

  const toggle = () => {
    const v = ref.current
    if (!v) return
    if (v.paused) {
      const r = v.play()
      if (r && typeof r.catch === 'function') r.catch(() => {})
    } else v.pause()
  }
  const toggleMute = () => {
    const v = ref.current
    const next = !muted
    if (v) v.muted = next
    setMuted(next)
  }
  const stop = (e) => e.stopPropagation()

  if (failed) {
    return (
      <div className="lbv-fail" onClick={stop}>
        <Ornament className="mfail" />
        <p>This video could not be loaded.</p>
      </div>
    )
  }
  return (
    <div className="lbv" onClick={stop} onPointerDown={stop} onPointerUp={stop}>
      <video
        ref={ref}
        src={item.url}
        poster={item.poster || undefined}
        aria-label={item.caption || 'Video'}
        muted
        autoPlay
        playsInline
        webkit-playsinline="true"
        preload="auto"
        disablePictureInPicture
        onClick={toggle}
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onLoadedMetadata={(e) => setDur(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => setT(e.currentTarget.currentTime)}
        onError={() => setFailed(true)}
      />
      <div className="lbv-ctl">
        <button type="button" onClick={toggle} aria-label={playing ? 'Pause video' : 'Play video'}>
          <Icon name={playing ? 'pause' : 'play'} />
        </button>
        <input
          type="range"
          min="0"
          max={dur || 1}
          step="0.05"
          value={Math.min(t, dur || 1)}
          aria-label="Seek"
          onChange={(e) => {
            const v = ref.current
            const n = Number(e.target.value)
            if (v) v.currentTime = n
            setT(n)
          }}
        />
        <span className="lbv-time">
          {fmtDuration(t) || '0:00'} / {fmtDuration(dur) || '0:00'}
        </span>
        <button type="button" onClick={toggleMute} aria-label={muted ? 'Unmute video' : 'Mute video'} aria-pressed={!muted}>
          <Icon name={muted ? 'mute' : 'sound'} />
        </button>
      </div>
    </div>
  )
}

export function Gallery({ gallery, onOpen, editor, fx = true, anim = 'reveal', playVideos = false, ghost = false }) {
  const ref = useRef(null)
  const memory = useRef({ sig: '', rects: new Map(), mounted: false })
  const dragId = useRef(null)
  const [size, setSize] = useState({ w: 0, fs: 16 })
  const [overKey, setOverKey] = useState('')

  const photos = useMemo(() => (editor ? gallery.photos : sortPhotos(gallery.photos)), [gallery.photos, editor])
  // Visitors only see the rows that hold photos. The editor shows the whole canvas.
  const rows = editor ? Math.max(gallery.rows, usedRows(gallery.photos)) : usedRows(gallery.photos)
  const canvas = useMemo(() => computeCanvas(gallery, rows, size.w, size.fs), [gallery, rows, size])
  // Videos start only after their tile has finished its entrance animation.
  const vrank = new Map()
  photos.filter((p) => p.type === 'video').forEach((p, k) => vrank.set(p.id, k))
  const calm = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const introT = introFor(anim)
  const delayFor = (i) => (editor || calm ? 0 : introT.base + Math.min(i, 14) * introT.step + introT.dur + 250)

  useIsoLayoutEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const read = () => {
      const w = el.clientWidth
      const fs = parseFloat(getComputedStyle(el).fontSize) || 16
      setSize((m) => (m.w === w && m.fs === fs ? m : { w, fs }))
    }
    read()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', read)
      return () => window.removeEventListener('resize', read)
    }
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // FLIP: photos glide to their new cells when the canvas, a size or a position changes,
  // and newly added photos grow in.
  useIsoLayoutEffect(() => {
    const el = ref.current
    if (!el || !size.w) return
    const mem = memory.current
    const next = new Map()
    el.querySelectorAll('[data-gid]').forEach((t) => {
      next.set(t.dataset.gid, { x: t.offsetLeft, y: t.offsetTop, w: t.offsetWidth, h: t.offsetHeight, el: t })
    })
    const canAnimate =
      typeof Element !== 'undefined' &&
      typeof Element.prototype.animate === 'function' &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (canAnimate) {
      const ease = 'cubic-bezier(0.22, 1, 0.36, 1)'
      if (!mem.mounted) {
        const intro = introFor(anim)
        let i = 0
        next.forEach((n) => {
          n.el.animate(intro.frames(i), {
            duration: intro.dur,
            delay: intro.base + Math.min(i, 14) * intro.step,
            easing: intro.ease || ease,
            fill: 'backwards',
          })
          i += 1
        })
      } else if (mem.sig !== canvas.sig) {
        next.forEach((n, id) => {
          const old = mem.rects.get(id)
          if (!old) {
            n.el.animate(
              [
                { opacity: 0, transform: 'scale(0.82)' },
                { opacity: 1, transform: 'none' },
              ],
              { duration: 480, easing: ease }
            )
            return
          }
          const dx = old.x - n.x
          const dy = old.y - n.y
          const sx = old.w / n.w
          const sy = old.h / n.h
          if (Math.abs(dx) > 1 || Math.abs(dy) > 1 || Math.abs(sx - 1) > 0.01 || Math.abs(sy - 1) > 0.01) {
            n.el.animate(
              [
                { transformOrigin: '0 0', transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
                { transformOrigin: '0 0', transform: 'none' },
              ],
              { duration: 440, easing: ease }
            )
          }
        })
      }
    }
    mem.rects = next
    mem.sig = canvas.sig
    mem.mounted = true
  }, [canvas, size.w])

  // Empty cells, so the editor can show drop targets.
  const slots = []
  if (editor) {
    const taken = new Set()
    gallery.photos.forEach((p) => {
      for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) taken.add(x + ',' + y)
    })
    for (let y = 0; y < rows; y++) for (let x = 0; x < gallery.cols; x++) if (!taken.has(x + ',' + y)) slots.push({ x, y })
  }

  const drop = (e, x, y) => {
    if (!dragId.current) return
    e.preventDefault()
    e.stopPropagation()
    const id = dragId.current
    dragId.current = null
    setOverKey('')
    editor.onDropAt(id, x, y)
  }
  const dragOver = (e, key) => {
    if (!dragId.current) return
    e.preventDefault()
    e.stopPropagation()
    if (overKey !== key) setOverKey(key)
  }

  return (
    <div
      ref={ref}
      className={'gal' + (editor ? ' editing' : '') + (!editor && !fx ? ' nofx' : '')}
      data-ready={size.w ? '1' : '0'}
      style={{
        gridTemplateColumns: `repeat(${gallery.cols}, minmax(0, 1fr))`,
        gridTemplateRows: canvas.cellH ? `repeat(${rows}, ${canvas.cellH}px)` : undefined,
        gap: canvas.gapPx + 'px',
      }}
    >
      {slots.map((c) => (
        <button
          key={'s' + c.x + '-' + c.y}
          type="button"
          className={'gslot' + (overKey === 's' + c.x + '-' + c.y ? ' over' : '')}
          style={{ gridColumn: c.x + 1, gridRow: c.y + 1 }}
          onClick={() => editor.onSlot(c.x, c.y)}
          onDragOver={(e) => dragOver(e, 's' + c.x + '-' + c.y)}
          onDragLeave={() => setOverKey('')}
          onDrop={(e) => drop(e, c.x, c.y)}
          aria-label={'Add media at column ' + (c.x + 1) + ', row ' + (c.y + 1)}
        >
          +
        </button>
      ))}
      {photos.map((ph, i) => {
        const isVideo = ph.type === 'video'
        const what = isVideo ? 'Video' : 'Photo'
        const img = isVideo ? (
          <TileVideo
            ph={ph}
            label={ph.caption || 'Video ' + (i + 1)}
            ghost={ghost}
            play={playVideos && !editor}
            delay={delayFor(i)}
            rank={vrank.get(ph.id) || 0}
          />
        ) : (
          <img
            src={ph.url}
            alt={ph.caption || 'Photo ' + (i + 1)}
            loading="lazy"
            decoding="async"
            draggable="false"
            style={{ objectFit: 'cover', objectPosition: FOCUS_POSITION[ph.focus] || 'center center' }}
            onError={(e) => {
              e.currentTarget.style.visibility = 'hidden'
            }}
          />
        )
        const caption = ph.caption ? <figcaption>{ph.caption}</figcaption> : null
        const place = { gridColumn: ph.x + 1 + ' / span ' + ph.w, gridRow: ph.y + 1 + ' / span ' + ph.h }
        if (!editor) {
          return (
            <div key={ph.id} className="gcell" data-gid={ph.id} style={{ ...place, '--i': i }}>
              <button
                type="button"
                className="gtile"
                onPointerMove={fx ? tiltMove : undefined}
                onPointerLeave={fx ? tiltReset : undefined}
                onClick={onOpen ? () => onOpen(i) : undefined}
                aria-label={(isVideo ? 'Play video ' : 'Open photo ') + (i + 1) + (ph.caption ? ': ' + ph.caption : '')}
              >
                {img}
                {caption}
              </button>
            </div>
          )
        }
        const key = 'p' + ph.id
        return (
          <div
            key={ph.id}
            className={'gcell' + (overKey === key ? ' over' : '') + (editor.selectedId === ph.id ? ' sel' : '')}
            data-gid={ph.id}
            style={place}
            draggable
            onDragStart={(e) => {
              dragId.current = ph.id
              editor.onSelect(ph.id)
              e.dataTransfer.effectAllowed = 'move'
              e.dataTransfer.setData('text/plain', ph.id)
            }}
            onDragOver={(e) => dragOver(e, key)}
            onDragLeave={() => setOverKey('')}
            onDrop={(e) => drop(e, ph.x, ph.y)}
            onDragEnd={() => {
              dragId.current = null
              setOverKey('')
            }}
          >
            <figure
              className="gtile"
              tabIndex={0}
              onClick={() => editor.onSelect(ph.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  editor.onSelect(ph.id)
                }
              }}
              aria-label={what + ' ' + (i + 1) + (ph.caption ? ': ' + ph.caption : '') + '. Press Enter to select.'}
            >
              {img}
              {caption}
              <div className="gact">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    editor.onEdit(ph.id)
                  }}
                  aria-label={'Edit ' + what.toLowerCase()}
                >
                  &#9998;
                </button>
                <button
                  type="button"
                  className="del"
                  onClick={(e) => {
                    e.stopPropagation()
                    editor.onDelete(ph.id)
                  }}
                  aria-label={'Delete ' + what.toLowerCase()}
                >
                  &#10005;
                </button>
              </div>
            </figure>
          </div>
        )
      })}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Signature slide effects: light overlays that play above a slide as it opens */
/* -------------------------------------------------------------------------- */

// Effects that carry an overlay. The value is how long (ms) the overlay stays mounted.
const FX_LIFE = { shatter: 3900, frost: 3000, polaroid: 2500, gift: 3000, snowdrift: 5800, spotlight: 2800 }
export const FX_ANIMS = Object.keys(FX_LIFE)

// [dx, dy] in em, rotation, size, delay step. Fixed values keep every replay identical.
const SHARDS = [
  [-9, -7, -220, 2.6, 0], [8, -9, 240, 2.2, 1], [-12, 1, -160, 3, 2], [11, 3, 200, 2.4, 0],
  [-6, 8, -300, 2, 1], [5, 10, 260, 2.8, 2], [-3, -11, 140, 1.8, 0], [2, -6, -120, 1.6, 1],
  [-14, -4, -240, 1.7, 2], [14, -3, 220, 1.9, 0], [-8, 4, 180, 1.5, 1], [9, 7, -200, 1.6, 2],
  [-1, 6, 300, 2.1, 0], [0, -13, -90, 1.4, 1],
]
const SPARKS = [
  [-15, -9, 0], [14, -11, 1], [-17, 3, 2], [16, 5, 0], [-9, -14, 1], [8, -15, 2], [-12, 11, 0],
  [11, 12, 1], [-4, -17, 2], [3, 15, 0], [-19, -2, 1], [19, -1, 2], [-6, 14, 0], [6, -8, 1],
]
const CONFETTI = Array.from({ length: 22 }, (_, i) => {
  const a = (i / 22) * Math.PI * 2 + (i % 3) * 0.2
  const d = 11 + (i % 5) * 3.2
  return [Math.cos(a) * d, Math.sin(a) * d * 0.8 - 4, (i * 83) % 360, i % 4]
})
const FLAKES = Array.from({ length: 28 }, (_, i) => ({
  x: (i * 37 + (i % 4) * 11) % 100,
  s: 0.35 + ((i * 7) % 9) * 0.1,
  d: ((i * 13) % 12) * 0.1,
  t: 2.6 + ((i * 5) % 9) * 0.17,
  w: 1.2 + (i % 5) * 0.7,
  o: 0.55 + ((i * 3) % 5) * 0.09,
}))
const MOTES = Array.from({ length: 16 }, (_, i) => ({ x: 8 + ((i * 29) % 84), d: ((i * 11) % 10) * 0.12, s: 0.25 + (i % 4) * 0.12 }))
const DEW = [
  [14, 12], [32, 30], [8, 46], [26, 63], [40, 80], [12, 88], [36, 52],
]
const FRAMES = [
  // start x/y (em), start rotation, rest x/y (em), rest rotation
  [-22, -14, -26, -9, 4, -4],
  [22, -10, 24, 9, 5, 3],
  [-20, 20, 18, -9, 24, 2],
  [20, 22, -20, 9, 25, -3],
  [0, -26, 8, 0, 14, 5],
]
const GIFT_COLORS = ['var(--accent)', '#ff8fa0', '#ffffff', '#7fd1b0']

// One self-contained SVG (viewBox 200x300): string, ring, cap and ball share a single coordinate
// system, so they can never drift apart. The ball is the circle centred at (100, 200), r 85.
// Every decoration on the ball is clipped to that circle.
function OrnamentBig() {
  const gid = useId().replace(/:/g, '')
  return (
    <svg viewBox="0 0 200 300" aria-hidden="true">
      <defs>
        <clipPath id={'k' + gid}>
          <circle cx="100" cy="200" r="85" />
        </clipPath>
        <radialGradient id={'b' + gid} cx="34%" cy="38%" r="78%">
          <stop offset="0" stopColor="#fff" stopOpacity=".9" />
          <stop offset=".18" stopColor="var(--accent)" />
          <stop offset=".6" stopColor="var(--shape)" />
          <stop offset="1" stopColor="#000" stopOpacity=".55" />
        </radialGradient>
        <linearGradient id={'c' + gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff2b8" />
          <stop offset=".5" stopColor="#e7b53f" />
          <stop offset="1" stopColor="#9a6a12" />
        </linearGradient>
      </defs>
      {/* string, ending exactly at the top of the ring */}
      <path d="M100 0V84" stroke="#e7b53f" strokeWidth="3" strokeDasharray="6 3" fill="none" />
      {/* ring: its lower edge touches the crown of the cap */}
      <circle cx="100" cy="92" r="8" fill="none" stroke={'url(#c' + gid + ')'} strokeWidth="3.5" />
      {/* ball + everything printed on it, clipped to the ball */}
      <circle cx="100" cy="200" r="85" fill={'url(#b' + gid + ')'} />
      <g clipPath={'url(#k' + gid + ')'}>
        <circle cx="100" cy="200" r="84" fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="2" />
        <path d="M0 176C50 160 150 160 200 176M0 226C50 244 150 244 200 226" fill="none" stroke="#fff3c4" strokeWidth="5" opacity=".75" />
        <path d="M10 200c18 18 34 18 52 0s34-18 52 0 34 18 52 0 34-18 52 0" fill="none" stroke="#fff" strokeWidth="2.2" opacity=".5" strokeLinecap="round" />
        <ellipse cx="66" cy="150" rx="22" ry="12" fill="#fff" opacity=".5" transform="rotate(-34 66 150)" />
        <circle cx="146" cy="246" r="3.5" fill="#fff" opacity=".5" />
        <path d="M144 160l3.6 9 9 3.6-9 3.6-3.6 9-3.6-9-9-3.6 9-3.6z" fill="#fff" opacity=".85" />
        <path className="crack" d="M108 128l-8 26 14 14-10 24 12 18M100 154l-26 10M114 168l24 8M104 192l-28 22" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      {/* cap: crown, then a collar that overlaps the top of the ball */}
      <path d="M80 118C80 106 89 100 100 100S120 106 120 118z" fill={'url(#c' + gid + ')'} />
      <rect x="72" y="116" width="56" height="10" rx="4" fill={'url(#c' + gid + ')'} />
      <path d="M82 117v8M91 117v8M100 117v8M109 117v8M118 117v8" stroke="#8a5a0c" strokeWidth="1.4" opacity=".55" />
    </svg>
  )
}

function GiftBox() {
  return (
    <svg viewBox="0 0 140 130" aria-hidden="true">
      <rect x="12" y="52" width="116" height="74" rx="6" fill="#b81d3a" stroke="var(--accent)" strokeWidth="3" />
      <rect x="12" y="52" width="116" height="74" rx="6" fill="rgba(255,255,255,.1)" />
      <rect x="58" y="52" width="24" height="74" fill="var(--accent)" />
      <path d="M12 96h116" stroke="rgba(0,0,0,.18)" strokeWidth="2" />
    </svg>
  )
}
function GiftLid() {
  return (
    <svg viewBox="0 0 140 90" aria-hidden="true">
      <rect x="4" y="40" width="132" height="34" rx="6" fill="#d12a49" stroke="var(--accent)" strokeWidth="3" />
      <rect x="58" y="40" width="24" height="34" fill="var(--accent)" />
      <path d="M70 40C46 40 24 28 36 14c12-12 30 10 34 26zM70 40c24 0 46-12 34-26-12-12-30 10-34 26z" fill="var(--accent)" stroke="#a87812" strokeWidth="2" />
      <circle cx="70" cy="40" r="7" fill="#f7d36a" stroke="#a87812" strokeWidth="2" />
    </svg>
  )
}

function FxLayer({ anim }) {
  const [done, setDone] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setDone(true), FX_LIFE[anim] || 3000)
    return () => clearTimeout(t)
  }, [anim])
  if (done || !FX_LIFE[anim]) return null

  let body = null
  switch (anim) {
    case 'shatter':
      body = (
        <div className="so-stage">
          <div className="so-orn">
            <OrnamentBig />
          </div>
          <div className="so-burst">
            <i className="so-flash" />
            <i className="so-ring" />
            {SHARDS.map((h, i) => (
              <i key={'h' + i} className={'shard k' + (i % 4)} style={{ '--dx': h[0], '--dy': h[1], '--r': h[2], '--sz': h[3], '--d': h[4] }} />
            ))}
            {SPARKS.map((k, i) => (
              <b key={'k' + i} className="spark" style={{ '--dx': k[0], '--dy': k[1], '--d': k[2] }} />
            ))}
          </div>
        </div>
      )
      break
    case 'frost':
      body = (
        <>
          <div className="fr-warm" />
          <div className="fr-glow" />
          <div className="fr-panel l">
            {DEW.map((d, i) => (
              <i key={i} className="dew" style={{ left: d[0] + '%', top: d[1] + '%', '--i': i }} />
            ))}
          </div>
          <div className="fr-panel r">
            {DEW.map((d, i) => (
              <i key={i} className="dew" style={{ left: 100 - d[0] + '%', top: (d[1] + 17) % 92 + '%', '--i': i + 3 }} />
            ))}
          </div>
          {MOTES.map((m, i) => (
            <b key={i} className="mote" style={{ left: m.x + '%', '--d': m.d, '--sz': m.s }} />
          ))}
        </>
      )
      break
    case 'polaroid':
      body = (
        <>
          {FRAMES.map((f, i) => (
            <div key={i} className="pl-frame" style={{ '--x0': f[0], '--y0': f[1], '--r0': f[2], '--x1': f[3], '--y1': f[4], '--r1': f[5], '--i': i }}>
              <span />
            </div>
          ))}
          <div className="pl-flash" />
        </>
      )
      break
    case 'gift':
      body = (
        <>
          <div className="gf-band h" />
          <div className="gf-band v" />
          <div className="gf-stack">
            <div className="gf-box">
              <GiftBox />
            </div>
            <div className="gf-lid">
              <GiftLid />
            </div>
          </div>
          <div className="gf-conf">
            {CONFETTI.map((c, i) => (
              <i key={i} style={{ '--dx': c[0], '--dy': c[1], '--r': c[2], '--c': GIFT_COLORS[c[3]] }} />
            ))}
          </div>
        </>
      )
      break
    case 'snowdrift':
      body = FLAKES.map((f, i) => (
        <i key={i} className="flake" style={{ left: f.x + '%', '--sz': f.s, '--d': f.d, '--t': f.t, '--o': f.o }}>
          <b style={{ '--w': f.w }} />
        </i>
      ))
      break
    case 'spotlight':
      body = (
        <>
          <div className="sp-dark" />
          <div className="sp-beam" />
          <div className="sp-ring" />
        </>
      )
      break
    default:
      return null
  }
  return (
    <div className={'fx fx-' + anim} aria-hidden="true">
      {body}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* One page                                                                   */
/* -------------------------------------------------------------------------- */

function numClass(value) {
  const n = value.length
  if (n <= 4) return 'n1'
  if (n <= 7) return 'n2'
  if (n <= 12) return 'n3'
  return 'n4'
}

function Slide({ page, days, ghost, still, paused, back, anim, fx = true, onSound, onReplay, onRead, onOpenPhoto, onGame, gameSkip, onGameDone, finale }) {
  const t = (s) => fillText(s, { days })
  const m = page.media
  const hasMedia = !!m.url && m.type !== 'none'
  const full = hasMedia && m.style === 'full'

  const media = hasMedia ? (
    <MediaView media={m} alt={m.caption || page.title} ghost={ghost} still={still} paused={paused} onSound={onSound} />
  ) : null
  const card =
    hasMedia && !full ? (
      <figure className="mcard">
        {media}
        {m.caption ? <figcaption>{m.caption}</figcaption> : null}
      </figure>
    ) : null
  const cap = full && m.caption ? <p className="cap">{m.caption}</p> : null
  const hero = !hasMedia ? (
    <div className="hero-orn">
      <Ornament />
    </div>
  ) : null
  const hasCollage = page.gallery.photos.length > 0
  const collage = hasCollage ? (
    <Gallery
      gallery={page.gallery}
      fx={fx}
      anim={anim}
      ghost={ghost}
      playVideos={!ghost && !still && !paused}
      onOpen={(i) => onOpenPhoto && onOpenPhoto(sortPhotos(page.gallery.photos), i)}
    />
  ) : null
  const badge = page.badge ? <span className="badge">{t(page.badge)}</span> : null
  const kicker = page.kicker ? <p className="k">{t(page.kicker)}</p> : null
  const body = page.body ? <p className="b">{t(page.body)}</p> : null

  // Optional mini-game: while it is being played the slide shows only the game; the
  // photos and text mount (and so play their entrance animation) once it is finished.
  const g = page.game
  const gamePhotos = []
  if (hasMedia && m.type === 'image') gamePhotos.push(m.url)
  sortPhotos(page.gallery.photos).forEach((p) => p.url && !gamePhotos.includes(p.url) && gamePhotos.push(p.url))
  const gameType = !ghost && !still && !gameSkip && g && g.enabled && !(g.type === 'puzzle' && !gamePhotos.length) ? g.type : null
  const [gamePhase, setGamePhase] = useState(gameType ? 'play' : 'done')
  const [celebrate, setCelebrate] = useState(false)
  const gated = !!gameType && gamePhase === 'play'
  const finishGame = useCallback(
    (won) => {
      setGamePhase('done')
      if (won) setCelebrate(true)
      if (onGameDone) onGameDone()
    },
    [onGameDone]
  )
  const endCelebrate = useCallback(() => setCelebrate(false), [])
  const isSurvey = page.layout === 'survey' && !ghost && !still
  useEffect(() => {
    if (!isSurvey || !onGame) return undefined
    onGame('survey')
    return () => onGame(null)
  }, [isSurvey, onGame])
  useEffect(() => {
    if (!gated || !onGame) return undefined
    onGame(gameType)
    return () => onGame(null)
  }, [gated, gameType, onGame])

  let inner
  switch (page.layout) {
    case 'cover':
      inner = (
        <div className="in" onScroll={onRead}>
          {badge}
          {full ? null : card || (collage ? null : hero)}
          {kicker}
          <h1 className="t xl">{t(page.title)}</h1>
          {body}
          {collage}
          {cap}
        </div>
      )
      break
    case 'stat': {
      const value = t(page.stat)
      inner = (
        <div className="in" onScroll={onRead}>
          {kicker}
          <h2 className="t">{t(page.title)}</h2>
          {value ? (
            <div className={'bignum ' + numClass(value)}>
              <b>{value}</b>
              <span>{t(page.statLabel)}</span>
            </div>
          ) : null}
          {badge}
          {body}
          {page.items.length ? (
            <ul className="chips">
              {page.items.map((it) => (
                <li key={it.id}>
                  <b>{t(it.text)}</b>
                  <span>{t(it.label)}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {collage}
          {card}
          {cap}
        </div>
      )
      break
    }
    case 'list':
      inner = (
        <div className="in" onScroll={onRead}>
          {kicker}
          <h2 className="t">{t(page.title)}</h2>
          {badge}
          {body}
          {card}
          <ol className={'rows' + (page.ranked ? ' ranked' : '')}>
            {page.items.map((it, i) => (
              <li key={it.id} style={{ '--r': i }}>
                <div>
                  <b>{t(it.label)}</b>
                  {it.text ? <p>{t(it.text)}</p> : null}
                </div>
              </li>
            ))}
          </ol>
          {collage}
          {cap}
        </div>
      )
      break
    case 'quote':
      inner = (
        <div className="in" onScroll={onRead}>
          {kicker}
          <h2 className="t sm">{t(page.title)}</h2>
          {page.body ? <blockquote className="b big">{t(page.body)}</blockquote> : null}
          {badge}
          {collage}
          {card}
          {cap}
        </div>
      )
      break
    case 'media':
      inner = (
        <div className="in" onScroll={onRead}>
          {badge}
          {full ? null : card || (collage ? null : hero)}
          {kicker}
          <h2 className="t">{t(page.title)}</h2>
          {body}
          {collage}
          {cap}
        </div>
      )
      break
    case 'gallery':
      inner = (
        <div className="in" onScroll={onRead}>
          {badge}
          {kicker}
          <h2 className="t sm">{t(page.title)}</h2>
          {body}
          {collage || hero}
        </div>
      )
      break
    case 'survey':
      inner = (
        <div className="in">
          <FinalSurvey finale={finale} ghost={ghost} onReplay={onReplay} />
        </div>
      )
      break
    case 'letter': {
      const paragraphs = t(page.body).split(/\n\s*\n/).filter(Boolean)
      inner = (
        <div className="in" onScroll={onRead}>
          {kicker}
          <h2 className="t sm">{t(page.title)}</h2>
          {card}
          <div className="letter" data-ui="true" onScroll={onRead}>
            {paragraphs.map((p, i) => (
              <p key={i} style={{ '--p': i }}>
                {p}
              </p>
            ))}
          </div>
          {cap}
        </div>
      )
      break
    }
    default:
      inner = (
        <div className="in" onScroll={onRead}>
          {badge}
          {full ? null : card || (collage ? null : hero)}
          {kicker}
          <h2 className="t lg">{t(page.title)}</h2>
          {body}
          {collage}
          {cap}
          {onReplay ? (
            <button type="button" className="btn" onClick={onReplay}>
              <Icon name="replay" /> Replay
            </button>
          ) : null}
        </div>
      )
  }

  const cls =
    'slide th-' +
    page.theme +
    ' lay-' +
    page.layout +
    ' anim-' +
    (anim || 'reveal') +
    (FX_LIFE[anim] ? ' fxa' : '') +
    (ghost ? ' ghost' : ' enter') +
    (back ? ' back' : '') +
    (full ? ' hasfull' : '') +
    (gated ? ' gated' : '')

  return (
    <section className={cls} aria-hidden={ghost ? 'true' : undefined}>
      {gated ? (
        <GameLayer type={gameType} photos={gamePhotos} title={t(page.title)} secret={g.secret} onFinish={finishGame} />
      ) : (
        <>
          {full ? (
            <div className="backdrop">
              {media}
              <div className="scrim" />
            </div>
          ) : null}
          {inner}
          {!ghost && FX_LIFE[anim] ? <FxLayer anim={anim} /> : null}
        </>
      )}
      {celebrate ? <Celebrate onEnd={endCelebrate} /> : null}
    </section>
  )
}

/* -------------------------------------------------------------------------- */
/* The experience                                                             */
/* -------------------------------------------------------------------------- */

const UI_SELECTOR = 'button, a, input, textarea, select, label, [data-ui]'

// content: the published (or draft) content object.
// onExit(pageId): shown only in the full-screen View mode opened from /admin.
// embedded: static single-page view used by the /admin phone preview (no audio, no timers).
// focusId: which page the embedded view shows. demoKey: raising it replays the slide's animation.
// A "Surprise me" slide picks a concrete effect each time it opens.
const RANDOM_POOL = ANIM_POOL
const resolveAnim = (p) => (p.anim === 'random' ? RANDOM_POOL[Math.floor(Math.random() * RANDOM_POOL.length)] : p.anim)

export default function Experience({ content, onExit, embedded = false, focusId = null, demoKey = 0 }) {
  const c = useMemo(() => merge(content), [content])
  const { settings } = c
  const pages = useMemo(() => {
    if (embedded) return c.pages
    const live = c.pages.filter((p) => p.enabled)
    const base = live.length ? live : c.pages
    return settings.finaleEnabled ? [...base, finalPage()] : base
  }, [c, embedded, settings.finaleEnabled]) // eslint-disable-line react-hooks/exhaustive-deps
  const last = pages.length - 1

  const [engine] = useState(() => (embedded ? NOOP_ENGINE : createMusicEngine()))
  const music = useSyncExternalStore(engine.subscribe, engine.getState, engine.getState)

  const [opened, setOpened] = useState(embedded)
  const [idx, setIdx] = useState(0)
  const [leave, setLeave] = useState(null)
  const [back, setBack] = useState(false)
  const [held, setHeld] = useState(false)
  const [userPaused, setUserPaused] = useState(false)
  const [visible, setVisible] = useState(true)
  const [videoSound, setVideoSound] = useState(false)
  const [lightSound, setLightSound] = useState(false) // a lightbox video has its sound on
  const [reading, setReading] = useState(false)
  const [enterAnim, setEnterAnim] = useState(() => resolveAnim(pages[0]))
  const [demoOn, setDemoOn] = useState(false)
  const [gaming, setGaming] = useState(null) // the game type while one is being played
  const gameRef = useRef(null)
  const solved = useRef(new Set()) // slides whose game was finished or skipped
  const markSolved = useCallback(() => solved.current.add(atRef.current >= 0 ? pagesRef.current[atRef.current].id : ''), [])
  const pagesRef = useRef([])
  const parallax = useRef(0)
  const [lightbox, setLightbox] = useState(null) // { photos, index } while a gallery photo is open
  const lightRef = useRef(null)
  const lbStart = useRef({ x: 0, swiped: false })

  const at = embedded ? Math.max(0, pages.findIndex((p) => p.id === focusId)) : Math.min(idx, last)
  const page = pages[at]
  const atRef = useRef(at)
  atRef.current = at
  pagesRef.current = pages
  gameRef.current = gaming
  const press = useRef(null)

  const days = useMemo(() => daysSince(settings.startDate), [settings.startDate])
  const demoAnim = useMemo(() => (embedded ? resolveAnim(page) : 'reveal'), [embedded, page.anim, demoKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const previewFrom = embedded ? pages[at - 1] || pages[at + 1] || null : null
  lightRef.current = lightbox
  const paused = held || userPaused || reading || !!lightbox || !visible || !!gaming
  const auto = !embedded && opened && settings.autoAdvance && page.duration > 0 && at < last
  const musicOn = music.wanted && !music.blocked && !music.error

  const trackOf = (p) => ({ url: p.audio.url, volume: p.audio.volume, title: p.audio.title, artist: p.audio.artist })

  const go = useCallback(
    (n) => {
      const from = atRef.current
      if (n < 0 || n > last || n === from) return
      setBack(n < from)
      setEnterAnim(resolveAnim(pages[n]))
      setLeave({ idx: from })
      setIdx(n)
    },
    [last, pages]
  )

  const appliedTrack = useRef('')
  const trackKey = (p, ms) => [p.audio.url, p.audio.silent, p.audio.volume, p.audio.title, p.audio.artist, ms].join('|')

  const open = () => {
    const first = pages[0]
    if (first.audio.url) engine.setTrack(trackOf(first), 1200)
    appliedTrack.current = trackKey(first, settings.crossfade * 1000)
    engine.unlock()
    setEnterAnim(resolveAnim(pages[0]))
    setOpened(true)
  }

  const openPhoto = useCallback((photos, index) => setLightbox({ photos, index }), [])
  const closeLightbox = () => setLightbox(null)
  const stepLightbox = (d) =>
    setLightbox((l) => (l ? { ...l, index: (l.index + d + l.photos.length) % l.photos.length } : l))

  const toggleMusic = () => {
    const s = engine.getState()
    if (s.wanted && !s.blocked) engine.pause()
    else engine.resume()
  }

  // Remove the leaving page once its exit transition is over.
  useEffect(() => {
    if (!leave) return undefined
    const timer = setTimeout(() => setLeave(null), 850)
    return () => clearTimeout(timer)
  }, [leave])

  // Each page can carry its own track. No track keeps the current one playing,
  // "fade out" stops it. The engine crossfades between tracks.
  useEffect(() => {
    if (embedded || !opened) return
    const a = pages[at].audio
    const ms = settings.crossfade * 1000
    const key = trackKey(pages[at], ms)
    if (appliedTrack.current === key) return // nothing changed for this page
    appliedTrack.current = key
    if (a.url) engine.setTrack({ url: a.url, volume: a.volume, title: a.title, artist: a.artist }, ms)
    else if (a.silent) engine.setTrack(null, ms)
  }, [embedded, opened, at, pages, engine, settings.crossfade])

  // Video sound lowers the music; a new page always starts with video sound off.
  useEffect(() => {
    setVideoSound(false)
    setLightSound(false)
    setReading(false)
    setLightbox(null)
  }, [at])
  useEffect(() => {
    engine.setDuck(videoSound || lightSound ? 0.12 : 1)
  }, [engine, videoSound, lightSound])

  useEffect(() => () => engine.stop(), [engine])

  // Development only: lets the test scripts read the audio engine's state.
  useEffect(() => {
    if (import.meta.env.DEV && !embedded) window.__music = engine
  }, [engine, embedded])

  // The /admin preview replays a slide's animation when demoKey changes.
  useEffect(() => {
    if (!embedded || !demoKey) return undefined
    setDemoOn(true)
    const timer = setTimeout(() => setDemoOn(false), 1600)
    return () => clearTimeout(timer)
  }, [embedded, demoKey])

  useEffect(() => {
    if (embedded) return undefined
    document.title = settings.siteTitle
    const onVisibility = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [embedded, settings.siteTitle])

  useEffect(() => {
    if (embedded) return undefined
    const onKey = (e) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      const tag = e.target && e.target.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      const k = e.key
      if (lightRef.current) {
        if (k === 'Escape') setLightbox(null)
        else if (k === 'ArrowRight') setLightbox((l) => (l ? { ...l, index: (l.index + 1) % l.photos.length } : l))
        else if (k === 'ArrowLeft') setLightbox((l) => (l ? { ...l, index: (l.index - 1 + l.photos.length) % l.photos.length } : l))
        else return
        e.preventDefault()
        return
      }
      if (k === 'Escape' && onExit) {
        onExit(pages[atRef.current] ? pages[atRef.current].id : undefined)
        return
      }
      if (!opened) return
      if ((gameRef.current === 'catch' || gameRef.current === 'survey') && (k === 'ArrowRight' || k === 'ArrowLeft')) return // games and the rating use the arrows
      if (k === 'ArrowRight' || k === 'PageDown') {
        e.preventDefault()
        go(atRef.current + 1)
      } else if (k === 'ArrowLeft' || k === 'PageUp') {
        e.preventDefault()
        go(atRef.current - 1)
      } else if (k === 'Home') {
        e.preventDefault()
        go(0)
      } else if (k === 'End') {
        e.preventDefault()
        go(last)
      } else if (k === ' ' && tag !== 'BUTTON') {
        e.preventDefault()
        setUserPaused((v) => !v)
      } else if (k === 'm' || k === 'M') {
        toggleMusic()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [embedded, opened, go, last, onExit, pages])

  // Pointer gestures: tap left/right, swipe, and press-and-hold to pause.
  const onDown = (e) => {
    if (embedded || lightRef.current || (e.pointerType === 'mouse' && e.button !== 0)) return
    // gestures inside a game (drag, scratch, tap) must never turn pages
    if (e.target.closest && e.target.closest('[data-game]')) return
    const ui = !!(e.target.closest && e.target.closest(UI_SELECTOR))
    const p = { x: e.clientX, y: e.clientY, ui, held: false, timer: 0 }
    if (!ui) {
      p.timer = setTimeout(() => {
        p.held = true
        setHeld(true)
      }, 260)
    }
    press.current = p
  }

  // Ken Burns slides shift their photos a little with the mouse. Only a CSS variable changes.
  const onMove = (e) => {
    if (e.pointerType !== 'mouse' || (enterAnim !== 'kenburns' && enterAnim !== 'spotlight') || parallax.current) return
    const frame = e.currentTarget
    const cx = e.clientX
    const cy = e.clientY
    parallax.current = requestAnimationFrame(() => {
      parallax.current = 0
      const r = frame.getBoundingClientRect()
      frame.style.setProperty('--px', ((cx - r.left) / r.width - 0.5).toFixed(3))
      frame.style.setProperty('--py', ((cy - r.top) / r.height - 0.5).toFixed(3))
    })
  }

  const finish = () => {
    const p = press.current
    if (p) clearTimeout(p.timer)
    press.current = null
    setHeld(false)
    return p
  }

  const onUp = (e) => {
    const p = finish()
    if (!p) return
    const dx = e.clientX - p.x
    const dy = e.clientY - p.y
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      go(atRef.current + (dx < 0 ? 1 : -1))
      return
    }
    if (p.ui || p.held || Math.hypot(dx, dy) > 12) return
    const rect = e.currentTarget.getBoundingClientRect()
    go(atRef.current + (e.clientX - rect.left < rect.width * 0.3 ? -1 : 1))
  }

  /* ------------------------------ embedded view ----------------------------- */
  if (embedded) {
    return (
      <div className={'stage embedded' + (demoOn ? ' demo' : '')}>
        <div className={'frame th-' + page.theme}>
          {demoOn && previewFrom ? <Slide key={'dg' + demoKey} page={previewFrom} days={days} ghost still anim={demoAnim} /> : null}
          <Slide key={page.id + ':' + demoKey} page={page} days={days} still paused anim={demoAnim} fx={settings.photoFx} />
          <Snow {...settings.snow} />
          <Lights />
        </div>
      </div>
    )
  }

  /* ---------------------------------- gate ---------------------------------- */
  if (!opened) {
    return (
      <div className="stage">
        <div className="frame gate th-night">
          <Snow {...settings.snow} />
          <Lights />
          <div className="gate-in">
            <div className="gate-orn">
              <Ornament />
            </div>
            <p className="b big">{settings.gateLine}</p>
            <button type="button" className="btn" onClick={open}>
              {settings.gateButton}
            </button>
            <p className="tiny">Sound on for the full experience.</p>
            {onExit ? (
              <button type="button" className="ghost" onClick={() => onExit()}>
                Back to editing
              </button>
            ) : null}
          </div>
        </div>
      </div>
    )
  }

  /* ------------------------------- main stage ------------------------------- */
  const ghostPage = leave && pages[leave.idx] && leave.idx !== at ? pages[leave.idx] : null
  const finale = { question: settings.finaleQuestion, rating: settings.finaleRating, thanks: settings.finaleThanks }

  return (
    <div className="stage">
      <div
        className={'frame th-' + page.theme + (paused ? ' is-paused' : '')}
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerMove={onMove}
        onPointerCancel={finish}
        onPointerLeave={finish}
      >
        {ghostPage ? <Slide key={'g' + ghostPage.id} page={ghostPage} days={days} ghost back={back} anim={enterAnim} finale={finale} /> : null}
        <Slide
          key={page.id}
          page={page}
          days={days}
          paused={paused}
          back={back}
          anim={enterAnim}
          fx={settings.photoFx}
          onSound={setVideoSound}
          onRead={() => setReading(true)}
          onOpenPhoto={openPhoto}
          onReplay={at === last ? () => { solved.current.clear(); go(0) } : null}
          onGame={setGaming}
          finale={finale}
          gameSkip={solved.current.has(page.id)}
          onGameDone={markSolved}
        />
        <Snow {...settings.snow} />
        <Lights />

        {lightbox ? (
          <div
            className="lightbox"
            data-ui="true"
            role="dialog"
            aria-modal="true"
            aria-label="Media viewer"
            onClick={() => {
              if (lbStart.current.swiped) {
                lbStart.current.swiped = false
                return
              }
              closeLightbox()
            }}
            onPointerDown={(e) => {
              lbStart.current = { x: e.clientX, swiped: false }
            }}
            onPointerUp={(e) => {
              const dx = e.clientX - lbStart.current.x
              if (Math.abs(dx) > 50 && lightbox.photos.length > 1) {
                lbStart.current.swiped = true
                stepLightbox(dx < 0 ? 1 : -1)
              }
            }}
          >
            {lightbox.photos[lightbox.index].type === 'video' ? (
              <LightboxVideo key={lightbox.photos[lightbox.index].id} item={lightbox.photos[lightbox.index]} onSound={setLightSound} />
            ) : (
              <img
                key={lightbox.photos[lightbox.index].id}
                src={lightbox.photos[lightbox.index].url}
                alt={lightbox.photos[lightbox.index].caption || 'Photo'}
                draggable="false"
              />
            )}
            <div className="lb-bar" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
              <span className="lb-cap">
                {lightbox.photos[lightbox.index].caption || ''}
                <small>
                  {lightbox.index + 1} / {lightbox.photos.length}
                </small>
              </span>
              {lightbox.photos.length > 1 ? (
                <>
                  <button type="button" className="navb" onClick={() => stepLightbox(-1)} aria-label="Previous">
                    <Icon name="prev" />
                  </button>
                  <button type="button" className="navb" onClick={() => stepLightbox(1)} aria-label="Next">
                    <Icon name="next" />
                  </button>
                </>
              ) : null}
              <button type="button" className="navb" onClick={closeLightbox} aria-label="Close viewer">
                <Icon name="close" />
              </button>
            </div>
          </div>
        ) : null}

        <div className="top">
          <div className="prog" style={{ '--play': paused ? 'paused' : 'running' }}>
            {pages.map((p, i) => (
              <button
                key={p.id}
                type="button"
                aria-label={'Go to page ' + (i + 1) + (p.title ? ': ' + p.title : '')}
                aria-current={i === at ? 'step' : undefined}
                className={'seg' + (i < at ? ' done' : '') + (i === at ? ' cur' : '') + (i === at && auto ? ' run' : '')}
                style={i === at ? { '--dur': page.duration + 's' } : undefined}
                onAnimationEnd={(e) => {
                  if (i === atRef.current && e.animationName === 'seg-fill') go(atRef.current + 1)
                }}
                onClick={() => go(i)}
              >
                <i />
              </button>
            ))}
          </div>
          <div className="bar">
            <span className="brand">{settings.siteTitle}</span>
            <div className="tools">
              {auto || userPaused ? (
                <button
                  type="button"
                  className="tbtn"
                  onClick={() => setUserPaused((v) => !v)}
                  aria-label={userPaused ? 'Resume story' : 'Pause story'}
                >
                  <Icon name={userPaused ? 'play' : 'pause'} />
                </button>
              ) : null}
              {onExit ? (
                <button type="button" className="tbtn pill" onClick={() => onExit(page.id)} aria-label="Back to editing this slide">
                  <Icon name="edit" /> Edit
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {at === 0 ? <p className="hint">Tap or swipe to continue. Hold to pause.</p> : null}

        <div className="dock">
          {music.track ? (
            <button
              type="button"
              className={'np' + (musicOn ? ' on' : '') + (music.wanted && music.blocked && !music.error ? ' need' : '')}
              onClick={toggleMusic}
              aria-label={musicOn ? 'Turn music off' : 'Turn music on'}
            >
              <span className="ico">
                {musicOn ? (
                  <span className="eq" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                ) : (
                  <Icon name="mute" />
                )}
              </span>
              <span className="txt">
                <b>{music.track.title || 'Music'}</b>
                <small>
                  {music.error
                    ? 'This song cannot be played'
                    : musicOn
                      ? music.track.artist || 'Now playing'
                      : music.blocked && music.wanted
                        ? 'Tap to turn on the sound'
                        : 'Music is off'}
                </small>
              </span>
            </button>
          ) : null}
          <div className="navs">
            <button type="button" className="navb" disabled={at === 0} onClick={() => go(at - 1)} aria-label="Previous page">
              <Icon name="prev" />
            </button>
            <button type="button" className="navb" disabled={at === last} onClick={() => go(at + 1)} aria-label="Next page">
              <Icon name="next" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
