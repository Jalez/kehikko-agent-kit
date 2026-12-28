// Bundle a fixture in memory. No host, terminal or saved sessions.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const fixture = `
import React from 'react'
import {createRoot} from 'react-dom/client'
import {Questions} from './src/page/questions.tsx'
const root = createRoot(document.body)
window.sent = []
window.show = (session, text) => root.render(<Questions session={session} ready items={
  ['legacy-123','12345678-abcdef'].map((id,i)=>({
    id:session+':decision:'+id, session, state:'attention',
    question:{text:i?'Second?':text, choices:['Yes','No'], to:{module:'m',session}}
  }))
} send={(command,current,finish)=>{
  window.complete=()=>{if(current()) window.sent.push(command);finish(current())}
  return true
}}/>)
show('s','First?')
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
  await page.addScriptTag({content:await build.outputs[0].text()})
  const button = name => page.getByRole('button',{name,exact:true})
  const send = button('Send reply')
  await button('Reply to First?').click()
  assert(await send.isDisabled())
  await button('Yes').click()
  assert.deepEqual(await page.evaluate(()=>sent),[])
  await send.click()
  await page.evaluate(()=>show('s','Changed?'))
  await button('Reply to Changed?').waitFor()
  await page.evaluate(()=>complete())
  await button('Reply to Changed?').click()
  await button('No').click()
  await send.click()
  await page.evaluate(()=>show('other','New?'))
  await button('Reply to New?').waitFor()
  await page.evaluate(()=>complete())
  assert.deepEqual(await page.evaluate(()=>sent),[])
  await button('Reply to New?').click()
  await button('No').click()
  await send.click()
  await page.evaluate(()=>complete())
  await button('Reply to Second?').click()
  await page.getByRole('textbox',{name:'Your reply to Second?'}).fill('My answer')
  await send.last().click()
  assert.deepEqual(await page.evaluate(()=>{complete();return sent}),['reply legacy-123 No','reply 12345678-abcdef My answer'])
  console.log('Question smoke passed')
} finally { await browser.close() }
