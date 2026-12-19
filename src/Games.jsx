import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'

/* -------------------------------------------------------------------------- */
/* Optional mini-games. Every game is wrapped by <GameLayer>, which always     */
/* shows a "Skip / Lihat Galeri" button. A game only calls onWin(); the        */
/* wrapper then reports onFinish(won) to the slide, which plays its own        */
/* entrance animation. Games never touch the music engine.                     */
/* Cleanup rule: every rAF, timer and listener is removed in the effect that   */
/* created it, so leaving a slide always leaves nothing running.               */
/* ------------------------------------------------------------------------- */

// All visitor-facing text of the games lives here.
export const GAME_TEXT = {
  skip: 'Skip / Lihat Galeri',
  crack: { title: 'Crack the ornament', hint: 'Tap the bauble 4 times' },
  frost: { title: 'Scratch the frost', hint: 'Rub with your finger or the mouse to uncover the photo', revealAll: 'Reveal All' },
  puzzle: { title: 'Polaroid snap', hint: 'Drag each photo back to its place, or tap it to snap it home' },
  catch: {
    title: 'Gift catch',
    hint: 'Drag the stocking, or use the arrow keys. Catch gifts and stars, dodge the ice.',
    start: 'Start',
    retry: 'Try again',
    lost: 'Time is up!',
    target: 10,
    seconds: 30,
  },
  secretTitle: 'A little secret',
  viewGallery: 'Lihat Galeri',
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Particle tables for the burst (em units). Reuses the .shard / .spark styles of the shatter effect.
const SHARDS = [
  [-8, -6, -220, 2.4, 0], [7, -8, 240, 2, 1], [-11, 1, -160, 2.8, 2], [10, 3, 200, 2.2, 0],
  [-5, 7, -300, 1.9, 1], [4, 9, 260, 2.5, 2], [-2, -10, 140, 1.7, 0], [2, -5, -120, 1.5, 1],
  [-13, -3, -240, 1.6, 2], [13, -2, 220, 1.8, 0], [-7, 3, 180, 1.4, 1], [8, 6, -200, 1.5, 2],
  [-1, 5, 300, 2, 0], [0, -12, -90, 1.3, 1],
]
const SPARKS = [
  [-14, -8, 0], [13, -10, 1], [-16, 3, 2], [15, 5, 0], [-8, -13, 1], [7, -14, 2], [-11, 10, 0],
  [10, 11, 1], [-3, -16, 2], [3, 14, 0], [-18, -2, 1], [18, -1, 2],
]

export function Burst({ small }) {
  const list = small ? SPARKS.slice(0, 6) : SPARKS
  const k = small ? 0.38 : 1
  return (
    <div className="so-burst" style={{ '--T': '0s' }}>
      {small ? null : (
        <>
          <i className="so-flash" />
          <i className="so-ring" />
          {SHARDS.map((h, i) => (
            <i key={'h' + i} className={'shard k' + (i % 4)} style={{ '--dx': h[0], '--dy': h[1], '--r': h[2], '--sz': h[3], '--d': h[4] }} />
          ))}
        </>
      )}
      {list.map((p, i) => (
        <b key={'k' + i} className="spark" style={{ '--dx': p[0] * k, '--dy': p[1] * k, '--d': p[2] * 0.4 }} />
      ))}
    </div>
  )
}

/* ------------------------------- wrapper ---------------------------------- */

export function GameLayer({ type, photos, title, secret, onFinish }) {
  const [won, setWon] = useState(false)
  const text = GAME_TEXT[type]
  const win = useCallback(() => setWon(true), [])

  // A game won with nothing more to show opens the slide at once.
  const showSecret = won && type === 'catch' && secret && secret.trim()
  useEffect(() => {
    if (won && !showSecret) onFinish(true)
  }, [won, showSecret, onFinish])

  let game = null
  if (!won) {
    if (type === 'crack') game = <CrackGame onWin={win} />
    else if (type === 'frost') game = <FrostGame onWin={win} photos={photos} title={title} />
    else if (type === 'puzzle') game = <PuzzleGame onWin={win} photos={photos} />
    else if (type === 'catch') game = <CatchGame onWin={win} />
  }

  return (
    <div className={'gm gm-' + type} data-ui="true" data-game="true" role="group" aria-label={text.title}>
      <div className="gm-head">
        <div className="gm-ttl">
          <b>{text.title}</b>
          {!won ? <span>{text.hint}</span> : null}
        </div>
        <button type="button" className="gm-skip" onClick={() => onFinish(false)}>
          {GAME_TEXT.skip}
        </button>
      </div>
      <div className="gm-play">
        {game}
        {showSecret ? (
          <div className="gm-secret">
            <Burst small />
            <small>{GAME_TEXT.secretTitle}</small>
            <p>{secret}</p>
            <button type="button" className="gm-btn" onClick={() => onFinish(true)}>
              {GAME_TEXT.viewGallery}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  )
}

/* --------------------------- game 1: crack it ------------------------------ */

function CrackOrnament({ hits }) {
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
      <path d="M100 0V84" stroke="#e7b53f" strokeWidth="3" strokeDasharray="6 3" fill="none" />
      <circle cx="100" cy="92" r="8" fill="none" stroke={'url(#c' + gid + ')'} strokeWidth="3.5" />
      <circle cx="100" cy="200" r="85" fill={'url(#b' + gid + ')'} />
      <g clipPath={'url(#k' + gid + ')'}>
        <circle cx="100" cy="200" r="84" fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="2" />
        <path d="M0 176C50 160 150 160 200 176M0 226C50 244 150 244 200 226" fill="none" stroke="#fff3c4" strokeWidth="5" opacity=".75" />
        <path d="M10 200c18 18 34 18 52 0s34-18 52 0 34 18 52 0 34-18 52 0" fill="none" stroke="#fff" strokeWidth="2.2" opacity=".5" strokeLinecap="round" />
        <ellipse cx="66" cy="150" rx="22" ry="12" fill="#fff" opacity=".5" transform="rotate(-34 66 150)" />
        <path d="M144 160l3.6 9 9 3.6-9 3.6-3.6 9-3.6-9-9-3.6 9-3.6z" fill="#fff" opacity=".85" />
        {/* the cracks grow with every tap */}
        <g fill="none" stroke="#fff" strokeLinecap="round" strokeLinejoin="round" className="cr-lines">
          {hits >= 1 ? <path d="M112 118l-6 22 12 12-6 16" strokeWidth="2.6" /> : null}
          {hits >= 2 ? <path d="M118 152l22 6 10 18M106 168l-24 8-8 22" strokeWidth="2.4" /> : null}
          {hits >= 3 ? <path d="M112 134l30-12 20 6M94 186l-4 30 18 14M128 190l24 18-6 24M82 150l-26-6-14 16" strokeWidth="2.2" /> : null}
        </g>
      </g>
      <path d="M80 118C80 106 89 100 100 100S120 106 120 118z" fill={'url(#c' + gid + ')'} />
      <rect x="72" y="116" width="56" height="10" rx="4" fill={'url(#c' + gid + ')'} />
      <path d="M82 117v8M91 117v8M100 117v8M109 117v8M118 117v8" stroke="#8a5a0c" strokeWidth="1.4" opacity=".55" />
    </svg>
  )
}

function CrackGame({ onWin }) {
  const [hits, setHits] = useState(0)
  const [burst, setBurst] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])

  const tap = () => {
    if (burst) return
    const n = hits + 1
    setHits(n)
    if (n >= 4) {
      setBurst(true)
      timer.current = setTimeout(onWin, reduceMotion() ? 200 : 1250)
    }
  }

  return (
    <div className="cr">
      <div className="cr-wrap" style={{ '--g': hits }}>
        <i className="cr-glow" />
        {burst ? null : (
          <button type="button" className="cr-orn" onClick={tap} aria-label={'Tap the ornament (' + hits + ' of 4)'}>
            <span className="cr-shake" key={hits}>
              <CrackOrnament hits={hits} />
            </span>
          </button>
        )}
        <div className="cr-anchor">
          {burst ? <Burst /> : null}
          {hits > 0 && !burst ? (
            <div key={'p' + hits}>
              <Burst small />
            </div>
          ) : null}
        </div>
      </div>
      <div className="cr-dots" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <i key={i} className={i < hits ? 'on' : ''} />
        ))}
      </div>
    </div>
  )
}

/* ------------------------- game 2: scratch the frost ----------------------- */

const GRID_COLS = 24

function paintFrost(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, w, h)
  g.addColorStop(0, 'rgba(226,241,250,.96)')
  g.addColorStop(0.5, 'rgba(194,221,238,.94)')
  g.addColorStop(1, 'rgba(224,239,249,.96)')
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  // a fixed pseudo-random sequence keeps the pattern identical on every run
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  ctx.lineCap = 'round'
  const n = Math.min(900, Math.round((w * h) / 2600))
  for (let i = 0; i < n; i++) {
    const x = rnd() * w
    const y = rnd() * h
    const r = 1.5 + rnd() * 5
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.35 + rnd() * 0.45).toFixed(2) + ')'
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3 + rnd() * 0.3
      ctx.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r)
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
    }
    ctx.stroke()
  }
  const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.75)
  v.addColorStop(0, 'rgba(255,255,255,0)')
  v.addColorStop(1, 'rgba(255,255,255,.4)')
  ctx.fillStyle = v
  ctx.fillRect(0, 0, w, h)
}

function FrostGame({ onWin, photos, title }) {
  const boxRef = useRef(null)
  const cvRef = useRef(null)
  const api = useRef({ finish: () => {} })
  const [pct, setPct] = useState(0)
  const [melt, setMelt] = useState(false)
  const timer = useRef(0)
  const meltRef = useRef(false)

  const finish = useCallback(() => {
    if (meltRef.current) return
    meltRef.current = true
    setMelt(true)
    timer.current = setTimeout(onWin, reduceMotion() ? 100 : 900)
  }, [onWin])
  api.current.finish = finish

  useEffect(() => {
    const box = boxRef.current
    const cv = cvRef.current
    if (!box || !cv) return undefined
    const ctx = cv.getContext('2d')
    let w = 0
    let h = 0
    let dpr = 1
    let brush = 36
    let rows = 1
    let grid = new Uint8Array(0)
    let covered = 0
    let lastPct = -1
    let last = null
    let down = false

    const setup = () => {
      const r = box.getBoundingClientRect()
      if (Math.abs(r.width - w) < 2 && Math.abs(r.height - h) < 2) return
      w = Math.max(1, Math.round(r.width))
      h = Math.max(1, Math.round(r.height))
      // cap the pixel count so a big retina screen stays light
      dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(1600000 / (w * h)))
      cv.width = Math.round(w * dpr)
      cv.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      brush = clamp(Math.min(w, h) * 0.12, 26, 60)
      rows = Math.max(1, Math.round((GRID_COLS * h) / w))
      grid = new Uint8Array(GRID_COLS * rows)
      covered = 0
      lastPct = -1
      paintFrost(ctx, w, h)
    }
    setup()
    const ro = new ResizeObserver(setup)
    ro.observe(box)

    const mark = (x, y) => {
      const cw = w / GRID_COLS
      const ch = h / rows
      const rad = brush / 2
      const c0 = Math.max(0, Math.floor((x - rad) / cw))
      const c1 = Math.min(GRID_COLS - 1, Math.floor((x + rad) / cw))
      const r0 = Math.max(0, Math.floor((y - rad) / ch))
      const r1 = Math.min(rows - 1, Math.floor((y + rad) / ch))
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const dx = (c + 0.5) * cw - x
          const dy = (r + 0.5) * ch - y
          if (dx * dx + dy * dy <= rad * rad) {
            const i = r * GRID_COLS + c
            if (!grid[i]) {
              grid[i] = 1
              covered++
            }
          }
        }
      }
    }
    const report = () => {
      const p = Math.min(100, Math.round((covered / grid.length) * 100))
      if (p !== lastPct) {
        lastPct = p
        setPct(p)
      }
      if (covered / grid.length >= 0.6) api.current.finish()
    }
    const scratch = (x, y) => {
      ctx.globalCompositeOperation = 'destination-out'
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.lineWidth = brush
      ctx.beginPath()
      if (last) ctx.moveTo(last.x, last.y)
      else ctx.moveTo(x, y)
      ctx.lineTo(x + 0.01, y + 0.01)
      ctx.stroke()
      if (last) {
        const d = Math.hypot(x - last.x, y - last.y)
        const steps = Math.max(1, Math.ceil(d / (brush * 0.35)))
        for (let s = 1; s <= steps; s++) mark(last.x + ((x - last.x) * s) / steps, last.y + ((y - last.y) * s) / steps)
      } else mark(x, y)
      last = { x, y }
    }
    const pos = (e) => {
      const r = cv.getBoundingClientRect()
      return { x: e.clientX - r.left, y: e.clientY - r.top }
    }
    const onDown = (e) => {
      if (meltRef.current) return
      down = true
      last = null
      try {
        cv.setPointerCapture(e.pointerId)
      } catch (err) {
        /* capture is optional */
      }
      const p = pos(e)
      scratch(p.x, p.y)
      report()
      e.preventDefault()
    }
    const onMove = (e) => {
      if (!down || meltRef.current) return
      const p = pos(e)
      scratch(p.x, p.y)
      report()
      e.preventDefault()
    }
    const onUp = () => {
      down = false
      last = null
    }
    cv.addEventListener('pointerdown', onDown)
    cv.addEventListener('pointermove', onMove)
    cv.addEventListener('pointerup', onUp)
    cv.addEventListener('pointercancel', onUp)
    return () => {
      ro.disconnect()
      cv.removeEventListener('pointerdown', onDown)
      cv.removeEventListener('pointermove', onMove)
      cv.removeEventListener('pointerup', onUp)
      cv.removeEventListener('pointercancel', onUp)
    }
  }, [])

  useEffect(() => () => clearTimeout(timer.current), [])

  const shown = photos.slice(0, 4)
  return (
    <div className="fg">
      <div className="fg-box" ref={boxRef}>
        <div className={'fg-under n' + Math.min(shown.length, 4)}>
          {shown.length ? (
            shown.map((u, i) => <img key={i} src={u} alt="" draggable="false" />)
          ) : (
            <p>{title}</p>
          )}
        </div>
        <canvas ref={cvRef} className={'fg-cv' + (melt ? ' melt' : '')} aria-label="Frost. Rub to uncover the photo." />
      </div>
      <div className="gm-bar">
        <span className="gm-pill">{pct}%</span>
        <button type="button" className="gm-btn ghost" onClick={finish}>
          {GAME_TEXT.frost.revealAll}
        </button>
      </div>
    </div>
  )
}

/* ------------------------ game 3: polaroid puzzle -------------------------- */

function PuzzleGame({ onWin, photos }) {
  const wrapRef = useRef(null)
  const els = useRef([])
  const st = useRef([]) // per piece: { x, y, r, locked }
  const z = useRef(10)
  const [avail, setAvail] = useState({ w: 0, h: 0 })
  const [locked, setLocked] = useState(0)
  const lockedRef = useRef(0)
  const [spark, setSpark] = useState(null)
  const timer = useRef(0)

  // one piece per photo (max 6); a single photo is cut into 4 pieces
  const sliced = photos.length < 2
  const list = sliced ? [0, 1, 2, 3].map(() => photos[0]) : photos.slice(0, 6)
  const n = list.length
  const cols = sliced ? 2 : n <= 2 ? 2 : n === 3 ? 3 : n === 4 ? 2 : 3
  const rows = Math.ceil(n / cols)
  const cellW = Math.max(40, Math.min(avail.w / cols, avail.h / rows / 1.1, 190))
  const cellH = cellW * 1.1
  const gap = cellW * 0.06
  const pad = cellW * 0.05
  const pw = cellW - gap
  const ph = cellH - gap
  const bw = cols * cellW
  const bh = rows * cellH
  const innerW = pw - pad * 2
  const innerH = ph - pad * 3.2
  const ready = avail.w > 0 && avail.h > 0

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return undefined
    const read = () => {
      const r = el.getBoundingClientRect()
      setAvail((a) => (Math.abs(a.w - r.width) < 2 && Math.abs(a.h - r.height) < 2 ? a : { w: r.width, h: r.height }))
    }
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const slot = useCallback(
    (i) => ({ x: (i % cols) * cellW + gap / 2, y: Math.floor(i / cols) * cellH + gap / 2 }),
    [cols, cellW, cellH, gap]
  )
  const draw = (i, drag) => {
    const s = st.current[i]
    const el = els.current[i]
    if (!s || !el) return
    el.style.transform = 'translate3d(' + s.x.toFixed(1) + 'px,' + s.y.toFixed(1) + 'px,0) rotate(' + s.r.toFixed(1) + 'deg)' + (drag ? ' scale(1.06)' : '')
  }

  // scatter once the board has a size; re-lay when the size changes
  useLayoutEffect(() => {
    if (!ready) return
    if (st.current.length !== n) {
      // each piece starts near some other piece's slot, tilted
      const shift = 1 + Math.floor(Math.random() * (n - 1))
      st.current = list.map((_, i) => {
        const sl = slot((i + shift) % n)
        const j = () => (Math.random() - 0.5) * cellW * 0.45
        return {
          x: clamp(sl.x + j(), 0, bw - pw),
          y: clamp(sl.y + j(), 0, bh - ph),
          r: (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 6),
          locked: false,
        }
      })
    } else {
      st.current.forEach((s, i) => {
        if (s.locked) {
          const sl = slot(i)
          s.x = sl.x
          s.y = sl.y
        } else {
          s.x = clamp(s.x, 0, bw - pw)
          s.y = clamp(s.y, 0, bh - ph)
        }
      })
    }
    list.forEach((_, i) => draw(i, false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, cellW, n])

  useEffect(() => () => clearTimeout(timer.current), [])

  const snap = (i) => {
    const s = st.current[i]
    const el = els.current[i]
    if (!s || s.locked) return
    const sl = slot(i)
    s.x = sl.x
    s.y = sl.y
    s.r = 0
    s.locked = true
    el.classList.add('snap', 'locked')
    el.classList.remove('drag')
    el.style.zIndex = 1
    draw(i, false)
    setSpark({ k: Date.now(), x: sl.x + pw / 2, y: sl.y + ph / 2 })
    lockedRef.current += 1
    setLocked(lockedRef.current)
    if (lockedRef.current >= n) timer.current = setTimeout(onWin, reduceMotion() ? 200 : 1100)
  }

  const drag = useRef(null)
  const onDown = (i) => (e) => {
    const s = st.current[i]
    if (!s || s.locked) return
    e.preventDefault()
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch (err) {
      /* optional */
    }
    const el = els.current[i]
    el.classList.remove('snap')
    el.classList.add('drag')
    el.style.zIndex = ++z.current
    drag.current = { i, px: e.clientX, py: e.clientY, sx: s.x, sy: s.y, moved: 0 }
    s.r *= 0.3
    draw(i, true)
  }
  const onMove = (e) => {
    const d = drag.current
    if (!d) return
    const s = st.current[d.i]
    const dx = e.clientX - d.px
    const dy = e.clientY - d.py
    d.moved = Math.max(d.moved, Math.hypot(dx, dy))
    s.x = clamp(d.sx + dx, 0, bw - pw)
    s.y = clamp(d.sy + dy, 0, bh - ph)
    draw(d.i, true)
  }
  const onUp = () => {
    const d = drag.current
    drag.current = null
    if (!d) return
    const s = st.current[d.i]
    const el = els.current[d.i]
    el.classList.remove('drag')
    const sl = slot(d.i)
    if (d.moved < 7 || Math.hypot(s.x - sl.x, s.y - sl.y) < cellW * 0.6) snap(d.i)
    else {
      el.classList.add('snap')
      draw(d.i, false)
    }
  }

  return (
    <div className="pz" ref={wrapRef}>
      {ready ? (
        <div className={'pz-board' + (locked >= n ? ' done' : '')} style={{ width: bw, height: bh }}>
          {list.map((u, i) => {
            const sl = slot(i)
            return (
              <div
                key={i}
                ref={(el) => (els.current[i] = el)}
                className="pz-piece"
                style={{ width: pw, height: ph, padding: pad + 'px ' + pad + 'px ' + pad * 2.2 + 'px' }}
                onPointerDown={onDown(i)}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onUp}
                role="button"
                tabIndex={0}
                aria-label={'Photo ' + (i + 1) + ' of ' + n + '. Press Enter to snap it into place.'}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    snap(i)
                  }
                }}
              >
                <div className="pz-photo">
                  {sliced ? (
                    <img
                      src={u}
                      alt=""
                      draggable="false"
                      style={{
                        width: cols * innerW,
                        height: rows * innerH,
                        transform: 'translate3d(' + -(i % cols) * innerW + 'px,' + -Math.floor(i / cols) * innerH + 'px,0)',
                      }}
                    />
                  ) : (
                    <img src={u} alt="" draggable="false" />
                  )}
                </div>
              </div>
            )
          })}
          {spark ? (
            <div key={spark.k} className="pz-spark" style={{ left: spark.x, top: spark.y }}>
              <Burst small />
            </div>
          ) : null}
        </div>
      ) : null}
      <span className="gm-pill pz-count">
        {locked} / {n}
      </span>
    </div>
  )
}

/* ------------------------ game 4: snowball & gift catch -------------------- */

const GIFT_COLORS = ['#e63950', '#2fa86f', '#f2b640', '#4a90e2']

function CatchGame({ onWin }) {
  const T = GAME_TEXT.catch
  const boxRef = useRef(null)
  const cvRef = useRef(null)
  const [round, setRound] = useState(0) // 0 = waiting for Start; each play increments
  const [status, setStatus] = useState('ready') // ready | run | lost | won
  const [score, setScore] = useState(0)
  const [left, setLeft] = useState(T.seconds)
  const [hurt, setHurt] = useState(0)

  useEffect(() => {
    const box = boxRef.current
    const cv = cvRef.current
    if (!box || !cv) return undefined
    const ctx = cv.getContext('2d')
    let w = 0
    let h = 0
    let raf = 0
    let winTimer = 0
    let lastT = 0
    let elapsed = 0
    let spawn = 0
    let pts = 0
    let sec = T.seconds
    let over = false
    const run = round > 0
    const items = []
    const keys = { l: false, r: false }
    let bx = 0
    let target = 0

    const size = () => {
      const r = box.getBoundingClientRect()
      w = Math.max(1, Math.round(r.width))
      h = Math.max(1, Math.round(r.height))
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      cv.width = Math.round(w * dpr)
      cv.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (!bx) bx = target = w / 2
      bx = clamp(bx, 0, w)
      target = clamp(target, 0, w)
    }
    size()
    const ro = new ResizeObserver(size)
    ro.observe(box)

    const bW = () => clamp(w * 0.22, 60, 104)
    const bH = () => bW() * 0.95
    const unit = () => clamp(w / 20, 13, 22)

    const addItem = () => {
      const u = unit()
      const roll = Math.random()
      const kind = roll < 0.5 ? 'gift' : roll < 0.74 ? 'star' : 'ice'
      const r = u * (kind === 'star' ? 0.95 : 1.05)
      items.push({
        kind,
        x: r + Math.random() * (w - r * 2),
        y: -r,
        vy: (h / 5.2) * (0.85 + Math.random() * 0.5) * (1 + elapsed / 70),
        r,
        a: Math.random() * 6.28,
        va: (Math.random() - 0.5) * 2.4,
        c: GIFT_COLORS[Math.floor(Math.random() * GIFT_COLORS.length)],
      })
    }

    const drawStar = (x, y, r, a) => {
      ctx.beginPath()
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 ? r * 0.45 : r
        const ang = a + (i * Math.PI) / 5 - Math.PI / 2
        ctx.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr)
      }
      ctx.closePath()
      ctx.fill()
    }
    const render = () => {
      ctx.clearRect(0, 0, w, h)
      items.forEach((it) => {
        ctx.save()
        ctx.translate(it.x, it.y)
        if (it.kind === 'gift') {
          ctx.rotate(Math.sin(it.a) * 0.25)
          const s = it.r
          ctx.fillStyle = it.c
          ctx.fillRect(-s, -s, s * 2, s * 2)
          ctx.fillStyle = 'rgba(255,255,255,.22)'
          ctx.fillRect(-s, -s, s * 2, s * 0.5)
          ctx.fillStyle = '#ffe28a'
          ctx.fillRect(-s * 0.18, -s, s * 0.36, s * 2)
          ctx.fillRect(-s, -s * 0.18, s * 2, s * 0.36)
          ctx.beginPath()
          ctx.ellipse(-s * 0.35, -s * 1.12, s * 0.35, s * 0.22, -0.5, 0, 6.3)
          ctx.ellipse(s * 0.35, -s * 1.12, s * 0.35, s * 0.22, 0.5, 0, 6.3)
          ctx.fill()
        } else if (it.kind === 'star') {
          ctx.fillStyle = 'rgba(255,226,138,.28)'
          drawStar(0, 0, it.r * 1.45, it.a)
          ctx.fillStyle = '#ffd24d'
          drawStar(0, 0, it.r, it.a)
        } else {
          ctx.rotate(it.a * 0.3)
          const s = it.r
          ctx.fillStyle = '#bfe6fb'
          ctx.beginPath()
          ctx.moveTo(0, -s * 1.15)
          ctx.lineTo(s * 0.8, -s * 0.2)
          ctx.lineTo(s * 0.55, s * 0.95)
          ctx.lineTo(-s * 0.3, s * 1.1)
          ctx.lineTo(-s * 0.85, s * 0.1)
          ctx.closePath()
          ctx.fill()
          ctx.strokeStyle = '#6fb4dc'
          ctx.lineWidth = 2
          ctx.stroke()
          ctx.strokeStyle = 'rgba(80,150,200,.6)'
          ctx.beginPath()
          ctx.moveTo(0, -s * 1.1)
          ctx.lineTo(-s * 0.1, s * 0.6)
          ctx.stroke()
        }
        ctx.restore()
      })
      // the stocking
      const sw = bW()
      const sh = bH()
      const top = h - sh - 10
      ctx.save()
      ctx.translate(bx - sw / 2, top)
      ctx.fillStyle = '#d6284a'
      ctx.beginPath()
      ctx.moveTo(sw * 0.1, sh * 0.2)
      ctx.lineTo(sw * 0.9, sh * 0.2)
      ctx.lineTo(sw * 0.8, sh * 0.62)
      ctx.quadraticCurveTo(sw * 0.8, sh * 0.98, sw * 0.42, sh * 0.98)
      ctx.quadraticCurveTo(sw * 0.1, sh * 0.98, sw * 0.14, sh * 0.78)
      ctx.lineTo(sw * 0.2, sh * 0.62)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#ffe28a'
      ctx.beginPath()
      ctx.ellipse(sw * 0.3, sh * 0.9, sw * 0.17, sh * 0.1, 0, 0, 6.3)
      ctx.fill()
      ctx.fillStyle = '#fff8ea'
      ctx.beginPath()
      ctx.moveTo(sw * 0.04, sh * 0.2)
      ctx.arcTo(sw * 0.04, 0, sw * 0.2, 0, sh * 0.1)
      ctx.lineTo(sw * 0.8, 0)
      ctx.arcTo(sw * 0.96, 0, sw * 0.96, sh * 0.2, sh * 0.1)
      ctx.lineTo(sw * 0.96, sh * 0.2)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }

    const end = (won) => {
      over = true
      if (won) {
        setStatus('won')
        winTimer = setTimeout(onWin, reduceMotion() ? 150 : 900)
      } else setStatus('lost')
    }

    const tick = (now) => {
      raf = requestAnimationFrame(tick)
      const dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0
      lastT = now
      if (over) {
        render()
        return
      }
      elapsed += dt
      const k = (keys.r ? 1 : 0) - (keys.l ? 1 : 0)
      if (k) target = clamp(target + k * 560 * dt, 0, w)
      bx += (target - bx) * Math.min(1, dt * 18)
      spawn -= dt
      if (run && spawn <= 0) {
        addItem()
        spawn = Math.max(0.45, 0.8 - elapsed * 0.008)
      }
      const sw = bW()
      const sh = bH()
      const top = h - sh - 10
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i]
        it.y += it.vy * dt
        it.a += it.va * dt
        const inX = Math.abs(it.x - bx) < sw * 0.5 + it.r * 0.3
        if (run && inX && it.y + it.r >= top + sh * 0.1 && it.y - it.r <= top + sh * 0.7) {
          items.splice(i, 1)
          if (it.kind === 'ice') {
            pts = Math.max(0, pts - 1)
            setHurt((v) => v + 1)
          } else pts += it.kind === 'star' ? 2 : 1
          setScore(pts)
          if (pts >= T.target) {
            end(true)
            return
          }
        } else if (it.y - it.r > h) items.splice(i, 1)
      }
      if (run) {
        const s = Math.max(0, Math.ceil(T.seconds - elapsed))
        if (s !== sec) {
          sec = s
          setLeft(s)
        }
        if (T.seconds - elapsed <= 0) end(false)
      }
      render()
    }
    raf = requestAnimationFrame(tick)

    const rect = () => cv.getBoundingClientRect()
    const onPtr = (e) => {
      target = clamp(e.clientX - rect().left, 0, w)
      if (e.pointerType !== 'mouse') e.preventDefault()
    }
    const onPtrDown = (e) => {
      try {
        cv.setPointerCapture(e.pointerId)
      } catch (err) {
        /* optional */
      }
      onPtr(e)
    }
    const onKey = (e) => {
      const down = e.type === 'keydown'
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.l = down
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.r = down
      else return
      e.preventDefault()
    }
    cv.addEventListener('pointerdown', onPtrDown)
    cv.addEventListener('pointermove', onPtr)
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(winTimer)
      ro.disconnect()
      cv.removeEventListener('pointerdown', onPtrDown)
      cv.removeEventListener('pointermove', onPtr)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round])

  const start = () => {
    setScore(0)
    setLeft(T.seconds)
    setStatus('run')
    setRound((r) => r + 1)
  }

  return (
    <div className="ct">
      <div className="ct-hud">
        <span className="gm-pill">
          {score} / {T.target}
        </span>
        <span className="ct-bar" aria-hidden="true">
          <i style={{ transform: 'scaleX(' + Math.min(1, score / T.target) + ')' }} />
        </span>
        <span className="gm-pill">{left}s</span>
      </div>
      <div className="ct-box" ref={boxRef}>
        <canvas ref={cvRef} className="ct-cv" aria-label="Catch the gifts and stars with the stocking" />
        {hurt ? <i key={hurt} className="ct-hurt" /> : null}
        {status === 'ready' ? (
          <div className="ct-card">
            <p>{T.hint}</p>
            <button type="button" className="gm-btn" onClick={start}>
              {T.start}
            </button>
          </div>
        ) : null}
        {status === 'lost' ? (
          <div className="ct-card">
            <b>{T.lost}</b>
            <p>
              {score} / {T.target}
            </p>
            <button type="button" className="gm-btn" onClick={start}>
              {T.retry}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  )
}

/* ---------------------------- celebration ---------------------------------- */

const CONFETTI = Array.from({ length: 34 }, (_, i) => ({
  x: (i * 29 + (i % 5) * 7) % 100,
  d: ((i * 7) % 10) * 0.06,
  t: 2 + ((i * 3) % 7) * 0.18,
  w: 1 + (i % 4),
  c: ['var(--accent)', '#ffd24d', '#ffffff', '#ff8fa0', '#7fd1b0'][i % 5],
  r: (i * 67) % 360,
}))

// Light gold confetti and sparkles over the freshly revealed slide.
export function Celebrate({ onEnd, soft = false, ms = 3600 }) {
  useEffect(() => {
    const t = setTimeout(onEnd, ms)
    return () => clearTimeout(t)
  }, [onEnd, ms])
  return (
    <div className={'fx gm-celebrate' + (soft ? ' soft' : '')} aria-hidden="true">
      {CONFETTI.map((p, i) => (
        <i key={i} style={{ left: p.x + '%', '--d': p.d, '--t': p.t, '--w': p.w, '--c': p.c, '--r': p.r }} />
      ))}
      <div className="gm-cburst">
        <Burst small />
      </div>
    </div>
  )
}
