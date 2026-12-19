import { useEffect, useRef, useState } from 'react'
import {
  supabase,
  supabaseInfo,
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_MB,
  extOf,
  kindOfFile,
  mimeOfFile,
  removeFromBucket,
  uploadToBucket,
} from './supabase'
import {
  ANIMATIONS,
  GAMES,
  APP_VERSION,
  GALLERY_FOCUS,
  GALLERY_PRESETS,
  GALLERY_RATIOS,
  GALLERY_SIZES,
  LAYOUTS,
  MEDIA_STYLES,
  THEMES,
  addPhoto,
  applyPreset,
  collectPaths,
  detectMediaType,
  merge,
  newPage,
  newPhoto,
  pickAnim,
  removePhoto,
  setCanvas,
  tryMove,
  tryResize,
  uid,
  updatePhoto,
} from './content'
import { checkVideoFile, fmtDuration, probeVideo, putFile, videoUrlProblem, VIDEO_SOFT_MB } from './storage'
import Experience, { Gallery } from './Experience'

// Downscale to max 1800px and re-encode as JPEG so uploads stay small and fast.
async function shrinkImage(file) {
  let bmp
  try {
    bmp = await createImageBitmap(file)
  } catch {
    throw new Error('Could not read that image. Use JPG, PNG or WebP (HEIC is not supported).')
  }
  const k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * k)
  canvas.height = Math.round(bmp.height * k)
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height)
  if (bmp.close) bmp.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not process that image'))), 'image/jpeg', 0.86)
  )
}

const isHttpUrl = (v) => /^https?:\/\//i.test(v)

function explainAuthError(m) {
  const t = String(m || '')
  if (/invalid path/i.test(t)) return t + ' (VITE_SUPABASE_URL in Vercel is wrong. It must look like https://xxxx.supabase.co)'
  if (/invalid login/i.test(t)) return t + ' (check the email and password of the user you created in Supabase > Authentication > Users)'
  if (/email not confirmed/i.test(t)) return t + ' (open Supabase > Authentication > Users and confirm this user)'
  if (/failed to fetch|network/i.test(t)) return t + ' (the Supabase URL is unreachable. Check VITE_SUPABASE_URL)'
  if (/invalid api key|apikey/i.test(t)) return t + ' (VITE_SUPABASE_ANON_KEY is wrong. Use the anon public key)'
  return t
}

function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setMessage('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) setMessage(explainAuthError(error.message))
    setBusy(false)
  }

  return (
    <div className="adm">
      <form className="login" onSubmit={submit}>
        <h1>Editor sign in</h1>
        <input
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="username"
          required
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />
        <button className="abtn primary" disabled={busy}>
          {busy ? 'Signing in\u2026' : 'Sign in'}
        </button>
        <p className="err">{message}</p>
        <p className="note">
          Version {APP_VERSION}. Connected to: <b>{supabaseInfo.host}</b>
          {supabaseInfo.keyLooksRight ? '' : ' (the anon key looks wrong)'}
          {supabaseInfo.keyIsServiceRole ? ' (this is a service_role key: replace it with the anon public key!)' : ''}
        </p>
      </form>
    </div>
  )
}

function Field({ label, hint, children }) {
  return (
    <label className="fld">
      <span>{label}</span>
      {children}
      {hint ? <small>{hint}</small> : null}
    </label>
  )
}

function Check({ checked, onChange, children }) {
  return (
    <label className="chk">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  )
}

function Slider({ label, value, min, max, step, onChange, unit = '' }) {
  return (
    <label className="fld">
      <span>
        {label} <em>{Number(value).toFixed(step < 1 ? 2 : 0).replace(/\.?0+$/, '')}{unit}</em>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  )
}

const IMAGE_URL = /\.(jpe?g|png|webp|gif|avif)$/i

// Adds or edits one tile: a photo or a video, from a file or from a link.
function PhotoDialog({ initial, isEdit, onSave, onClose, upload }) {
  const [draft, setDraft] = useState(() => initial)
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [warn, setWarn] = useState('')
  const [over, setOver] = useState(false)

  useEffect(() => {
    if (!file) {
      setPreview('')
      return undefined
    }
    const u = URL.createObjectURL(file)
    setPreview(u)
    return () => URL.revokeObjectURL(u)
  }, [file])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const isVideo = draft.type === 'video'

  const pick = (f) => {
    if (!f) return
    const kind = kindOfFile(f)
    if (kind !== 'image' && kind !== 'video') {
      setErr('Use a JPG, PNG or WebP photo, or an MP4, WebM or MOV video.')
      return
    }
    const chk = kind === 'video' ? checkVideoFile(f) : {}
    if (chk.error) {
      setErr(chk.error)
      return
    }
    setErr('')
    setWarn(chk.warn || '')
    setFile(f)
    setDraft((d) => ({ ...d, type: kind, url: '', path: '', poster: '', posterPath: '', duration: 0 }))
  }

  const onUrl = (value) => {
    const url = value.trim()
    setFile(null)
    setWarn('')
    setErr('')
    setDraft((d) => ({
      ...d,
      url,
      path: '',
      posterPath: '',
      // a link that clearly ends in a video or image extension sets the type; otherwise the toggle decides
      type: url && detectMediaType(url) === 'video' ? 'video' : IMAGE_URL.test(url.split('?')[0]) ? 'image' : d.type,
    }))
  }

  const shown = file ? preview : draft.url
  // An existing item keeps its link when only the caption, size or focus changes.
  const unchangedUrl = isEdit && !!draft.url && draft.url === initial.url
  const urlProblem = isVideo && !file && !unchangedUrl && draft.url ? videoUrlProblem(draft.url) : ''
  const canSave = !!file || (isHttpUrl(draft.url) && !urlProblem) || unchangedUrl

  const save = async () => {
    setBusy(true)
    setErr('')
    try {
      let next = draft
      if (file) {
        const up = await upload(file)
        next = { ...draft, ...up }
      } else if (!unchangedUrl) {
        if (!isHttpUrl(draft.url)) throw new Error('Add a photo or video file, or a link that starts with https://')
        if (isVideo) {
          const problem = videoUrlProblem(draft.url)
          if (problem) throw new Error(problem)
          const info = await probeVideo(draft.url, { timeout: 8000 })
          if (info.error) {
            throw new Error('This link did not load as a video. Use a direct link to an .mp4, .webm or .mov file that the host lets other sites play.')
          }
          next = { ...draft, duration: info.duration || 0 }
        }
      }
      onSave(next)
      onClose()
    } catch (e) {
      setErr((e && e.message) || 'Could not save this item')
      setBusy(false)
    }
  }

  return (
    <div className="pdlg-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="pdlg" role="dialog" aria-modal="true" aria-label={isEdit ? 'Edit media' : 'Add media'}>
        <div className="cardhead">
          <h2>{isEdit ? 'Edit media' : 'Add media to slide'}</h2>
          <button type="button" className="abtn sm" onClick={onClose} aria-label="Close">
            &#10005;
          </button>
        </div>

        <label
          className={'pdrop' + (over ? ' on' : '') + (shown ? ' has' : '')}
          onDragOver={(e) => {
            e.preventDefault()
            setOver(true)
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault()
            setOver(false)
            pick(e.dataTransfer.files && e.dataTransfer.files[0])
          }}
        >
          {shown ? (
            isVideo ? (
              <video src={file ? shown : shown + '#t=0.1'} poster={draft.poster || undefined} muted playsInline preload="metadata" style={{ objectPosition: 'center' }} />
            ) : (
              <img src={shown} alt="" style={{ objectPosition: 'center' }} />
            )
          ) : (
            <span>Drop a photo or video here, or click to choose a file</span>
          )}
          <input
            type="file"
            hidden
            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime,.mov,.m4v"
            onChange={(e) => {
              pick(e.target.files[0])
              e.target.value = ''
            }}
          />
        </label>
        <p className="note">
          Photos: JPG, PNG, WebP. Videos: MP4, WebM, MOV (up to {MAX_UPLOAD_MB} MB here; clips over {VIDEO_SOFT_MB} MB load slowly on mobile data).
        </p>
        {warn ? <p className="warn">{warn}</p> : null}

        <Field label="Or paste a link" hint="A direct link to a photo (.jpg, .png, .webp) or to a video file (.mp4, .webm, .mov). For videos over the size limit, host the file on Cloudinary, Supabase Storage or Firebase Storage and paste its link.">
          <input
            type="url"
            placeholder="https://example.com/clip.mp4"
            value={file ? '' : draft.url}
            onChange={(e) => onUrl(e.target.value)}
          />
        </Field>
        {urlProblem ? <p className="err">{urlProblem}</p> : null}

        <div className="fld">
          <span>Type</span>
          <div className="seg3" role="group" aria-label="Media type">
            {[
              ['image', 'Photo'],
              ['video', 'Video'],
            ].map(([v, label]) => (
              <button
                key={v}
                type="button"
                className={draft.type === v ? 'on' : ''}
                aria-pressed={draft.type === v}
                disabled={!!file}
                onClick={() => setDraft((d) => ({ ...d, type: v }))}
              >
                {label}
              </button>
            ))}
          </div>
          {file ? <small>Set from the file you chose.</small> : <small>Detected from the link; change it if the link has no file extension.</small>}
        </div>

        {isVideo && !file ? (
          <Field label="Poster image link (optional)" hint="The still picture shown before the video plays. Uploaded videos get one automatically.">
            <input
              type="url"
              placeholder="https://example.com/poster.jpg"
              value={draft.poster}
              onChange={(e) => setDraft((d) => ({ ...d, poster: e.target.value.trim() }))}
            />
          </Field>
        ) : null}

        <Field label="Caption (optional)">
          <input
            maxLength={80}
            placeholder="A short title"
            value={draft.caption}
            onChange={(e) => setDraft((d) => ({ ...d, caption: e.target.value }))}
          />
        </Field>

        <div className="fld">
          <span>Tile size</span>
          <div className="sizes">
            {GALLERY_SIZES.map((sz) => (
              <button
                key={sz.tag}
                type="button"
                className={draft.w === sz.w && draft.h === sz.h ? 'on' : ''}
                aria-pressed={draft.w === sz.w && draft.h === sz.h}
                onClick={() => setDraft((d) => ({ ...d, w: sz.w, h: sz.h }))}
              >
                <i className={'shp s' + sz.w + 'x' + sz.h} />
                <b>{sz.label}</b>
                <small>{sz.tag}</small>
              </button>
            ))}
          </div>
        </div>

        <div className="fld">
          <span>Focus point</span>
          <div className="seg3" role="group" aria-label="Focus point">
            {GALLERY_FOCUS.map((f) => (
              <button
                key={f.value}
                type="button"
                className={draft.focus === f.value ? 'on' : ''}
                aria-pressed={draft.focus === f.value}
                onClick={() => setDraft((d) => ({ ...d, focus: f.value }))}
              >
                {f.label}
              </button>
            ))}
          </div>
          <small>Which part stays visible when the tile crops the photo or video.</small>
        </div>

        {err ? <p className="err">{err}</p> : null}
        <div className="row end">
          <button type="button" className="abtn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="abtn primary" onClick={save} disabled={!canSave || busy}>
            {busy ? (isVideo ? 'Checking\u2026' : 'Saving\u2026') : isEdit ? 'Save changes' : 'Add to slide'}
          </button>
        </div>
      </div>
    </div>
  )
}

// Lists the other slides so a photo can be sent to one of them.
function SlidePicker({ pages, currentId, onPick, onClose }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const others = pages.map((p, i) => ({ p, i })).filter(({ p }) => p.id !== currentId)
  return (
    <div className="pdlg-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="pdlg" role="dialog" aria-modal="true" aria-label="Move photo to another slide">
        <div className="cardhead">
          <h2>Move to which slide?</h2>
          <button type="button" className="abtn sm" onClick={onClose} aria-label="Close">
            &#10005;
          </button>
        </div>
        {others.length === 0 ? <p className="note">There is no other slide yet. Add one first.</p> : null}
        <div className="slidepick">
          {others.map(({ p, i }) => (
            <button key={p.id} type="button" onClick={() => onPick(p.id)}>
              <b>
                {i + 1}. {p.title || 'Untitled'}
              </b>
              <small>{p.gallery.photos.length} photos</small>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function PresetThumb({ preset }) {
  const cols = preset.cols || 3
  const rows = preset.rows || 3
  const slots = preset.slots.length
    ? preset.slots
    : [[0, 0, 2, 1], [2, 0, 1, 2], [0, 1, 1, 2], [1, 1, 1, 1], [1, 2, 2, 1]]
  return (
    <span
      className="pthumb"
      style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)`, aspectRatio: cols + ' / ' + rows }}
      aria-hidden="true"
    >
      {slots.map((sl, i) => (
        <i key={i} style={{ gridColumn: sl[0] + 1 + ' / span ' + sl[2], gridRow: sl[1] + 1 + ' / span ' + sl[3] }} />
      ))}
    </span>
  )
}

// The editor for one slide's photo collage: presets, canvas toolbar, the canvas itself,
// and a toolbar for the selected photo. All edits go through the placement functions
// in content.js, so photos can never overlap or leave the canvas.
function CollageEditor({ page, pages, onGallery, onGalleryFn, upload, onMoveToSlide, say, run, setBusy, note }) {
  const g = page.gallery
  const [sel, setSel] = useState(null)
  const [dialog, setDialog] = useState(null) // { photo, isEdit }
  const [picker, setPicker] = useState(false)
  const [dropping, setDropping] = useState(false)
  const batchRef = useRef(null)
  const selected = g.photos.find((p) => p.id === sel) || null
  const NO_ROOM = 'There is no room for that. Try a smaller size, or move another photo first.'

  const commit = (next) => {
    if (!next) say(NO_ROOM)
    else onGallery(next)
  }
  const nudge = (dx, dy) => {
    if (selected) commit(tryMove(g, selected.id, selected.x + dx, selected.y + dy))
  }
  const resize = (w, h) => {
    if (!selected) return
    const next = tryResize(g, selected.id, w, h)
    if (!next) return say(NO_ROOM)
    const after = next.photos.find((p) => p.id === selected.id)
    if (after && (after.x !== selected.x || after.y !== selected.y)) say('Moved to the nearest free spot to make room.')
    onGallery(next)
  }
  const remove = (id) => {
    if (!confirm('Remove this item from the slide?')) return
    onGallery(removePhoto(g, id))
    setSel(null)
  }

  const addFiles = (files) => {
    const list = Array.from(files).filter((f) => ['image', 'video'].includes(kindOfFile(f)))
    if (!list.length) return say('Use JPG, PNG or WebP photos, or MP4, WebM or MOV videos.')
    run('Uploading media\u2026', async () => {
      for (let i = 0; i < list.length; i++) {
        const kind = kindOfFile(list[i])
        if (kind === 'video') {
          const chk = checkVideoFile(list[i])
          if (chk.error) {
            say(chk.error)
            continue
          }
        }
        setBusy('Uploading ' + (kind === 'video' ? 'video ' : 'photo ') + (i + 1) + ' of ' + list.length + '\u2026')
        const up = await upload(list[i])
        const photo = newPhoto({ ...up, caption: list[i].name.replace(/\.[^.]+$/, '').slice(0, 60) })
        onGalleryFn((gg) => addPhoto(gg, photo) || gg)
      }
    })
  }

  const saveDialog = (photo) => {
    if (dialog && dialog.isEdit) {
      onGalleryFn((gg) => {
        const old = gg.photos.find((p) => p.id === photo.id)
        if (!old) return gg
        let next = updatePhoto(gg, photo.id, {
          url: photo.url,
          path: photo.path,
          type: photo.type,
          poster: photo.poster,
          posterPath: photo.posterPath,
          duration: photo.duration,
          caption: photo.caption,
          focus: photo.focus,
        })
        if (old.w !== photo.w || old.h !== photo.h) next = tryResize(next, photo.id, photo.w, photo.h) || next
        return next
      })
    } else {
      onGalleryFn((gg) => addPhoto(gg, photo) || gg)
      setSel(photo.id)
    }
  }

  const sizeOn = (sz) => selected && selected.w === sz.w && selected.h === sz.h

  return (
    <div className="card">
      <div className="cardhead">
        <h2>Media collage</h2>
        <div className="row">
          <button type="button" className="abtn" onClick={() => batchRef.current && batchRef.current.click()}>
            Upload several
          </button>
          <input
            ref={batchRef}
            type="file"
            hidden
            multiple
            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime,.mov,.m4v"
            onChange={(e) => {
              addFiles(e.target.files)
              e.target.value = ''
            }}
          />
          <button
            type="button"
            className="abtn primary"
            onClick={() => setDialog({ photo: newPhoto(), isEdit: false })}
          >
            + Add Media
          </button>
        </div>
      </div>
      {note ? <p className="note">{note}</p> : null}

      <div className="fld">
        <span>Start from a layout</span>
        <div className="presets">
          {GALLERY_PRESETS.map((pr) => (
            <button
              key={pr.id}
              type="button"
              className={'preset' + (g.preset === pr.id ? ' on' : '')}
              aria-pressed={g.preset === pr.id}
              onClick={() => onGallery(applyPreset(g, pr.id))}
            >
              <PresetThumb preset={pr} />
              <span>{pr.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="gtool">
        <div className="gtool-g">
          <span>Columns</span>
          <div className="seg3" role="group" aria-label="Columns">
            {[3, 4, 5, 6].map((n) => (
              <button
                key={n}
                type="button"
                className={g.cols === n ? 'on' : ''}
                aria-pressed={g.cols === n}
                onClick={() => onGallery({ ...setCanvas(g, n, g.rows), preset: 'custom' })}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
        <div className="gtool-g">
          <span>Rows</span>
          <div className="seg3 stepper" role="group" aria-label="Rows">
            <button
              type="button"
              aria-label="Fewer rows"
              disabled={g.rows <= Math.max(1, g.photos.reduce((m, p) => Math.max(m, p.y + p.h), 0))}
              onClick={() => onGallery({ ...setCanvas(g, g.cols, g.rows - 1), preset: 'custom' })}
            >
              &minus;
            </button>
            <output>{g.rows}</output>
            <button
              type="button"
              aria-label="More rows"
              disabled={g.rows >= 12}
              onClick={() => onGallery({ ...setCanvas(g, g.cols, g.rows + 1), preset: 'custom' })}
            >
              +
            </button>
          </div>
        </div>
        <div className="gtool-g">
          <span>Cell shape</span>
          <div className="seg3" role="group" aria-label="Cell shape">
            {GALLERY_RATIOS.map((r) => (
              <button
                key={r.value}
                type="button"
                className={g.ratio === r.value ? 'on' : ''}
                aria-pressed={g.ratio === r.value}
                onClick={() => onGallery({ ...g, ratio: r.value })}
                title={r.label}
              >
                {r.short}
              </button>
            ))}
          </div>
        </div>
        <label className="gtool-g grow">
          <span>
            Gap <em>{g.gap}</em>
          </span>
          <input
            type="range"
            min="0"
            max="20"
            step="1"
            value={g.gap}
            onChange={(e) => onGallery({ ...g, gap: Number(e.target.value) })}
          />
        </label>
      </div>

      <div
        className={'gdrop' + (dropping ? ' on' : '')}
        onDragOver={(e) => {
          if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
            e.preventDefault()
            setDropping(true)
          }
        }}
        onDragLeave={() => setDropping(false)}
        onDrop={(e) => {
          if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
            e.preventDefault()
            setDropping(false)
            addFiles(e.dataTransfer.files)
          }
        }}
      >
        <Gallery
          gallery={g}
          editor={{
            selectedId: sel,
            onSelect: setSel,
            onEdit: (id) => {
              const ph = g.photos.find((q) => q.id === id)
              if (ph) setDialog({ photo: ph, isEdit: true })
            },
            onDelete: remove,
            onDropAt: (id, x, y) => commit(tryMove(g, id, x, y)),
            onSlot: (x, y) => setDialog({ photo: newPhoto({ x, y }), isEdit: false }),
          }}
        />
      </div>

      <div className="gsel">
        {selected ? (
          <>
            <div className="gsel-head">
              {selected.type === 'video' && !selected.poster ? (
                <video src={selected.url + '#t=0.1'} muted playsInline preload="metadata" style={{ objectPosition: 'center ' + selected.focus }} />
              ) : (
                <img src={selected.type === 'video' ? selected.poster : selected.url} alt="" style={{ objectPosition: 'center ' + selected.focus }} />
              )}
              <span>
                <b>{selected.caption || (selected.type === 'video' ? 'Selected video' : 'Selected photo')}</b>
                <small>
                  {selected.type === 'video' ? 'Video' + (selected.duration ? ' ' + fmtDuration(selected.duration) : '') + ' \u00B7 ' : ''}
                  {selected.w} &times; {selected.h} &middot; column {selected.x + 1}, row {selected.y + 1}
                </small>
              </span>
            </div>
            <div className="gsel-grid">
              <div className="gtool-g">
                <span>Size</span>
                <div className="seg3" role="group" aria-label="Photo size">
                  {GALLERY_SIZES.map((sz) => (
                    <button
                      key={sz.tag}
                      type="button"
                      className={sizeOn(sz) ? 'on' : ''}
                      aria-pressed={!!sizeOn(sz)}
                      onClick={() => resize(sz.w, sz.h)}
                      title={sz.label}
                    >
                      {sz.tag}
                    </button>
                  ))}
                </div>
              </div>
              <div className="gtool-g">
                <span>Focus</span>
                <div className="seg3" role="group" aria-label="Focus point">
                  {GALLERY_FOCUS.map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      className={selected.focus === f.value ? 'on' : ''}
                      aria-pressed={selected.focus === f.value}
                      onClick={() => onGallery(updatePhoto(g, selected.id, { focus: f.value }))}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="gtool-g">
                <span>Move</span>
                <div className="pad" role="group" aria-label="Move photo">
                  <button type="button" aria-label="Move left" onClick={() => nudge(-1, 0)}>
                    &#9664;
                  </button>
                  <button type="button" aria-label="Move up" onClick={() => nudge(0, -1)}>
                    &#9650;
                  </button>
                  <button type="button" aria-label="Move down" onClick={() => nudge(0, 1)}>
                    &#9660;
                  </button>
                  <button type="button" aria-label="Move right" onClick={() => nudge(1, 0)}>
                    &#9654;
                  </button>
                </div>
              </div>
            </div>
            <div className="row">
              <button type="button" className="abtn" onClick={() => setDialog({ photo: selected, isEdit: true })}>
                Edit caption or media
              </button>
              <button type="button" className="abtn" onClick={() => setPicker(true)}>
                Move to slide&hellip;
              </button>
              <button type="button" className="abtn danger" onClick={() => remove(selected.id)}>
                Delete
              </button>
            </div>
          </>
        ) : (
          <p className="note">
            Click a photo or video to resize it, set its focus point, move it, or send it to another slide. You can also drag tiles onto any
            empty cell, or drop photo and video files on the canvas to add them. Videos stay paused here and play for visitors. The visitor page hides unused rows at the bottom.
          </p>
        )}
      </div>
      {dialog && (
        <PhotoDialog
          key={dialog.photo.id + (dialog.isEdit ? 'e' : 'n')}
          initial={dialog.photo}
          isEdit={dialog.isEdit}
          upload={upload}
          onSave={saveDialog}
          onClose={() => setDialog(null)}
        />
      )}
      {picker && selected && (
        <SlidePicker
          pages={pages}
          currentId={page.id}
          onClose={() => setPicker(false)}
          onPick={(toId) => {
            setPicker(false)
            if (onMoveToSlide(selected.id, toId)) setSel(null)
          }}
        />
      )}
    </div>
  )
}

function Editor() {
  const [c, setC] = useState(null)
  const [tab, setTab] = useState('pages') // pages | settings | backup
  const [sel, setSel] = useState(null)
  const [newLayout, setNewLayout] = useState('quote')
  const [status, setStatus] = useState('saved') // saved | dirty | saving | error
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState('')
  const [preview, setPreview] = useState(false) // true = View mode (the visitor experience)
  const [demoKey, setDemoKey] = useState(0) // raising it replays the slide's animation in the phone preview
  const loaded = useRef(false)
  const drag = useRef(null)
  const toastTimer = useRef(null)

  const say = (m) => {
    setMsg(m)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setMsg(''), 4500)
  }

  // Load the private draft once.
  useEffect(() => {
    supabase
      .from('site_content')
      .select('content')
      .eq('id', 'draft')
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) say('Could not load draft: ' + error.message + ' (did you run supabase/schema.sql?)')
        const merged = merge(data && data.content)
        setC(merged)
        setSel(merged.pages[0].id)
      })
      .catch((e) => {
        say('Could not reach Supabase: ' + ((e && e.message) || 'unknown error'))
        const merged = merge()
        setC(merged)
        setSel(merged.pages[0].id)
      })
    return () => clearTimeout(toastTimer.current)
  }, [])

  // Autosave the draft 1.2s after the last change (not on the initial load).
  useEffect(() => {
    if (!c) return undefined
    if (!loaded.current) {
      loaded.current = true
      return undefined
    }
    setStatus('dirty')
    const timer = setTimeout(async () => {
      setStatus('saving')
      const { error } = await supabase
        .from('site_content')
        .upsert({ id: 'draft', content: c, updated_at: new Date().toISOString() })
      if (error) {
        setStatus('error')
        say('Save failed: ' + error.message)
      } else {
        setStatus('saved')
      }
    }, 1200)
    return () => clearTimeout(timer)
  }, [c])

  // Warn before closing the tab with unsaved work.
  useEffect(() => {
    const warn = (e) => {
      if (status === 'dirty' || status === 'saving') {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [status])

  if (!c) return <div className="adm"><p className="loading">Loading&hellip;</p></div>
  if (preview) {
    return (
      <Experience
        content={c}
        onExit={(id) => {
          setPreview(false)
          if (id && c.pages.some((p) => p.id === id)) {
            setSel(id)
            setTab('pages')
          }
        }}
      />
    )
  }

  const page = c.pages.find((p) => p.id === sel) || c.pages[0]

  /* ------------------------------ state helpers ----------------------------- */
  const patchPage = (id, patch) =>
    setC((x) => ({ ...x, pages: x.pages.map((p) => (p.id === id ? { ...p, ...patch } : p)) }))
  const patchMedia = (id, patch) =>
    setC((x) => ({ ...x, pages: x.pages.map((p) => (p.id === id ? { ...p, media: { ...p.media, ...patch } } : p)) }))
  const patchAudio = (id, patch) =>
    setC((x) => ({ ...x, pages: x.pages.map((p) => (p.id === id ? { ...p, audio: { ...p.audio, ...patch } } : p)) }))
  const patchSettings = (patch) => setC((x) => ({ ...x, settings: { ...x.settings, ...patch } }))
  const patchSnow = (patch) => setC((x) => ({ ...x, settings: { ...x.settings, snow: { ...x.settings.snow, ...patch } } }))

  const movePage = (from, to) =>
    setC((x) => {
      if (to < 0 || to >= x.pages.length || from === to) return x
      const a = [...x.pages]
      const [m] = a.splice(from, 1)
      a.splice(to, 0, m)
      return { ...x, pages: a }
    })

  const addPage = () => {
    const p = newPage(newLayout, { title: 'New page', theme: 'pine' })
    setC((x) => ({ ...x, pages: [...x.pages, p] }))
    setSel(p.id)
    setTab('pages')
  }

  const duplicatePage = (p) => {
    const copy = {
      ...p,
      id: uid(),
      title: p.title,
      items: p.items.map((it) => ({ ...it, id: uid() })),
      media: { ...p.media },
      audio: { ...p.audio },
    }
    setC((x) => {
      const i = x.pages.findIndex((q) => q.id === p.id)
      const a = [...x.pages]
      a.splice(i + 1, 0, copy)
      return { ...x, pages: a }
    })
    setSel(copy.id)
  }

  const deletePage = (p) => {
    if (c.pages.length <= 1) return say('Keep at least one page.')
    if (!confirm('Delete the page "' + (p.title || 'Untitled') + '"?')) return
    const i = c.pages.findIndex((q) => q.id === p.id)
    const rest = c.pages.filter((q) => q.id !== p.id)
    setC((x) => ({ ...x, pages: rest }))
    setSel(rest[Math.min(i, rest.length - 1)].id)
  }

  const patchItem = (pid, iid, patch) =>
    setC((x) => ({
      ...x,
      pages: x.pages.map((p) =>
        p.id === pid ? { ...p, items: p.items.map((it) => (it.id === iid ? { ...it, ...patch } : it)) } : p
      ),
    }))
  const addItem = (pid) =>
    setC((x) => ({
      ...x,
      pages: x.pages.map((p) => (p.id === pid ? { ...p, items: [...p.items, { id: uid(), label: '', text: '' }] } : p)),
    }))
  const removeItem = (pid, iid) =>
    setC((x) => ({
      ...x,
      pages: x.pages.map((p) => (p.id === pid ? { ...p, items: p.items.filter((it) => it.id !== iid) } : p)),
    }))
  const moveItem = (pid, i, j) =>
    setC((x) => ({
      ...x,
      pages: x.pages.map((p) => {
        if (p.id !== pid || j < 0 || j >= p.items.length) return p
        const a = [...p.items]
        ;[a[i], a[j]] = [a[j], a[i]]
        return { ...p, items: a }
      }),
    }))

  /* ------------------------------- animations ------------------------------- */
  const chooseAnim = (id, anim) => {
    patchPage(id, { anim })
    setDemoKey((k) => k + 1)
  }
  const shuffleAnim = (p) => chooseAnim(p.id, pickAnim(p.anim))
  const shuffleAll = () => {
    let prev = ''
    setC((x) => ({
      ...x,
      pages: x.pages.map((p) => {
        const a = pickAnim(prev)
        prev = a
        return { ...p, anim: a }
      }),
    }))
    setDemoKey((k) => k + 1)
    say('Every slide now has a different effect.')
  }

  /* --------------------------------- collage -------------------------------- */
  const setGallery = (pid, gallery) =>
    setC((x) => ({ ...x, pages: x.pages.map((p) => (p.id === pid ? { ...p, gallery } : p)) }))
  const setGalleryFn = (pid, fn) =>
    setC((x) => ({ ...x, pages: x.pages.map((p) => (p.id === pid ? { ...p, gallery: fn(p.gallery) } : p)) }))

  // Sends a photo to another slide, placing it in the first free cell there.
  const movePhotoToSlide = (fromId, photoId, toId) => {
    const from = c.pages.find((p) => p.id === fromId)
    const to = c.pages.find((p) => p.id === toId)
    const photo = from && from.gallery.photos.find((p) => p.id === photoId)
    if (!photo || !to) return false
    if (!addPhoto(to.gallery, { ...photo, x: null, y: null })) {
      say('That slide has no room left.')
      return false
    }
    setC((x) => ({
      ...x,
      pages: x.pages.map((p) => {
        if (p.id === fromId) return { ...p, gallery: removePhoto(p.gallery, photoId) }
        if (p.id === toId) return { ...p, gallery: addPhoto(p.gallery, { ...photo, x: null, y: null }) || p.gallery }
        return p
      }),
    }))
    say('Photo moved to slide ' + (c.pages.findIndex((p) => p.id === toId) + 1) + '.')
    return true
  }

  /* --------------------------------- uploads -------------------------------- */
  const run = async (label, fn) => {
    setBusy(label)
    try {
      await fn()
    } catch (e) {
      say((e && e.message) || 'Upload failed')
    }
    setBusy('')
  }

  const checkSize = (file) => {
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new Error(file.name + ' is larger than ' + MAX_UPLOAD_MB + ' MB. Compress it or paste a link instead.')
    }
  }

  const uploadMedia = (p, file) => {
    if (!file) return
    run('Uploading ' + file.name + '\u2026', async () => {
      const kind = kindOfFile(file)
      if (kind !== 'image' && kind !== 'video') throw new Error('Use a JPG, PNG, WebP, MP4, WebM or MOV file.')
      checkSize(file)
      const id = uid()
      let blob = file
      let ext = extOf(file.name) || 'mp4'
      let type = mimeOfFile(file)
      if (kind === 'image') {
        blob = await shrinkImage(file)
        ext = 'jpg'
        type = 'image/jpeg'
      }
      const path = (kind === 'image' ? 'photos/' : 'videos/') + id + '.' + ext
      const url = await uploadToBucket(path, blob, type)
      patchMedia(p.id, { type: kind, url, path })
    })
  }

  const uploadAudio = (p, file) => {
    if (!file) return
    run('Uploading ' + file.name + '\u2026', async () => {
      if (kindOfFile(file) !== 'audio') throw new Error('Use an MP3, M4A, AAC, WAV or OGG file.')
      checkSize(file)
      const path = 'music/' + uid() + '.' + (extOf(file.name) || 'mp3')
      const url = await uploadToBucket(path, file, mimeOfFile(file))
      patchAudio(p.id, {
        url,
        path,
        silent: false,
        title: p.audio.title || file.name.replace(/\.[^.]+$/, ''),
      })
    })
  }

  // Uploads one gallery item. Photos are resized; videos are checked, get a poster frame and a
  // duration, and go to the Supabase bucket (or to storageHooks.upload when one is connected).
  const uploadPhotoFile = async (file) => {
    const kind = kindOfFile(file)
    if (kind === 'image') {
      checkSize(file)
      const blob = await shrinkImage(file)
      const up = await putFile('photos/' + uid() + '.jpg', blob, 'image/jpeg', 'image')
      return { type: 'image', url: up.url, path: up.path }
    }
    if (kind === 'video') {
      const chk = checkVideoFile(file)
      if (chk.error) throw new Error(chk.error)
      const id = uid()
      // best effort: a poster frame and the length (some formats cannot be read by this browser)
      const meta = await probeVideo(file, { frame: true })
      const vid = await putFile('videos/' + id + '.' + (extOf(file.name) || 'mp4'), file, mimeOfFile(file), 'video')
      let poster = ''
      let posterPath = ''
      if (meta.poster) {
        const p = await putFile('posters/' + id + '.jpg', meta.poster, 'image/jpeg', 'image')
        poster = p.url
        posterPath = p.path
      }
      return { type: 'video', url: vid.url, path: vid.path, poster, posterPath, duration: meta.duration || 0 }
    }
    throw new Error('Use a JPG, PNG or WebP photo, or an MP4, WebM or MOV video.')
  }

  /* ---------------------------- publish and backup --------------------------- */
  const publish = async () => {
    setBusy('Publishing\u2026')
    try {
      const { data: prev } = await supabase.from('site_content').select('content').eq('id', 'live').maybeSingle()
      const now = new Date().toISOString()
      const { error } = await supabase.from('site_content').upsert([
        { id: 'draft', content: c, updated_at: now },
        { id: 'live', content: c, updated_at: now },
      ])
      if (error) throw error
      setStatus('saved')
      // Remove files that the previous live version used and this one no longer references.
      const keep = collectPaths(c)
      const stale = [...collectPaths(prev && prev.content)].filter((path) => !keep.has(path))
      let cleaned = ''
      if (stale.length) {
        try {
          await removeFromBucket(stale)
        } catch {
          cleaned = ' (old files could not be cleaned up)'
        }
      }
      say('Published. Visitors now see this version.' + cleaned)
    } catch (e) {
      say('Publish failed: ' + ((e && e.message) || 'unknown error'))
    }
    setBusy('')
  }

  const exportBackup = () => {
    const blob = new Blob([JSON.stringify({ version: 2, exportedAt: new Date().toISOString(), content: c }, null, 2)], {
      type: 'application/json',
    })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'christmas-wrapped-backup.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  const importBackup = async (f) => {
    if (!f) return
    try {
      const j = JSON.parse(await f.text())
      const merged = merge(j.content)
      setC(merged)
      setSel(merged.pages[0].id)
      say('Backup restored to the draft. Press Publish to make it live.')
    } catch {
      say('That file is not a valid backup')
    }
  }

  /* ----------------------------------- UI ----------------------------------- */
  const layoutInfo = LAYOUTS.find((l) => l.value === page.layout)
  const hasMedia = !!page.media.url && page.media.type !== 'none'
  const statusText = { saved: 'Draft saved', dirty: 'Unsaved changes', saving: 'Saving\u2026', error: 'Save failed' }[status]
  const bodyLabel = page.layout === 'letter' ? 'Letter (leave a blank line between paragraphs)' : page.layout === 'quote' ? 'Quote' : 'Text'

  const pageList = (
    <aside className="adm-list">
      <ol>
        {c.pages.map((p, i) => {
          const theme = THEMES.find((t) => t.value === p.theme) || THEMES[0]
          return (
            <li
              key={p.id}
              className={(p.id === page.id && tab === 'pages' ? 'on ' : '') + (p.enabled ? '' : 'off')}
              draggable
              onDragStart={() => {
                drag.current = i
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                const from = drag.current
                drag.current = null
                if (from != null) movePage(from, i)
              }}
            >
              <button
                type="button"
                className="pick"
                onClick={() => {
                  setSel(p.id)
                  setTab('pages')
                }}
              >
                <span className="sw" style={{ background: `linear-gradient(135deg, ${theme.colors[0]} 55%, ${theme.colors[1]} 55%)` }} />
                <span className="nm">
                  <b>{p.title || 'Untitled'}</b>
                  <small>
                    {i + 1}. {(LAYOUTS.find((l) => l.value === p.layout) || {}).label}
                    {p.media.url ? ' \u00B7 ' + p.media.type : ''}
                    {p.gallery.photos.length ? ' \u00B7 ' + p.gallery.photos.length + ' photos' : ''}
                    {p.audio.url ? ' \u00B7 music' : ''}
                    {p.enabled ? '' : ' \u00B7 hidden'}
                  </small>
                </span>
              </button>
              <span className="mv">
                <button type="button" aria-label="Move up" onClick={() => movePage(i, i - 1)} disabled={i === 0}>
                  &#9650;
                </button>
                <button type="button" aria-label="Move down" onClick={() => movePage(i, i + 1)} disabled={i === c.pages.length - 1}>
                  &#9660;
                </button>
              </span>
            </li>
          )
        })}
      </ol>
      <div className="addrow">
        <select value={newLayout} onChange={(e) => setNewLayout(e.target.value)} aria-label="Layout for the new page">
          {LAYOUTS.map((l) => (
            <option key={l.value} value={l.value}>
              {l.label}
            </option>
          ))}
        </select>
        <button type="button" className="abtn" onClick={addPage}>
          Add page
        </button>
      </div>
    </aside>
  )

  const collageEditor = (
    <CollageEditor
      key={page.id}
      page={page}
      pages={c.pages}
      onGallery={(gallery) => setGallery(page.id, gallery)}
      onGalleryFn={(fn) => setGalleryFn(page.id, fn)}
      upload={uploadPhotoFile}
      onMoveToSlide={(photoId, toId) => movePhotoToSlide(page.id, photoId, toId)}
      say={say}
      run={run}
      setBusy={setBusy}
      note={
        page.layout === 'letter'
          ? 'Photos are not shown on Letter slides. Choose another layout to show this collage.'
          : page.layout === 'gallery'
            ? ''
            : 'Optional: add several photos to this slide, shown below its text.'
      }
    />
  )

  const patchGame = (id, patch) =>
    setC((x) => ({ ...x, pages: x.pages.map((p) => (p.id === id ? { ...p, game: { ...p.game, ...patch } } : p)) }))
  const gameInfo = GAMES.find((g) => g.value === page.game.type)
  const gameCard = (
    <div className="card">
      <div className="cardhead">
        <h2>Mini-game</h2>
      </div>
      <Check checked={page.game.enabled} onChange={(v) => patchGame(page.id, { enabled: v })}>
        Enable Mini-Game on this slide
      </Check>
      <div className="grid2">
        <Field label="Game" hint={page.game.enabled ? gameInfo && gameInfo.hint : 'Turn the toggle on to use a game.'}>
          <select
            value={page.game.enabled ? page.game.type : 'none'}
            onChange={(e) => (e.target.value === 'none' ? patchGame(page.id, { enabled: false }) : patchGame(page.id, { enabled: true, type: e.target.value }))}
          >
            <option value="none">None</option>
            {GAMES.map((g) => (
              <option key={g.value} value={g.value}>
                {g.icon} {g.label}
              </option>
            ))}
          </select>
        </Field>
        {page.game.enabled && page.game.type === 'catch' ? (
          <Field label="Secret message (shown when the player wins)" hint="Leave empty to open the slide straight away.">
            <textarea rows={3} maxLength={400} value={page.game.secret} onChange={(e) => patchGame(page.id, { secret: e.target.value })} />
          </Field>
        ) : null}
      </div>
      <p className="note">Visitors can always press Skip / Lihat Galeri. The phone preview shows the slide without the game; use View to play it.</p>
    </div>
  )

  const animationCard = (
    <div className="card">
      <div className="cardhead">
        <h2>Slide animation</h2>
        <div className="row">
          <button type="button" className="abtn" onClick={() => shuffleAnim(page)}>
            Shuffle this slide
          </button>
          <button type="button" className="abtn" onClick={shuffleAll}>
            Shuffle all slides
          </button>
        </div>
      </div>
      {[
        ['signature', '6 signature effects'],
        ['random', 'Random per slide'],
        ['classic', 'Classic effects'],
      ].map(([group, title]) => (
        <div key={group}>
          <h3 className="animgroup">{title}</h3>
          <div className="animgrid" role="group" aria-label={title}>
            {ANIMATIONS.filter((a) => a.group === group).map((a) => (
              <button
                key={a.value}
                type="button"
                className={'animopt' + (page.anim === a.value ? ' on' : '')}
                aria-pressed={page.anim === a.value}
                onClick={() => chooseAnim(page.id, a.value)}
              >
                <b>
                  {a.icon ? <span className="animico">{a.icon}</span> : null}
                  {a.label}
                </b>
                <small>{a.hint}</small>
              </button>
            ))}
          </div>
        </div>
      ))}
      <p className="note">Choosing an effect plays it in the phone preview. It describes how this slide arrives; the slide before it leaves to match.</p>
    </div>
  )

  const pageForm = (
    <div className="adm-form">
      <div className="card">
        <div className="cardhead">
          <h2>Page {c.pages.findIndex((p) => p.id === page.id) + 1}</h2>
          <div className="row">
            <button type="button" className="abtn" onClick={() => duplicatePage(page)}>
              Duplicate
            </button>
            <button type="button" className="abtn danger" onClick={() => deletePage(page)}>
              Delete
            </button>
          </div>
        </div>
        <div className="grid2">
          <Field label="Layout" hint={layoutInfo && layoutInfo.hint}>
            <select value={page.layout} onChange={(e) => patchPage(page.id, { layout: e.target.value })}>
              {LAYOUTS.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Seconds on screen" hint="0 waits for a tap. The last page never moves on by itself.">
            <input
              type="number"
              min="0"
              max="120"
              step="1"
              value={page.duration}
              onChange={(e) => patchPage(page.id, { duration: Math.max(0, Math.min(120, Number(e.target.value) || 0)) })}
            />
          </Field>
        </div>
        <div className="fld">
          <span>Color theme</span>
          <div className="themes">
            {THEMES.map((t) => (
              <button
                key={t.value}
                type="button"
                className={page.theme === t.value ? 'on' : ''}
                onClick={() => patchPage(page.id, { theme: t.value })}
                aria-pressed={page.theme === t.value}
              >
                <i style={{ background: `linear-gradient(135deg, ${t.colors[0]} 55%, ${t.colors[1]} 55%)` }} />
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <Check checked={page.enabled} onChange={(v) => patchPage(page.id, { enabled: v })}>
          Show this page to visitors
        </Check>
      </div>

      {animationCard}

      {gameCard}

      {page.layout === 'gallery' && collageEditor}

      <div className="card">
        <h2>Words</h2>
        <Field label="Small line above the title">
          <input value={page.kicker} onChange={(e) => patchPage(page.id, { kicker: e.target.value })} />
        </Field>
        <Field label="Title">
          <textarea rows="2" value={page.title} onChange={(e) => patchPage(page.id, { title: e.target.value })} />
        </Field>
        {page.layout === 'stat' && (
          <div className="grid2">
            <Field label="Big number or word" hint="Type {days} to show the days since your start date.">
              <input value={page.stat} onChange={(e) => patchPage(page.id, { stat: e.target.value })} />
            </Field>
            <Field label="Under the big number">
              <input value={page.statLabel} onChange={(e) => patchPage(page.id, { statLabel: e.target.value })} />
            </Field>
          </div>
        )}
        <Field label={bodyLabel}>
          <textarea
            rows={page.layout === 'letter' ? 14 : 4}
            value={page.body}
            onChange={(e) => patchPage(page.id, { body: e.target.value })}
          />
        </Field>
        <Field label="Badge sticker (optional)" hint="A small highlight such as 2026 or Our favorite.">
          <input value={page.badge} onChange={(e) => patchPage(page.id, { badge: e.target.value })} />
        </Field>
      </div>

      {(page.layout === 'stat' || page.layout === 'list') && (
        <div className="card">
          <div className="cardhead">
            <h2>{page.layout === 'stat' ? 'Small stat tiles' : 'Rows'}</h2>
            <button type="button" className="abtn" onClick={() => addItem(page.id)}>
              Add row
            </button>
          </div>
          {page.layout === 'list' && (
            <Check checked={page.ranked} onChange={(v) => patchPage(page.id, { ranked: v })}>
              Number the rows
            </Check>
          )}
          {page.items.length === 0 && <p className="note">No rows yet.</p>}
          {page.items.map((it, i) => (
            <div className="irow" key={it.id}>
              <div className="irow-f">
                <input
                  placeholder={page.layout === 'stat' ? 'Caption' : 'Heading'}
                  value={it.label}
                  onChange={(e) => patchItem(page.id, it.id, { label: e.target.value })}
                />
                <input
                  placeholder={page.layout === 'stat' ? 'Big text' : 'Text (optional)'}
                  value={it.text}
                  onChange={(e) => patchItem(page.id, it.id, { text: e.target.value })}
                />
              </div>
              <div className="row">
                <button type="button" className="abtn sm" aria-label="Move row up" onClick={() => moveItem(page.id, i, i - 1)}>
                  &#9650;
                </button>
                <button type="button" className="abtn sm" aria-label="Move row down" onClick={() => moveItem(page.id, i, i + 1)}>
                  &#9660;
                </button>
                <button type="button" className="abtn sm danger" aria-label="Delete row" onClick={() => removeItem(page.id, it.id)}>
                  &#10005;
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {page.layout !== 'gallery' && collageEditor}

      {page.layout !== 'gallery' && (
      <div className="card">
        <h2>Photo or video</h2>
        {hasMedia ? (
          <div className="mprev">
            {page.media.type === 'video' ? (
              <video src={page.media.url + '#t=0.1'} controls muted playsInline preload="metadata" />
            ) : (
              <img src={page.media.url} alt="" />
            )}
          </div>
        ) : (
          <p className="note">Nothing added yet. Visitors see a decorative ornament until you add a photo or video.</p>
        )}
        <div className="row">
          <label className="abtn primary">
            Upload photo or video
            <input
              type="file"
              hidden
              accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime,.mp4,.mov,.webm"
              onChange={(e) => {
                uploadMedia(page, e.target.files[0])
                e.target.value = ''
              }}
            />
          </label>
          {hasMedia && (
            <button type="button" className="abtn" onClick={() => patchMedia(page.id, { type: 'none', url: '', path: '' })}>
              Remove
            </button>
          )}
        </div>
        <p className="note">
          Photos are resized automatically. Videos: MP4 (H.264) plays everywhere, up to {MAX_UPLOAD_MB} MB. Videos start muted and
          visitors can unmute them.
        </p>
        <Field label="Or paste a direct link" hint="A link to the file itself (.jpg, .png, .webp, .mp4, .webm). YouTube and Spotify links do not work.">
          <input
            type="url"
            placeholder="https://example.com/clip.mp4"
            value={page.media.url}
            onChange={(e) => {
              const url = e.target.value.trim()
              patchMedia(page.id, url ? { url, path: '', type: detectMediaType(url) } : { url: '', path: '', type: 'none' })
            }}
          />
        </Field>
        {page.media.url && !isHttpUrl(page.media.url) && <p className="err">The link must start with https://</p>}
        {hasMedia && (
          <div className="grid2">
            <Field label="File type">
              <select value={page.media.type} onChange={(e) => patchMedia(page.id, { type: e.target.value })}>
                <option value="image">Photo</option>
                <option value="video">Video</option>
              </select>
            </Field>
            <Field label="How it is shown">
              <select value={page.media.style} onChange={(e) => patchMedia(page.id, { style: e.target.value })}>
                {MEDIA_STYLES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}
        {hasMedia && (
          <Field label="Caption (optional)">
            <input value={page.media.caption} onChange={(e) => patchMedia(page.id, { caption: e.target.value })} />
          </Field>
        )}
      </div>
      )}

      <div className="card">
        <h2>Music for this page</h2>
        {page.audio.url ? (
          <audio controls src={page.audio.url} preload="none" />
        ) : (
          <p className="note">
            {page.audio.silent
              ? 'The music fades out when visitors reach this page.'
              : 'No track here, so the music from the previous page keeps playing.'}
          </p>
        )}
        <div className="row">
          <label className="abtn primary">
            Upload music
            <input
              type="file"
              hidden
              accept="audio/mpeg,audio/mp4,audio/aac,audio/wav,audio/ogg,.mp3,.m4a,.aac,.wav,.ogg"
              onChange={(e) => {
                uploadAudio(page, e.target.files[0])
                e.target.value = ''
              }}
            />
          </label>
          {page.audio.url && (
            <button type="button" className="abtn" onClick={() => patchAudio(page.id, { url: '', path: '' })}>
              Remove
            </button>
          )}
        </div>
        <Field label="Or paste a direct audio link" hint="A link to an .mp3, .m4a or .ogg file that allows hotlinking.">
          <input
            type="url"
            placeholder="https://example.com/song.mp3"
            value={page.audio.url}
            onChange={(e) => patchAudio(page.id, { url: e.target.value.trim(), path: '', silent: false })}
          />
        </Field>
        <div className="grid2">
          <Field label="Song title (shown in the player)">
            <input value={page.audio.title} onChange={(e) => patchAudio(page.id, { title: e.target.value })} />
          </Field>
          <Field label="Artist">
            <input value={page.audio.artist} onChange={(e) => patchAudio(page.id, { artist: e.target.value })} />
          </Field>
        </div>
        <Slider label="Volume" value={page.audio.volume} min={0} max={1} step={0.05} onChange={(v) => patchAudio(page.id, { volume: v })} />
        {!page.audio.url && (
          <Check checked={page.audio.silent} onChange={(v) => patchAudio(page.id, { silent: v })}>
            Fade the music out on this page
          </Check>
        )}
        <p className="note">Only use music you have the right to use.</p>
      </div>
    </div>
  )

  const settingsForm = (
    <div className="adm-form">
      <div className="card">
        <h2>Final question slide</h2>
        <Check checked={c.settings.finaleEnabled} onChange={(v) => patchSettings({ finaleEnabled: v })}>
          Add the closing question slide (Yes / No, then a 1 to 10 rating) as the very last slide
        </Check>
        <Field label="Question" hint="The No button runs away; only Yes continues.">
          <input value={c.settings.finaleQuestion} onChange={(e) => patchSettings({ finaleQuestion: e.target.value })} />
        </Field>
        <Field label="Rating prompt">
          <input value={c.settings.finaleRating} onChange={(e) => patchSettings({ finaleRating: e.target.value })} />
        </Field>
        <Field label="Thank-you message" hint="{rating} becomes the chosen number. Ratings are kept in the visitor's browser (see rating.js to send them to a backend).">
          <input value={c.settings.finaleThanks} onChange={(e) => patchSettings({ finaleThanks: e.target.value })} />
        </Field>
      </div>

      <div className="card">
        <h2>General</h2>
        <Field label="Site title" hint="Shown in the browser tab and at the top of the story.">
          <input value={c.settings.siteTitle} onChange={(e) => patchSettings({ siteTitle: e.target.value })} />
        </Field>
        <Field label="Together since" hint="Used by the {days} placeholder in any text.">
          <input type="date" value={c.settings.startDate} onChange={(e) => patchSettings({ startDate: e.target.value })} />
        </Field>
        <Field label="Opening screen line">
          <input value={c.settings.gateLine} onChange={(e) => patchSettings({ gateLine: e.target.value })} />
        </Field>
        <Field label="Opening screen button">
          <input value={c.settings.gateButton} onChange={(e) => patchSettings({ gateButton: e.target.value })} />
        </Field>
        <Check checked={c.settings.autoAdvance} onChange={(v) => patchSettings({ autoAdvance: v })}>
          Move to the next page automatically
        </Check>
        <Check checked={c.settings.photoFx} onChange={(v) => patchSettings({ photoFx: v })}>
          Interactive photos (hover tilt, lift and spotlight on desktop)
        </Check>
        <Slider
          label="Music crossfade between pages"
          value={c.settings.crossfade}
          min={0}
          max={6}
          step={0.1}
          unit=" s"
          onChange={(v) => patchSettings({ crossfade: v })}
        />
      </div>
      <div className="card">
        <h2>Snow</h2>
        <Check checked={c.settings.snow.enabled} onChange={(v) => patchSnow({ enabled: v })}>
          Show falling snow
        </Check>
        <Slider label="Amount" value={c.settings.snow.density} min={0.1} max={3} step={0.1} onChange={(v) => patchSnow({ density: v })} />
        <Slider label="Fall speed" value={c.settings.snow.speed} min={0.2} max={4} step={0.1} onChange={(v) => patchSnow({ speed: v })} />
        <Slider label="Flake size" value={c.settings.snow.size} min={0.4} max={3} step={0.1} onChange={(v) => patchSnow({ size: v })} />
        <Slider label="Wind" value={c.settings.snow.wind} min={0} max={4} step={0.1} onChange={(v) => patchSnow({ wind: v })} />
        <Field label="Snow color">
          <input type="color" value={c.settings.snow.color} onChange={(e) => patchSnow({ color: e.target.value })} />
        </Field>
        <Check checked={c.settings.snow.sparkle} onChange={(v) => patchSnow({ sparkle: v })}>
          Gold sparkles among the flakes
        </Check>
        <Check checked={c.settings.snow.interactive} onChange={(v) => patchSnow({ interactive: v })}>
          Snow reacts to touch and the pointer
        </Check>
      </div>
    </div>
  )

  const backupForm = (
    <div className="adm-form">
      <div className="card">
        <h2>Backup</h2>
        <div className="row">
          <button type="button" className="abtn" onClick={exportBackup}>
            Download backup
          </button>
          <label className="abtn">
            Restore backup
            <input
              type="file"
              hidden
              accept="application/json"
              onChange={(e) => {
                importBackup(e.target.files[0])
                e.target.value = ''
              }}
            />
          </label>
        </div>
        <p className="note">
          The backup stores all text, order, settings and the links to your photos, videos and songs, which stay in Supabase
          Storage. Restoring only changes the draft until you press Publish.
        </p>
      </div>
    </div>
  )

  return (
    <div className="adm">
      <header className="adm-top">
        <h1>{c.settings.siteTitle} &middot; Editor</h1>
        <span className={'state ' + status}>{statusText}</span>
        <div className="row">
          <div className="tabs" role="tablist">
            {['pages', 'settings', 'backup'].map((t) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
                {t === 'pages' ? 'Pages' : t === 'settings' ? 'Settings' : 'Backup'}
              </button>
            ))}
          </div>
          <div className="modeswitch" role="group" aria-label="Mode">
            <button type="button" className="on" aria-pressed="true">
              Edit
            </button>
            <button type="button" aria-pressed="false" onClick={() => setPreview(true)} title="See the interactive visitor view">
              View
            </button>
          </div>
          <button type="button" className="abtn primary" onClick={publish} disabled={!!busy}>
            Publish
          </button>
          <button type="button" className="abtn" onClick={() => supabase.auth.signOut()}>
            Sign out
          </button>
        </div>
      </header>
      {(msg || busy) && (
        <div className="toast" role="status">
          {busy || msg}
        </div>
      )}
      <div className={'adm-grid' + (tab === 'pages' ? '' : ' nolist')}>
        {tab === 'pages' ? pageList : null}
        {tab === 'pages' ? pageForm : tab === 'settings' ? settingsForm : backupForm}
        <aside className="adm-prev">
          <div className="phone">
            <Experience embedded content={c} focusId={tab === 'pages' ? page.id : c.pages[0].id} demoKey={demoKey} />
          </div>
          <button type="button" className="abtn sm" onClick={() => setDemoKey((k) => k + 1)}>
            &#9654; Play animation
          </button>
          <p className="note">
            Edit mode: arrange, resize, upload and choose animations. Press View (top right) to try the clean, interactive visitor
            experience with music and video.
          </p>
        </aside>
      </div>
    </div>
  )
}

export default function Admin() {
  const [session, setSession] = useState(undefined) // undefined = still checking

  useEffect(() => {
    if (!supabase) return undefined
    supabase.auth
      .getSession()
      .then(({ data }) => setSession(data.session))
      .catch(() => setSession(null))
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (!supabase) {
    return (
      <div className="adm">
        <div className="loading">
          <h1>Supabase is not connected</h1>
          <p>
            {!supabaseInfo.urlGiven
              ? 'VITE_SUPABASE_URL is empty.'
              : !supabaseInfo.host
                ? 'VITE_SUPABASE_URL is not a valid address. It must look like https://xxxx.supabase.co'
                : 'VITE_SUPABASE_URL looks fine.'}
          </p>
          <p>{supabaseInfo.keyGiven ? 'VITE_SUPABASE_ANON_KEY is set.' : 'VITE_SUPABASE_ANON_KEY is empty.'}</p>
          <p>Fix them in Vercel (Settings, Environment Variables), then Redeploy.</p>
        </div>
      </div>
    )
  }
  if (session === undefined) return null
  return session ? <Editor /> : <Login />
}
