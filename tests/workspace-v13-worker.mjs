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

// Cross-module scenarios through the same authenticated Worker endpoint the browser uses.
// Fixtures exist only in this process's in-memory SQLite and object map.
const day='2025-02-02'
await post({action:'opening',amount:'4600'})
const src=(await post({action:'source',name:'ВКонтакте'})).id, other=(await post({action:'source',name:'Другой канал'})).id
const sec=(await post({action:'section',name:'Группы'})).id
const lk=(await post({action:'link',source:src,section:sec,name:'Местная группа',url:'https://example.org/group',color:'#238451'})).id
await post({action:'link_rating',id:lk,rating:'good'})
const findLink=async ()=>(await read()).links.find(v=>v.id===lk)
const legacy={id:uid(),day,source:src,section:sec,platform:'Старое размещение',url:'',views:80,clicks:24,leads:1,started:1,cost:175000,alreadyAccounted:true}
seed('placements',legacy)
const reqReview={action:'link_review',mode:'add',id:lk,version:0,checkedOn:day,typicalViews:0,engagement:'6–10 реакций',conclusion:'Гипотеза',evidenceUrl:'https://example.org/news',terms:'Уточнить',owner:users.ads.staff.id,nextStep:'Перепроверить показатели'}
for(const [role,status] of [['reader',403],['participant',403],['anonymous',401]]) await post(reqReview,role,status)
await post({...reqReview,checkedOn:'2025-02-30'},'ads',400)
await post({...reqReview,typicalViews:-1},'ads',400)
await post({...reqReview,owner:uid()},'ads',400)
await post({...reqReview,evidenceUrl:'не ссылка'},'ads',400)
await post(reqReview,'ads')
let record=await findLink();assert.equal(record.review.typicalViews,0);assert.equal(record.rating,'good')
const revA=record.review.reviewId
await post({...reqReview,checkedOn:'2025-02-03',version:0},'ads',409)
await post({...reqReview,checkedOn:'2025-02-03',version:1,typicalViews:null},'ads')
record=await findLink();assert.equal(record.review.typicalViews,null);assert.equal(record.reviewHistory.length,1)
const revB=record.review.reviewId
await post({...reqReview,mode:'edit',reviewId:revA,version:2,conclusion:'Исправили в той же проверке'},'ads')
record=await findLink();assert.equal(record.review.reviewId,revB);assert.equal(record.reviewHistory.length,1);assert.equal(record.reviewHistory[0].conclusion,'Исправили в той же проверке')
await post({action:'link_review',id:lk,mode:'remove',reviewId:revB,version:3},'ads')
assert.equal((await findLink()).review.reviewId,revA)
assert.equal((await read('participant')).links.length,0)
assert.equal((await read('reader')).links[0].reviewVersion,4)
const placement=Object.assign({},legacy,{action:'placement',cost:1750})
await post({...placement,contacts:'4',attended:'',paidStarts:0,sourceLink:lk},'ads')
let p=(await read()).placements[0];assert.equal(p.contacts,4);assert.equal(p.attended,null);assert.equal(p.paidStarts,0)
assert.equal(p.leads,1);assert.equal(p.started,1);assert.equal(p.sourceLink,lk)
await post(placement,'ads');p=(await read()).placements[0];assert.equal(p.contacts,4);assert.equal(p.sourceLink,lk)
for(const field of ['contacts','attended','paidStarts'])for(const x of [-1,0.5,'NaN',true,'1e9']) await post({...placement,[field]:x},'ads',400)
await post({...placement,source:other,sourceLink:lk},'ads',400)
await post({...placement,contacts:6},'reader',403)
await post({...placement,contacts:6},'participant',403)
await post({...placement,cost:1850},'ads',403)
await post(remove('link',lk),'ads',409)
await post({action:'link',id:lk,name:'Местная группа',url:'https://example.org/group',source:other,section:sec},'ads',409)
await post({action:'import',rows:[{...placement,source:'ВКонтакте'}]},'admin')
assert.equal((await read()).budget.opening,460000);assert.equal((await read()).budget.items.length,0)
const dir=(await post({action:'dir',name:'Редакция',color:'#334455'},'participant')).id
const task=(await post({action:'task',title:'Подготовить материал',description:'',plan:day,due:day,dir,assignee:users.participant.staff.id,status:'В работе',period:'День',color:'#334455'},'participant')).id
const f={id:uid(),name:'Карточка.txt',kind:'Материал',mime:'text/plain',size:3,task:null,dir,folder:null,at:day,author:users.participant.staff.id};seed('files',f);bucket.set(f.id,{body:'abc'})
const content={action:'content_post',day:new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow'}).format(new Date()),time:'13:30',title:'Разбор задачи',channel:'ВКонтакте',status:'Идея',body:'Без персональных данных',task,attachments:[f.id]}
for(const [role,status] of [['reader',403],['anonymous',401]])await post(content,role,status)
for(const bad of [{attachments:[uid()]},{task:uid()},{attachments:[f.id,f.id]},{day:'2025-02-31'},{time:'25:00'},{status:'invalid'}]) await post({...content,...bad},'participant',400)
const c=(await post(content,'participant')).id;let got=(await read('reader')).contentPosts[0]
assert.equal(got.id,c);assert.equal(got.version,1);assert.equal(got.task,task);assert.deepEqual(got.attachments,[f.id]);assert.equal(got.time,'13:30')
await post({...content,id:c,version:1,status:'Готово',body:'Уточнено'},'participant')
await post({...content,id:c,version:1},'participant',409)
await post(remove('file',f.id),'participant',409)
await post(remove('task',task,{version:1}),'participant');got=(await read()).contentPosts[0]
assert.equal(got.version,3);assert.equal(got.task,null);assert.deepEqual(got.attachments,[f.id])
await post(remove('content_post',c,{version:2}),'participant',409)
await post(remove('content_post',c,{version:3}),'reader',403)
await post(remove('content_post',c,{version:3}),'participant')
assert.equal((await read()).contentPosts.length,0);assert.equal(await (await req('GET',undefined,'participant','/files/'+f.id)).text(),'abc')
await post({...placement,sourceLink:null},'ads');await post(remove('link',lk),'ads')
assert.equal((await read()).placements.length,1);assert.equal((await read()).budget.items.length,0)
assert.equal(JSON.parse(db.prepare("SELECT data FROM lgg_records WHERE kind='futureModule'").get().data).sentinel,'untouched')
console.log('PASS v13 Worker: review CRUD/history, stale-edit defense, source linkage, five distinct funnel stages with real zero/unknown, unchanged ad ledger, content + existing task/R2 refs, role enforcement and preserve-on-delete.')
