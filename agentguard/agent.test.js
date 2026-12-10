import test from 'node:test'
import assert from 'node:assert/strict'
import {propose,explain} from './agent.js'
import {evaluate} from './core.js'

test('model proposals remain subject to Python policy',async t=>{
 process.env.OPENAI_API_KEY='mock'
 let message,body
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  body=JSON.parse(opts.body)
  return Response.json({choices:[{message}]})
 })
 message={tool_calls:[{function:{name:'delete_file',arguments:'{"path":"/private"}'}}]}
 assert.equal((await evaluate(await propose('delete file'))).state,'blocked')
 message={content:'No call'}
 assert.equal(await propose('hello'),null)
 await explain({tool:'send_email',state:'pending',reason:'review',arguments:{body:'private'},path:'private'})
 assert.ok(!JSON.stringify(body).includes('private'))
 assert.ok(!body.tools)
})