import './updates.js'
import {order,initial,key,deliveryKey,inspectPage,resolveStage} from './stage.js'
const db=chrome.storage.local
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const minutes=5
async function alert(id,message) {
  if (await chrome.notifications.getPermissionLevel()!=='granted') throw Error()
  // Give every event a fresh ID so repeated tests aren't treated as updates.
  await chrome.notifications.create(id+'-'+crypto.randomUUID(),{
    type:'basic',iconUrl:'box.png',title:'Wooting 80HE+',message,
    priority:2, requireInteraction:true, silent:false
  })
}

const session=chrome.storage.session
function matches(url){
  if(!url) return false
  const u=new URL(url), target=new URL(order)
  return u.origin===target.origin && u.pathname===target.pathname &&
    u.searchParams.get('order_nr')===target.searchParams.get('order_nr')
}

// Serialize lifecycle events with scans so simultaneous close/start/alarm
// events cannot start two monitors or double-send the same change.
let work=Promise.resolve()
function run(task){
  const result=work.then(task)
  work=result.catch(()=>{})
  return result
}

async function watch(reason,id){
  const {paused}=await db.get('paused')
  if(paused && reason!=='open') return
  const {watchId}=await session.get('watchId')
  if(id!=null && watchId!==id) return
  let tab=watchId!=null ? await chrome.tabs.get(watchId).catch(()=>null) : null
  if(tab && tab.status==='loading' && reason!=='open') return
  // Sign-in redirects can leave the order route. Keep the same tab
  // until it returns or is closed instead of opening a redirect loop.
  if(tab && !matches(tab.url) && reason!=='open') return update([])
  if(!tab){
    const tabs=await chrome.tabs.query({pinned:true,url:'https://hub.wooting.io/order/view*'})
    tab=tabs.find(t=>!t.incognito && matches(t.url))
    if(!tab){
      const windows=await chrome.windows.getAll({windowTypes:['normal']})
      const win=windows.find(w=>!w.incognito)
      if(!win) return
      tab=await chrome.tabs.create({windowId:win.id,url:order,pinned:!paused,active:reason==='open'})
    }
    if(!paused) await session.set({watchId:tab.id})
  }
  if(reason==='open'){
    await chrome.tabs.update(tab.id,{active:true})
    await chrome.windows.update(tab.windowId,{focused:true})
    return
  }
  if(!tab.pinned || tab.autoDiscardable) await chrome.tabs.update(tab.id,{pinned:true,autoDiscardable:false})
  if(tab.discarded){await chrome.tabs.reload(tab.id);return}
  if(tab.status!=='complete' || !matches(tab.url)) return
  // Recover the observer after an unpacked extension update.
  if(reason==='start' || watchId!==tab.id)
    await chrome.scripting.executeScript({target:{tabId:tab.id},files:['reader.js']})
  const read=async()=> (await chrome.scripting.executeScript({target:{tabId:tab.id},func:inspectPage,args:[order]}))[0]?.result
  const rows=await read()
  if(Array.isArray(rows) && rows.length){
    await wait(500)
    if(JSON.stringify(await read())!==JSON.stringify(rows)) return
  }
  await update(rows)
  // Only refresh a confirmed order in the background. Never disturb a
  // queue, login, loading screen or the user's active order controls.
  if(reason==='alarm' && resolveStage(rows)){
    const latest=await chrome.tabs.get(tab.id)
    if(!latest.active && latest.status==='complete' && matches(latest.url))
      await chrome.tabs.reload(tab.id)
  }
}

async function update(rows){
  const {state={history:[]}}=await db.get('state')
  if(state.version!==3){
    state.history=state.history.filter(item=>!/^place order on hold$/i.test(item.text))
    delete state.pending
    delete state.style
    delete state.choices
    state.version=3
    await chrome.notifications.clear('shipment')
  }
  const result={rows,queue:rows?.queue,transition:!!rows?.loading}
  if(result.queue || result.transition){
    if(result.queue) await session.set({room:{queue:result.queue}})
    await db.set({state:{...state,queued:result.queue || null,transition:result.transition,checked:Date.now(),failed:false}})
    await chrome.action.setBadgeText({text:result.queue?'Q':''})
    return
  }
  await session.remove(['room'])
  delete state.queued
  delete state.transition
  const events=[]
  const current=resolveStage(result.rows)
  state.checked=Date.now()
  state.unavailable=!!result.unavailable
  if(current) {
    const previous=state.history[0]?.text || initial
    if(!state.history.length || key(previous)!==key(current.text)){
      state.history.unshift({text:current.text,time:state.checked})
      state.history.length=Math.min(state.history.length,30)
      if(key(previous)!==key(current.text)){
        state.pending=current.text
        events.push({kind:'stage',text:'Current stage: '+current.text})
      }
    }
    state.failed=false
  } else {
    // Use the badge for failed reads, never a desktop shipment alert.
    state.failed=true
  }
  const delivery=result.rows?.[0]?.delivery
  state.deliveryFresh=false
  if(typeof delivery==='string' && delivery.trim() && delivery.length<=80){
    state.deliveries ??= []
    const old=state.deliveries[0]?.text
    if(!old || deliveryKey(old)!==deliveryKey(delivery)){
      state.deliveries.unshift({text:delivery,time:state.checked})
      state.deliveries.length=Math.min(state.deliveries.length,30)
      if(old){
        state.deliveryPending='Estimated delivery changed from '+old+' to '+delivery
        events.push({kind:'delivery',text:state.deliveryPending})
      }
    }
    state.deliveryFresh=true
  }
  if(state.deliveryPending){
    try { await alert('delivery',state.deliveryPending); delete state.deliveryPending } catch {}
  }
  if(state.pending){
    try { await alert('shipment',state.pending); delete state.pending } catch {}
  }
  await db.set({state})
  if(events.length) await phoneAlerts(events,'Wooting 80HE+').catch(()=>{})
  await chrome.action.setBadgeBackgroundColor({color:'#ffbf42'})
  await chrome.action.setBadgeText({text:state.failed||state.pending||state.deliveryPending?'!':''})
}
async function start(){
  await chrome.alarms.create('shipment',{periodInMinutes:minutes})
  await watch('start')
}
chrome.tabs.onRemoved.addListener((id,info)=>run(async()=>{
  if((await session.get('watchId')).watchId!==id) return
  await session.remove(['watchId','room'])
  if(!info.isWindowClosing) await watch('closed')
  else if((await chrome.windows.getAll({windowTypes:['normal']})).some(w=>!w.incognito)) await watch('closed')
}))
chrome.windows.onCreated.addListener(win=>{
  if(win.type==='normal' && !win.incognito) return run(()=>watch('window'))
})
chrome.tabs.onUpdated.addListener((id,change,tab)=>{
  if(change.status==='complete' && (tab.pinned || matches(tab.url))) return run(()=>watch('page',id))
})
chrome.runtime.onInstalled.addListener(()=>run(start))
chrome.runtime.onStartup.addListener(()=>run(start))
chrome.alarms.onAlarm.addListener(a=>{if(a.name==='shipment') return run(()=>watch('alarm'))})
chrome.notifications.onClicked.addListener(id=>chrome.notifications.clear(id))
chrome.runtime.onMessage.addListener((m,s,reply)=>{
  if(m.type==='stageVisible' && s.frameId===0 && s.tab && matches(s.url)){
    run(()=>watch('page',s.tab.id)).then(()=>reply(true),()=>reply(false))
    return true
  }
  if(s.url!==chrome.runtime.getURL('popup.html')) return
  if(m.type==='phoneTest'){
    phoneAlerts([],'Wooting 80HE+',true).then(reply,()=>reply('Phone test failed.'))
    return true
  }
  run(async()=>{
    if(m.type==='test') return alert('test','Test alert · Shipment Watch is ready.')
    if(m.type==='open') return watch('open')
    if(m.type==='mode'){
      const paused=m.enabled!==true
      await db.set({paused})
      if(paused){
        await session.remove(['room'])
        await chrome.action.setBadgeText({text:''})
        return
      }
      return start()
    }
    if(m.type==='check') await watch('manual')
  }).then(()=>reply(true),()=>reply(false))
  return true
})

// Shared ntfy code generated by source/sync-phone.js
// Only send explicitly selected event summaries to the loopback companion, which publishes only to ntfy.sh.
// No order links, authentication data, chat content or account IDs.
async function phoneAlerts(events, app, test=false, now=new Date()){
  const {phone:p}=await chrome.storage.local.get('phone')
  if(!p?.enabled || !/^[A-Za-z0-9_-]{1,64}$/.test(p.topic || '')) return 'Enable phone alerts and save a valid topic first.'
  if(!test && p.quiet){
    const t=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0')
    if(p.start<p.end ? t>=p.start && t<p.end : t>=p.start || t<p.end) return
  }
  const lines=[]
  for(const event of events){
    if(!p[event.kind]) continue
    if(event.kind==='online'){
      const label=p.names && event.name ? event.name+' came online' : 'Someone came online'
      lines.push(label+' · '+event.text)
    }else if(['ai','stage','delivery'].includes(event.kind)){
      lines.push(event.text)
    }
  }
  if(!test && !lines.length) return
  const message=test?'Phone alerts are connected.':lines.join('\n').slice(0,900)
  const title=app+(test?' · Test alert':'')
  let result
  try{
    const response=await fetch('http://127.0.0.1:47826/v1/alert',{
      method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(14000),
      body:JSON.stringify({topic:p.topic,title,message,priority:p.high?4:3})
    })
    if(response.status===502) result='Phone Relay could not confirm delivery to ntfy.sh. Check your PC connection.'
    else if(response.status===429) result='Phone alert rate limit reached. Try again later.'
    else if(!response.ok) result='Phone alert rejected (HTTP '+response.status+'). Check the topic.'
    else if(!(await response.json()).id) result='ntfy did not confirm the alert.'
  }catch(error){
    result=error.name==='TimeoutError'?'Phone Relay timed out. Check ntfy before retrying.':
      'Cannot connect to Phone Relay. Start Phone Relay.exe on this PC and allow local access if Chrome asks.'
  }
  await chrome.storage.local.set({phoneResult:{time:Date.now(),error:result || ''}})
  return result || 'Accepted by ntfy. Check your iPhone.'
}
