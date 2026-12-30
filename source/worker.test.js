import test from 'node:test'
import assert from 'node:assert/strict'
import { quiet, traffic, arrivals } from './src/state.js'

test('page rename and short reconnects',()=>{
  assert.deepEqual(traffic({'Duel Chess':{a:true},Chess:{b:10}}),{total:2,pages:[['Chess',2]]})
  assert.equal(arrivals({total:1,samples:[{time:0,count:2}]},{total:2},18000).increased,false)
  assert.equal(arrivals({total:1,samples:[{time:0,count:2}]},{total:2},21000).increased,true)
})
test('quiet hours across midnight',()=>{
  const p={quiet:true,start:'22:00',end:'07:00'}
  for(const hour of [0,6,7,12,22,23]) assert.equal(quiet(p,new Date(2026,0,1,hour)),hour<7||hour>=22)
})

test('bundled worker with mocked Firebase and Chrome APIs',async t=>{
  let scheduled, reads=0
  const state={}, notices=[], listeners={}
  const listen=name=>({addListener:f=>listeners[name]=f})
  globalThis.self=globalThis
  globalThis.chrome={
    runtime:{onInstalled:listen('install'),onStartup:listen('startup'),onMessage:listen('message'),getURL:path=>'mock://'+path},
    storage:{local:{get:async()=>structuredClone(state),set:async obj=>Object.assign(state,structuredClone(obj)),remove:async key=>delete state[key]}},
    alarms:{onAlarm:listen('alarm'),get:async()=>scheduled,create:async(name,opt)=>{scheduled=opt;assert.equal(opt.periodInMinutes,0.5)}},
    action:{setBadgeBackgroundColor:async()=>{},setBadgeText:async()=>{}},
    notifications:{onClicked:listen('click'),getPermissionLevel:async()=>'granted',create:async(id,data)=>notices.push({id,...data}),clear:async()=>{}}
  }
  const owner='NuyMrQIZfeMc0x1mk3eY8CwZsHa2'
  let presence=null,chats=[],failure=false,uid='other'
  globalThis.fetch=async(url,options)=>{
    if(url.includes('presence.json')) {reads++;return Response.json(presence)}
    if(url.includes('identitytoolkit.googleapis.com')){
      const now=Math.floor(Date.now()/1000)
      const token='mock.'+Buffer.from(JSON.stringify({sub:uid,iat:now,exp:now+3600,auth_time:now})).toString('base64url')+'.mock'
      return Response.json(url.includes('lookup')?{users:[{localId:uid,email:'mock@example.org'}]}:{localId:uid,idToken:token,refreshToken:'mock',expiresIn:'3600'})
    }
    assert.equal(uid,owner)
    assert.match(url,/ai\?action=inbox$/)
    assert.match(options.headers.Authorization,/^Bearer mock/)
    return failure?new Response('',{status:503}):Response.json({chats})
  }
  let tick
  const originalTimer=globalThis.setTimeout
  t.after(()=>{globalThis.setTimeout=originalTimer})
  globalThis.setTimeout=(fn,ms,...args)=>{
    if(ms>9000 && ms<=10000) {tick=fn;return}
    return originalTimer(fn,ms,...args)
  }
  await import('../Jaxxed/worker.js')
  const send=(type,extra={})=>new Promise(resolve=>listeners.message({type,...extra},{url:'mock://popup.html'},resolve))
  await listeners.install()
  assert.equal(state.status.total,0)
  presence={Menu:{example:true}}
  scheduled=undefined
  await send('open')
  assert.equal(scheduled.periodInMinutes,0.5)
  assert.equal(state.status.total,1)
  const before=reads
  await Promise.all([listeners.alarm({name:'check'}),send('refresh')])
  assert.equal(reads,before+1)
  assert.deepEqual(notices.map(n=>n.id),['traffic'])
  const login={name:'mock',password:'dummy'}
  assert.match(await send('login',login),/Only the site owner/)
  uid=owner
  assert.equal(await send('login',login),'')
  assert.equal(state.status.connected,true)
  chats=[{uid:'private-player',chat:'thread',id:1,messages:[{text:'private-text'}]}]
  assert.equal(typeof tick,'function')
  await tick()
  assert.equal(state.status.keys.length,1)

  await send('refresh')
  failure=true
  await send('refresh')
  assert.equal(state.status.aiError,true)
  failure=false
  await send('refresh')
  chats[0].id=2
  await send('refresh')
  assert.deepEqual(notices.map(n=>n.id),['traffic','chat','chat'])
  assert.doesNotMatch(JSON.stringify([state,notices]),/private-|dummy/)
  await send('save',{prefs:{...state.prefs,sound:false}})
  await send('test')
  assert.equal(notices.at(-1).id,'test')
  assert.equal(notices.at(-1).silent,true)
  assert.equal(notices[0].silent,false)
  for(const notice of notices){
    assert.equal(notice.priority,2)
    assert.equal(notice.requireInteraction,true)
  }
  await send('logout')
  assert.equal(state.status.connected,false)
  assert.equal(state.status.keys,undefined)
})

test('popup refreshes on open and every five seconds without overlapping',async()=>{
  const {runInNewContext}=await import('node:vm')
  const {readFileSync}=await import('node:fs')
  const requests=[]
  let tick,finish
  const document={getElementById:()=>({}),addEventListener(){}}
  const chrome={storage:{local:{get:async()=>({}),onChanged:{addListener(){}}}},
    runtime:{sendMessage:({type})=>{requests.push(type);return new Promise(resolve=>{finish=resolve})}}}
  runInNewContext(readFileSync('../Jaxxed/popup.js','utf8'),{document,chrome,
    setInterval:(fn,ms)=>{tick=fn;assert.equal(ms,5000)}})
  await tick()
  assert.deepEqual(requests,['open'])
  finish('')
  await new Promise(resolve=>setImmediate(resolve))
  const next=tick()
  finish('')
  await next
  assert.deepEqual(requests,['open','refresh'])
})
