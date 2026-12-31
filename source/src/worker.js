import {phoneAlerts} from './phone.js'
import '../../Jaxxed/updates.js'
import { initializeApp } from 'firebase/app'
import { initializeAuth, indexedDBLocalPersistence, signInWithEmailAndPassword, signOut } from 'firebase/auth/web-extension'
import { traffic, questions, sessions, quiet, onlineAccounts, accountChanges, localTime } from './state.js'

const auth = initializeAuth(initializeApp({
  apiKey:'AIzaSyC7_n5f5x1a1bz8Cko_3E7nzhX4sBp362w',
  projectId:'jaxxedarchive',
  appId:'1:495939418727:web:32a574d4b492647ee8f2c2'
}), {persistence:indexedDBLocalPersistence})
const owner = 'NuyMrQIZfeMc0x1mk3eY8CwZsHa2'
const defaults = {online:true, ai:true, sound:true, badge:true, quiet:false, start:'22:00', end:'08:00', minimum:1}
const db = chrome.storage.local

async function read(url, options={}) {
  const r = await fetch(url, {...options, cache:'no-store', credentials:'omit', redirect:'error', signal:AbortSignal.timeout(12000)})
  if (!r.ok) throw Error(String(r.status))
  return r.json()
}

async function inbox(user) {
  const token = await user.getIdToken()
  const result = await read('https://jaxxedarchive.pages.dev/api/ai?action=inbox', {
    method:'POST', headers:{Authorization:'Bearer '+token,'Content-Type':'text/plain'}, body:'{}'
  })
  return questions(result.chats)
}

async function notify(id,title,message,sound) {
  // Start a fresh banner while keeping only the latest alert per category.
  await chrome.notifications.clear(id)
  return chrome.notifications.create(id,{type:'basic',iconUrl:'icon.png',title,message,priority:2,requireInteraction:true,silent:!sound})
}

async function readOnline(user) {
  const token=await user.getIdToken()
  const data=await read('https://jaxxedarchive-default-rtdb.firebaseio.com/whoOnline.json?auth='+encodeURIComponent(token))
  return onlineAccounts(data)
}

async function check() {
  await auth.authStateReady()
  const {prefs:p=defaults, status:old={}} = await db.get(['prefs','status'])
  const user = auth.currentUser
  const connected = user?.uid === owner
  const named=connected && p.online
  const [site, ai, accounts, visits] = await Promise.allSettled([
    read('https://jaxxedarchive-default-rtdb.firebaseio.com/presence.json').then(traffic),
    connected && p.ai ? inbox(user) : null,
    named ? readOnline(user) : null,
    p.online ? read('https://jaxxedarchive-default-rtdb.firebaseio.com/visitors.json') : null
  ])
  const now = Date.now()
  const status = {...old,connected,checked:now, trafficError:site.status==='rejected',
    aiError:ai.status==='rejected', blocked:await chrome.notifications.getPermissionLevel() !== 'granted'}
  const alerts = []
  status.namesError=accounts.status==='rejected'
  if(!named) delete status.accounts
  delete status.samples
  if(!status.trafficError) Object.assign(status,site.value)
  status.visitError=visits.status==='rejected'
  if(!p.online) delete status.sessions
  if(p.online && !status.trafficError && !status.visitError){
    const {fresh,snapshot}=sessions(visits.value,old.sessions,now)
    status.sessions=snapshot
    let matches=[]
    if(named && !status.namesError){
      let changes=accountChanges(old.accounts,accounts.value,now)
      if(fresh.length && !changes.fresh.length && old.accounts){
        await new Promise(resolve=>setTimeout(resolve,1200))
        try { changes=accountChanges(old.accounts,await readOnline(user),Date.now()) } catch {}
      }
      status.accounts=changes.snapshot
      matches=changes.fresh
    }
    // The visitor and account feeds have no shared ID. Only attach a name
    // when one new account and one visit arrive together.
    if(fresh.length && status.total>=p.minimum){
      const account=fresh.length===1 && matches.length===1 && Math.abs(matches[0].time-fresh[0])<20000 ? matches[0] : null
      const title=account ? account.name+' came online' : fresh.length===1 ? 'Someone came online' : fresh.length+' visitors came online'
      alerts.push([account?'account-'+account.id:'traffic',title,
        'First seen at '+localTime(Math.max(...fresh))+' · '+status.total+' online on Jaxxed'])
    }
  }
  if (ai.value) {
    const previous = new Set(old.keys || [])
    const fresh = ai.value.filter(k => !previous.has(k)).length
    // Include pending questions on first sign-in so they aren't overlooked.
    if (fresh) alerts.push(['chat','Jaxxed AI',fresh+' new '+(fresh===1?'question':'questions')+' · '+ai.value.length+' waiting'])
    status.keys = ai.value
  } else if (!connected || !p.ai) delete status.keys

  const allowed=!quiet(p,new Date(now))
  if (allowed && !status.blocked) {
    for (const args of alerts) {
      try { await notify(...args,p.sound) } catch { status.blocked=true }
    }
  }
  await db.set({status,prefs:p})
  if(allowed && alerts.length){
    const events=alerts.map(([id,title,text])=>({
      kind:id==='chat'?'ai':'online',
      name:id.startsWith('account-')?title.replace(/ came online$/,''):'',
      text
    }))
    await phoneAlerts(events,'Jaxxed Admin').catch(()=>{})
  }
  const pending = !status.aiError && status.keys?.length
  await chrome.action.setBadgeBackgroundColor({color:pending?'#7842cb':'#126851'})
  await chrome.action.setBadgeText({text:p.badge ? pending ? String(pending) : status.trafficError ? '?' : String(status.total) : ''})
}

async function handle(m) {
  await auth.authStateReady()
  if (m.type==='phoneTest') return phoneAlerts([],'Jaxxed Admin',true)
  if (m.type==='login') {
    const email = m.name.trim().toLowerCase()+'@players.inkriot.example'
    const {user} = await signInWithEmailAndPassword(auth,email,m.password)
    if (user.uid !== owner) {
      await signOut(auth)
      return 'Only the site owner can connect admin alerts.'
    }
    const {prefs=defaults} = await db.get('prefs')
    await db.set({prefs:{...prefs,ai:true}})
  }
  if (m.type==='logout') {
    await signOut(auth)
    await chrome.notifications.clear('chat')
    const active=await chrome.notifications.getAll()
    await Promise.all(Object.keys(active).filter(id=>id.startsWith('account-')).map(id=>chrome.notifications.clear(id)))
    await db.remove('status')
  }
  if (m.type==='save') await db.set({prefs:m.prefs})
  if (m.type==='test') {
    const {prefs=defaults} = await db.get('prefs')
    await notify('test','Jaxxed Admin Alerts','Desktop notifications are working.',prefs.sound)
    return 'Test sent. Check your system notification settings if hidden.'
  }
  await check()
}

// Serialize checks, settings and sign-out so stale results cannot overwrite a newer session.
let queue = Promise.resolve()
function run(m) {
  queue = queue.then(()=>handle(m)).catch(e => {
    if (m.type==='login') return e.code==='auth/too-many-requests' ? 'Too many attempts. Try again later.' : 'Sign-in failed. Check your username, password and connection.'
    return 'Unable to complete this action. Check your connection and Chrome permissions.'
  })
  return queue
}
// A popup refresh, alarm and startup can coincide. Share the in-flight read.
const intervalMs = 10_000
let pending, timer, due = 0
function refresh(){
  if (!pending) {
    clearTimeout(timer)
    due = Date.now() + intervalMs
    pending = run({type:'check'}).finally(()=>{
      pending = undefined
      timer = setTimeout(refresh, Math.max(0, due - Date.now()))
    })
  }
  return pending
}
async function ensureAlarm(){
  const alarm = await chrome.alarms.get('check')
  if (alarm?.periodInMinutes !== 0.5)
    await chrome.alarms.create('check',{periodInMinutes:0.5})
}
async function start(){
  await ensureAlarm()
  return refresh()
}
chrome.runtime.onInstalled.addListener(start)
chrome.runtime.onStartup.addListener(start)
chrome.alarms.onAlarm.addListener(a=>{ if(a.name==='check' && Date.now()>=due) return refresh() })
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
  if (sender.url !== chrome.runtime.getURL('popup.html')) return
  const action = m.type==='open' ? start() : m.type==='refresh' ? refresh() : run(m)
  action.then(result=>reply(result || ''),()=>reply('Could not schedule automatic checks.'))
  return true
})
chrome.notifications.onClicked.addListener(id=>{
  chrome.notifications.clear(id)
  if (id!=='test') {
    const url='https://jaxxedarchive.com/'
    chrome.tabs.create({url}).catch(()=>chrome.windows.create({url})).catch(()=>{})
  }
})
