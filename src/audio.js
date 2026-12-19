// Music engine for the experience.
//
// Primary path: Web Audio. One AudioContext, two "decks". Each deck is an <audio>
// element routed through its own GainNode, and every volume change is an AudioParam
// ramp on that GainNode. This is what makes crossfades smooth on iOS Safari, which
// ignores audio.volume and locks the element to full volume.
//
// Fallback path: plain <audio> elements (the previous engine). A track is routed
// there when Web Audio is unavailable, or when the server does not send CORS headers
// (a CORS-less file cannot be routed through Web Audio and the element refuses to
// load it). The fallback switches tracks without a fade where volume cannot be
// controlled, but it never stacks two tracks.
//
// Both paths share one API: subscribe, getState, setTrack, pause, resume, setDuck,
// unlock and stop. unlock() must be called inside the first tap.

// A silent 1-sample WAV used to "unlock" spare players during the first tap.
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA='

const clamp01 = (n) => Math.max(0, Math.min(1, n))

const sameTrackValue = (a, b) =>
  a === b || (!!a && !!b && a.url === b.url && a.title === b.title && a.artist === b.artist)

/* -------------------------------------------------------------------------- */
/* Fallback: plain <audio> elements                                           */
/* -------------------------------------------------------------------------- */

function createElementEngine(opts = {}) {
  const probe = new Audio()
  probe.volume = 0.5
  const canFade = Math.abs(probe.volume - 0.5) < 0.01

  const players = [0, 1].map(() => {
    const el = new Audio()
    el.loop = true
    el.preload = 'auto'
    el.volume = 0
    return { el, url: '', level: 0, target: 0, rate: 0.001, retired: true, settled: true }
  })

  // A track that cannot be loaded or decoded is reported once, so nothing keeps retrying.
  players.forEach((p) => {
    p.el.addEventListener('error', () => {
      if (p.url && !p.retired && opts.onFail) opts.onFail(p.url)
    })
  })

  let active = -1
  let wanted = true // false while the visitor has switched the music off
  let blocked = false // true when the browser refused to start playback
  let track = null // what the current page asked for: { url, volume, title, artist }
  let duck = 1
  let duckTarget = 1
  let duckRate = 0.004
  let raf = 0
  let last = 0
  let state = { track, wanted, blocked }
  const listeners = new Set()

  const sameTrack = (a, b) =>
    a === b || (!!a && !!b && a.url === b.url && a.title === b.title && a.artist === b.artist)

  // Notify React only when something visible actually changed, otherwise a
  // component that calls setTrack in an effect could re-render forever.
  const emit = () => {
    if (sameTrack(state.track, track) && state.wanted === wanted && state.blocked === blocked) return
    state = { track, wanted, blocked }
    listeners.forEach((fn) => fn())
  }

  const applyMute = () => {
    players.forEach((p) => {
      p.el.muted = !canFade && duck < 1
    })
  }

  const settle = (p) => {
    p.settled = true
    if (p.retired) {
      p.el.pause()
      if (p.url || p.el.getAttribute('src')) {
        p.el.removeAttribute('src')
        p.el.load()
      }
      p.url = ''
    } else if (!wanted) {
      p.el.pause()
    }
  }

  const tick = (now) => {
    const dt = last ? Math.min(100, now - last) : 16
    last = now
    let moving = false
    if (duck !== duckTarget) {
      const d = duckTarget - duck
      const s = dt * duckRate
      duck = Math.abs(d) <= s ? duckTarget : duck + Math.sign(d) * s
      moving = true
    }
    players.forEach((p) => {
      if (p.level !== p.target) {
        const s = p.rate * dt
        const d = p.target - p.level
        p.level = Math.abs(d) <= s ? p.target : p.level + Math.sign(d) * s
        moving = true
      }
      p.el.volume = clamp01(p.level * duck)
      if (p.level === 0 && p.target === 0 && !p.settled) settle(p)
    })
    if (moving) {
      raf = requestAnimationFrame(tick)
    } else {
      raf = 0
      last = 0
    }
  }

  const kick = () => {
    if (!raf) raf = requestAnimationFrame(tick)
  }

  const fadeTo = (p, target, ms) => {
    p.target = target
    p.settled = false
    if (!canFade || ms <= 0) p.level = target
    else p.rate = Math.max(0.0004, Math.abs(target - p.level) / ms)
    kick()
  }

  const tryPlay = (p) => {
    const result = p.el.play()
    if (result && typeof result.then === 'function') {
      result
        .then(() => {
          if (blocked) {
            blocked = false
            emit()
          }
        })
        .catch((err) => {
          if (err && err.name === 'AbortError') return
          if (!blocked) {
            blocked = true
            emit()
          }
        })
    }
  }

  const retire = (i, ms) => {
    players[i].retired = true
    fadeTo(players[i], 0, ms)
  }

  const start = (p, t, ms) => {
    p.retired = false
    if (p.url !== t.url) {
      p.url = t.url
      p.el.src = t.url
    }
    p.level = 0
    p.target = 0
    fadeTo(p, clamp01(t.volume), ms)
    applyMute()
    tryPlay(p)
  }

  // t: { url, volume, title, artist } or null to fade everything out.
  const setTrack = (t, fadeMs) => {
    const ms = fadeMs == null ? 1400 : fadeMs
    track = t
    const cur = active >= 0 ? players[active] : null
    if (t && cur && !cur.retired && cur.url === t.url) {
      if (wanted) {
        fadeTo(cur, clamp01(t.volume), ms)
        tryPlay(cur)
      }
      emit()
      return
    }
    const prev = active
    if (prev >= 0) retire(prev, ms)
    if (!t || !wanted) {
      active = -1
      emit()
      return
    }
    const next = prev >= 0 ? 1 - prev : 0
    active = next
    start(players[next], t, ms)
    emit()
  }

  const pause = () => {
    wanted = false
    if (active >= 0) fadeTo(players[active], 0, 500)
    emit()
  }

  const resume = () => {
    wanted = true
    if (track) {
      const cur = active >= 0 ? players[active] : null
      if (cur && !cur.retired && cur.url === track.url) {
        fadeTo(cur, clamp01(track.volume), 700)
        tryPlay(cur)
      } else {
        setTrack(track, 700)
        return
      }
    }
    emit()
  }

  const setDuck = (v, ms) => {
    // lowering is quick but smooth; coming back is slow, so the music swells in gently
    const span = ms || (v < duckTarget ? 450 : 1600)
    duckRate = Math.abs(1 - 0.12) / span
    duckTarget = v
    if (!canFade) {
      duck = v
      applyMute()
    } else {
      kick()
    }
  }

  // Call inside the first tap: lets iOS Safari start the spare player later without a gesture.
  const unlock = () => {
    players.forEach((p, i) => {
      if (i === active || !p.retired || p.url) return
      p.el.muted = true
      p.el.src = SILENT_WAV
      const r = p.el.play()
      if (r && typeof r.then === 'function') {
        r.then(() => {
          if (!p.url) p.el.pause()
        }).catch(() => {})
      }
    })
  }

  const stop = () => {
    cancelAnimationFrame(raf)
    raf = 0
    last = 0
    players.forEach((p) => {
      p.el.pause()
      if (p.url || p.el.getAttribute('src')) {
        p.el.removeAttribute('src')
        p.el.load()
      }
      p.url = ''
      p.level = 0
      p.target = 0
      p.retired = true
      p.settled = true
    })
    active = -1
  }

  return {
    subscribe: (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    getState: () => state,
    setTrack,
    pause,
    resume,
    setDuck,
    unlock,
    stop,
    debug: () => ({
      active,
      wanted,
      blocked,
      players: players.map((p) => ({ url: p.url.slice(-16), paused: p.el.paused, level: Number(p.level.toFixed(3)), retired: p.retired })),
    }),
  }
}

/* -------------------------------------------------------------------------- */
/* Primary: Web Audio, two decks and one AudioContext                         */
/* -------------------------------------------------------------------------- */

// Equal-power shapes: a rising deck follows sin and a falling deck follows cos, so the
// perceived loudness stays level through the middle of a crossfade.
const SHAPES = {
  in: (p) => Math.sin((p * Math.PI) / 2),
  out: (p) => 1 - Math.cos((p * Math.PI) / 2),
  lin: (p) => p,
}

function createWebEngine(opts = {}) {
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)
  if (!AC) return null

  let ctx = null
  let master = null
  let decks = []
  let active = -1
  let wanted = true // false while the visitor has switched the music off
  let blocked = false // true while the browser keeps the context suspended or refuses play()
  let track = null
  let seq = 0 // every change bumps it, so a stale async step can tell it was superseded
  let duck = 1
  let bound = false
  let failed = false
  const timers = new Set()
  const listeners = new Set()
  let state = { track, wanted, blocked }

  const emit = () => {
    if (sameTrackValue(state.track, track) && state.wanted === wanted && state.blocked === blocked) return
    state = { track, wanted, blocked }
    listeners.forEach((fn) => fn())
  }

  const later = (fn, ms) => {
    const id = setTimeout(() => {
      timers.delete(id)
      fn()
    }, ms)
    timers.add(id)
    return id
  }
  const sleep = (ms) => new Promise((resolve) => later(resolve, ms))

  /* ----- gain automation ----- */

  // Where the deck's gain is right now, from our own record of the ramp. Safari cannot
  // cancel a ramp and hold its value, so we compute the value and restart from there.
  const levelAt = (d, now) => {
    const r = d.ramp
    if (!r) return d.level
    if (now >= r.t0 + r.dur) return r.to
    if (now <= r.t0) return r.from
    return r.from + (r.to - r.from) * SHAPES[r.shape]((now - r.t0) / r.dur)
  }

  const ramp = (d, to, seconds, shape) => {
    const now = ctx.currentTime
    const from = levelAt(d, now)
    const g = d.gain.gain
    g.cancelScheduledValues(now)
    g.setValueAtTime(from, now)
    if (seconds <= 0.05) {
      // A very short exponential approach: instant to the ear, but no click.
      g.setTargetAtTime(to, now, 0.012)
      d.ramp = { from, to, t0: now, dur: 0.06, shape: 'lin' }
    } else {
      const f = SHAPES[shape] || SHAPES.lin
      const steps = 16
      for (let k = 1; k <= steps; k++) g.linearRampToValueAtTime(from + (to - from) * f(k / steps), now + (seconds * k) / steps)
      d.ramp = { from, to, t0: now, dur: seconds, shape }
    }
    d.level = to
  }

  /* ----- graph ----- */

  const ensureRunning = async () => {
    if (!ctx) return false
    if (ctx.state === 'running') return true
    try {
      // resume() is called synchronously (so it counts as part of a tap) and can hang on iOS
      // when there was no gesture, so we only wait for it briefly.
      await Promise.race([ctx.resume(), new Promise((resolve) => setTimeout(resolve, 700))])
    } catch {
      /* stays suspended */
    }
    return ctx.state === 'running'
  }

  const release = (d) => {
    if (d.timer) {
      clearTimeout(d.timer)
      timers.delete(d.timer)
      d.timer = 0
    }
    d.retired = true
    d.url = ''
    try {
      d.el.pause()
      d.el.removeAttribute('src')
      d.el.load()
    } catch {
      /* ignore */
    }
  }

  const retire = (d, ms) => {
    d.retired = true
    ramp(d, 0, ms / 1000, 'out')
    if (d.timer) {
      clearTimeout(d.timer)
      timers.delete(d.timer)
    }
    d.timer = later(() => {
      d.timer = 0
      if (d.retired) release(d)
    }, ms + 150)
  }

  const onDeckError = (i) => {
    const d = decks[i]
    if (!d || !d.url || d.url.startsWith('data:')) return
    const url = d.url
    const wasActive = i === active
    release(d)
    if (ctx) ramp(d, 0, 0, 'lin')
    if (wasActive) {
      active = -1
      if (opts.onFail) opts.onFail(url)
    }
  }

  const recover = async () => {
    if (!ctx || !wanted || !track || active < 0) return
    const mine = seq
    const ok = await ensureRunning()
    const d = decks[active]
    let played = ok
    if (ok && d && d.el.paused) {
      try {
        await d.el.play()
      } catch (err) {
        if (!err || err.name !== 'AbortError') played = false
      }
    }
    if (mine !== seq) return
    const next = !played
    if (blocked !== next) {
      blocked = next
      emit()
    }
  }

  const onState = () => {
    if (!ctx) return
    if (ctx.state === 'running') {
      if (blocked) recover()
    } else if (wanted && track && active >= 0 && !blocked) {
      // suspended, or "interrupted" (a call, the lock screen, another app)
      blocked = true
      emit()
    }
  }

  const onGesture = () => {
    if (ctx && wanted && track && active >= 0 && (ctx.state !== 'running' || blocked)) recover()
  }
  const onVisible = () => {
    if (document.visibilityState === 'visible') onGesture()
  }
  const bind = () => {
    if (bound) return
    bound = true
    ;['pointerup', 'touchend', 'click', 'keydown'].forEach((ev) => document.addEventListener(ev, onGesture, true))
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('pageshow', onVisible)
  }
  const unbind = () => {
    if (!bound) return
    bound = false
    ;['pointerup', 'touchend', 'click', 'keydown'].forEach((ev) => document.removeEventListener(ev, onGesture, true))
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('pageshow', onVisible)
  }

  // Builds the single AudioContext and both decks. Returns false when this browser
  // cannot route <audio> elements through Web Audio.
  const build = () => {
    if (ctx) return true
    if (failed) return false
    try {
      try {
        ctx = new AC({ latencyHint: 'playback' })
      } catch {
        ctx = new AC()
      }
      master = ctx.createGain()
      master.gain.value = duck
      master.connect(ctx.destination)
      decks = [0, 1].map((i) => {
        const el = new Audio()
        el.crossOrigin = 'anonymous' // without CORS headers the element errors out, and we fall back
        el.loop = true
        el.preload = 'auto'
        el.setAttribute('playsinline', '')
        const node = ctx.createMediaElementSource(el)
        const gain = ctx.createGain()
        gain.gain.value = 0
        node.connect(gain)
        gain.connect(master)
        el.addEventListener('error', () => onDeckError(i))
        return { el, node, gain, url: '', level: 0, ramp: null, retired: true, timer: 0 }
      })
      ctx.onstatechange = onState
      return true
    } catch {
      failed = true
      try {
        if (ctx) ctx.close()
      } catch {
        /* ignore */
      }
      ctx = null
      master = null
      decks = []
      return false
    }
  }

  /* ----- playback ----- */

  const settleBlocked = (ok) => {
    const next = !ok
    if (blocked !== next) {
      blocked = next
      emit()
    }
  }

  const start = async (d, t, ms, mine) => {
    if (d.timer) {
      clearTimeout(d.timer)
      timers.delete(d.timer)
      d.timer = 0
    }
    d.retired = false
    if (d.url !== t.url) {
      d.url = t.url
      d.el.src = t.url
    }
    try {
      d.el.currentTime = 0
    } catch {
      /* not seekable yet */
    }
    ramp(d, 0, 0, 'lin') // always begin silent
    const playing = d.el.play() // runs inside the tap when there is one
    const ok = await ensureRunning()
    if (mine !== seq || d.retired) return
    ramp(d, clamp01(t.volume), ms / 1000, 'in') // if still suspended the ramp begins when the context runs
    if (playing && typeof playing.then === 'function') {
      playing
        .then(() => {
          if (mine === seq) settleBlocked(ok)
        })
        .catch((err) => {
          if (mine !== seq) return
          if (err && err.name === 'AbortError') return
          if (err && err.name === 'NotSupportedError') return onDeckError(decks.indexOf(d))
          settleBlocked(false)
        })
    } else if (mine === seq) {
      settleBlocked(ok)
    }
  }

  const setTrack = async (t, fadeMs) => {
    const ms = fadeMs == null ? 1400 : fadeMs
    const mine = ++seq
    track = t
    if (!build()) {
      emit()
      return
    }
    const cur = active >= 0 ? decks[active] : null
    if (t && cur && !cur.retired && cur.url === t.url) {
      if (wanted) {
        ramp(cur, clamp01(t.volume), ms / 1000, 'lin')
        const r = cur.el.play()
        if (r && r.catch) r.catch(() => {})
      }
      emit()
      return
    }
    const prev = active
    if (prev >= 0) retire(decks[prev], ms)
    if (!t || !wanted) {
      active = -1
      emit()
      return
    }
    // The other deck is the incoming one. If it is still fading out from an earlier change,
    // finish it quickly first, so there are never more than two tracks and never three.
    const next = prev >= 0 ? 1 - prev : 0
    const nd = decks[next]
    if (nd.url && nd.retired && levelAt(nd, ctx.currentTime) > 0.02) {
      ramp(nd, 0, 0.06, 'out')
      active = -1
      await sleep(80)
      if (mine !== seq) return
    }
    release(nd)
    active = next
    emit()
    await start(nd, t, ms, mine)
  }

  const pause = () => {
    wanted = false
    seq++
    if (ctx && active >= 0) {
      const d = decks[active]
      ramp(d, 0, 0.4, 'out')
      later(() => {
        if (!wanted && d.url) d.el.pause()
      }, 450)
    }
    emit()
  }

  const resume = async () => {
    wanted = true
    const mine = ++seq
    if (!track || !build()) {
      emit()
      return
    }
    const cur = active >= 0 ? decks[active] : null
    if (cur && !cur.retired && cur.url === track.url) {
      const playing = cur.el.play() // synchronous, so it still counts as part of the tap
      const ok = await ensureRunning()
      if (mine !== seq) return
      ramp(cur, clamp01(track.volume), 0.7, 'in')
      let played = ok
      if (playing && playing.then) {
        try {
          await playing
        } catch (err) {
          if (!err || err.name !== 'AbortError') played = false
        }
      }
      if (mine === seq) settleBlocked(played)
      return
    }
    await setTrack(track, 700)
  }

  const setDuck = (v, ms) => {
    const down = v < duck
    duck = v
    if (!ctx) return
    const now = ctx.currentTime
    // time constant: about a third of the fade, so it is nearly done after `ms`
    const tau = (ms || (down ? 450 : 1600)) / 3000
    master.gain.cancelScheduledValues(now)
    master.gain.setValueAtTime(master.gain.value, now)
    master.gain.setTargetAtTime(duck, now, tau)
  }

  // Call inside the first tap. Creates the context, resumes it, plays a silent sample, and
  // lets the spare deck start later without another tap.
  const unlock = () => {
    if (!build()) return
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback' // ignore the iOS silent switch
    } catch {
      /* not supported */
    }
    try {
      const r = ctx.resume()
      if (r && r.catch) r.catch(() => {})
      const buffer = ctx.createBuffer(1, 1, 22050)
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.connect(ctx.destination)
      source.start(0)
    } catch {
      /* ignore */
    }
    decks.forEach((d, i) => {
      if (i === active || d.url) return
      d.el.src = SILENT_WAV
      const r = d.el.play()
      if (r && typeof r.then === 'function') {
        r.then(() => {
          if (!d.url) d.el.pause()
        }).catch(() => {})
      }
    })
    bind()
  }

  const stop = () => {
    seq++
    timers.forEach((id) => clearTimeout(id))
    timers.clear()
    unbind()
    decks.forEach((d) => {
      try {
        d.el.pause()
        d.el.removeAttribute('src')
        d.el.load()
      } catch {
        /* ignore */
      }
    })
    if (ctx) {
      try {
        ctx.onstatechange = null
        ctx.close() // browsers allow only a few contexts at once, so always release it
      } catch {
        /* ignore */
      }
    }
    ctx = null
    master = null
    decks = []
    active = -1
  }

  // Snapshot for tests and diagnostics.
  const debug = () => ({
    context: ctx ? ctx.state : 'none',
    active,
    wanted,
    blocked,
    duck: master ? Number(master.gain.value.toFixed(3)) : duck,
    decks: decks.map((d) => ({
      url: d.url.slice(-16),
      level: ctx ? Number(levelAt(d, ctx.currentTime).toFixed(3)) : 0,
      gain: Number(d.gain.gain.value.toFixed(3)),
      paused: d.el.paused,
      retired: d.retired,
    })),
  })

  return {
    subscribe: (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    getState: () => state,
    usable: build,
    suspend: () => (ctx ? ctx.suspend() : Promise.resolve()), // used by the tests to simulate an iOS interruption
    setTrack,
    pause,
    resume,
    setDuck,
    unlock,
    stop,
    debug,
  }
}

/* -------------------------------------------------------------------------- */
/* The engine the app uses                                                    */
/* -------------------------------------------------------------------------- */

export function createMusicEngine() {
  let track = null
  let error = ''
  let routeEl = false // true while the current track plays through the plain <audio> fallback
  const bad = new Set() // tracks that Web Audio could not load (usually no CORS headers)
  const listeners = new Set()
  let state = { track, wanted: true, blocked: false, error }

  const recompute = () => {
    const sub = routeEl || !web ? el.getState() : web.getState()
    if (sameTrackValue(state.track, track) && state.wanted === sub.wanted && state.blocked === sub.blocked && state.error === error) return
    state = { track, wanted: sub.wanted, blocked: sub.blocked, error }
    listeners.forEach((fn) => fn())
  }

  const el = createElementEngine({
    onFail: (url) => {
      // The plain element could not play it either: release it, stop trying, and say so.
      if (track && track.url === url) {
        error = url
        el.setTrack(null, 0)
        recompute()
      }
    },
  })
  const web = createWebEngine({
    onFail: (url) => {
      bad.add(url)
      if (track && track.url === url) {
        routeEl = true
        el.setTrack(track, 300)
        recompute()
      }
    },
  })
  el.subscribe(recompute)
  if (web) web.subscribe(recompute)

  const setTrack = (t, ms) => {
    const fade = ms == null ? 1400 : ms
    track = t
    error = ''
    if (!t) {
      if (web) web.setTrack(null, fade)
      el.setTrack(null, fade)
      routeEl = false
      recompute()
      return
    }
    const useEl = !web || !web.usable() || bad.has(t.url)
    routeEl = useEl
    // Whichever path loses the track fades out quickly, so two tracks never pile up.
    if (useEl) {
      if (web) web.setTrack(null, Math.min(fade, 350))
      el.setTrack(t, fade)
    } else {
      el.setTrack(null, Math.min(fade, 350))
      web.setTrack(t, fade)
    }
    recompute()
  }

  return {
    subscribe: (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    getState: () => state,
    setTrack,
    pause: () => {
      if (web) web.pause()
      el.pause()
    },
    resume: () => {
      // Both paths get the "wanted" flag back; only the one that holds the track starts playing.
      if (web) web.resume()
      el.resume()
    },
    setDuck: (v, ms) => {
      if (web) web.setDuck(v, ms)
      el.setDuck(v, ms)
    },
    unlock: () => {
      if (web) web.unlock()
      el.unlock()
    },
    stop: () => {
      if (web) web.stop()
      el.stop()
    },
    debug: () => ({ routeEl, bad: [...bad], error, web: web ? web.debug() : null, el: el.debug() }),
    interrupt: () => (web ? web.suspend() : Promise.resolve()),
  }
}

const IDLE_STATE = { track: null, wanted: true, blocked: false, error: '' }
export const NOOP_ENGINE = {
  subscribe: () => () => {},
  getState: () => IDLE_STATE,
  setTrack: () => {},
  pause: () => {},
  resume: () => {},
  setDuck: () => {},
  unlock: () => {},
  stop: () => {},
  debug: () => null,
}
