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

await show('emr/review')
await contains('Patient directory')
for(const width of [1440,1280,1024,768,390,320]){
 await p.setViewportSize({width,height:width>900?960:844})
 await p.waitForTimeout(100)
 const stable=await p.evaluate(async()=>{
  const grid=document.querySelector('.gscroll'), pos=s=>document.querySelector(s).getBoundingClientRect()
  const top=pos('thead').top,foot=pos('.gpager').top,left=pos('tbody td').left
  grid.scrollBy(90,190)
  await new Promise(requestAnimationFrame)
  const ok=grid.scrollTop>0&&Math.abs(pos('thead').top-top)<1&&pos('.gpager').top===foot&&Math.abs(pos('tbody td').left-left)<1&&document.body.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight
  grid.scrollTo(0,0)
  return ok
 })
 assert(stable,'Fixed grid at '+width)
 if(width===1440||width===390)await p.screenshot({path:fileURLToPath(new URL('./new'+width+'.png',import.meta.url))})
 console.log(width,await p.evaluate(()=>[document.body.scrollWidth,document.querySelector('.gscroll').scrollWidth,document.querySelector('.gscroll').clientWidth]))
}
await p.setViewportSize({width:1440,height:940})
const cmd=k=>p.locator('[data-gridcmd="'+k+'"]').first().click()
await p.click('#uxCollapse')
assert(await p.locator('.uxRail').evaluate(x=>x.offsetWidth<60))
await cmd('filters')
assert(!(await p.locator('[data-field=patient]').isVisible()))
await cmd('filters')
await cmd('sort-age')
assert.equal(await p.locator('th[data-key=age]').getAttribute('aria-sort'),'ascending')
await p.selectOption('[data-field=status]','Waiting')
assert.equal(await p.locator('tbody tr').count(),2)
await cmd('clear')
await p.click('#uxCollapse')
await p.locator('[data-tab="2"]').click()
await contains('Maya Tamang')
await p.locator('.gpatient').first().click()
await contains('Patient preview')
await p.locator('#uxStar').click()
await p.keyboard.press('Escape')
await p.locator('[data-tab="0"]').click()
await p.fill('[data-field=global]','VM-1042')
await contains('Maya Tamang')
await show('emr/patients')
await contains('Maya Tamang')
await cmd('clear')
await contains('1–25 of 438')
for (const key of ['doctor','patient','ops','emr']){
 await p.click('#uxSwitch')
 await p.locator('dialog a[href="#'+key+'"]').click()
 await p.waitForSelector('.ux-'+key)
 assert(await p.locator('.uxRail .uxActive').count()===1)
}
assert.deepEqual(errors,[])
console.log('Review passed')
}finally{await b.close()}
