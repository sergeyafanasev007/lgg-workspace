// No external requests: compile the actual Worker and exercise the HTTP API against
// in-memory D1-compatible SQLite and an isolated object store.
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { build } from 'esbuild'
import { randomUUID as uid, createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const bundle = await build({entryPoints:['worker/server.js'],bundle:true,write:false,platform:'node',format:'esm',define:{LGG_JS:'""',LGG_CSS:'""',LGG_LOGO:'""'}})
const {default:worker} = await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'))
const db = new DatabaseSync(':memory:')
db.exec(readFileSync('drizzle/0000_lgg.sql','utf8'))
class Stmt {
  constructor(sql,args=[]) {this.sql=sql;this.args=args}
  bind(...args){return new Stmt(this.sql,args)}
  first(){return db.prepare(this.sql).get(...this.args)}
}
const objects = new Map()
const env = { DB:{prepare:sql=>new Stmt(sql),batch(statements){
  db.exec('BEGIN')
  try {const result=statements.map(s=>({results:db.prepare(s.sql).all(...s.args)}));db.exec('COMMIT');return result}
  catch(e){db.exec('ROLLBACK');throw e}
}},BUCKET:{get:async k=>objects.has(k)?{body:objects.get(k)}:null,put:async(k,b)=>objects.set(k,b),delete:async k=>objects.delete(k)}}
function seed(kind,row){db.prepare('INSERT INTO lgg_records(kind,id,data) VALUES(?,?,?)').run(kind,row.id,JSON.stringify(row));return row}
const raw=(kind,id)=>db.prepare('SELECT data FROM lgg_records WHERE kind=? AND id=?').get(kind,id)?.data
const users={}
for(const [role,props] of Object.entries({staff:{},reader:{readOnly:true},admin:{admin:true}})){
  const token=uid(), user=seed('staff',{id:uid(),login:role,alias:role,active:true,rights:[],epoch:uid(),...props})
  db.prepare('INSERT INTO lgg_sessions VALUES(?,?,?,?)').run(createHash('sha256').update(token).digest('hex'),user.id,user.epoch,Date.now()+3600000)
  users[role]={token,user}
}
const global=seed('dirs',{id:uid(),name:'Общее направление',color:'#abcdef'})
const legacy=seed('folders',{id:uid(),name:'Старая папка',extra:'keep'})
const oldFile=seed('files',{id:uid(),name:'Старый.txt',kind:'Документ',author:users.staff.user.id,dir:global.id,folder:legacy.id,task:null,mime:'text/plain',size:3,at:'2025-01-01'})
objects.set(oldFile.id,'abc')
const unknown=seed('futureModule',{id:uid(),untouched:true})
const canaries=[['futureModule',unknown.id],['dirs',global.id],['files',oldFile.id]].map(([k,id])=>[k,id,raw(k,id)])
const origin='https://workspace.test'
async function call(method,path,body,role='staff') {
  const headers={origin}
  if(users[role]) headers.cookie='__Host-lgg='+users[role].token
  if(body && !(body instanceof FormData)){headers['content-type']='application/json';body=JSON.stringify(body)}
  return worker.fetch(new Request(origin+path,{method,headers,body}),env)
}
async function post(data,status=200,role='staff'){
  const r=await call('POST','/api',data,role), j=await r.json()
  assert.equal(r.status,status,`${data.action||'upload'}: ${JSON.stringify(j)}`)
  return j
}
const read=async(role='staff')=>(await call('GET','/api',undefined,role)).json()
const remove=(kind,id)=>({action:'remove',kind,id})
const upload=fields=>{const f=new FormData();f.set('file',new File(['hello'],'Тест.txt',{type:'text/plain'}));f.set('kind','Документ');for(const [k,v] of Object.entries(fields))f.set(k,v);return f}
const row=async(collection,id)=>(await read())[collection].find(x=>x.id===id)

// Existing unscoped directions and files remain as-is; colors and scopes are opt-in.
assert(!Object.hasOwn(await row('folders',legacy.id),'color'))
assert(!Object.hasOwn(await row('dirs',global.id),'folder'))
const f=(await post({action:'folder',name:'Материалы',color:'#AabbCC'})).id
const f2=(await post({action:'folder',name:'Архив'})).id
await post({action:'folder',name:'Неверный',color:'pink'},400)
await post({action:'folder',id:f,name:'Материалы 2'}) // Older client / rename only.
assert.equal((await row('folders',f)).color,'#AabbCC')
await post({action:'folder',id:f,name:'Материалы 2',color:'#132547'})
assert.equal((await row('folders',f)).color,'#132547')
const dir=(await post({action:'dir',name:'Лекции',color:'#123abc',folder:f})).id
await post({action:'dir',name:'Лекции',color:'#345678',folder:f2},409)
await post({action:'dir',name:'Нет папки',color:'#123abc',folder:uid()},400)
await post({action:'dir',id:dir,name:'Конспекты'})
assert.deepEqual([(await row('dirs',dir)).folder,(await row('dirs',dir)).color],[f,'#123abc'])
await post(remove('folder',f),409) // Even an empty direction makes the folder nonempty.

// Multipart checks precede object creation. A direct upload to a folder, a scoped
// direction, the root and a folder with a global label preserve distinct metadata.
const before=objects.size
await post(upload({folder:f2,dir}),400)
await post(upload({folder:uid()}),400)
await post(upload({dir:uid()}),400)
await post(upload({folder:f}),403,'reader')
assert.equal(objects.size,before)
const attached=(await post(upload({dir}))).id
const direct=(await post(upload({folder:f}))).id
const loose=(await post(upload({}))).id
const cross=(await post(upload({dir:global.id,folder:f2}))).id
const loc=async id=>{const v=await row('files',id);return [v.folder,v.dir]}
assert.deepEqual(await loc(attached),[f,dir]);assert.deepEqual(await loc(direct),[f,null])
assert.deepEqual(await loc(loose),[null,null]);assert.deepEqual(await loc(cross),[f2,global.id])
const task=(await post({action:'task',title:'Проверить файлы',description:'',assignee:users.staff.user.id,dir,plan:'2025-01-02',due:'2025-01-02',period:'День',status:'В работе',color:'#123456'})).id
const derived=(await post(upload({task}))).id, elsewhere=(await post(upload({task,folder:f2}))).id
assert.deepEqual(await loc(derived),[f,dir]);assert.deepEqual(await loc(elsewhere),[f2,null])
assert.equal((await row('files',elsewhere)).task,task)
await post(remove('file',derived),409);await post({...remove('task',task),version:1})
await post(remove('file',derived));await post(remove('file',elsewhere))
assert.equal(await (await call('GET','/files/'+attached)).text(),'hello')
assert.equal((await call('GET','/files/'+attached,undefined,'anonymous')).status,401)
assert.equal((await row('files',oldFile.id)).dir,global.id)
await post(remove('dir',dir),409)
await post({action:'dir',id:dir,name:'Конспекты',folder:f2},409)
const edit={action:'file',id:attached,name:'Новое.txt',kind:'Материал'}
await post(edit);assert.deepEqual(await loc(attached),[f,dir])
await post({...edit,folder:f2,dir},400);assert.deepEqual(await loc(attached),[f,dir])
await post({...edit,folder:f2,dir:null});assert.deepEqual(await loc(attached),[f2,null])
await post({action:'dir',id:dir,name:'Конспекты',folder:f2});assert.equal((await row('dirs',dir)).folder,f2)
await post({action:'dir',id:dir,name:'Конспекты',folder:''});assert.equal((await row('dirs',dir)).folder,null)
await post(remove('dir',dir));await post(remove('folder',f),409) // Direct file still present.

// Every remove/metadata route remains protected; reading metadata/downloads as an
// authorized reader still works. Removing the library record does not purge R2.
assert.equal((await read('reader')).files.some(x=>x.id===attached),true)
for(const data of [{action:'folder',name:'Закрыто'},remove('file',direct),{...edit,folder:null,dir:null}]){
  await post(data,403,'reader');await post(data,401,'anonymous')
}
await post(remove('file',direct));assert.equal(objects.has(direct),true)
assert.equal((await call('GET','/files/'+direct)).status,404)
await post(remove('folder',f));assert.equal(await row('folders',f),undefined)
for(const [kind,id,bytes] of canaries)assert.equal(raw(kind,id),bytes)
assert.equal(objects.get(oldFile.id),'abc')
console.log('PASS isolated folder explorer: legacy untouched, persisted colors, scoped/global directions, file links, R2 payload, upload/edit/move/delete, dependencies and write permissions.')
