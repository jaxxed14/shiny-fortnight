const frame = document.querySelector('iframe')
let reader, scan, sequence = 0

function sample(){
  if (!reader || !scan) return
  try {
    reader.postMessage(scan.request)
  } catch {
    // A queue refresh can disconnect the old port before onDisconnect fires.
    reader = null
    scan.last = ''
  }
}

chrome.runtime.onConnect.addListener(port=>{
  const sender = port.sender
  if (port.name !== 'shipment-reader' || sender?.id !== chrome.runtime.id ||
      !frame.hasAttribute('src') || !sender.url) return
  const source = new URL(sender.url)
  const target = new URL(frame.src)
  if (source.origin !== 'https://hub.wooting.io' || source.pathname !== target.pathname ||
      source.searchParams.get('order_nr') !== target.searchParams.get('order_nr')) return

  reader = port
  if (scan) scan.last = ''
  port.onDisconnect.addListener(()=>{
    if (reader !== port) return
    reader = null
    if (scan) scan.last = ''
  })
  port.onMessage.addListener(({scanId,rows})=>{
    if (reader !== port || !scan || scan.request.scanId !== scanId) return
    if (rows?.queue) return finish(rows)
    if (Array.isArray(rows)) scan.loaded = true
    if (!Array.isArray(rows) || !rows.length) {
      scan.last = ''
      return
    }
    const snapshot = JSON.stringify(rows)
    if (scan.last === snapshot) return finish(rows)
    scan.last = snapshot
  })
  sample()
})

function finish(rows){
  const done = scan
  scan = null
  clearInterval(done.tick)
  clearTimeout(done.deadline)
  done.reply(rows)
}

chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if (msg.type !== 'scan' || sender.id !== chrome.runtime.id || sender.tab) return
  if (scan) { reply({loading:true}); return }
  const request = {scanId:++sequence,target:msg.target}
  scan = {request,reply,last:'',loaded:false}
  scan.deadline = setTimeout(()=>finish(scan.loaded ? [] : {loading:true,unavailable:!reader}),22000)
  scan.tick = setInterval(sample,1000)
  if (!frame.hasAttribute('src')) frame.src = msg.target
  else sample()
  return true
})
