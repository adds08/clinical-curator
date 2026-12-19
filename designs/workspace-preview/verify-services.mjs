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

await show('emr/services')
await p.screenshot({path:fileURLToPath(new URL('./services.png',import.meta.url))})
await p.fill('#serviceQuery','bank')
assert.equal(await p.locator('.destination:visible').count(),1)
await p.keyboard.press('Tab')
assert.equal(await p.evaluate(()=>document.activeElement.hash),'#emr/blood')
assert.equal(await p.evaluate(()=>getComputedStyle(document.activeElement).outlineStyle),'solid')
await p.keyboard.press('Enter')
await contains('Blood bank')
await show('emr/stores')
await click('ticket')
await p.fill('[name=name]','Gloves')
await p.fill('[name=value]','40 pairs')
await submit()
for(let i=0;i<2;i++){
await click('ticketStep:0')
await p.fill('[name=note]','Stock check '+i)
await submit()
}
await show('ops/stores')
await click('ticketView:0')
await contains('Stock check 1')
await p.keyboard.press('Escape')
await show('doctor/chart/0')
await click('tab:5')
await click('newFact:0')
await p.selectOption('[name=kind]','Care goal')
await p.fill('[name=value]','Bring test card')
await submit()
await show('patient/journey')
await contains('Bring test card')
await show('patient/careteam')
await click('specialty:2')
await p.waitForTimeout(110)
await contains('Dr. Ashok Karki')
await click('slot:2');await click('reviewVisit')
await contains('Cardiology')
for(const r of ['emr/today','emr/services','doctor/today','ops/queue','patient/home']){
 await show(r)
 const low=await p.evaluate(()=>{
 const lum=rgb=>rgb.map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((v,c,i)=>v+c*[.2126,.7152,.0722][i],0)
 const parse=c=>c.match(/[\d.]+/g).map(Number)
 const fails=[]
 for(const el of document.querySelectorAll('body *')){
 if(!el.offsetWidth||!Array.from(el.childNodes).some(n=>n.nodeType===3&&n.textContent.trim())||el.matches('i,script'))continue
 let bg=el
 while(bg&&parse(getComputedStyle(bg).backgroundColor)[3]===0&&getComputedStyle(bg).backgroundImage==='none')bg=bg.parentElement
 if(!bg||getComputedStyle(bg).backgroundImage!=='none')continue
 const s=getComputedStyle(el),a=lum(parse(s.color)),b=lum(parse(getComputedStyle(bg).backgroundColor)),ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05)
 if(ratio<(parseFloat(s.fontSize)>=24?3:4.5))fails.push([el.textContent.trim().slice(0,20),ratio.toFixed(2),s.color])
 }
 return fails.slice(0,6)
 })
 console.log(r,low)
}
assert.deepEqual(errors,[])
console.log('Service checks passed')
}finally{await b.close()}
