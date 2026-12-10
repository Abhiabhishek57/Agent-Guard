import test from 'node:test'
import assert from 'node:assert/strict'
import {evaluate,transition} from './core.js'
for(const [tool,args,state] of [
 ['list_files',{path:'/workspace'},'allowed'],
 ['read_file',{path:'/workspace/notes.txt'},'allowed'],
 ['read_file',{path:'/workspace/../private'},'blocked'],
 ['delete_file',{},'blocked'],['shell',{},'blocked'],
 ['send_email',{},'blocked'],['read_file',{path:[]},'blocked']
]) test(tool+' '+JSON.stringify(args),async()=>{
 const row=await evaluate({tool,arguments:args})
 assert.equal(row.state,state)
 assert.equal(Boolean(transition(row,'execute')),state==='allowed')
 assert.equal(transition(row,'approve'),null)
})
test('email redaction and one-way transitions',async()=>{
 const row=await evaluate({tool:'send_email',arguments:{to:'secret@example.org',body:'secret',subject:'secret'}})
 assert.equal(row.state,'pending')
 assert.ok(!JSON.stringify(row).includes('secret'))
 assert.equal(transition(row,'execute'),null)
 assert.equal(transition({...row,...transition(row,'reject')},'execute'),null)
 Object.assign(row,transition(row,'approve'))
 assert.equal(row.state,'approved')
 Object.assign(row,transition(row,'execute'))
 assert.equal(row.state,'executed')
 assert.equal(transition(row,'execute'),null)
})