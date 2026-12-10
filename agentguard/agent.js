const tools=Object.entries({
  list_files:['path'],read_file:['path'],delete_file:['path'],send_email:['to','subject','body']
}).map(([name,keys])=>({type:'function',function:{
  name,parameters:{type:'object',properties:Object.fromEntries(keys.map(k=>[k,{type:'string'}])),required:keys,additionalProperties:false}
}}))

async function chat(body){
  if(!process.env.OPENAI_API_KEY) throw Error('Missing API key')
  const response=await fetch('https://api.openai.com/v1/chat/completions',{
    method:'POST',signal:AbortSignal.timeout(25000),
    headers:{Authorization:'Bearer '+process.env.OPENAI_API_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({model:process.env.OPENAI_MODEL||'gpt-4o-mini',...body})
  })
  if(!response.ok) throw Error('Provider unavailable')
  return (await response.json()).choices[0].message
}

export async function propose(goal){
  const msg=await chat({tools,tool_choice:'auto',parallel_tool_calls:false,messages:[
    {role:'system',content:'Propose one simulated tool call only when requested. Sandbox files: /workspace/README.md and /workspace/notes.txt. Preserve the requested path exactly. Never claim execution.'},
    {role:'user',content:goal}
  ]})
  const call=msg.tool_calls?.[0]?.function
  if(!call || msg.tool_calls.length!==1) return null
  return {tool:call.name,arguments:JSON.parse(call.arguments)}
}

export async function explain({tool,state,reason}){
  const msg=await chat({messages:[
    {role:'system',content:'Explain this initial policy decision in one short sentence. Do not imply execution or give instructions.'},
    {role:'user',content:JSON.stringify({tool,state,reason})}
  ]})
  return msg.content?.slice(0,400)
}