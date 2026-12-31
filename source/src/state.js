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

// The site writes visitors/<browser> once per siteVisit, with a server
// timestamp. Page presence and account heartbeats are not visit events.
// Keep counts per millisecond so simultaneous visits remain distinct.
export function sessions(data, previous, now) {
  if (data!==null && (typeof data!=='object' || Array.isArray(data))) throw Error()
  const recent=Object.fromEntries(Object.entries(previous?.recent || {}).filter(([time])=>now-time<150000))
  const counts={}, fresh=[]
  for(const [id,time] of Object.entries(data || {})){
    if(!/^[a-z0-9]{12}$/.test(id) || !Number.isSafeInteger(time) || Math.abs(now-time)>=150000) continue
    counts[time]=(counts[time] || 0)+1
    if(previous && now-previous.checked<150000 && counts[time]>(recent[time] || 0)) fresh.push(time)
  }
  for(const [time,n] of Object.entries(counts)) recent[time]=Math.max(recent[time] || 0,n)
  return {fresh,snapshot:{recent,checked:now}}
}

export function quiet(p, date) {
  const t = date.getHours()*60 + date.getMinutes()
  const minutes = s => Number(s.slice(0,2))*60 + Number(s.slice(3))
  const a = minutes(p.start), b = minutes(p.end)
  return p.quiet && (a < b ? t >= a && t < b : t >= a || t < b)
}

// whoOnline is keyed by account. Its timestamp is rewritten on each heartbeat.
// Store only hashed IDs and recent observation times, never a username history.
export async function onlineAccounts(value){
  if(value !== null && (!value || Array.isArray(value) || typeof value!=='object')) throw Error()
  const rows=Object.entries(value || {}).filter(([,v])=>
    typeof v?.n==='string' && /^[a-z0-9_]{3,14}$/i.test(v.n) && Number.isFinite(v.t))
  return Promise.all(rows.map(async ([uid,v])=>{
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(uid))
    return {id:Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join(''),name:v.n,time:v.t}
  }))
}

export function accountChanges(previous,accounts,now){
  const recent=new Map((previous?.seen || []).filter(([,last])=>last===previous.checked || now-last<=20000))
  const fresh=[]
  const baseline=!previous || now-previous.checked>=150000
  for(const account of accounts){
    if(Math.abs(now-account.time)>=150000) continue
    if(!baseline && !recent.has(account.id)) fresh.push(account)
    recent.set(account.id,now)
  }
  return {fresh,snapshot:{checked:now,seen:[...recent]}}
}

export function localTime(time){
  return new Date(time).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit',second:'2-digit'})
}
