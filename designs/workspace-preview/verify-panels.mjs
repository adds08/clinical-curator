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

for(const width of [320,390,768,1024,1280,1440]){
await p.setViewportSize({width,height:880})
const issues=await p.evaluate(()=>{
 const found=[]
 for(const [app] of Object.entries(sections)){
 const paths=window.eval('routes("'+app+'")').map(([r])=>app+'/'+r)
 for(const path of paths){
 history.replaceState(null,'','#'+path)
 draw()
 for(const selector of ['.uxTop','.uxMain','.uxPocket','.uxBody']){
 const el=document.querySelector(selector)
 if(el&&el.scrollWidth>el.clientWidth+3)found.push(path+' '+selector+' '+(el.scrollWidth-el.clientWidth))
 }
 }
 }
 return found
})
console.log(width,issues.length,issues.slice(0,9))
}
}finally{await b.close()}
