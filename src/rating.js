// Saves the rating from the final slide.
// 1. It is kept in localStorage (the latest entry, plus a short history).
// 2. A "winter:rating" event is fired on window.
// 3. If ratingHooks.onSubmit is set, it is awaited with the entry. This is the place to connect a
//    backend, for example in main.jsx:
//      ratingHooks.onSubmit = (entry) => supabase.from('ratings').insert(entry)
export const RATING_KEY = 'winter-experience:rating'
export const ratingHooks = { onSubmit: null }

export async function submitRating(entry) {
  try {
    const all = JSON.parse(localStorage.getItem(RATING_KEY + ':all') || '[]')
    all.push(entry)
    localStorage.setItem(RATING_KEY + ':all', JSON.stringify(all.slice(-50)))
    localStorage.setItem(RATING_KEY, JSON.stringify(entry))
  } catch (err) {
    /* storage can be blocked (private mode); the rating still counts for this visit */
  }
  try {
    window.dispatchEvent(new CustomEvent('winter:rating', { detail: entry }))
  } catch (err) {
    /* ignore */
  }
  if (typeof ratingHooks.onSubmit === 'function') {
    try {
      await ratingHooks.onSubmit(entry)
    } catch (err) {
      console.warn('Rating hook failed', err)
    }
  }
  return entry
}
