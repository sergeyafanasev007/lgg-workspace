// Fixed-scope maintenance tools. Sites owns MCP transport/identity; never accepts
// arbitrary dates, file IDs, usernames, database SQL or publication parameters.
const definitions = [
  {name:'content_retention_status', description:'Inspect counts of LGG content-plan publications due for their seven-day retention cleanup, and pending object removals. Read only.', inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}},
  {name:'cleanup_due_content',description:'Apply the school owner’s authorized seven-calendar-day retention policy using the current Moscow date. Delete only due publications and unshared attached files; retry queued R2 removals. No arbitrary delete parameters.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:true,idempotentHint:true,openWorldHint:false}}
]
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers})
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(v=>v.toString(16).padStart(2,'0')).join('')
async function authorized(req,env){
  const email=req.headers.get('oai-authenticated-user-email')
  const user=req.headers.get('oai-authenticated-user-id')
  if(!user||!email||!env.LGG_CLEANUP_OWNER_HASH)return false
  const actual=await hash(email.trim().toLowerCase())
  const expected=String(env.LGG_CLEANUP_OWNER_HASH)
  if(expected.length!==actual.length)return false
  let mismatch=0
  for(let i=0;i<actual.length;i++)mismatch|=actual.charCodeAt(i)^expected.charCodeAt(i)
  return mismatch===0
}
export async function handleRetentionMcp(req,env,cleanup,inspect){
  if(req.method!=='POST')return response({error:'Method not allowed'},405)
  // Owner checks apply to operations, not the non-sensitive discovery catalog.
  let msg
  try{const body=await req.text();if(body.length>10000)return response({error:'Request too large'},413);msg=JSON.parse(body)}catch{return response({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}},400)}
  const id=msg?.id??null
  const ok=result=>response({jsonrpc:'2.0',id,result})
  const err=(code,message,status=200)=>response({jsonrpc:'2.0',id,error:{code,message}},status)
  if(msg?.jsonrpc!=='2.0')return err(-32600,'Invalid request',400)
  if(msg.method==='server/discover')return ok({supportedVersions:['2026-07-28'],capabilities:{tools:{}}})
  if(msg.method==='initialize')return ok({protocolVersion:msg.params?.protocolVersion||'2026-07-28',capabilities:{tools:{}},serverInfo:{name:'LGG retention',version:'1'}})
  if(msg.method==='notifications/initialized')return new Response(null,{status:202})
  if(msg.method==='ping')return ok({})
  if(msg.method==='tools/list')return ok({tools:definitions})
  if(msg.method!=='tools/call')return err(-32601,'Method not found')
  if(!await authorized(req,env))return err(-32001,'Owner authorization required',403)
  const name=msg.params?.name, args=msg.params?.arguments??{}
  if(!args||Array.isArray(args)||typeof args!=='object'||Object.keys(args).length||!definitions.some(x=>x.name===name))return err(-32602,'Invalid tool arguments')
  try{
    const result=name==='content_retention_status'?await inspect(env):await cleanup(env)
    return ok({content:[{type:'text',text:JSON.stringify(result)}],isError:false})
  }catch{return ok({content:[{type:'text',text:'Cleanup not confirmed. Retry safely; queued deletions remain pending.'}],isError:true})}
}
