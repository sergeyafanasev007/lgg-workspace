// Local QA entry point. The DO/Worker bundle is unchanged. No production bindings or data.
import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {createHash, randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import worker from '../dist/server/index.js'

const db = new DatabaseSync(':memory:')
db.exec(readFileSync(new URL('../drizzle/0000_lgg.sql',import.meta.url),'utf8'))
class Stmt {
  constructor(sql,args=[]){this.sql=sql;this.args=args}
  bind(...args){return new Stmt(this.sql,args)}
  first(){return db.prepare(this.sql).get(...this.args)}
  run(){return db.prepare(this.sql).run(...this.args)}
}
const objects = new Map()
const env = { DB:{
  prepare:sql=>new Stmt(sql),
  batch(commands){
    db.exec('BEGIN')
    try {
      const results=commands.map(s=>({results:db.prepare(s.sql).all(...s.args)}))
      db.exec('COMMIT')
      return results
    } catch (e) {db.exec('ROLLBACK');throw e}
  },
}, BUCKET:{
  async get(id){return objects.has(id)?{body:objects.get(id)}:null},
  async put(id,body){objects.set(id,body)}, async delete(id){objects.delete(id)},
}}
const id=randomUUID, token=id(), dir=id(), admin=id(), teacher=id(), epoch=id()
const record=(k,v)=>db.prepare('INSERT INTO lgg_records(kind,id,data) VALUES(?,?,?)').run(k,v.id,JSON.stringify(v))
const day=(offset=0)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow'}).format(new Date(Date.now()+offset*86400000))
record('staff',{id:admin,login:'qa-admin',alias:'Админ QA',active:true,admin:true,temporary:false,rights:[],epoch})
db.prepare('INSERT INTO lgg_sessions VALUES(?,?,?,?)').run(createHash('sha256').update(token).digest('hex'),admin,epoch,Date.now()+86400000)
record('dirs',{id:dir,name:'Методика',color:'#245ff2'})
// Isolated file-explorer examples: scoped direction, folder directly assigned files,
// and an old unfiled record. These are fixture records only, never seeded in production.
const folder1=id(), folder2=id(), scopedDir=id()
record('folders',{id:folder1,name:'Учебные материалы',color:'#3b74c8'})
record('folders',{id:folder2,name:'Архив',color:'#27886e'})
record('dirs',{id:scopedDir,name:'Математика',color:'#8057b6',folder:folder1})
const fileText=Buffer.from('Синтетический пример для предпросмотра.')
const testImage=readFileSync(new URL('../assets/lgg-winter-small.webp',import.meta.url))
for(const [name,folder,fileDir,mime,data] of [
  ['Пример в папке.txt',folder1,null,'text/plain',fileText],
  ['Пример фото.webp',folder1,scopedDir,'image/webp',testImage],
  ['Старая памятка.txt',null,dir,'text/plain',fileText],
]){
  const key=id()
  objects.set(key,data)
  record('files',{id:key,name,folder,dir:fileDir,mime,size:data.length,kind:'Материал',task:null,author:admin,at:day()})
}
record('tasks',{id:id(),title:'Проверить макет',description:'Демонстрационная задача',dir,assignee:admin,plan:day(),due:day(),period:'День',status:'В работе',color:'#245ff2',version:1})
record('teachers',{id:teacher,name:'Преподаватель 01',subject:'Математика',archived:false})
for (const [offset,value] of [[-2,8],[-1,10]]) record('counts',{id:id(),teacher,source:null,day:day(offset),value})
record('settings',{id:'opening',opening:100000})
for (const [amount,category] of [[30000,'Тестовый доход'],[-8000,'Тестовый расход']]) record('ledger',{id:id(),day:day(-1),category,note:'',type:amount>0?'Доход':'Расход',amount})
const source1=id(), source2=id(), section=id()
record('sources',{id:source1,name:'Тестовая площадка',color:'#3b74c8'})
record('sources',{id:source2,name:'Пример источника',color:'#27886e'})
record('sections',{id:section,name:'Тестовый подраздел',color:'#8057b6'})
record('links',{id:id(),name:'Пример ссылки',url:'https://example.com',source:source1,section,color:'#27886e'})
for(const [source,platform,views,clicks] of [[source1,'Тестовое размещение A',5000,100],[source2,'Тестовое размещение B',3500,55]]) record('placements',{id:id(),day:day(-1),source,platform,url:'',section,views,clicks,cost:null,leads:null,started:null})

// Distinct editorial statuses for isolated visual QA; never used in production.
for (const [status,title] of [['Идея','Идея для публикации'],['В работе','Готовим учебный материал'],['Готово','Готовый учебный анонс'],['Опубликовано','Материал уже опубликован']]) {
  record('contentPosts',{id:id(),version:1,title,day:day(),channel:'ВКонтакте',status,body:'Изолированный пример для проверки оформления.',attachments:[]})
}

const server=createServer(async (req,res)=>{
  try {
    const headers=new Headers()
    for(const [key,val] of Object.entries(req.headers)){if(val!=null)headers.set(key,Array.isArray(val)?val.join(', '):val)}
    // Never use incoming/real credentials. The cookie exists only inside this adapter.
    headers.set('cookie','__Host-lgg='+token)
    headers.delete('authorization')
    const host=(headers.get('x-forwarded-host')||headers.get('host')||'localhost').split(',')[0].trim()
    const proto=(headers.get('x-forwarded-proto')||'http').split(',')[0].trim()
    if(!['http','https'].includes(proto) || !/^[\w.:[\]-]+$/.test(host)) throw Error('Invalid origin')
    const url=new URL(proto+'://'+host)
    const target=new URL(req.url,url)
    if(target.origin!==url.origin) throw Error('Invalid target')
    const parts=[]
    for await(const part of req) parts.push(part)
    const response=await worker.fetch(new Request(target,{method:req.method,headers,body:parts.length?Buffer.concat(parts):undefined}),env)
    res.writeHead(response.status,Object.fromEntries(response.headers))
    res.end(Buffer.from(await response.arrayBuffer()))
  } catch {res.writeHead(500,{'content-type':'text/plain'});res.end('Ошибка локального предпросмотра')}
})
const args=process.argv.slice(2)
const portArg=args.indexOf('--port')
const port=Number(process.env.PORT || (portArg!==-1?args[portArg+1]:5173))
server.listen(port,'127.0.0.1',()=>console.log('Isolated LGG QA preview listening on port '+server.address().port))
