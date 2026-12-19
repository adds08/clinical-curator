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
await show('emr')
const routes=await p.evaluate(()=>Object.entries(sections).flatMap(([app])=>window.eval('routes("'+app+'")').map(([r])=>app+'/'+r)))
for(const w of [1440,390,320,768,1024,1280]){
 await p.setViewportSize({width:w,height:w<600?844:930})
 for(const r of [...routes,'emr/chart/0','doctor/chart/1','patient/book','ops/review/1']){
 await show(r)
 const issues=await p.evaluate(()=>[document.body.scrollWidth>innerWidth+2?'overflow '+document.body.scrollWidth:'',...Array.from(document.querySelectorAll('i')).filter(i=>i.innerText==='').map(i=>i.outerHTML)].filter(Boolean))
 if(issues.length)errors.push([w,r,issues])
 count++
 if((w===1440||w===390)&&['emr/today','doctor/today','patient/home','ops/queue','emr/ward','emr/chart/0'].includes(r))await p.screenshot({path:fileURLToPath(new URL('./'+r.replace('/','-')+w+'.png',import.meta.url))})
 }
}
console.log('Checked',count,'pages',errors.slice(0,14))
await p.setViewportSize({width:1440,height:940})
await show('doctor')
await click('site:1');await contains('Soni Lama')
await show('doctor/chart/0');await contains('Select a patient')
await show('doctor');await click('site:0')
await show('emr/chart/1')
await click('tab:1');await p.fill('textarea','Arjun note');await click('sign:1');await submit()
await show('emr/chart/0');await click('tab:1');assert(!(await p.innerText('body')).includes('Arjun note'))
await click('tab:2');await click('new:lab:0')
await p.fill('[name=detail]','Sample marker')
await submit()
await show('emr/lab')
const k=await p.evaluate(()=>jobs.length-1)
for(let i=0;i<3;i++){
 await click('advance:'+k)
 if(i===2)await p.fill('[name=report]','Test report')
 await submit()
}
await show('patient/records')
assert(!(await p.innerText('body')).includes('Sample marker'))
await show('emr/lab');await click('advance:'+k);await submit()
await show('patient/records');await contains('Sample marker')
await click('family');await click('person:10');await show('patient/records')
assert(!(await p.innerText('body')).includes('Sample marker'))
await click('family');await click('person:0')
await show('ops')
assert(await p.locator('[data-action="approve:0"]').isDisabled())
await p.check('#idcheck');await p.check('#regcheck');await click('approve:0');await submit()
await show('ops/audit');await contains('Approved')
await p.setViewportSize({width:390,height:844})
await show('patient')
await click('book');await click('day:1');await click('slot:2');await click('reviewVisit');await click('confirmVisit')
await p.waitForTimeout(100);await contains('11:15 AM')
await show('doctor/schedule');await contains('11:15 AM')
await show('emr');await click('menu');await p.locator('dialog a[href="#emr/ward"]').click();await contains('Bed board')
await click('admit:A02');await submit()
await show('emr');await click('register');await p.fill('[name=name]','Demo New');await p.fill('[name=age]','33');await p.fill('[name=reason]','New walk-in');await submit();await contains('Demo New')
console.log('Workflows passed')
assert.deepEqual(errors,[])
}finally{await b.close()}
