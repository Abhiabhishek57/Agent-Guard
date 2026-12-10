import {propose,explain} from './agent.js'
import express from 'express'
import {MongoClient,ObjectId} from 'mongodb'
import {build} from 'esbuild'
import {evaluate,transition} from './core.js'

await build({entryPoints:['console.jsx'],bundle:true,outfile:'public/app.js'})
const client=await MongoClient.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/agentguard')
const records=client.db().collection('requests')
const app=express()
app.use((req,res,next)=>{
  if(req.headers.host!=='127.0.0.1:4100' || (req.method==='POST' &&
    (req.headers.origin!=='http://127.0.0.1:4100'|| !req.is('application/json'))))
    return res.sendStatus(403)
  res.set('Cache-Control','no-store')
  next()
})
app.use(express.static('public'),express.json({limit:'12kb'}))
app.get('/api',async(req,res)=>res.json(await records.find().sort({_id:-1}).limit(100).toArray()))
app.post(['/api','/api/agent'],async(req,res)=>{
  let input=req.body
  if(req.path==='/api/agent'){
    if(typeof input?.goal!=='string'||!input.goal.trim()||input.goal.length>2000) return res.sendStatus(400)
    input=await propose(input.goal)
    if(!input) return res.sendStatus(422)
  }
  const row=await evaluate(input)
  row.source=req.path==='/api/agent'?'agent':'manual'
  row.events=[{state:row.state,at:new Date()}]
  await records.insertOne(row)
  res.status(201).json(row)
})
app.post('/api/:id/explain',async(req,res)=>{
  if(!ObjectId.isValid(req.params.id)) return res.sendStatus(400)
  const row=await records.findOne({_id:new ObjectId(req.params.id)})
  if(!row) return res.sendStatus(404)
  res.json({text:await explain({...row,state:row.events[0].state})})
})
app.post('/api/:id/:action',async(req,res)=>{
  if(!ObjectId.isValid(req.params.id)) return res.sendStatus(400)
  const _id=new ObjectId(req.params.id)
  const row=await records.findOne({_id})
  if(!row) return res.sendStatus(404)
  const change=transition(row,req.params.action)
  if(!change) return res.sendStatus(409)
  const updated=await records.findOneAndUpdate({_id,state:row.state},
    {$set:change,$push:{events:{state:change.state,at:new Date()}}},{returnDocument:'after'})
  if(!updated) return res.sendStatus(409)
  res.json(updated)
})
app.use((err,req,res,next)=>res.sendStatus(err.status || 503))
app.listen(4100,'127.0.0.1',()=>console.log('http://127.0.0.1:4100'))