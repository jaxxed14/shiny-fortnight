import test from 'node:test'
import assert from 'node:assert/strict'
import {phoneAlerts} from './src/phone.js'

test('only selected summaries are sent, with local quiet hours and explicit tests',async()=>{
  const state={}, posts=[]
  globalThis.chrome={storage:{local:{get:async()=>state,set:async patch=>Object.assign(state,patch)}}}
  globalThis.fetch=async(url,opts)=>{
    assert.equal(url,'http://127.0.0.1:47826/v1/alert')
    assert.equal(opts.credentials,'omit')
    posts.push(JSON.parse(opts.body))
    return Response.json({id:'mock'})
  }
  const events=[{kind:'online',name:'PrivateName',text:'First seen at 10 AM'},{kind:'ai',text:'1 new question'}]
  await phoneAlerts(events,'Admin')
  const p=state.phone={enabled:true,topic:'invalid/name',online:true,high:true}
  await phoneAlerts(events,'Admin')
  assert.equal(posts.length,0)
  p.topic='Example_0123'
  await phoneAlerts(events,'Admin')
  assert.deepEqual(posts.pop(),{topic:p.topic,title:'Admin',priority:4,message:'Someone came online · First seen at 10 AM'})
  Object.assign(p,{names:true,ai:true,quiet:true,start:'22:00',end:'08:00'})
  const at=h=>new Date(2026,1,1,h)
  for(const hour of [22,0,7]) await phoneAlerts(events,'Admin',false,at(hour))
  assert.equal(posts.length,0)
  await phoneAlerts(events,'Admin',true,at(0))
  assert.equal(posts.pop().message,'Phone alerts are connected.')
  await phoneAlerts(events,'Admin',false,at(8))
  assert.match(posts.pop().message,/PrivateName came online.*\n1 new question/)
  Object.assign(p,{quiet:false,stage:true,delivery:true,high:false})
  await phoneAlerts([{kind:'stage',text:'Shipped'},{kind:'delivery',text:'Tomorrow'}],'Tracker')
  assert.deepEqual(posts.pop(),{topic:p.topic,title:'Tracker',priority:3,message:'Shipped\nTomorrow'})
  globalThis.fetch=async()=>new Response(null,{status:429})
  await phoneAlerts(events,'Admin')
  assert.match(state.phoneResult.error,/rate limit/)
  globalThis.fetch=async()=>{throw new TypeError('offline')}
  assert.match(await phoneAlerts([],'Admin',true),/Start Phone Relay/)
  globalThis.fetch=async()=>new Response(null,{status:502})
  assert.match(await phoneAlerts([],'Admin',true),/could not confirm/)
})
