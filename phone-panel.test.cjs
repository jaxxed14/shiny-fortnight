const {chromium}=require('playwright')
const test=require('node:test')
const fs=require('node:fs')
const assert=require('node:assert/strict')
for(const app of ['Jaxxed','Wooting']) test(app+' phone setup',async()=>{
  const browser=await chromium.launch({executablePath:'/usr/bin/chromium'})
  try{
    const page=await browser.newPage({viewport:{width:360,height:600}})
    page.setDefaultTimeout(3000)
    await page.setContent(fs.readFileSync(app+'/popup.html','utf8').split('<script')[0])
    await page.evaluate(()=>{
      window.state={}
      chrome.storage={local:{get:async()=>state,set:async patch=>Object.assign(state,patch)}}
      chrome.runtime={sendMessage:async m=>m.type==='phoneTest'?'Accepted':'Error'}
    })
    await page.addScriptTag({path:'source/phone-panel.js'})
    await page.click('#phonePanel summary')
    assert.equal(await page.isDisabled('#phoneTest'),true)
    await page.click('#phoneGenerate')
    await page.check('[data-phone=enabled]')
    await page.click('#phoneSave')
    const phone=await page.evaluate(()=>state.phone)
    assert.match(phone.topic,/^[0-9a-f]{24}$/)
    assert.ok(phone.high && !phone.names)
    await page.click('#phoneTest')
    assert.equal(await page.textContent('#phoneFeedback'),'Accepted')
  }finally{await browser.close()}
})
