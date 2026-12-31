const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const test=require('node:test')
test('Dynamic order page and background worker',async()=>{
  const browser=await chromium.launch({executablePath:'/usr/bin/chromium'})
  try{
    const page=await browser.newPage()
    const {order,initial,inspectPage,resolveStage}=await import('./Wooting/stage.js')
    await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<main>Loading...</main>'}))
    await page.goto(order)
    const inspect=()=>page.evaluate(({source,order})=>eval("("+source+")")(order),{source:String(inspectPage),order})
    assert.deepEqual(await inspect(),{loading:true})
    await page.setContent('<h3>Place order on hold</h3><button><span>Shipped</span></button><a href="#">Delivered</a><p>Contact us about your hold</p>')
    assert.deepEqual(await inspect(),[])
    await page.setContent('<button aria-expanded="false">Current Stage: <strong>'+initial+'</strong><svg></svg></button><h3>Place order on hold</h3><button>Place on hold</button>')
    assert.equal(resolveStage(await inspect()).text,initial)
    const warehouse='All items in the order are at the warehouse'
    await page.setContent('<h3>'+initial+'</h3><h3>'+warehouse+'</h3>')
    assert.equal(resolveStage(await inspect()),null)
    await page.setContent('<div role="button"><div>Current Stage:</div><div>'+warehouse+'</div></div><h3>Delivered</h3>')
    assert.equal(resolveStage(await inspect()).text,warehouse)
    await page.setContent('<button>Current Stage: <b>Waiting for a warehouse slot</b></button><p>Loading...</p>')
    assert.equal(resolveStage(await inspect()).text,'Waiting for a warehouse slot')
    await page.setContent('<button hidden>Current Stage: Delivered</button><p>Current Stage: </p><h3>Place order on hold</h3>')
    assert.deepEqual(await inspect(),[])
    const listeners={}, event=name=>({addListener:f=>listeners[name]=f,removeListener(){}})
    const state={state:{history:[{text:'Place order on hold'}],pending:'Place order on hold'}}, alerts=[]
    let badge, active=false, opened=0, closed=0, reloads=0, tab
    const session={}
    const storage=obj=>({get:async keys=>Object.fromEntries([keys].flat().map(k=>[k,structuredClone(obj[k])])),set:async value=>Object.assign(obj,structuredClone(value)),remove:async keys=>keys.forEach(k=>delete obj[k])})
    const queue="It’s very busy here! Your queue position is: 1 Estimated wait time: 1 minute"
    global.chrome={
      storage:{local:storage(state),session:storage(session)},
      windows:{getAll:async()=>[{id:1}],onCreated:event('window'),update:async()=>{}},
      tabs:{onUpdated:event('updated'),onRemoved:event('removed'),query:async()=>tab?[tab]:[],
        create:async opts=>{assert.equal(opts.active,false);assert.equal(opts.url,order);assert.ok(opts.pinned);opened++
          return tab={id:39+opened,...opts,status:'complete'}},
        get:async id=>{assert.equal(tab.id,id);return {...tab,active}},
        update:async(id,opts)=>Object.assign(tab,opts),reload:async()=>reloads++,remove:async()=>closed++},
      scripting:{executeScript:async({func,args})=>[{result:await inspect()}]},
      notifications:{clear:async()=>{},getPermissionLevel:async()=>'granted',create:async(id,data)=>alerts.push([id,data.message,data]),onClicked:event('click')},
      action:{setBadgeText:async({text})=>{badge=text},setBadgeBackgroundColor:async()=>{}},
      runtime:{onStartup:event('startup'),onInstalled:event('install'),onMessage:event('message'),getURL:path=>path},
      alarms:{create:async(name,opts)=>{state.period=opts.periodInMinutes},onAlarm:event('alarm')}
    }
    await import('./Wooting/worker.js')
    const check=async text=>{
      await page.setContent(['Sign in','Loading...','Place order on hold',queue].includes(text)?'<h3>'+text+'</h3>':
        '<h3>Back-Order</h3><button><span>Current Stage:</span><b>'+text+'</b></button><h3>Place order on hold</h3><button>Place on hold</button>')
      await new Promise(resolve=>listeners.message({type:'check'},{url:'popup.html'},resolve))
    }
    const timer=global.setTimeout
    global.setTimeout=(fn,ms,...args)=>timer(fn,ms===500?1:ms,...args)
    try{
      await Promise.all([listeners.install(),listeners.startup()])
      assert.equal(opened,1)
      active=true
      await check(initial)
      assert.equal(state.state.history[0].text,initial)

      active=false
      assert.equal(alerts.length,0)

      for(let i=0;i<15;i++) await check(queue)
      assert.deepEqual(state.state.queued,{position:'1',estimate:'1 minute'})
      assert.equal(state.period,5)
      assert.equal(badge,'Q')
      assert.equal(opened,1)
      await listeners.alarm({name:'shipment'})
      assert.equal(reloads,0)
      assert.equal(alerts.length,0)
      await check('Loading...')
      assert.equal(opened,1)
      assert.equal(badge,'')
      assert.equal(state.state.transition,true)
      await check(queue)
      assert.equal(badge,'Q')
      active=true
      await page.setContent('<p>'+queue+'</p><button>Current Stage: <strong>'+initial+'</strong></button>')
      await listeners.updated(40,{status:'complete'},{active,url:order})
      assert.equal(badge,'')
      assert.equal(closed,0)
      assert.equal(session.room,undefined)
      assert.equal(state.period,5)
      assert.equal(state.state.queued,undefined)
      assert.equal(alerts.length,0)
      active=false
      await check(queue)
      active=true
      await page.setContent('<button>Current Stage: '+initial+'</button>')
      await new Promise(resolve=>listeners.message({type:'stageVisible'},{frameId:0,tab:{id:40,active},url:order},resolve))
      assert.equal(badge,'')
      assert.equal(session.room,undefined)
      active=false
      await check(queue)
      active=true
      await check(initial)
      assert.equal(badge,'')
      assert.equal(closed,0)
      assert.equal(opened,1)
      await listeners.alarm({name:'shipment'})
      assert.equal(reloads,0)
      assert.equal(badge,'')
      assert.equal(state.state.history[0].text,initial)
      active=false
      for(const stage of [warehouse,warehouse,'Preparing your order','Order shipped','Out for delivery','Delivered']) await check(stage)
      assert.deepEqual(alerts.map(a=>a[1]),[warehouse,'Preparing your order','Order shipped','Out for delivery','Delivered'])
      await check('Sign in')
      await check('Loading...')
      assert.equal(alerts.length,5)
      await check('Place order on hold')
      listeners.click('shipment')
      assert.equal(opened,1)
      assert.equal(alerts.length,5)
      assert.equal(state.state.history.length,6)
      assert.equal(closed,0)
      assert.equal(state.period,5)

      for(let i=0;i<10;i++) await check(queue)
      assert.equal(opened,1)
      assert.equal(closed,0)
      await check('Delivered')
      assert.equal(opened,1)
      assert.equal(state.state.history[0].text,'Delivered')
      assert.equal(closed,0)
      active=true
      const later='Being transferred to your local depot'
      await page.setContent('<button><span>Current Stage:</span> <strong>'+later+'</strong></button><h3>Delivered</h3>')
      for(let i=0;i<2;i++) await listeners.updated(40,{status:'complete'},{active,url:order})
      assert.equal(state.state.history[0].text,later)
      assert.equal(alerts.filter(([,text])=>text===later).length,1)

      const recorded=alerts.length
      const estimate=async(date,stage=later)=>{
        await page.setContent('<div><div>Order Number</div><div><p>Estimated Delivery</p><b>'+date+
          '</b></div></div><button>Current Stage: <strong>'+stage+
          '</strong></button><div>Expected at Warehouse</div><b>Jan 14, 2027</b>')
        await listeners.updated(40,{status:'complete'},{active,url:order})
      }
      await estimate('18 - 22 January 2027')
      assert.equal(state.state.deliveries[0].text,'18 - 22 January 2027')
      await estimate('18–22 January 2027')
      await estimate('Loading...')
      assert.equal(state.state.deliveryFresh,false)
      assert.equal(state.state.deliveries.length,1)
      assert.equal(alerts.length,recorded)
      await estimate('21 - 25 January 2027')
      await estimate('21 - 25 January 2027')
      assert.equal(alerts.length,recorded+1)
      assert.equal(alerts.at(-1)[1],'Estimated delivery changed from 18 - 22 January 2027 to 21 - 25 January 2027')
      assert.equal(state.state.deliveries.length,2)
      active=false
      await page.setContent('<div>Estimated Delivery: 26 January 2027</div><button>Current Stage: Arriving soon</button>')
      await listeners.alarm({name:'shipment'})
      assert.equal(alerts.length,recorded+3)
      assert.equal(state.state.deliveries[0].text,'26 January 2027')
      assert.equal(state.state.history[0].text,'Arriving soon')
      await page.setContent('<div><span>Estimated Delivery</span><div>27 January 2027</div></div>')
      await listeners.alarm({name:'shipment'})
      assert.equal(alerts.length,recorded+4)
      assert.equal(state.state.deliveries[0].text,'27 January 2027')
      for(let i=0;i<2;i++){
        const ok=await new Promise(resolve=>listeners.message({type:'test'},{url:'popup.html'},resolve))
        assert.equal(ok,true)
      }
      assert.equal(new Set(alerts.map(([id])=>id)).size,alerts.length)
      for(const [,,options] of alerts){
        assert.equal(options.priority,2)
        assert.equal(options.requireInteraction,true)
        assert.equal(options.silent,false)
      }
      assert.equal(reloads,1)
      assert.equal(opened,1)
      tab.url='https://hub.wooting.io/login'
      await listeners.updated(40,{status:'complete'},tab)
      await listeners.alarm({name:'shipment'})
      assert.equal(opened,1)
      assert.equal(reloads,1)
      tab=null
      await Promise.all([listeners.removed(40,{isWindowClosing:false}),listeners.alarm({name:'shipment'})])
      assert.equal(opened,2)
      const mode=enabled=>new Promise(resolve=>listeners.message({type:'mode',enabled},{url:'popup.html'},resolve))
      await mode(false)
      tab=null
      await listeners.removed(41,{isWindowClosing:false})
      await listeners.alarm({name:'shipment'})
      assert.equal(opened,2)
      await mode(true)
      assert.equal(opened,3)
      assert.equal(closed,0)
    }finally{global.setTimeout=timer}
  }finally{await browser.close()}
})

test('Hidden checks wait for a matching port and survive queue navigation',async()=>{
  const vm=require('node:vm')
  const fs=require('node:fs')
  const {order}=await import('./Wooting/stage.js')
  const event=()=>({addListener(fn){this.fire=fn}})
  const runtime={id:'watch',onConnect:event(),onMessage:event()}
  let tick,deadline,navigations=0,url
  const frame={
    hasAttribute:()=>!!url,
    get src(){return url},
    set src(value){url=value;navigations++},
    get contentWindow(){throw Error('must never send a DOM message')}
  }
  vm.runInNewContext(fs.readFileSync('Wooting/hidden.js','utf8'),{
    URL,chrome:{runtime},document:{querySelector:()=>frame},
    setInterval:fn=>{tick=fn},setTimeout:fn=>{deadline=fn},
    clearInterval:()=>{tick=null},clearTimeout:()=>{deadline=null}
  })
  const start=()=>new Promise(resolve=>runtime.onMessage.fire({type:'scan',target:order},{id:runtime.id},resolve))
  function connect(url){
    const port={name:'shipment-reader',sender:{url,id:runtime.id},onDisconnect:event(),onMessage:event(),
      requests:[],postMessage(m){this.requests.push(m)},
      answer(rows){this.onMessage.fire({scanId:this.requests.at(-1).scanId,rows})}}
    runtime.onConnect.fire(port)
    return port
  }
  const first=start()
  for(let i=0;i<17;i++) tick()
  const other=connect(order+'X')
  tick()
  assert.equal(other.requests.length,0)
  const waiting=connect(order)
  waiting.answer({queue:{position:'1'}})
  assert.equal((await first).queue.position,'1')
  const second=start()
  waiting.onDisconnect.fire()
  tick()
  const ready=connect(order)
  waiting.answer({queue:{position:'2'}})
  const rows=[{text:'Order shipped'}]
  ready.answer(rows)
  tick()
  ready.answer(rows)
  assert.deepEqual(await second,rows)
  assert.equal(navigations,1)
  ready.onDisconnect.fire()
  const blocked=start()
  deadline()
  assert.equal((await blocked).unavailable,true)
})

test('popup shows the current and previous estimates plus delivery history',async()=>{
  const fs=require('node:fs')
  const browser=await chromium.launch({executablePath:'/usr/bin/chromium'})
  try{
    const page=await browser.newPage({viewport:{width:350,height:600}})
    await page.setContent(fs.readFileSync('Wooting/popup.html','utf8').split('<script')[0])
    await page.evaluate(()=>{
      const state={checked:Date.now(),history:[{text:'Shipment to our warehouse',time:Date.now()}],
        deliveryFresh:true,deliveries:['21 - 25 January 2027','18 - 22 January 2027'].map(text=>({text,time:Date.now()}))}
      let theme
      window.chrome.storage={local:{get:async()=>({state,theme}),set:async value=>{theme=value.theme},onChanged:{addListener(){}}}}
    })
    await page.addScriptTag({content:fs.readFileSync('Wooting/popup.js','utf8').replace(/^import .*$/m,"const order='about:blank'")})
    assert.equal(await page.textContent('#delivery'),'21 - 25 January 2027')
    assert.equal(await page.textContent('#deliveryNote'),'Previously 18 - 22 January 2027')
    assert.equal(await page.locator('#deliveries li').count(),2)
    assert.equal(await page.textContent('#stage'),'Shipment to our warehouse')
    await page.evaluate(()=>document.fonts.ready)
    assert.ok(await page.evaluate(()=>document.querySelector('.hero img').naturalWidth>0 && document.fonts.check('700 16px Figtree')))
    for(const name of ['ghost','ultraviolet','carbon']){
      await page.click('[data-pick='+name+']')
      assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),name)
      assert.equal(await page.evaluate(async()=>(await chrome.storage.local.get()).theme),name)
      assert.ok((await page.locator('body').boundingBox()).height<=600)
    }
    await page.evaluate(()=>{
      window.chrome.runtime={sendMessage:()=>new Promise(resolve=>{window.completeCheck=resolve})}
    })
    await page.click('#check')
    const animation=()=>page.locator('#check svg').evaluate(n=>getComputedStyle(n).animationName)
    assert.equal(await animation(),'spin')
    await page.emulateMedia({reducedMotion:'reduce'})
    assert.equal(await animation(),'none')
    await page.evaluate(()=>window.completeCheck(true))
    assert.equal(await page.isEnabled('#check'),true)
    await page.emulateMedia({reducedMotion:'no-preference'})
    await page.evaluate(()=>highlightChange('stage','Old stage'))
    assert.equal(await page.locator('#stage').evaluate(n=>getComputedStyle(n).animationName),'update')
  }finally{await browser.close()}
})

test('Countdown handles delivery windows, shipment status and calendar boundaries',()=>{
  const vm=require('node:vm')
  const js=require('node:fs').readFileSync('Wooting/popup.js','utf8')
  const countdown=vm.runInNewContext(js.slice(js.indexOf('function dayNumber'),js.indexOf('let latestState'))+'\ncountdown')
  const now=new Date(2026,11,29,23,58)
  const check=(text,stage='Shipment to our warehouse')=>Array.from(countdown(text,stage,now)||[])
  assert.deepEqual(check('18 - 22 January 2027'),['Until delivery','20–24 days'])
  assert.deepEqual(check('January 18–22, 2027','Your order has shipped'),['On the way','20–24 days'])
  assert.deepEqual(check('31 December - 2 January 2027','In transit'),['On the way','2–4 days'])
  assert.deepEqual(check('Dec 29, 2026','Out for delivery'),['On the way','Today'])
  assert.deepEqual(check('2026-12-30'),['Until delivery','Tomorrow'])
  assert.deepEqual(check('28 - 31 December 2026'),['Delivery estimate','Today – 2 days'])
  assert.deepEqual(check('1 December 2026'),['Delivery estimate','Window passed'])
  assert.deepEqual(check('31 February 2027'),[])
  assert.deepEqual(check('18 January 2027','Delivered'),[])
  assert.deepEqual(check('Loading...'),[])
})

test('Live observer reports queue exit, stage and estimate changes without navigation',async()=>{
  const browser=await chromium.launch({executablePath:'/usr/bin/chromium'})
  try{
    const page=await browser.newPage()
    await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<main>Your queue position is: 3</main>'}))
    await page.goto('https://hub.wooting.io/order/view?order_nr=example')
    await page.evaluate(()=>{
      window.events=[]
      chrome.runtime={id:'mock',sendMessage:async m=>events.push(m.type)}
    })
    await page.addScriptTag({path:'Wooting/reader.js'})
    await page.evaluate(()=>document.querySelector('main').innerHTML='<button>Current Stage: <b>Ready</b></button><p>Estimated Delivery: 18 January 2027</p>')
    await page.waitForFunction(()=>events.length===2,null,{timeout:4000})
    await page.evaluate(()=>document.querySelector('b').textContent='Shipped')
    await page.waitForFunction(()=>events.length===3,null,{timeout:4000})
    await page.evaluate(()=>document.querySelector('p').textContent='Estimated Delivery: 20 January 2027')
    await page.waitForFunction(()=>events.length===4,null,{timeout:4000})
    await page.evaluate(()=>document.body.append('Unrelated update'))
    await page.waitForTimeout(600)
    assert.deepEqual(await page.evaluate(()=>events),Array(4).fill('stageVisible'))
  }finally{await browser.close()}
})
