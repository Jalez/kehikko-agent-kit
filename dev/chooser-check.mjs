// Exercise the page's actual React state and hosted header with synthetic sessions only.
import { chromium, webkit } from 'playwright-core'
import assert from 'node:assert/strict'
const fixture = `
import React from 'react'
import {createRoot} from 'react-dom/client'
import {useSessionsPage} from './src/page/sessions-page-state.ts'
import {openStep} from './src/page/open-step.ts'
import {viewHeader, showStep, itemSession, VIEW, NEW, NOT_CONNECTED} from './src/page/conversations.ts'
const root = createRoot(document.body)
const at = {key:'here', projectPath:'/test', parts:[]}
const hosted = {presses:{}, header:items=>window.menu=items.find(i=>i.id===VIEW)}
let ids, saved, gate, visit, request, taskFixture
const api = {
  place:async(p,key)=>taskFixture ?? ({program:{found:true,name:'Test'}, own:key==="here"?ids[0]:"other", attached:key==="here"?ids.slice(0,1):["other"],
    sessions:(key==="here"?ids:["other"]).map(id=>({id,label:id}))}),
  detach:async(p,k,id)=>{ await gate; ids=ids.filter(i=>i!==id) }
}
const parts = {
  components:{useTileSize:()=>({tile:false})}, closed:{}, codes:{rested:42},
  words:{brief:s=>s, standing:()=>null, disconnected:s=>s,
    footer:{marks:{},noneConnected:'None',startedHere:'Started',hereCommand:'here'}},
  header:{items:viewHeader,ids:{view:VIEW,fresh:NEW,notConnected:NOT_CONNECTED},toggles:[]},
  connected:list=>list?.sessions??[], placeId:a=>a.key, projectOf:a=>a.projectPath,
  relinked:()=>null,surplus:()=>[],showStep:(show,acted,list)=>showStep(show,acted,list,(ask,was)=>ask.at!==was?.at),
  answers:{read:()=>null},remembered:{at:()=>({read:()=>saved,keep:(k,s)=>saved=s})},
  decide:openStep
}
function Page({at}){
  const state=useSessionsPage({at,api,parts,hosted,settleMs:10,show:request})
  window.state=state
  const shown=state.view ? state.view.session??'new' : 'chooser'
  if (historyLog.at(-1)!==shown) historyLog.push(shown)
  return state.prompt
}
window.start=(rows,selected)=>{
  ids=rows; saved=selected; gate=null; request=null; taskFixture=null; window.historyLog=[]
  visit=crypto.randomUUID()
  move("here")
}
window.taskCase=(item, personal, missing=false)=>{
  taskFixture = {
    program:{found:true,name:'Test'}, own:personal?'personal':null, attached:personal?['personal']:[],
    sessions:[
      {id:'task',label:'Task',task:true,attention:true,...(missing?{missing:true}:{})},
      ...(personal?[{id:'personal',label:'Personal'}]:[]),
    ],
  }
  window.historyLog=[]
  visit=crypto.randomUUID()
  window.jump(item)
}
window.remount=()=>{
  window.historyLog=[]
  visit=crypto.randomUUID()
  move('here')
}
window.jump=item=>{
  request=item?{subject:'agent-session',id:itemSession(item),at: 'inbox-'+crypto.randomUUID()}:null
  move('here')
}
window.failOpen=()=>state.stood(state.view,{at:'closed',code:43})
window.move=key=>root.render(<Page key={visit} at={{...at,key}}/>)
window.pick=value=>hosted.presses.current({item:VIEW,value:value==='new'?NEW:value})
window.removeRow=(value,delay=false)=>{
  if(delay) gate=new Promise(resolve=>window.finish=resolve)
  const {token}=menu.options.find(o=>o.id===value)
  window.result=hosted.presses.current({item:VIEW,value,token,pass:'test',optionAction:'delete'})
}
`
const build = await Bun.build({
  entrypoints: ['fixture.jsx'], format:'iife', target:'browser',
  plugins:[{name:'fixture',setup(builder){
    builder.onResolve({filter:/fixture\.jsx$/},()=>({path:process.cwd()+'/fixture.jsx'}))
    builder.onLoad({filter:/fixture\.jsx$/},()=>({contents:fixture,loader:'jsx'}))
  }}],
})
if (!build.success) throw new AggregateError(build.logs)
const browser = process.argv.includes('--chrome') ? await chromium.launch({channel:'chrome'}) : await webkit.launch()
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', e=>console.error(e.message,e.stack?.slice(0,350)))
  await page.route('**/*', route=>route.fulfill({contentType:'text/html',body:'<body></body>'}))
  await page.goto('https://module.test/')
  await page.addScriptTag({content:await build.outputs[0].text()})
  const shown = id=>page.waitForFunction(id=>historyLog.at(-1)===id,id)
  const start = async (rows=['owner','second'],selected='second')=>{
    await page.evaluate(([rows,id])=>start(rows,id),[rows,selected])
    await shown(rows[0])
    if (selected!==rows[0]) {
      await page.evaluate(id=>pick(id),selected)
      await shown(selected)
    }
    await page.waitForFunction(()=>window.menu?.options.some(o=>o.token))
  }
  const check = async expected=>{
    assert.equal(await page.evaluate(()=>result),true)
    await page.waitForFunction(()=>Boolean(state.here))
    await page.waitForTimeout(80)
    assert.deepEqual(await page.evaluate(()=>historyLog),expected)
  }
  await start()
  await page.evaluate(()=>state.requestDetach('second'))
  await page.getByText('Cancel').click()
  assert.deepEqual(await page.evaluate(()=>historyLog),['chooser','owner','second'])
  await page.evaluate(()=>removeRow('second'))
  await check(['chooser','owner','second','chooser'])
  await page.evaluate(()=>pick('owner'))
  await shown('owner')
  await start()
  await page.evaluate(()=>removeRow('second'))
  await shown('chooser')
  await page.waitForFunction(()=>window.menu?.options.some(o=>o.id==='new-conversation'))
  await page.evaluate(()=>pick('new'))
  await shown('new')
  await start(['second'])
  await page.evaluate(()=>removeRow('second'))
  await check(['chooser','second','chooser','new'])
  await start()
  await page.evaluate(()=>removeRow('owner'))
  await check(['chooser','owner','second'])
  await start()
  await page.evaluate(()=>removeRow('second',true))
  await page.evaluate(()=>pick('owner'))
  await shown('owner')
  await page.evaluate(()=>finish())
  await check(['chooser','owner','second','owner'])
  assert.equal(await page.evaluate(()=>state.farewellHere),false)
  await page.evaluate(()=>state.stood(state.view,{at:'closed',code:42}))
  await page.waitForFunction(()=>historyLog.length===6)
  await shown('owner')
  await start()
  await page.evaluate(()=>removeRow('owner',true))
  await page.evaluate(()=>pick('owner'))
  await shown('owner')
  await page.evaluate(()=>finish())
  await check(['chooser','owner','second','owner','chooser'])
  await start()
  await page.evaluate(()=>state.said(state.view,{exists:true}))
  await page.waitForFunction(()=>state.view.kept)
  await page.evaluate(()=>removeRow('second',true))
  await page.evaluate(()=>move('there'))
  await shown('other')
  await page.evaluate(()=>finish())
  await check(['chooser','owner','second','chooser','other'])
  assert.deepEqual(await page.evaluate(()=>state.views.map(v=>v.session)),['other'])

  // Normal opening and remount have no navigation request.
  await page.evaluate(()=>taskCase(null,false))
  await page.waitForFunction(()=>state.choosingTask && menu?.options.some(row=>row.id==='task'))
  await page.waitForTimeout(80)
  assert.deepEqual(await page.evaluate(()=>historyLog),['chooser'])
  await page.evaluate(()=>pick('task'))
  await shown('task')
  assert.equal(await page.evaluate(()=>state.view.exact),true)
  await page.evaluate(()=>taskCase(null,true))
  await shown('personal')
  await page.evaluate(()=>jump('task:decision:one'))
  await shown('task')
  assert.deepEqual(await page.evaluate(()=>historyLog),['chooser','personal','task'])

  // A Go to it carried on initial mount must win before ordinary restore.
  await page.evaluate(()=>taskCase('task:decision:one',true))
  await shown('task')
  assert.deepEqual(await page.evaluate(()=>historyLog),['chooser','task'])
  assert.equal(await page.evaluate(()=>state.view.exact),true)
  await page.evaluate(()=>remount())
  await shown('task')
  assert.deepEqual(await page.evaluate(()=>historyLog),['chooser','task'])
  await page.evaluate(()=>failOpen())
  await shown('chooser')
  await page.waitForTimeout(80)
  assert.deepEqual(await page.evaluate(()=>historyLog),['chooser','task','chooser'])
  await page.evaluate(()=>taskCase('task:decision:one',true,true))
  await page.waitForFunction(()=>Boolean(state.here))
  await page.waitForTimeout(80)
  assert.deepEqual(await page.evaluate(()=>historyLog),['chooser'])
} finally { await browser.close() }
