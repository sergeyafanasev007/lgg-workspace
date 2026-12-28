// Exercise role cabinets through the actual Worker API. All records and sessions live only in isolated SQLite.
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { build } from 'esbuild'
import { randomUUID as uid, createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const initialStaff=Object.fromEntries(['strategy','product','media','partners'].map(key=>[key,uid()]))
const result = await build({entryPoints:['worker/server.js'],bundle:true,write:false,platform:'node',format:'esm',define:{LGG_INITIAL_STAFF:JSON.stringify(initialStaff),LGG_JS:'""',LGG_CSS:'""'}})
const {default:worker} = await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'))
const db = new DatabaseSync(':memory:')
db.exec(readFileSync('drizzle/0000_lgg.sql','utf8'))
class Stmt { constructor(sql, args=[]){this.sql=sql;this.args=args} bind(...args){return new Stmt(this.sql,args)} first(){return db.prepare(this.sql).get(...this.args)} run(){return db.prepare(this.sql).run(...this.args)} }
const bucket=new Map()
const env={DB:{prepare:sql=>new Stmt(sql),batch(statements){db.exec('BEGIN');try{const results=statements.map(s=>({results:db.prepare(s.sql).all(...s.args)}));db.exec('COMMIT');return results}catch(e){db.exec('ROLLBACK');throw e}}},BUCKET:{get:async k=>bucket.get(k),put:async(k,b)=>bucket.set(k,{body:b}),delete:async k=>bucket.delete(k)}}
const seed=(kind,row)=>db.prepare('INSERT INTO lgg_records(kind,id,data) VALUES(?,?,?)').run(kind,row.id,JSON.stringify(row))
const users={}
for(const [role,props] of Object.entries({admin:{admin:true},participant:{},plainReader:{readOnly:true},reader:{readOnly:true,rights:['finance','school','ads']},ads:{rights:['ads']},school:{rights:['schoolEdit']}})){
 const token=uid(),staff={id:uid(),login:role,alias:role,epoch:uid(),active:true,rights:[],...props}
 seed('staff',staff);db.prepare('INSERT INTO lgg_sessions VALUES(?,?,?,?)').run(createHash('sha256').update(token).digest('hex'),staff.id,staff.epoch,Date.now()+3600000);users[role]={staff,token}
}
const canary={id:uid(),sentinel:'untouched'};seed('futureModule',canary)
const req=async(method,body,role='admin',path='/api')=>{
 const headers={origin:'https://test.invalid',...(users[role]?{cookie:`__Host-lgg=${users[role].token}`}:{})};let payload
 if(body instanceof FormData)payload=body;else if(body!==undefined){headers['content-type']='application/json';payload=JSON.stringify(body)}
 return worker.fetch(new Request('https://test.invalid'+path,{method,headers,body:payload}),env)
}
async function post(body,role='admin',status=200){const res=await req('POST',body,role); const data=await res.json();assert.equal(res.status,status,`${body.action}:${body.kind||''} ${JSON.stringify(data)}`);return data}
const read=async(role='admin')=>(await req('GET',undefined,role)).json()
const remove=(kind,id,fields={})=>({action:'remove',kind,id,...fields})


const now=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow'}).format(new Date())
const expectedProfiles={strategy:'Координатор',product:'Методист',media:'Реклама',partners:'Партнёрства'}
const query=sql=>db.prepare(sql).all()
assert.equal((await req('GET',undefined,'anonymous')).status,401)
assert.doesNotMatch(await (await req('GET',undefined,'anonymous')).text(),/leaderProfiles|leaderReports|leaderBindings/)
assert((await read()).leaderBindings.every(b=>b.staffId===null && b.version===0))
for(const [leader,id] of Object.entries(initialStaff))seed('staff',{id,alias:leader,login:leader,rights:[],active:true,epoch:uid()})
const boot=await read()
assert.deepEqual(Object.fromEntries(boot.leaderProfiles.map(p=>[p.id,p.name])),expectedProfiles)
assert.deepEqual(Object.fromEntries(boot.leaderBindings.map(b=>[b.leader,b.staffId])),initialStaff)
assert.equal(query("SELECT id FROM lgg_records WHERE kind='leaderBindings'").length,0)
const bindBase={action:'leader_binding',leader:'product',version:0,staffId:null,dirIds:[]}
for(const who of ['participant','ads','reader'])await post(bindBase,who,403)
await post({...bindBase,staffId:uid()},'admin',400)
await post({...bindBase,dirIds:[uid()]},'admin',400)
await post({...bindBase,staffId:initialStaff.strategy},'admin',409)
await post({...bindBase,leader:'unknown'},'admin',400)
await post(bindBase)
const binding=async()=>(await read('admin')).leaderBindings.find(b=>b.leader==='product')
assert.deepEqual(await binding(),{id:'product',leader:'product',version:1,staffId:null,dirIds:[]})
await post(bindBase,'admin',409)
const dir=(await post({action:'dir',name:'Методика',color:'#245ff2'},'participant')).id
await post({...bindBase,version:1,dirIds:[dir,dir]},'admin',400)
await post({...bindBase,version:1,dirIds:[dir],staffId:users.participant.staff.id})
assert.deepEqual((await binding()).dirIds,[dir])
const t=(await post({action:'task',title:'Расписание',description:'',plan:now,due:now,dir,assignee:users.participant.staff.id,status:'В работе',period:'День',color:'#334455'},'participant')).id
const src=(await post({action:'source',name:'ВКонтакте'})).id, sec=(await post({action:'section',name:'Группы'})).id
const link=(await post({action:'link',source:src,section:sec,name:'Условный партнёр',url:'https://example.org/group',color:'#238451'},'ads')).id
const report={action:'leader_report',leader:'product',day:now,result:'Подготовлен материал',nextStep:'Рецензия',taskId:t}
for(const [who,status] of [['anonymous',401],['reader',403],['plainReader',403]])await post(report,who,status)
for(const invalid of [{day:'2026-02-31'},{day:'2999-12-31'},{result:' '},{taskId:uid()},{nextStep:'x'.repeat(1001)}])await post({...report,...invalid},'participant',400)
await post({...report,linkId:link},'ads',403)
const m=(await post(report,'participant')).id
const ad={...report,leader:'partners',linkId:link}
await post(ad,'participant',403)
await post(ad,'ads',403) // General ads privilege alone never unlocks a personal office.
assert.equal((await read('ads')).leaderProfiles.length,0)
const privateBinding={...bindBase,leader:'partners',staffId:users.ads.staff.id}
await post(privateBinding)
const a=(await post(ad,'ads')).id
assert.deepEqual((await read('participant')).leaderProfiles.map(p=>p.id),['product'])
assert.deepEqual((await read('ads')).leaderBindings.map(b=>b.leader),['partners'])
await post({...privateBinding,version:1,staffId:users.plainReader.staff.id})
let rd=await read('plainReader')
assert.equal(rd.leaderProfiles[0].canReadReports,false);assert.equal(rd.leaderReports.length,0)
assert.equal((await read('ads')).leaderProfiles.length,0)
await post({...privateBinding,version:2,staffId:users.reader.staff.id})
rd=await read('reader')
assert.deepEqual(rd.leaderReports.map(r=>r.id),[a]);assert.equal(rd.leaderProfiles[0].canReadReports,true);assert.equal(rd.leaderProfiles[0].canWriteReports,false)
await post({...ad,id:a,version:1},'reader',403)
await post({...privateBinding,version:3,staffId:users.ads.staff.id})
assert.deepEqual((await read('participant')).leaderReports.map(r=>r.id),[m])
assert.deepEqual((await read('ads')).leaderReports.map(r=>r.id),[a])
assert.deepEqual((await read('plainReader')).leaderReports,[])
assert.deepEqual((await read('reader')).leaderReports,[])
await post({...report,id:a,version:1},'participant',403)
await post(remove('leader_report',a,{version:1}),'participant',403)
await post(remove('leader_report',a,{version:1}),'reader',403)
await post({...ad,id:a,version:0},'ads',409)
await post({...ad,id:a,version:1,result:'Обновление'},'ads')
await post(remove('link',link),'ads',409)
let row=(await read()).leaderReports.find(r=>r.id===a)
assert.equal(row.version,2);assert.equal(row.result,'Обновление')
await post(remove('dir',dir),'participant',409)
assert.deepEqual((await binding()).dirIds,[dir])
await post(remove('task',t,{version:1}),'participant')
for(const x of (await read()).leaderReports)assert.equal(x.taskId,null)
await post(remove('leader_report',a,{version:2}),'ads',409)
await post(remove('leader_report',a,{version:3}),'ads')
await post(remove('link',link),'ads')
await post(remove('dir',dir),'participant');assert.deepEqual((await binding()).dirIds,[])
await post(remove('leader_report',m,{version:2}),'participant')
assert.equal((await read()).leaderReports.length,0)
assert.equal(JSON.parse(query("SELECT data FROM lgg_records WHERE kind='futureModule'")[0].data).sentinel,'untouched')
assert.equal(query("SELECT id FROM lgg_records WHERE kind IN ('ledger','contentPosts','files','counts')").length,0)
console.log('Leader reports, binding, authenticated reads/writes, checked default mapping, no seed, validation, edit conflicts, linked deletes and unchanged unrelated records: PASS.')
