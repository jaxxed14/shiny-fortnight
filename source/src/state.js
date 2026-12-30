export function traffic(value) {
  if (value !== null && (typeof value !== 'object' || Array.isArray(value))) throw Error()
  const counts = new Map()
  let total = 0
  for (const [page, clients] of Object.entries(value || {})) {
    if (!clients || typeof clients !== 'object') continue
    const name = page === 'Duel Chess' ? 'Chess' : page
    const n = Object.keys(clients).length
    total += n
    if (n) counts.set(name, (counts.get(name) || 0) + n)
  }
  return {total, pages: [...counts].sort((a,b) => b[1]-a[1])}
}

// Store opaque fingerprints only. A new question can replace one in the same thread.
export async function questions(chats) {
  if (!Array.isArray(chats)) throw Error()
  return Promise.all(chats.map(async ({uid,chat,id}) => {
    if (uid == null || chat == null || id == null) throw Error()
    const key = new TextEncoder().encode(JSON.stringify([uid,chat,id]))
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', key))).join('.')
  }))
}

export function arrivals(previous, current, now) {
  const recent = (previous.samples || []).filter(s => now - s.time < 20000)
  const increased = previous.total != null && current.total > previous.total &&
    recent.every(s => current.total > s.count)
  recent.push({time:now, count:current.total})
  return {increased, samples:recent}
}

export function quiet(p, date) {
  const t = date.getHours()*60 + date.getMinutes()
  const minutes = s => Number(s.slice(0,2))*60 + Number(s.slice(3))
  const a = minutes(p.start), b = minutes(p.end)
  return p.quiet && (a < b ? t >= a && t < b : t >= a || t < b)
}
