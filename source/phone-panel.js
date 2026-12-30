
// Phone settings are local to this Chrome extension and are never synced to GitHub.
async function setupPhone(){
  const panel=document.getElementById('phonePanel')
  if(!panel?.querySelector) return
  panel.addEventListener('toggle',()=>{if(panel.open) panel.scrollIntoView({block:'start'})})
  const field=id=>panel.querySelector('#'+id)
  const topic=field('phoneTopic'), feedback=field('phoneFeedback')
  const controls=[...panel.querySelectorAll('[data-phone]')]
  const {phone={},phoneResult}=await chrome.storage.local.get(['phone','phoneResult'])
  topic.value=phone.topic || ''
  for(const c of controls){
    const key=c.dataset.phone
    if(key in phone) c[c.type==='checkbox'?'checked':'value']=phone[key]
  }
  function summary(){
    field('phoneState').textContent=phone.enabled?'On':'Off'
    field('phoneTest').disabled=!phone.enabled
  }
  summary()
  if(phoneResult) feedback.textContent=(phoneResult.error || 'Last accepted by ntfy')+' · '+new Date(phoneResult.time).toLocaleString()
  panel.addEventListener('input',()=>{
    feedback.textContent='Save changes before testing.'
    field('phoneTest').disabled=true
  })
  field('phoneGenerate').onclick=()=>{
    topic.value=Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('')
    topic.dispatchEvent(new Event('input',{bubbles:true}))
    topic.select()
  }
  field('phoneCopy').onclick=async()=>{
    try{
      await navigator.clipboard.writeText(topic.value.trim())
      feedback.textContent='Topic copied. Subscribe to this exact name in ntfy.'
    }catch{topic.select();feedback.textContent='Press Ctrl+C to copy.'}
  }
  field('phoneSave').onclick=async()=>{
    const next={topic:topic.value.trim()}
    for(const c of controls) next[c.dataset.phone]=c.type==='checkbox'?c.checked:c.value
    if(next.enabled && !/^[A-Za-z0-9_-]{1,64}$/.test(next.topic)){
      feedback.textContent='Enter only the topic name, using letters, numbers, underscores or hyphens.'
      return
    }
    if(next.quiet && (!next.start || !next.end || next.start===next.end)){
      feedback.textContent='Pick two different times for quiet hours.'
      return
    }
    await chrome.storage.local.set({phone:next,phoneResult:null})
    Object.assign(phone,next)
    summary()
    feedback.textContent=next.enabled?'Saved. Subscribe in ntfy, then test.':'Phone alerts off.'
  }
  field('phoneTest').onclick=async()=>{
    const button=field('phoneTest')
    button.disabled=true
    feedback.textContent='Sending…'
    try{
      feedback.textContent=await chrome.runtime.sendMessage({type:'phoneTest'}) || 'No confirmation. Try again.'
    }catch{feedback.textContent='Could not send. Reopen the extension.'}
    finally{button.disabled=false}
  }
}
setupPhone()
