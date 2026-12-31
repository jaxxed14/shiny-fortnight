import test from 'node:test'
import assert from 'node:assert/strict'
import { quiet, traffic, sessions, accountChanges, onlineAccounts, localTime } from './src/state.js'

test('page rename and short reconnects',()=>{
  assert.deepEqual(traffic({'Duel Chess':{a:true},Chess:{b:10}}),{total:2,pages:[['Chess',2]]})
  const now=Date.now()
  const start=sessions(null,null,now)
  const first=sessions({aaaaaaaaaaaa:now,bbbbbbbbbbbb:now},start.snapshot,now)
  assert.equal(first.fresh.length,2)
  assert.equal(sessions({aaaaaaaaaaaa:now},first.snapshot,now+30000).fresh.length,0)
  const later=now+1800000
  const baseline=sessions({aaaaaaaaaaaa:now},first.snapshot,later-10000)
  assert.deepEqual(sessions({aaaaaaaaaaaa:later},baseline.snapshot,later).fresh,[later])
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
    notifications:{getAll:async()=>({}),onClicked:listen('click'),getPermissionLevel:async()=>'granted',create:async(id,data)=>notices.push({id,...data}),clear:async()=>{}}
  }
  const owner='NuyMrQIZfeMc0x1mk3eY8CwZsHa2'
  const visitors={},phone=[]
  let presence=null,who=null,chats=[],failure=false,uid='other'
  globalThis.fetch=async(url,options)=>{
    if(url.includes('visitors.json')) return Response.json(visitors)
    if(url.includes('127.0.0.1')) {phone.push(JSON.parse(options.body));return Response.json({id:'ok'})}
    if(url.includes('presence.json')) {reads++;return Response.json(presence)}
    if(url.includes('whoOnline.json')){
      assert.equal(uid,owner)
      assert.match(new URL(url).searchParams.get('auth'),/^mock/)
      if(who==='denied') return new Response('',{status:403})
      return Response.json(who)
    }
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
  visitors.aaaaaaaaaaaa=Date.now()-10000
  presence={Menu:{example:true}}
  scheduled=undefined
  await send('open')
  assert.equal(scheduled.periodInMinutes,0.5)
  assert.equal(state.status.total,1)
  const before=reads
  await Promise.all([listeners.alarm({name:'check'}),send('refresh')])
  assert.equal(reads,before+1)
  assert.deepEqual(notices.map(n=>n.id),['traffic'])
  assert.match(notices[0].message,/First seen at .*\d+:\d+/)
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
  const joined=Date.now()-3000
  state.phone={enabled:true,topic:'test',online:true}
  visitors.bbbbbbbbbbbb=joined
  who={exampleUID:{n:'BlueFox',p:'Menu',t:joined}}
  await send('refresh')
  assert.equal(notices.at(-1).title,'BlueFox came online')
  assert.ok(notices.at(-1).message.includes(localTime(joined)))
  assert.equal(state.status.namesError,false)
  assert.doesNotMatch(JSON.stringify(state),/BlueFox|exampleUID/)
  who.exampleUID.t=Date.now()
  who.exampleUID.p='Chess'
  await send('refresh')
  assert.equal(notices.length,4)
  presence={Chess:{a:true},Menu:{b:true}}
  await send('refresh')
  who=null
  presence=null
  await send('refresh')
  state.status.accounts.seen[0][1]-=30000
  who={exampleUID:{n:'BlueFox',p:'Snake',t:Date.now()}}
  presence={Snake:{c:true}}
  await send('refresh')
  assert.equal(notices.length,4)
  assert.equal(phone.length,1)
  who='denied'
  await send('refresh')
  assert.equal(state.status.namesError,true)
  assert.equal(state.status.trafficError,false)
  visitors.cccccccccccc=Date.now()
  who={otherUID:{n:'GreenFox',p:'Menu',t:Date.now()}}
  await send('refresh')
  assert.equal(notices.at(-1).title,'GreenFox came online')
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
  assert.equal(state.status.accounts,undefined)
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

test('account arrivals skip existing users, stale records, heartbeats and short reconnects',async()=>{
  const t=500000
  const a=await onlineAccounts({a:{n:'Player1',t}})
  const both=await onlineAccounts({a:{n:'Player1',t:t+45000},b:{n:'Player2',t:t+45000},
    c:{n:'Player3',t:0},d:{n:'Player4',t:t+44000}})
  const first=accountChanges(null,a,t)
  assert.equal(first.fresh.length,0)
  const second=accountChanges(first.snapshot,both,t+45000)
  assert.deepEqual(second.fresh.map(a=>a.name),['Player2','Player4'])
  const absent=accountChanges(second.snapshot,[],t+50000)
  assert.equal(accountChanges(absent.snapshot,a,t+60000).fresh.length,0)
  assert.equal(accountChanges(absent.snapshot,a,t+80000).fresh.length,1)
})
