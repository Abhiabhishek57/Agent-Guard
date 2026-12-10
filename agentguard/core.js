import {execFile} from 'node:child_process'
import {fileURLToPath} from 'node:url'

export function evaluate(input){
  return new Promise((resolve,reject)=>{
    const child=execFile(process.env.PYTHON || 'python',
      [fileURLToPath(new URL('./policy.py',import.meta.url))],
      {timeout:4000},(err,out)=>{
        if(err) return reject(err)
        try {resolve(JSON.parse(out))} catch(e){reject(e)}
      })
    child.stdin.on('error',reject)
    child.stdin.end(JSON.stringify(input))
  })
}

export function transition(row,action){
  if(row.state==='pending' && ['approve','reject'].includes(action))
    return {state:action==='approve'?'approved':'rejected'}
  if(action!=='execute') return null
  if(row.state==='approved' && row.tool==='send_email')
    return {state:'executed',result:'Email simulated. Nothing sent.'}
  if(row.state!=='allowed') return null
  if(row.tool==='list_files' && row.path==='/workspace')
    return {state:'executed',result:'README.md, notes.txt'}
  if(row.tool==='read_file'){
    const result=new Map([['/workspace/README.md','AgentGuard sandbox'],['/workspace/notes.txt','Sample notes']]).get(row.path)
    if(result) return {state:'executed',result}
  }
  return null
}