import { createRoot } from 'react-dom/client'
import { Component, useEffect, useState } from 'react'
import './styles.css'
import Experience from './Experience'
import Admin from './Admin'
import { supabase } from './supabase'
import { APP_VERSION, merge } from './content'

// Public page: loads ONLY the published ('live') row. Falls back to the built-in
// defaults when Supabase is not configured, the row is empty, or the request fails.
function Public() {
  const [content, setContent] = useState(null)

  useEffect(() => {
    let cancelled = false

    async function load() {
      if (!supabase) return merge()
      try {
        const { data } = await supabase.from('site_content').select('content').eq('id', 'live').maybeSingle()
        return merge(data && data.content)
      } catch {
        return merge()
      }
    }

    // Never leave the visitor waiting: after 5 seconds show the built-in content.
    const timeout = new Promise((resolve) => setTimeout(() => resolve(merge()), 5000))
    Promise.race([load(), timeout]).then((c) => {
      if (!cancelled) setContent(c)
    })
    return () => {
      cancelled = true
    }
  }, [])

  return content ? <Experience content={content} /> : <div className="boot">Wrapping your gift&hellip;</div>
}

// Shows the real error instead of a blank screen.
class Boundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="boot" style={{ flexDirection: 'column', gap: '1rem', padding: '2rem', textAlign: 'center' }}>
        <p>Something went wrong.</p>
        <code style={{ color: '#fff', fontSize: '.85rem', maxWidth: '40rem', whiteSpace: 'pre-wrap' }}>
          {String((this.state.error && this.state.error.message) || this.state.error)}
        </code>
        <small style={{ opacity: 0.6 }}>Version {APP_VERSION}</small>
        <button type="button" className="btn" onClick={() => location.reload()}>
          Reload
        </button>
      </div>
    )
  }
}

const isAdmin = location.pathname.startsWith('/admin')

createRoot(document.getElementById('root')).render(<Boundary>{isAdmin ? <Admin /> : <Public />}</Boundary>)
