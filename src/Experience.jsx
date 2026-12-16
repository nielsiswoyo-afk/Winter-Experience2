import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { daysSince, fillText, merge } from './content'
import { NOOP_ENGINE, createMusicEngine } from './audio'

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
function introFor(anim) {
  switch (anim) {
    case 'cascade':
      return { from: { opacity: 0, transform: 'translate3d(0, 38px, 0) rotate(3deg) scale(0.88)' }, dur: 680, step: 90, base: 260 }
    case 'kenburns':
      return { from: { opacity: 0, transform: 'scale(1.1)' }, dur: 950, step: 70, base: 200 }
    case 'slide-h':
      return { from: { opacity: 0, transform: 'translate3d(46px, 0, 0)' }, dur: 600, step: 55, base: 220 }
    case 'slide-v':
      return { from: { opacity: 0, transform: 'translate3d(0, 46px, 0)' }, dur: 600, step: 55, base: 220 }
    case 'flip':
      return { from: { opacity: 0, transform: 'perspective(600px) rotateY(48deg) scale(0.9)' }, dur: 680, step: 70, base: 240 }
    default:
      return { from: { opacity: 0, transform: 'translateY(14px) scale(0.94)' }, dur: 560, step: 45, base: 0 }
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

export function Gallery({ gallery, onOpen, editor, fx = true, anim = 'reveal' }) {
  const ref = useRef(null)
  const memory = useRef({ sig: '', rects: new Map(), mounted: false })
  const dragId = useRef(null)
  const [size, setSize] = useState({ w: 0, fs: 16 })
  const [overKey, setOverKey] = useState('')

  const photos = useMemo(() => (editor ? gallery.photos : sortPhotos(gallery.photos)), [gallery.photos, editor])
  // Visitors only see the rows that hold photos. The editor shows the whole canvas.
  const rows = editor ? Math.max(gallery.rows, usedRows(gallery.photos)) : usedRows(gallery.photos)
  const canvas = useMemo(() => computeCanvas(gallery, rows, size.w, size.fs), [gallery, rows, size])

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
          n.el.animate([intro.from, { opacity: 1, transform: 'none' }], {
            duration: intro.dur,
            delay: intro.base + Math.min(i, 14) * intro.step,
            easing: ease,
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
          aria-label={'Add a photo at column ' + (c.x + 1) + ', row ' + (c.y + 1)}
        >
          +
        </button>
      ))}
      {photos.map((ph, i) => {
        const img = (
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
                aria-label={'Open photo ' + (i + 1) + (ph.caption ? ': ' + ph.caption : '')}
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
              aria-label={'Photo ' + (i + 1) + (ph.caption ? ': ' + ph.caption : '') + '. Press Enter to select.'}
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
                  aria-label="Edit photo"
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
                  aria-label="Delete photo"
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
/* One page                                                                   */
/* -------------------------------------------------------------------------- */

function numClass(value) {
  const n = value.length
  if (n <= 4) return 'n1'
  if (n <= 7) return 'n2'
  if (n <= 12) return 'n3'
  return 'n4'
}

function Slide({ page, days, ghost, still, paused, back, anim, fx = true, onSound, onReplay, onRead, onOpenPhoto }) {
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
      onOpen={(i) => onOpenPhoto && onOpenPhoto(sortPhotos(page.gallery.photos), i)}
    />
  ) : null
  const badge = page.badge ? <span className="badge">{t(page.badge)}</span> : null
  const kicker = page.kicker ? <p className="k">{t(page.kicker)}</p> : null
  const body = page.body ? <p className="b">{t(page.body)}</p> : null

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
    (ghost ? ' ghost' : ' enter') +
    (back ? ' back' : '') +
    (full ? ' hasfull' : '')

  return (
    <section className={cls} aria-hidden={ghost ? 'true' : undefined}>
      {full ? (
        <div className="backdrop">
          {media}
          <div className="scrim" />
        </div>
      ) : null}
      {inner}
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
const RANDOM_POOL = ['fade', 'slide-h', 'slide-v', 'flip', 'cascade', 'kenburns']
const resolveAnim = (p) => (p.anim === 'random' ? RANDOM_POOL[Math.floor(Math.random() * RANDOM_POOL.length)] : p.anim)

export default function Experience({ content, onExit, embedded = false, focusId = null, demoKey = 0 }) {
  const c = useMemo(() => merge(content), [content])
  const { settings } = c
  const pages = useMemo(() => {
    if (embedded) return c.pages
    const live = c.pages.filter((p) => p.enabled)
    return live.length ? live : c.pages
  }, [c, embedded])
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
  const [reading, setReading] = useState(false)
  const [enterAnim, setEnterAnim] = useState(() => resolveAnim(pages[0]))
  const [demoOn, setDemoOn] = useState(false)
  const parallax = useRef(0)
  const [lightbox, setLightbox] = useState(null) // { photos, index } while a gallery photo is open
  const lightRef = useRef(null)
  const lbStart = useRef({ x: 0, swiped: false })

  const at = embedded ? Math.max(0, pages.findIndex((p) => p.id === focusId)) : Math.min(idx, last)
  const page = pages[at]
  const atRef = useRef(at)
  atRef.current = at
  const press = useRef(null)

  const days = useMemo(() => daysSince(settings.startDate), [settings.startDate])
  const demoAnim = useMemo(() => (embedded ? resolveAnim(page) : 'reveal'), [embedded, page.anim, demoKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const previewFrom = embedded ? pages[at - 1] || pages[at + 1] || null : null
  lightRef.current = lightbox
  const paused = held || userPaused || reading || !!lightbox || !visible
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
    setReading(false)
    setLightbox(null)
  }, [at])
  useEffect(() => {
    engine.setDuck(videoSound ? 0.12 : 1)
  }, [engine, videoSound])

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
    if (e.pointerType !== 'mouse' || enterAnim !== 'kenburns' || parallax.current) return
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
        {ghostPage ? <Slide key={'g' + ghostPage.id} page={ghostPage} days={days} ghost back={back} anim={enterAnim} /> : null}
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
          onReplay={at === last ? () => go(0) : null}
        />
        <Snow {...settings.snow} />
        <Lights />

        {lightbox ? (
          <div
            className="lightbox"
            data-ui="true"
            role="dialog"
            aria-modal="true"
            aria-label="Photo viewer"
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
            <img
              key={lightbox.photos[lightbox.index].id}
              src={lightbox.photos[lightbox.index].url}
              alt={lightbox.photos[lightbox.index].caption || 'Photo'}
              draggable="false"
            />
            <div className="lb-bar" onClick={(e) => e.stopPropagation()}>
              <span className="lb-cap">
                {lightbox.photos[lightbox.index].caption || ''}
                <small>
                  {lightbox.index + 1} / {lightbox.photos.length}
                </small>
              </span>
              {lightbox.photos.length > 1 ? (
                <>
                  <button type="button" className="navb" onClick={() => stepLightbox(-1)} aria-label="Previous photo">
                    <Icon name="prev" />
                  </button>
                  <button type="button" className="navb" onClick={() => stepLightbox(1)} aria-label="Next photo">
                    <Icon name="next" />
                  </button>
                </>
              ) : null}
              <button type="button" className="navb" onClick={closeLightbox} aria-label="Close photo">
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
