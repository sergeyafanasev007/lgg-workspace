// Exercise actual Worker logic against isolated SQLite and an in-memory object store.
// No production binding, credentials, data or network requests.
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {build} from 'esbuild'
import {randomUUID as uid, createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'

const built=await build({entryPoints:['worker/server.js'],bundle:true,write:false,platform:'node',format:'esm',define:{LGG_JS:'""',LGG_CSS:'""'}})
const {default:worker,cleanupContentRetention:clean,inspectContentRetention:inspect}=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'))
const queueKind='contentRetentionObjects'
function fixture(){
  const db=new DatabaseSync(':memory:')
  db.exec(readFileSync('drizzle/0000_lgg.sql','utf8'))
  class Stmt {
    constructor(sql,args=[]){this.sql=sql;this.args=args}
    bind(...args){return new Stmt(this.sql,args)}
    first(){return db.prepare(this.sql).get(...this.args)}
    run(){return db.prepare(this.sql).run(...this.args)}
  }
  const bucket=new Map(), deleted=[], failures=new Set()
  let beforeWrite=null, afterDelete=null
  const get=(kind,key)=>{
    const row=db.prepare('SELECT data FROM lgg_records WHERE kind=? AND id=?').get(kind,key)
    return row?JSON.parse(row.data):null
  }
  const all=kind=>db.prepare('SELECT data FROM lgg_records WHERE kind=? ORDER BY id').all(kind).map(r=>JSON.parse(r.data))
  const seed=(kind,row)=>db.prepare('INSERT INTO lgg_records VALUES (?,?,?)').run(kind,row.id,JSON.stringify(row))
  const env={DB:{prepare:sql=>new Stmt(sql),batch(statements){
      if(statements[0].sql.startsWith('INSERT INTO lgg_versions')&&beforeWrite){const hook=beforeWrite;beforeWrite=null;hook()}
      db.exec('BEGIN')
      try{const results=statements.map(s=>({results:db.prepare(s.sql).all(...s.args)}));db.exec('COMMIT');return results}
      catch(e){db.exec('ROLLBACK');throw e}
    }},
    BUCKET:{get:async k=>bucket.get(k),put:async(k,b)=>bucket.set(k,{body:b}),delete:async k=>{
      // Even if R2 is down or D1 acknowledgement later fails, queue precedes byte removal.
      assert.equal(get('files',k),null);assert.ok(get(queueKind,k))
      deleted.push(k)
      if(failures.has(k))throw Error('Isolated R2 failure')
      bucket.delete(k)
      if(afterDelete){const hook=afterDelete;afterDelete=null;hook()}
    }}
  }
  const users={}
  for(const [role,props] of Object.entries({admin:{admin:true},participant:{},reader:{readOnly:true},temporary:{temporary:true}})){
    const token=uid(),staff={id:uid(),login:role,alias:role,epoch:uid(),active:true,rights:[],...props}
    seed('staff',staff)
    db.prepare('INSERT INTO lgg_sessions VALUES(?,?,?,?)').run(createHash('sha256').update(token).digest('hex'),staff.id,staff.epoch,Date.now()+3600000)
    users[role]={token,staff}
  }
  const request=async(method,body,role='admin',path='/api')=>{
    const headers={origin:'https://test.invalid',...(users[role]?{cookie:'__Host-lgg='+users[role].token}:{})}
    if(body!==undefined)headers['content-type']='application/json'
    return worker.fetch(new Request('https://test.invalid'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)}),env)
  }
  const file=attrs=>{const key=uid();seed('files',{id:key,name:'body.txt',mime:'text/plain',task:null,kind:'Материал',size:3,...attrs});bucket.set(key,{body:'abc'});return key}
  const post=(day,status,attachments=[],attrs={})=>{const key=uid();seed('contentPosts',{id:key,version:1,title:'Публикация QA',day,status,channel:'ВКонтакте',time:'',body:'',attachments,task:null,...attrs});return key}
  const retainTree=()=>JSON.stringify(db.prepare("SELECT kind,id,data FROM lgg_records WHERE kind NOT IN ('contentPosts','files','contentRetentionObjects') ORDER BY kind,id").all())
  const conflict=hook=>beforeWrite=hook
  return {db,env,bucket,deleted,failures,get,all,seed,request,file,post,retainTree,conflict,afterDelete:f=>afterDelete=f}
}
let f=fixture()
const task={id:uid(),title:'Задача QA',plan:'2027-01-08',due:'2027-01-08',version:1};f.seed('tasks',task)
const own=f.file(), same=f.file(), across=f.file(), withTask=f.file({task:task.id}), withDraft=f.file(), withPost=f.file(), unrelated=f.file(), fault=f.file(), dec31=f.file()
f.seed('drafts',{id:uid(),body:'Черновик QA',attachments:[withDraft]})
f.seed('futureModule',{id:uid(),sentinel:'untouched'})
f.seed('settings',{id:'opening',opening:460000})
const dangling=uid()
const p1=f.post('2026-12-28','Идея',[own,same,across,withTask,withDraft,withPost,dangling])
const p2=f.post('2026-12-28','В работе',[same,fault])
const p3=f.post('2026-12-31','Готово',[dec31,across])
const p4=f.post('2026-12-31','Опубликовано')
const future=f.post('2027-01-20','Идея',[withPost])
const baseline=f.retainTree()
assert.deepEqual(await inspect(f.env,{day:'2027-01-03'}),{expiredPosts:0,candidateFiles:0,pendingObjects:0})
assert.deepEqual(await clean(f.env,{day:'2027-01-03'}),{expiredPosts:0,removedFiles:0,deletedObjects:0,pendingObjects:0,failedObjects:0})
assert.deepEqual(await inspect(f.env,{day:'2027-01-04'}),{expiredPosts:2,candidateFiles:3,pendingObjects:0})
assert.ok(f.get('contentPosts',p1),'Inspect is read only')
f.failures.add(fault)
assert.deepEqual(await clean(f.env,{day:'2027-01-04'}),{expiredPosts:2,removedFiles:3,deletedObjects:2,pendingObjects:1,failedObjects:1})
for(const key of [p1,p2])assert.equal(f.get('contentPosts',key),null)
for(const key of [own,same,fault])assert.equal(f.get('files',key),null)
assert.equal(f.deleted.filter(k=>k===same).length,1)
assert.ok(f.bucket.has(fault));assert.ok(f.get(queueKind,fault))
for(const key of [withTask,withDraft,withPost,unrelated,across,dec31]){assert.ok(f.get('files',key));assert.ok(f.bucket.has(key))}
assert.equal(f.retainTree(),baseline);assert.equal(f.deleted.includes(dangling),false)
assert.deepEqual(await inspect(f.env,{day:'2027-01-06'}),{expiredPosts:0,candidateFiles:0,pendingObjects:1})
f.failures.delete(fault)
assert.deepEqual(await clean(f.env,{day:'2027-01-06'}),{expiredPosts:0,removedFiles:0,deletedObjects:1,pendingObjects:0,failedObjects:0})
assert.equal(f.bucket.has(fault),false)
assert.deepEqual(await clean(f.env,{day:'2027-01-07'}),{expiredPosts:2,removedFiles:2,deletedObjects:2,pendingObjects:0,failedObjects:0})
for(const key of [p3,p4])assert.equal(f.get('contentPosts',key),null)
for(const key of [across,dec31])assert.equal(f.bucket.has(key),false)
assert.ok(f.get('contentPosts',future));assert.equal(f.retainTree(),baseline)
assert.deepEqual(await clean(f.env,{day:'2027-01-07'}),{expiredPosts:0,removedFiles:0,deletedObjects:0,pendingObjects:0,failedObjects:0})

// A concurrent editor shares a file after our retention snapshot; CAS forces re-plan.
f=fixture()
const racing=f.file();f.post('2026-12-28','Опубликовано',[racing])
f.conflict(()=>{
  let v=f.db.prepare('SELECT max(version) AS n FROM lgg_versions').get().n||0
  f.db.prepare('INSERT INTO lgg_versions VALUES (?)').run(v+1)
  f.post('2027-01-20','В работе',[racing])
})
assert.deepEqual(await clean(f.env,{day:'2027-01-04'}),{expiredPosts:1,removedFiles:0,deletedObjects:0,pendingObjects:0,failedObjects:0})
assert.ok(f.get('files',racing));assert.ok(f.bucket.has(racing));assert.equal(f.deleted.length,0)

// If R2 succeeds but D1 acknowledgement fails, the durable queue remains and retry is safe.
f=fixture()
const ack=f.file();f.post('2026-12-31','Готово',[ack])
f.afterDelete(()=>f.conflict(()=>{throw Error('Isolated D1 outage during acknowledgement')}))
await assert.rejects(clean(f.env,{day:'2027-01-07'}),/D1 outage/)
assert.equal(f.all('contentPosts').length,0);assert.equal(f.get('files',ack),null);assert.equal(f.bucket.has(ack),false)
assert.ok(f.get(queueKind,ack))
assert.deepEqual(await clean(f.env,{day:'2027-01-07'}),{expiredPosts:0,removedFiles:0,deletedObjects:1,pendingObjects:0,failedObjects:0})
assert.equal(f.deleted.filter(k=>k===ack).length,2)

// Authentication gate, automatic cleanup on the real client entry point, and edit cutoff.
f=fixture()
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow'}).format(new Date())
const shift=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10)
const dueDate=shift(today,-7), visibleDate=shift(today,-6)
const dueFile=f.file(), due=f.post(dueDate,'Идея',[dueFile]), stays=f.post(visibleDate,'Идея')
const form={action:'content_post',day:dueDate,status:'Опубликовано',title:'Тест',channel:'ВКонтакте',time:'',body:'',task:null,attachments:[]}
assert.equal((await f.request('GET',undefined,'anonymous')).status,401)
assert.equal((await f.request('GET',undefined,'temporary')).status,200)
assert.ok(f.get('contentPosts',due));assert.ok(f.bucket.has(dueFile))
assert.equal((await f.request('POST',form,'participant')).status,400)
assert.equal((await f.request('POST',{...form,id:due,version:1,day:today},'participant')).status,409)
assert.equal((await f.request('POST',{...form,day:today},'reader')).status,403)
const response=await f.request('GET',undefined,'reader')
assert.equal(response.status,200);const data=await response.json()
assert.equal(data.contentRetentionObjects,undefined);assert.equal(data.contentPosts.length,1);assert.equal(data.contentPosts[0].id,stays)
assert.equal(f.get('contentPosts',due),null);assert.equal(f.bucket.has(dueFile),false)
assert.equal((await f.request('GET',undefined,'admin','/files/'+dueFile)).status,404)
const add=await f.request('POST',{...form,day:today},'participant');assert.equal(add.status,200)
const survivingFile=f.file(), manual=f.post(today,'В работе',[survivingFile])
const remove=await f.request('POST',{action:'remove',kind:'content_post',id:manual,version:1},'participant')
assert.equal(remove.status,200);assert.ok(f.get('files',survivingFile));assert.ok(f.bucket.has(survivingFile))
assert.equal(f.all(queueKind).length,0)
console.log('PASS content retention: Moscow calendar cutoff including year boundary, all statuses, future and shared references safe, dedup and D1/R2 durable retry, concurrent edits, authentication, GET cleanup and new/edit expiry validation.')
