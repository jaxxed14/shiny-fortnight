// The Windows helper replaces files on disk. Chrome loads them on reload.
// Read only the local version marker. Do not download or evaluate remote code.
const alarmName='local-update'
async function checkVersion(){
  const current=chrome.runtime.getManifest().version
  const response=await fetch(chrome.runtime.getURL('manifest.json'),{cache:'no-store'})
  if(!response.ok) return
  const {version}=await response.json()
  if(!version || version===current) return
  const {room}=await chrome.storage.session.get('room')
  if(room) return // keep a Wooting queue alive
  const key=current+'>'+version
  const {reloadAttempt}=await chrome.storage.local.get('reloadAttempt')
  if(reloadAttempt===key) return
  await chrome.storage.local.set({reloadAttempt:key})
  chrome.runtime.reload()
}
async function schedule(){
  const existing=await chrome.alarms.get(alarmName)
  if(!existing) await chrome.alarms.create(alarmName,{periodInMinutes:1})
}
chrome.alarms.onAlarm.addListener(a=>{
  if(a.name===alarmName) checkVersion().catch(()=>{})
})
schedule().catch(()=>{})
