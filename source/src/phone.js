// Only send explicitly selected event summaries to the fixed public ntfy server.
// No order links, authentication data, chat content or account IDs.
export async function phoneAlerts(events, app, test=false, now=new Date()){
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
    const response=await fetch('https://ntfy.sh/',{
      method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(8000),
      body:JSON.stringify({topic:p.topic,title,message,priority:p.high?4:3})
    })
    if(!response.ok) result=response.status===429?'ntfy rate limit reached. Try again later.':'ntfy rejected the alert (HTTP '+response.status+').'
    else if(!(await response.json()).id) result='ntfy did not confirm the alert.'
  }catch{result='Could not reach ntfy. Check the connection and retry.'}
  await chrome.storage.local.set({phoneResult:{time:Date.now(),error:result || ''}})
  return result || 'Accepted by ntfy. Check your iPhone.'
}
