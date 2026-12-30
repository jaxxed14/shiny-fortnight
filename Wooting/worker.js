import './updates.js'
import {order,initial,key,deliveryKey,inspectPage,resolveStage} from './stage.js'
const db=chrome.storage.local
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const minutes=5
let running
async function alert(id,message) {
  if (await chrome.notifications.getPermissionLevel()!=='granted') throw Error()
  // Give every event a fresh ID so repeated tests aren't treated as updates.
  await chrome.notifications.create(id+'-'+crypto.randomUUID(),{
    type:'basic',iconUrl:'box.png',title:'Wooting 80HE+',message,
    priority:2, requireInteraction:true, silent:false
  })
}

// A queued check spans service-worker restarts. The session contains only the
// waiting room details and the ID of a tab we created (if explicitly enabled).
const session = chrome.storage.session
chrome.tabs.onActivated.addListener(async ({tabId})=>{
  const {room}=await session.get('room')
  if(room?.id===tabId) await session.set({claimed:tabId})
  if(room) await check('refresh',tabId)
})

async function scanTab(room){
  const {id}=room || await chrome.tabs.create({url:order,active:false})
  let claimed=false,keep=false
  const protect=info=>{if(info.tabId===id) claimed=true}
  chrome.tabs.onActivated.addListener(protect)
  try {
    let last,loaded=false
    for(let i=0;i<22;i++){
      await wait(1000)
      const tab=await chrome.tabs.get(id)
      if(tab.status!=='complete') continue
      if(tab.url!==order && !tab.url?.startsWith(order+'&')) {
        claimed=true
        return {}
      }
      const [result]=await chrome.scripting.executeScript({target:{tabId:id},func:inspectPage,args:[order]})
      const rows=result.result
      if(rows?.queue){
        keep=true
        return {queue:rows.queue,id}
      }
      if(!Array.isArray(rows)) continue
      loaded=true
      const snapshot=JSON.stringify(rows)
      if(rows.length && last===snapshot) return {rows}
      last=snapshot
    }
    if(room && !loaded){
      keep=true
      return {transition:true,id}
    }
    return {}
  } finally {
    chrome.tabs.onActivated.removeListener(protect)
    if(keep && claimed) await session.set({claimed:id})
    if(!keep){
      const tab=await chrome.tabs.get(id).catch(()=>null)
      const saved=await session.get('claimed')
      if(tab?.url===order && !tab.active && !claimed && !tab.pinned && saved.claimed!==id)
        await chrome.tabs.remove(id).catch(()=>{})
    }
  }
}

async function hiddenScan(room) {
  const contexts=await chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT']})
  if(!contexts.length) await chrome.offscreen.createDocument({
    url:'hidden.html',reasons:['DOM_SCRAPING'],
    justification:'Read the shipment stage and preserve the waiting room without opening a tab.'
  })
  let keep=false
  try {
    const rows=await chrome.runtime.sendMessage({type:'scan',target:order})
    if(rows?.queue || (room && rows?.loading)){
      keep=true
      return rows.queue ? {queue:rows.queue} : {transition:true}
    }
    return {rows,unavailable:rows?.unavailable}
  } finally {
    if(!keep) await chrome.offscreen.closeDocument()
  }
}

// Read an existing order without reloading, clicking, or closing the user's tab.
async function visibleStage(tabId){
  const [tab]=tabId ? [await chrome.tabs.get(tabId)] :
    await chrome.tabs.query({active:true,lastFocusedWindow:true,url:'https://hub.wooting.io/order/view*'})
  if(!tab?.url || !tab.active) return
  const url=new URL(tab.url)
  if(url.origin!==new URL(order).origin || url.pathname!=='/order/view' ||
     url.searchParams.get('order_nr')!==new URL(order).searchParams.get('order_nr')) return
  let previous
  for(let i=0;i<8;i++){
    if(i) await wait(1000)
    const [result]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:inspectPage,args:[order]})
    const rows=result.result
    if(rows?.queue) return
    const snapshot=JSON.stringify(rows)
    if(Array.isArray(rows) && rows.length && previous===snapshot) return {rows}
    previous=snapshot
  }
}

// Retire only the background resource we own. Never close a user-opened order.
async function releaseRoom(room){
  if(!room.id){
    await chrome.offscreen.closeDocument().catch(()=>{})
    return
  }
  const tab=await chrome.tabs.get(room.id).catch(()=>null)
  const {claimed}=await session.get('claimed')
  if(tab?.url===order && !tab.active && !tab.pinned && claimed!==room.id)
    await chrome.tabs.remove(room.id).catch(()=>{})
}

async function update(source,tabId){
  const {state={history:[]},allowTab=false}=await db.get(['state','allowTab'])
  if(state.version!==3){
    state.history=state.history.filter(item=>!/^place order on hold$/i.test(item.text))
    delete state.pending
    delete state.style
    delete state.choices
    state.version=3
    await chrome.notifications.clear('shipment')
  }
  const {room}=await session.get('room')
  const scan=(room ? room.id : allowTab)?scanTab:hiddenScan
  let result
  if(source) result=await visibleStage(tabId).catch(()=>null)
  if(!result && source==='refresh') return
  if(result && room) await releaseRoom(room)
  if(!result) {
    result=await scan(room).catch(()=>({}))
    // A hidden session can still be queued after the visible order has loaded.
    if(result.queue || result.transition){
      const visible=await visibleStage().catch(()=>null)
      if(visible){
        await releaseRoom(result)
        result=visible
      }
    }
  }
  if(result.queue || result.transition){
    await session.set({room:result})
    await chrome.alarms.create('shipment',{periodInMinutes:0.5})
    await db.set({state:{...state,queued:result.queue || null,transition:!!result.transition,checked:Date.now(),failed:false,unavailable:false}})
    await chrome.action.setBadgeText({text:result.queue?'Q':''})
    return
  }
  if(room || state.queued || state.transition){
    await session.remove(['room','claimed'])
    await chrome.alarms.create('shipment',{periodInMinutes:minutes})
    delete state.queued
    delete state.transition
  }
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
function check(source,tabId){
  if(running && source) return running.then(()=>check(source,tabId))
  if(!running) running=update(source,tabId).finally(()=>{running=null})
  return running
}
async function start(){
  await chrome.alarms.create('shipment',{periodInMinutes:minutes})
  const {state}=await db.get('state')
  if(state?.queued || state?.transition || state?.version!==3 || Date.now()-state.checked>=minutes*60000) await check()
}
chrome.tabs.onUpdated.addListener((id,change,tab)=>{
  if(change.status==='complete' && tab.active && tab.url?.split('#')[0]===order)
    return check('refresh',id)
})
chrome.runtime.onInstalled.addListener(start)
chrome.runtime.onStartup.addListener(start)
chrome.alarms.onAlarm.addListener(a=>{if(a.name==='shipment') return check()})
chrome.notifications.onClicked.addListener(id=>{
  chrome.notifications.clear(id)
  // Only the popup's explicit Open order link navigates to the site.
})
chrome.runtime.onMessage.addListener((m,s,reply)=>{
  if(m.type==='stageVisible' && s.frameId===0 && s.tab?.active && s.url?.split('#')[0]===order){
    check('refresh',s.tab.id).then(()=>reply(true),()=>reply(false))
    return true
  }
  if(s.url!==chrome.runtime.getURL('popup.html')) return
  if(m.type==='phoneTest'){
    phoneAlerts([],'Wooting 80HE+',true).then(reply,()=>reply('Phone test failed.'))
    return true
  }
  async function act(){
    if(m.type==='test') return alert('test','Test alert · Shipment Watch is ready.')
    if(m.type==='mode'){await db.set({allowTab:m.enabled===true});return}
    await check('manual')
  }
  act().then(()=>reply(true),()=>reply(false))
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
