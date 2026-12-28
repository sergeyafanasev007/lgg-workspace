// Exercise the real Worker contract and migration against a fresh SQLite DB. No remote calls.
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { build } from 'esbuild'
import { randomUUID as uid, createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const result = await build({entryPoints:['worker/server.js'],bundle:true,write:false,platform:'node',format:'esm',define:{LGG_JS:'""',LGG_CSS:'""'}})
const {default:worker} = await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'))
const db = new DatabaseSync(':memory:')
db.exec(readFileSync('drizzle/0000_lgg.sql','utf8'))
class Stmt { constructor(sql, args=[]){this.sql=sql;this.args=args} bind(...args){return new Stmt(this.sql,args)} first(){return db.prepare(this.sql).get(...this.args)} run(){return db.prepare(this.sql).run(...this.args)} }
const bucket=new Map()
const env={DB:{prepare:sql=>new Stmt(sql),batch(statements){db.exec('BEGIN');try{const results=statements.map(s=>({results:db.prepare(s.sql).all(...s.args)}));db.exec('COMMIT');return results}catch(e){db.exec('ROLLBACK');throw e}}},BUCKET:{get:async k=>bucket.get(k),put:async(k,b)=>bucket.set(k,{body:b}),delete:async k=>bucket.delete(k)}}
const seed=(kind,row)=>db.prepare('INSERT INTO lgg_records(kind,id,data) VALUES(?,?,?)').run(kind,row.id,JSON.stringify(row))
const users={}
for(const [role,props] of Object.entries({admin:{admin:true},participant:{},reader:{readOnly:true,rights:['finance','school','ads']},ads:{rights:['ads']},school:{rights:['schoolEdit']}})){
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
const day='2025-01-02'
assert.equal((await req('GET',undefined,'anonymous')).status,401)
await post({action:'opening',amount:'1000'},'anonymous',401)
await post({action:'opening',amount:'1000'},'reader',403)
await post({action:'dir',name:'QA',color:'#abcdef'},'reader',403)
const di=await post({action:'dir',name:'QA',color:'#abcdef'},'participant');await post({action:'dir',id:di.id,name:'QA2',color:'#112233'},'participant')
const td={title:'Synthetic task',description:'',assignee:users.participant.staff.id,dir:di.id,plan:day,due:day,period:'День',status:'В работе',color:'#123456',action:'task'}
const t=await post(td,'participant');await post({...td,id:t.id,version:1,title:'New title',status:'Выполнена',plan:'2025-01-03'},'participant');await post(remove('task',t.id,{version:1}),'participant',409)
const f={id:uid(),name:'sample.txt',kind:'Документ',author:users.admin.staff.id,task:t.id,dir:di.id,folder:null,mime:'text/plain',at:new Date().toISOString(),size:3};seed('files',f);bucket.set(f.id,{body:'abc'});
await post(remove('dir',di.id),'participant',409);await post(remove('task',t.id,{version:2}),'participant');let d=await read();assert.equal(d.tasks.length,0);assert.equal(d.events.filter(e=>e.task===t.id).length,0);assert.equal(d.files[0].task,null);assert.equal(await (await req('GET',undefined,'admin',`/files/${f.id}`)).text(),'abc')
const folder=await post({action:'folder',name:'QA folder'});await post({action:'file',id:f.id,name:'new.txt',folder:folder.id,kind:'Материал',dir:di.id,task:null});await post(remove('folder',folder.id),'admin',409)
await post({action:'draft',body:'Synthetic',attachments:[f.id]});const draft=(await read()).drafts[0];await post(remove('file',f.id),'admin',409);await post(remove('draft',draft.id));await post(remove('file',f.id));assert.equal(bucket.has(f.id),true);assert.equal((await req('GET',undefined,'admin',`/files/${f.id}`)).status,404);await post(remove('folder',folder.id));await post(remove('dir',di.id))
await post({action:'teacher',name:'Преподаватель 01',subject:'QA',archived:false});const teacher=(await read()).teachers[0].id
const count=(value,day,id)=>({action:'count',teacher,source:null,value,day,...(id?{id}:{})})
let c1=await post(count(8,day),'school'), c2=await post(count(10,'2025-01-03'),'school');await post(count(12,'2025-01-03',c2.id),'school');d=await read();assert.equal(d.counts.length,2);assert.equal(d.counts[0].value,12);await post(remove('count',c2.id),'school');assert.equal((await read()).counts[0].value,8);await post(count(0,day,c1.id),'school');assert.equal((await read()).counts[0].value,0)
for(const v of [-1,0.2,'','3.5'])await post(count(v,day,c1.id),'school',400)
await post(remove('teacher',teacher),'admin',409);await post(remove('count',c1.id),'school');assert.equal((await read()).counts.length,0);await post(remove('teacher',teacher));await post(count(4,day),'reader',403)
const tx=(type,amount,id)=>({action:'transaction',category:'Test',note:'',day,type,amount,...(id?{id}:{})});const balance=async()=>{const {budget}=await read();return (budget.opening+budget.items.reduce((s,t)=>s+t.amount,0))/100}
await post({action:'opening',amount:1000});const income=await post(tx('Доход',300)),expense=await post(tx('Расход',80));assert.equal(await balance(),1220);await post(tx('Расход',100,expense.id));assert.equal(await balance(),1200);await post(remove('transaction',income.id));assert.equal(await balance(),900);await post({action:'opening',amount:1100});assert.equal(await balance(),1000);assert.equal((await read('participant')).budget,undefined)
const source=await post({action:'source',name:'QA Group',url:'https://example.org/group'});const sec=await post({action:'section',name:'Archive'});const l=await post({action:'link',name:'School',url:'https://example.org',source:source.id,section:sec.id});await post({action:'link',id:l.id,name:'School new',url:'https://example.org/test',source:source.id,section:sec.id});await post(remove('source',source.id),'admin',409)
await post({action:'source',id:source.id,name:'QA Group',color:'#123456'});await post({action:'section',id:sec.id,name:'Archive',color:'#234567'});await post({action:'link',id:l.id,name:'School new',url:'https://example.org/test',source:source.id,section:sec.id,color:'#345678'});let colored=await read();assert.equal(colored.sources.find(v=>v.id===source.id).color,'#123456');assert.equal(colored.sections.find(v=>v.id===sec.id).color,'#234567');assert.equal(colored.links.find(v=>v.id===l.id).color,'#345678');await post({action:'source',id:source.id,name:'QA Group',color:'invalid'},'admin',400);await post({action:'source',id:source.id,name:'QA Group',color:'#123456'},'reader',403);assert.equal(await balance(),1000);
// Link evaluation changes only the existing link. Old records remain neutral.
const originalLink=(await read()).links.find(v=>v.id===l.id)
assert.equal(originalLink.rating,undefined)
const rate=(rating,id=l.id)=>({action:'link_rating',id,rating})
await post(rate('good'),'ads')
assert.deepEqual((await read()).links.find(v=>v.id===l.id),{...originalLink,rating:'good'})
await post({action:'link',id:l.id,name:originalLink.name,url:originalLink.url,source:originalLink.source,section:originalLink.section,color:originalLink.color})
assert.equal((await read()).links.find(v=>v.id===l.id).rating,'good')
await post(rate('bad'))
assert.deepEqual((await read('reader')).links.find(v=>v.id===l.id),{...originalLink,rating:'bad'})
await post(rate('unknown'),'admin',400);await post(rate('good'),'reader',403);await post(rate('good'),'participant',403);await post(rate('good'),'anonymous',401);await post(rate('good',uid()),'admin',404)
assert.deepEqual((await read()).links.find(v=>v.id===l.id),{...originalLink,rating:'bad'})
await post(rate(null))
assert.deepEqual((await read()).links.find(v=>v.id===l.id),originalLink)
assert.equal((await read()).links.length,1);assert.equal(await balance(),1000)
// Explicit colour assignment is atomic and never changes ratings, balances, folders or link content.
const priority=(changes,scope=null)=>({action:'link_priorities',scope,changes})
const p1={id:l.id,priority:'first',before:originalLink.color}
const extra=await post({action:'link',name:'Other',url:'https://example.net',source:source.id,section:null,color:'#27886e'})
await post(rate('good'),'ads')
const beforeSecond=(await read()).links.find(v=>v.id===extra.id)
const p2={id:extra.id,priority:'reserve',before:beforeSecond.color}
for(const [role,status] of [['anonymous',401],['reader',403],['participant',403],['school',403]])await post(priority([p1]),role,status)
await post(priority([p1,p1]),'admin',400);await post(priority([p1,{...p2,priority:'weird'}]),'admin',400)
await post(priority([p1,{...p2,id:uid()}]),'admin',404);await post(priority([p1,p2],sec.id),'admin',409)
await post(priority([p1,{...p2,before:'#ffffff'}]),'admin',409)
assert.deepEqual((await read()).links.find(v=>v.id===l.id),{...originalLink,rating:'good'})
assert.deepEqual((await read()).links.find(v=>v.id===extra.id),beforeSecond)
await post(priority([p1,p2]),'ads')
assert.deepEqual((await read()).links.find(v=>v.id===l.id),{...originalLink,rating:'good',color:'#238451'})
assert.deepEqual((await read('reader')).links.find(v=>v.id===extra.id),{...beforeSecond,color:'#d97706'})
await post(priority([{id:l.id,priority:'second',before:'#238451'}],sec.id),'ads')
assert.deepEqual((await read('reader')).links.find(v=>v.id===l.id),{...originalLink,rating:'good',color:'#d4a017'})
await post(priority([{id:l.id,priority:'none',before:'#d4a017'}],sec.id),'admin')
assert.equal((await read()).links.find(v=>v.id===l.id).color,'#87909a')
await post(remove('link',extra.id));assert.equal(await balance(),1000)
const pl={action:'placement',day,platform:'Platform',url:'',views:30,clicks:20,cost:'10',leads:8,started:3,source:source.id,section:sec.id};let pid=await post(pl);assert.equal(await balance(),990);let d2=await read();let txId=d2.budget.items.find(t=>t.placement===pid.id).id
await post(remove('transaction',txId),'admin',409);await post({...pl,id:pid.id,views:10,cost:12},'ads',403);await post({...pl,id:pid.id,cost:'12'},'admin');assert.equal(await balance(),988);assert.equal((await read()).budget.items.filter(t=>t.placement===pid.id).length,1);await post({action:'import',rows:[{...pl,cost:12,source:'QA Group'}]});assert.equal(await balance(),988);await post({...pl,id:pid.id,day:'2025-01-03',cost:12});await post({action:'import',rows:[{...pl,cost:12,source:'QA Group'}]});assert.equal(await balance(),988);assert.equal((await read()).placements.length,1);await post({action:'import',rows:[{...pl,cost:10,source:'QA Group'}]},'admin',409);assert.equal(await balance(),988);await post(remove('placement',pid.id),'ads',403);await post(remove('placement',pid.id),'admin');assert.equal(await balance(),1000);await post(remove('link',l.id));await post(remove('section',sec.id));await post(remove('source',source.id))
const historicalSource=await post({action:'source',name:'Historical QA'});const historical={action:'placement',day,platform:'Already counted',url:'',views:100,clicks:3,cost:'3500',leads:null,started:null,source:historicalSource.id,alreadyAccounted:true,costEstimated:true};const prevBalance=await balance();const h=await post(historical);assert.equal(await balance(),prevBalance);let hh=(await read()).placements.find(v=>v.id===h.id);assert.equal(hh.cost,350000);assert.equal(hh.alreadyAccounted,true);assert.equal(hh.costEstimated,true);await post({...historical,id:h.id,views:101,alreadyAccounted:undefined,costEstimated:undefined},'ads');assert.equal(await balance(),prevBalance);await post({...historical,id:h.id,alreadyAccounted:false},'ads',403);await post({action:'import',rows:[{...historical,views:101,source:'Historical QA'}]});assert.equal(await balance(),prevBalance);await post(remove('placement',h.id));assert.equal(await balance(),prevBalance);await post(remove('source',historicalSource.id));
assert.deepEqual(JSON.parse(db.prepare('SELECT data FROM lgg_records WHERE kind=? AND id=?').get('futureModule',canary.id).data),canary)
console.log('PASS isolated SQLite Worker tests: persistent CRUD, links/files, historical 8→12→8→0→empty, budget 1220→1200→900→1000, linked ad expense reconciliation, duplicate import, validation, roles, unknown data untouched.')
