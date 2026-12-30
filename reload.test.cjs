const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
for(const app of ['Jaxxed','Wooting'])test(app+' loads local update once',async()=>{
 let reloads=0,alarm,room=true,version='1',state={}
 const chrome={
  alarms:{onAlarm:{addListener:fn=>alarm=fn},get:async()=>null,create:async()=>{}},
  runtime:{getManifest:()=>({version:'1'}),getURL:v=>'local/'+v,reload:()=>reloads++},
  storage:{session:{get:async()=>({room})},local:{get:async()=>state,set:async v=>state=v}}
 }
 vm.runInNewContext(fs.readFileSync(app+'/updates.js','utf8'),{chrome,fetch:async path=>{
   assert.equal(path,'local/manifest.json')
   return {ok:true,json:async()=>({version})}
 }})
 const check=async()=>{alarm({name:'local-update'});await new Promise(r=>setImmediate(r))}
 await check()
 assert.equal(reloads,0)
 version='2'
 await check()
 assert.equal(reloads,app==='Wooting'?0:1)
 room=false
 await check()
 await check()
 assert.equal(reloads,1)
})
