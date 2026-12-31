globalThis.readShipment = function(target) {
  const url = new URL(target)
  if (location.origin !== url.origin || location.pathname !== url.pathname ||
      new URLSearchParams(location.search).get('order_nr') !== url.searchParams.get('order_nr')) return []
  const clean = s => s.replace(/\s+/g,' ').trim()
  const body=clean(document.body?.innerText || '')
  // Wooting puts the label and its value inside a disclosure button.
  // Start at the label and stop at the smallest enclosing visible row.
  const label=/^current\s+stage\s*[:：]\s*/i
  // The delivery summary and the product's warehouse date are separate fields.
  const deliveryLabel=/^estimated\s+delivery(?:\s+date)?\s*[:：]?\s*/i
  const estimates=new Set()
  const values=new Set()
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
  for(let node=walker.nextNode();node;node=walker.nextNode()){
    if(!/\b(?:current|estimated)\b/i.test(node.data)) continue
    const start=node.parentElement
    if(!start || start.closest('[aria-hidden=true],script,style,template,nav,footer') ||
        !start.checkVisibility({opacityProperty:true,visibilityProperty:true})) continue
    for(let el=start;el;el=el.parentElement){
      const rendered=el.innerText || ''
      const text=clean(rendered)
      if(deliveryLabel.test(text)){
        const date=clean(rendered.trim().replace(deliveryLabel,'').split(/\r?\n/)[0])
        if(date){
          const month=/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i
          const numeric=/\d{1,4}[./-]\d{1,2}[./-]\d{1,4}/
          if(date.length<=80 && /\d/.test(date) && (month.test(date) || numeric.test(date)) &&
             !/warehouse|order number|placed|@|loading/i.test(date)) estimates.add(date)
          break
        }
      }
      if(label.test(text)){
        const value=clean(rendered.trim().replace(label,'').split(/\r?\n/)[0])
        if(value){
          if(value.length<=160 && !/^(?:loading[. …]*|place order on hold|order items|shipping information|request invoice|sign in|[-–—]+)$/i.test(value))
            values.add(value)
          break
        }
      }
      if(el.matches('button,summary,[role=button],body') || text.length>250) break
    }
  }
  const row={}
  if(values.size===1) row.text=[...values][0]
  if(estimates.size===1) row.delivery=[...estimates][0]
  if(row.text || row.delivery) return [row]
  if (/your queue position|it.s very busy here|place you in a waiting room/i.test(body)){
    return {queue:{
      position:body.match(/your queue position(?: is)?\s*:?\s*([\d,]+)/i)?.[1] || '',
      estimate:body.match(/estimated wait time\s*:?\s*((?:less than |more than )?\d+\s*(?:seconds?|minutes?|hours?))/i)?.[1] || ''
    }}
  }
  if (/\bloading(?:\b|…)/i.test(body)) return {loading:true}
  return []
}

// Only the Hub frame embedded by this extension initiates a connection.
// Navigation destroys its port. The new document opens its own when ready.
if (typeof window !== 'undefined' && window.parent !== window &&
    location.ancestorOrigins[0] === chrome.runtime.getURL('').slice(0,-1)) {
  const port = chrome.runtime.connect({name:'shipment-reader'})
  port.onMessage.addListener(({target,scanId})=>{
    port.postMessage({scanId,rows:globalThis.readShipment(target)})
  })
}

// Watch only meaningful changes, including updates in a background tab.
if(typeof window!=='undefined' && window.parent===window && location.origin==='https://hub.wooting.io' && !globalThis.shipmentWatching){
  globalThis.shipmentWatching=true
  let timer,last
  const observePage=()=>{
    timer=null
    if(!chrome.runtime?.id || !document.body) return
    const snapshot=JSON.stringify(globalThis.readShipment(location.href))
    if(snapshot===last) return
    last=snapshot
    chrome.runtime.sendMessage({type:'stageVisible'}).catch(()=>{})
  }
  new MutationObserver(()=>{
    if(!timer) timer=setTimeout(observePage,350)
  }).observe(document.documentElement,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['hidden','aria-hidden','class','style']})
  observePage()
}
