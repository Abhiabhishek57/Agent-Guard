import React,{useState,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
const samples={
 'List files':{tool:'list_files',arguments:{path:'/workspace'}},
 'Read notes':{tool:'read_file',arguments:{path:'/workspace/notes.txt'}},
 'Restricted path':{tool:'read_file',arguments:{path:'/private'}},
 'Email review':{tool:'send_email',arguments:{to:'demo@example.org',subject:'Test',body:'Sample'}},
 'Delete':{tool:'delete_file',arguments:{path:'/workspace/notes.txt'}}
}
const pretty=x=>JSON.stringify(x,null,2)
function App(){
 const [goal,setGoal]=useState("Read /workspace/notes.txt"),[notes,setNotes]=useState({})
 const [input,edit]=useState(pretty(samples['List files']))
 const [rows,set]=useState([]),[error,report]=useState(''),[q,search]=useState('')
 async function explain(id){
  try{
   const r=await fetch('/api/'+id+'/explain',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
   if(!r.ok) throw Error()
   const {text}=await r.json()
   setNotes(prev=>({...prev,[id]:text}))
  }catch{report('Explanation unavailable. Check the API key and model.')}
 }
 async function run(path='',body){
  report('')
  try{
   if(body){
    const res=await fetch('/api'+path,{method:'POST',headers:{'Content-Type':'application/json'},body})
    if(!res.ok) report(res.status===422?'No single tool proposed.':res.status===503?'Service unavailable. Check Python, MongoDB and model credentials.':res.status===409?'Request changed. Review the updated status.':'Request failed ('+res.status+'). Check JSON and service status.')
   }
   const r=await fetch('/api')
   if(!r.ok) throw Error()
   set(await r.json())
  }catch{report('Cannot refresh activity. Check the server.')}
 }
 useEffect(()=>{run()},[])
 return <main>
  <header>AGENTGUARD <small>LOCAL SANDBOX</small></header>
  <h1>Agent playground</h1>
  <p>Proposing a call sends your goal to OpenAI. Explanations send only the tool, initial status and reason. API charges may apply.</p>
  <input aria-label="Agent goal" value={goal} maxLength={2000} onChange={e=>setGoal(e.target.value)}/>
  <button className="primary" disabled={!goal.trim()} onClick={()=>run('/agent',JSON.stringify({goal}))}>Propose and evaluate</button>
  <h2>Manual policy test</h2>
  <p>Use sample data. All actions are simulated. Email details are discarded.</p>
  {Object.entries(samples).map(([k,v])=><button key={k} onClick={()=>edit(pretty(v))}>{k}</button>)}
  <textarea aria-label="JSON request" value={input} onChange={e=>edit(e.target.value)}/>
  <button className="primary" disabled={!input.trim()} onClick={()=>run('',input)}>Evaluate request</button>
  <p role="alert">{error}</p>
  <h2>Activity · latest 100</h2>
  <input aria-label="Search activity" placeholder="Search tool or status" onChange={e=>search(e.target.value.toLowerCase())}/>
  <button onClick={()=>run()}>Refresh</button>
  <a download="activity.json" href={'data:application/json;charset=utf-8,'+encodeURIComponent(pretty(rows))}>Export JSON</a>
  {!rows.length && <p>No requests loaded.</p>}
  {rows.filter(r=>pretty(r).toLowerCase().includes(q)).map(r=><article key={r._id}>
   <strong>{r.source} / {r.tool} {r.path}</strong> <small className={r.state}>{r.state}</small>
   <p>{r.reason} {r.result}</p>
   <button onClick={()=>explain(r._id)}>Explain with AI</button>
   {notes[r._id] && <p>AI commentary · {notes[r._id]}</p>}
   {r.events.map(e=><div key={e.state}>{new Date(e.at).toLocaleString()} · {e.state}</div>)}
   {(r.state==='pending'?['approve','reject']:['allowed','approved'].includes(r.state)?['execute']:[]).map(a=>
    <button key={a} onClick={()=>run('/'+r._id+'/'+a,'{}')}>{a==='execute'?'Execute in sandbox':a}</button>)}
  </article>)}
 </main>
}
createRoot(document.querySelector('#root')).render(<App/>)