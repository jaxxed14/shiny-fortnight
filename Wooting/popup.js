import {order} from './stage.js'
const el=id=>document.getElementById(id)
const stamp=time=>new Date(time).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
el('open').href=order
async function draw(){
  const {state:s,allowTab=false}=await chrome.storage.local.get(['state','allowTab'])
  el('allowTab').checked=allowTab
  if(!s) return
  el('label').textContent=s.failed?'CHECK INCOMPLETE':'LATEST STATUS'
  el('stage').textContent=s.history[0]?.text || 'Current Stage not found'
  el('time').textContent='Last check · '+stamp(s.checked)
  el('warning').textContent=(s.pending || s.deliveryPending)?'Alert pending. Allow notifications for Chrome.':s.failed?
    'Open the order in English, refresh it, then click Check now when Current Stage appears.':''
  if(s.failed && s.unavailable) el('warning').textContent='The hidden order page did not connect. Check your Wooting sign-in or enable the temporary tab in Check settings.'
  el('check').disabled=false
  el('allowTab').disabled=!!(s.queued || s.transition)
  if(s.transition){
    el('label').textContent='WAITING FOR ORDER DETAILS'
    el('stage').textContent=s.history[0]?.text || 'Loading order…'
    el('warning').textContent='Checking the same page every 30 seconds. If you see Current Stage, click Check now.'
  }
  if(s.queued){
    const {position,estimate}=s.queued
    el('label').textContent='WOOTING WAITING ROOM'
    el('stage').textContent=position?'Queue position '+position:'Waiting for access'
    el('time').textContent=estimate?'Estimated wait · '+estimate:'Wooting will refresh automatically.'
    el('warning').textContent='Keeping your place. Leave Chrome running.'+(allowTab?' Leave the waiting tab open.':'')
  }
  const latest=s.deliveries?.[0]
  el('delivery').textContent=latest?.text || 'Waiting for first estimate'
  const stale=!s.deliveryFresh || s.queued || s.transition
  el('deliveryNote').textContent=!latest?'No estimate recorded yet':stale?
    'Last known estimate · '+stamp(latest.time):s.deliveries[1]?
    'Previously '+s.deliveries[1].text:'Watching for date changes'
  historyList('history',s.history)
  historyList('deliveries',s.deliveries || [])
}
function historyList(id,items){
  el(id).replaceChildren()
  for(const item of items){
    const li=document.createElement('li'), date=document.createElement('small')
    date.textContent=stamp(item.time)
    li.append(item.text,date)
    el(id).append(li)
  }
}
async function send(type,text){
  el('check').disabled=true
  el('notice').textContent=type==='test'?'Sending…':'Checking…'
  const ok=await chrome.runtime.sendMessage({type,text}).catch(()=>false)
  el('notice').textContent=ok?(type==='test'?'Test sent. If hidden, enable notification banners for Google Chrome in Windows Settings and check Do not disturb.':''):'Could not complete this action. Check Chrome permissions.'
  el('check').disabled=false
  await draw()
}
el('check').onclick=()=>send('check')
el('test').onclick=()=>send('test')
chrome.storage.local.onChanged.addListener(draw)
draw()

el('allowTab').onchange=async e=>{
  await chrome.runtime.sendMessage({type:'mode',enabled:e.target.checked})
  await draw()
}
