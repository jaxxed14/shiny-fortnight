const el = id => document.getElementById(id)
const prefs = el('prefs')
const login = el('login')
let initialized = false
async function render() {
  const {status:s,prefs:p} = await chrome.storage.local.get(['status','prefs'])
  if (!s || !p) return
  if (!initialized) {
    for (const [name,value] of Object.entries(p)) {
      const input = prefs.elements[name]
      if (input.type==='checkbox') input.checked=value
      else input.value=value
    }
    initialized = true
  }
  el('count').textContent = s.trafficError ? '–' : s.total
  el('waiting').textContent = s.aiError ? '–' : s.keys?.length ?? '–'
  login.hidden = s.connected
  el('logout').hidden = !s.connected
  el('status').textContent = [
    'Auto · 5s · Checked '+new Date(s.checked).toLocaleTimeString(),
    s.trafficError && 'Traffic unavailable',
    s.namesError && 'Names unavailable. Retry or reconnect.',
    s.aiError && 'Inbox unavailable. Retry or reconnect.',
    s.blocked && 'Allow Chrome notifications',
    s.connected && !p.ai && 'Inbox paused'
  ].filter(Boolean).join(' · ')
  el('pages').replaceChildren()
  if (s.trafficError || !s.pages?.length) el('pages').textContent=s.trafficError?'Check failed':'No active pages'
  else for (const [page,n] of s.pages) {
    const row=document.createElement('div')
    const number=document.createElement('strong')
    number.textContent=n
    row.append(page,number)
    el('pages').append(row)
  }
}
async function send(type,data={}) {
  document.querySelectorAll('button').forEach(b=>b.disabled=true)
  el('result').textContent='Working…'
  try {
    const result = await chrome.runtime.sendMessage({type,...data})
    el('result').textContent=result || (type==='save'?'Preferences saved.':'')
    await render()
  } catch { el('result').textContent='Reopen the extension and try again.' }
  finally { document.querySelectorAll('button').forEach(b=>b.disabled=false) }
}
login.onsubmit=e=>{
  e.preventDefault()
  const {username,password}=login.elements
  send('login',{name:username.value,password:password.value})
  password.value=''
}
prefs.onsubmit=e=>{
  e.preventDefault()
  const settings={}
  for(const input of prefs.elements) if(input.name)
    settings[input.name]=input.type==='checkbox'?input.checked:input.type==='number'?input.valueAsNumber:input.value
  send('save',{prefs:settings})
}
for (const type of ['test','logout','refresh']) el(type).onclick=()=>send(type)
chrome.storage.local.onChanged.addListener(render)
render()

// Refresh without disabling controls, clearing drafts or replacing action feedback.
let refreshing=false
async function autoRefresh(type='refresh'){
  if(refreshing || document.hidden) return
  refreshing=true
  try {
    const error=await chrome.runtime.sendMessage({type})
    if(error) el('status').textContent=error
    else await render()
  } catch {
    el('status').textContent='Refresh failed. Retrying…'
  } finally {
    refreshing=false
  }
}
autoRefresh('open')
setInterval(autoRefresh,5000)
document.addEventListener('visibilitychange',()=>autoRefresh())
