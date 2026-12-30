import {order} from './stage.js'
const el=id=>document.getElementById(id)
const stamp=time=>new Date(time).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
// Use local calendar dates. Wooting gives a date or window, without a time of day.
function dayNumber(year,month,day){
  const time=Date.UTC(year,month,day)
  const d=new Date(time)
  return d.getUTCFullYear()===year && d.getUTCMonth()===month && d.getUTCDate()===day ? time/86400000 : NaN
}

function deliveryWindow(value,now){
  const text=value.toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g,'$1')
    .replace(/[,]/g,'').replace(/\bto\b|[–—−]/g,'-').replace(/\s+/g,' ').trim()
  const months='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
  const part=s=>{
    s=s.trim()
    const iso=s.match(/^(\d{4})[-/.](\d\d?)[-/.](\d\d?)$/)
    if(iso) return {y:+iso[1],m:+iso[2]-1,d:+iso[3]}
    const us=s.match(/^(\d\d?)\/(\d\d?)\/(\d{4})$/)
    if(us) return {y:+us[3],m:+us[1]-1,d:+us[2]}
    const y=s.match(/\b(\d{4})$/)
    if(y) s=s.slice(0,y.index).trim()
    const match=s.match(/^(?:(\d\d?)\s*([a-z]+)?|([a-z]+)\s+(\d\d?))$/)
    if(!match) return null
    const month=match[2]||match[3]
    return {y:y?+y[1]:null,m:month?months.indexOf(month.slice(0,3)):null,d:+(match[1]||match[4])}
  }
  const parts=text.match(/^\d{4}-\d\d?-\d\d?(?:\s*-\s*\d{4}-\d\d?-\d\d?)?$/)
    ? text.match(/\d{4}-\d\d?-\d\d?/g) : text.split('-')
  if(parts.length>2) return null
  const a=part(parts[0]),b=part(parts.at(-1))
  if(!a || !b) return null
  a.m??=b.m
  b.m??=a.m
  if(a.m===null || a.m<0 || b.m<0) return null
  const wrap=Number(a.m>b.m)
  a.y??=b.y ? b.y-wrap : now.getFullYear()
  b.y??=a.y+wrap
  const start=dayNumber(a.y,a.m,a.d),end=dayNumber(b.y,b.m,b.d)
  if(!(end>=start)) return null
  const today=dayNumber(now.getFullYear(),now.getMonth(),now.getDate())
  return [start-today,end-today]
}

function countdown(value,stage,now=new Date()){
  if(!value || /\b(delivered|cancelled|canceled|returned)\b/i.test(stage)) return null
  const range=deliveryWindow(value,now)
  if(!range) return null
  const [start,end]=range
  const traveling=/\b(shipped|in transit|on (?:its|the) way|out for delivery|dispatched|with (?:the )?(?:courier|carrier)|handed (?:over )?to (?:the )?(?:carrier|courier))\b/i.test(stage)
    && !/\b(?:not (?:yet )?shipped|to (?:our|the) warehouse|ready to be shipped)\b/i.test(stage)
  const phase=traveling?'On the way':'Until delivery'
  if(end<0) return ['Delivery estimate','Window passed']
  if(start<=0) return [traveling?phase:'Delivery estimate',end===0?'Today':end===1?'Today – tomorrow':'Today – '+end+' days']
  if(start===end) return [phase,start===1?'Tomorrow':start+' days']
  return [phase,start+'–'+end+' days']
}

let latestState
function highlightChange(id,previous){
  const node=el(id)
  if(!previous || previous===node.textContent || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  node.classList.add('changed')
  node.addEventListener('animationend',()=>node.classList.remove('changed'),{once:true})
}
function drawCountdown(){
  if(!latestState) return
  const s=latestState
  const result=countdown(s.deliveries?.[0]?.text,s.history[0]?.text || '')
  el('countdown').hidden=!result
  if(!result) return
  el('phase').textContent=s.deliveryFresh && !s.queued && !s.transition && !s.failed ? result[0] : 'Last estimate'
  const before=el('remaining').textContent
  el('remaining').textContent=result[1]
  highlightChange('remaining',before)
}
setInterval(drawCountdown,30000)

function applyTheme(theme){
  const buttons=[...document.querySelectorAll('[data-pick]')]
  const name=buttons.some(b=>b.dataset.pick===theme)?theme:'carbon'
  document.documentElement.dataset.theme=name
  for(const button of buttons) button.setAttribute('aria-pressed',String(button.dataset.pick===name))
}
for(const button of document.querySelectorAll('[data-pick]')){
  button.onclick=()=>{
    applyTheme(button.dataset.pick)
    chrome.storage.local.set({theme:button.dataset.pick})
  }
}

el('open').href=order
async function draw(){
  const {state:s,allowTab=false,theme}=await chrome.storage.local.get(['state','allowTab','theme'])
  applyTheme(theme)
  const oldStage=latestState && el('stage').textContent
  const oldDelivery=latestState && el('delivery').textContent
  latestState=s
  drawCountdown()
  el('allowTab').checked=allowTab
  if(!s) return
  el('label').textContent=s.failed?'CHECK INCOMPLETE':'CURRENT STAGE'
  el('stage').textContent=s.history[0]?.text || 'Current Stage not found'
  el('time').textContent='Last check · '+stamp(s.checked)
  el('warning').textContent=(s.pending || s.deliveryPending)?'Alert pending. Allow notifications for Chrome.':s.failed?
    'Open the order in English, refresh it, then click Check now when Current Stage appears.':''
  if(s.failed && s.unavailable) el('warning').textContent='The hidden order page did not connect. Check your Wooting sign-in or enable the temporary tab in Check settings.'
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
    'Previously '+s.deliveries[1].text:''
  highlightChange('stage',oldStage)
  highlightChange('delivery',oldDelivery)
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
  if(el(type).disabled) return
  el(type).setAttribute('aria-busy','true')
  el(type).disabled=true
  el('notice').textContent=type==='test'?'Sending…':'Checking…'
  const ok=await chrome.runtime.sendMessage({type,text}).catch(()=>false)
  el('notice').textContent=ok?(type==='test'?'Test sent. If hidden, enable notification banners for Google Chrome in Windows Settings and check Do not disturb.':''):'Could not complete this action. Check Chrome permissions.'
  el(type).removeAttribute('aria-busy')
  el(type).disabled=false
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

// Shared ntfy code generated by source/sync-phone.js

// Phone settings are local to this Chrome extension and are never synced to GitHub.
async function setupPhone(){
  const panel=document.getElementById('phonePanel')
  if(!panel?.querySelector) return
  panel.addEventListener('toggle',()=>{if(panel.open) panel.scrollIntoView({block:'start'})})
  const field=id=>panel.querySelector('#'+id)
  const topic=field('phoneTopic'), feedback=field('phoneFeedback')
  const controls=[...panel.querySelectorAll('[data-phone]')]
  const {phone={},phoneResult}=await chrome.storage.local.get(['phone','phoneResult'])
  topic.value=phone.topic || ''
  for(const c of controls){
    const key=c.dataset.phone
    if(key in phone) c[c.type==='checkbox'?'checked':'value']=phone[key]
  }
  function summary(){
    field('phoneState').textContent=phone.enabled?'On':'Off'
    field('phoneTest').disabled=!phone.enabled
  }
  summary()
  if(phoneResult) feedback.textContent=(phoneResult.error || 'Last accepted by ntfy')+' · '+new Date(phoneResult.time).toLocaleString()
  panel.addEventListener('input',()=>{
    feedback.textContent='Save changes before testing.'
    field('phoneTest').disabled=true
  })
  field('phoneGenerate').onclick=()=>{
    topic.value=Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('')
    topic.dispatchEvent(new Event('input',{bubbles:true}))
    topic.select()
  }
  field('phoneCopy').onclick=async()=>{
    try{
      await navigator.clipboard.writeText(topic.value.trim())
      feedback.textContent='Topic copied. Subscribe to this exact name in ntfy.'
    }catch{topic.select();feedback.textContent='Press Ctrl+C to copy.'}
  }
  field('phoneSave').onclick=async()=>{
    const next={topic:topic.value.trim()}
    for(const c of controls) next[c.dataset.phone]=c.type==='checkbox'?c.checked:c.value
    if(next.enabled && !/^[A-Za-z0-9_-]{1,64}$/.test(next.topic)){
      feedback.textContent='Enter only the topic name, using letters, numbers, underscores or hyphens.'
      return
    }
    if(next.quiet && (!next.start || !next.end || next.start===next.end)){
      feedback.textContent='Pick two different times for quiet hours.'
      return
    }
    await chrome.storage.local.set({phone:next,phoneResult:null})
    Object.assign(phone,next)
    summary()
    feedback.textContent=next.enabled?'Saved. Subscribe in ntfy, then test.':'Phone alerts off.'
  }
  field('phoneTest').onclick=async()=>{
    const button=field('phoneTest')
    button.disabled=true
    feedback.textContent='Sending…'
    try{
      feedback.textContent=await chrome.runtime.sendMessage({type:'phoneTest'}) || 'No confirmation. Try again.'
    }catch{feedback.textContent='Could not send. Reopen the extension.'}
    finally{button.disabled=false}
  }
}
setupPhone()
