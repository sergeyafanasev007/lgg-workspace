import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {handleRetentionMcp} from '../worker/content-retention-mcp.js'
const email='owner@example.invalid', env={LGG_CLEANUP_OWNER_HASH:createHash('sha256').update(email).digest('hex')}
const valid={'oai-authenticated-user-id':'synthetic-owner','oai-authenticated-user-email':email}
let writes=0, reads=0
const cleanup=async()=>{writes++;return{expiredPosts:0,removedFiles:0,deletedObjects:0,pendingObjects:0,failedObjects:0}}
const inspect=async()=>{reads++;return{expiredPosts:0,candidateFiles:0,pendingObjects:0}}
const req=async(method,params,headers={})=>{const r=await handleRetentionMcp(new Request('https://site.test/mcp',{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})}),env,cleanup,inspect);return {status:r.status,data:await r.json()}}
assert.equal((await req('server/discover')).data.result.supportedVersions[0],'2026-07-28')
assert.deepEqual((await req('tools/list')).data.result.tools.map(x=>x.name),['content_retention_status','cleanup_due_content'])
for(const headers of [{},{'oai-authenticated-user-email':email},{...valid,'oai-authenticated-user-email':'other@example.invalid'}])assert.equal((await req('tools/call',{name:'cleanup_due_content',arguments:{}},headers)).status,403)
assert.equal(writes,0); assert.equal(reads,0)
assert.equal((await req('tools/call',{name:'cleanup_due_content',arguments:{day:'2050-01-01'}},valid)).data.error.code,-32602)
assert.equal(writes,0)
assert.equal((await req('tools/call',{name:'content_retention_status',arguments:{}},valid)).data.result.isError,false)
assert.equal(reads,1); assert.equal(writes,0)
assert.equal((await req('tools/call',{name:'cleanup_due_content',arguments:{}},valid)).data.result.isError,false)
assert.equal(writes,1)
console.log('PASS content retention MCP: owner-only, strict zero arguments, read-only inspection, bounded cleanup')
