// bun dev/recovery-check.mjs — two synthetic origins, no saved sessions.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const fixture = `
import React from 'react'
import {createRoot} from 'react-dom/client'
import {AttachmentChoices, DetachRows} from './src/page/others-here.ts'
const root = createRoot(document.body)
window.calls = []
window.show = (place, attached) => root.render(<AttachmentChoices place={place}
 listing={{attached,sessions:[{id:'a', label:'First'},{id:'b',label:'Second'}]}}
 keep={async id=>{
   calls.push([place,id,attached])
   if (calls.length === 1) throw Error('Listing changed')
 }}/>)
window.detach = () => root.render(<DetachRows listing={{attached:['lost'],sessions:[]}}
 Button={({onClick,children})=><button onClick={onClick}>{children}</button>}
 detach={async id=>{calls.push(id);throw Error('Detach refused')}}/>)
show('here',['a','b'])
`
const build = await Bun.build({
  entrypoints: ['fixture.jsx'], format:'iife', target:'browser',
  plugins:[{name:'fixture',setup(builder){
    builder.onResolve({filter:/fixture\.jsx$/},()=>({path:process.cwd()+'/fixture.jsx'}))
    builder.onLoad({filter:/fixture\.jsx$/},()=>({contents:fixture,loader:'jsx'}))
  }}],
})
if (!build.success) throw new AggregateError(build.logs)
const browser = await chromium.launch({channel:'chrome',headless:true})
try {
  const page = await browser.newPage({viewport:{width:360,height:640}})
  page.setDefaultTimeout(3000)
  page.on('console', msg => console.log(msg.text()))
  const script = await build.outputs[0].text()
  await page.route('**/*', route => route.fulfill({contentType:'text/html', body:
    route.request().url().startsWith('https://host.test/')
      ? '<iframe sandbox="allow-scripts allow-same-origin" src="https://module.test/"></iframe>'
      : '<body><script>'+script+'</script>'}))
  await page.goto('https://host.test/')
  const frame = page.frames()[1]
  const choose = frame.getByRole('button',{name:/First/})
  await choose.click()
  assert.deepEqual(await frame.evaluate(()=>calls), [])
  await frame.getByRole('button',{name:'Cancel'}).click()
  await choose.click()
  const keep = frame.getByRole("button",{name:"Keep a",exact:true})
  await keep.waitFor()
  await frame.evaluate(()=>show("there",["a","b"]))
  await keep.waitFor({state:"detached"})
  await choose.click()
  await keep.waitFor()
  await frame.evaluate(()=>show("there",["a","b","gone"]))
  await keep.waitFor({state:"detached"})
  await choose.click()
  await keep.click()
  assert.match(await frame.getByRole("alert").innerText(),/Listing changed/)
  assert.deepEqual(await frame.evaluate(()=>calls), [["there","a",["a","b","gone"]]])
  await keep.click()
  await keep.waitFor({state:'detached'})
  assert.equal(await frame.evaluate(()=>calls.length), 2)
  await frame.evaluate(()=>detach())
  await frame.getByRole('button',{name:'Detach',exact:true}).click()
  assert.equal(await frame.evaluate(()=>calls.length), 2)
  await frame.getByRole('button',{name:'Detach lost'}).click()
  assert.match(await frame.getByRole('alert').innerText(),/Detach refused/)
  assert.equal(await frame.evaluate(()=>calls[2]), 'lost')
} finally { await browser.close() }
