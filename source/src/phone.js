// Only send explicitly selected event summaries to the loopback companion, which publishes only to ntfy.sh.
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
    const response=await fetch('http://127.0.0.1:47826/v1/alert',{
      method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(14000),
      body:JSON.stringify({topic:p.topic,title,message,priority:p.high?4:3})
    })
    if(response.status===502) result='Phone Relay could not confirm delivery to ntfy.sh. Check your PC connection.'
    else if(response.status===429) result='Phone alert rate limit reached. Try again later.'
    else if(!response.ok) result='Phone alert rejected (HTTP '+response.status+'). Check the topic.'
    else if(!(await response.json()).id) result='ntfy did not confirm the alert.'
  }catch(error){
    result=error.name==='TimeoutError'?'Phone Relay timed out. Check ntfy before retrying.':
      'Cannot connect to Phone Relay. Start Phone Relay.exe on this PC and allow local access if Chrome asks.'
  }
  await chrome.storage.local.set({phoneResult:{time:Date.now(),error:result || ''}})
  return result || 'Accepted by ntfy. Check your iPhone.'
}
