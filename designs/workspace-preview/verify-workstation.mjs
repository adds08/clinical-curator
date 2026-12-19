import {launchBrowser,loadPlaywright} from '../../tooling/screenshots/harness.mjs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const url=new URL('./site/dist/index.html',import.meta.url).href
const b=await launchBrowser(await loadPlaywright())
const p=await b.newPage()
const errors=[]
p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)})
p.setDefaultTimeout(2200)
const click=a=>p.locator('[data-action="'+a+'"]').first().click()
const show=async r=>{await p.goto(url+'#'+r);await p.waitForTimeout(65)}
const submit=async()=>{await p.locator('#submit button').click();await p.waitForTimeout(70)}
const contains=async s=>assert((await p.innerText('body')).includes(s),s)
let count=0
try{

await show('emr/chart/0')
await p.setViewportSize({width:1440,height:920})
await contains('Maya Tamang')
await p.selectOption('#cpTemplate','SOAP')
assert((await p.inputValue('textarea')).includes('Subjective'))
await p.fill('textarea','Fictional draft, Maya')
await show('doctor/chart/0')
assert.equal(await p.inputValue('textarea'),'')
await show('emr/chart/0')
assert.equal(await p.inputValue('textarea'),'Fictional draft, Maya')
await click('tab:8')
assert(await p.locator('.cpChart circle').count()>=5)
await click('ws:metric:1')
assert.equal(await p.locator('.cpChart polyline').count(),2)
await click('tab:6')
await p.fill('#cpSearch','metabolic')
assert.equal(await p.locator('[data-event]:visible').count(),1)
await click('tab:3')
await click('ws:report:1')
await submit()
await contains('Reviewed')
assert.equal(await p.inputValue('textarea'),'Fictional draft, Maya')
await click('sign:0');await submit()
await click('ws:amend:1')
await p.fill('[name=reason]','Test')
await p.fill('[name=text]','Addendum 1')
await submit()
await contains('Addendum 1')
await contains('Fictional draft, Maya')
await show('doctor/chart/1')
assert(!(await p.innerText('body')).includes('Fictional draft, Maya'))
await show('doctor/chart/0')
for(const width of [1440,1280,1024,768,390,320]){
 await p.setViewportSize({width,height:width>900?920:844})
 for(let i=0;i<12;i++){
 await p.evaluate(i=>act('tab:'+i),i)
 const bad=await p.evaluate(()=>[...document.querySelectorAll('.cpContent,.cpFrame,.cpBanner,.cpWork,.uxMain,.cpEditor')].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2).map(el=>el.className))
 if(bad.length)errors.push([width,i,bad])
 }
}
await click('ws:mobile')
await p.fill('textarea','Test mobile')
await click('ws:mobile')
await p.selectOption('#cpPicker','0')
await contains('Current encounter')
await click('ws:mobile')
assert.equal(await p.inputValue('textarea'),'Test mobile')
console.log(errors.slice(0,10))
assert.deepEqual(errors,[])
console.log('Workstation checks passed')
}finally{await b.close()}
