// Isolated UI-handler checks. Run with: node scripts/test-task-school-ui.mjs
// No browser, accounts, API requests, Sites bindings or live data are used.
import { build } from 'esbuild'
import assert from 'node:assert/strict'
const env = { state:[], i:0, data:null, sent:[], yes:true, confirms:0 }
globalThis.__taskSchoolUI = env
globalThis.window = { confirm: () => { env.confirms++; return env.yes } }
const mocks = {
  'react': `export const useId=()=>':test-'+(globalThis.__taskSchoolUI.ids=(globalThis.__taskSchoolUI.ids||0)+1)+':';export const useState=(initial)=>{const a=globalThis.__taskSchoolUI,i=a.i++;if (!(i in a.state)) a.state[i]=initial; return [a.state[i],v=>a.state[i]=typeof v==="function"?v(a.state[i]):v]}`,
  'react/jsx-runtime': `export const Fragment=Symbol("Fragment"), jsx=(type,props,key)=>({type,props:props||{},key}), jsxs=jsx`,
  './base': `export const useApp=()=>globalThis.__taskSchoolUI.ctx, values=e=>{e.preventDefault();return e.fields},find=(os,id)=>os.find(x=>x.id===id)?.name||"—"; export const Modal="Modal", Empty="Empty", Avatar="Avatar", Select="Select", Field="Field", Tabs="Tabs"`,
  './Files': `export const Attach="Attach", FileRow="FileRow"`,
  'lucide-react': 'export const ' + 'CalendarDays ChevronLeft ChevronRight Plus Clock3 CircleCheck AlertTriangle ListTodo ArrowUpRight Check ChevronDown Pencil Trash2 SlidersHorizontal Users GraduationCap TrendingUp TrendingDown'.split(' ').map(x=>x+'="'+x+'"').join(','),
}
const pkg = await build({ stdin:{ contents:"export {default as Tasks} from './ui/Tasks';export {default as School,Summary} from './ui/School'",resolveDir:process.cwd() },
  bundle:true,jsx:'automatic', format:'esm',write:false,platform:'node',plugins:[{name:'test-controls',setup(b){
    b.onResolve({filter:/.*/}, args => args.path in mocks ? { path:args.path,namespace:'test-controls' } : undefined)
    b.onLoad({filter:/.*/,namespace:'test-controls'}, ({path})=>({contents:mocks[path],loader:'js'}))
  }}] })
const {School,Tasks,Summary} = await import('data:text/javascript;base64,'+Buffer.from(pkg.outputFiles[0].contents).toString('base64'))
const reset = ()=>{env.state=[];env.i=0}
const render=(fn,props={})=>{env.i=0;return fn(props)}
function* nodes(x) { if (x==null||typeof x==='boolean') return
  if (Array.isArray(x)) { for(const y of x) yield* nodes(y) }
  else if (typeof x==='object'){yield x;yield* nodes(x.props.children)}
}
const textOf=x=>x==null||typeof x==='boolean'?'':typeof x==='object'?(Array.isArray(x)?x.map(textOf).join(''):textOf(x.props.children)):String(x)
const seek=(v, pred)=>{const el=[...nodes(v)].find(pred);assert.ok(el,'Expected control not found');return el}
const byText=(v, t)=>seek(v,x=>x.type==='button'&&textOf(x).trim()===t)
const byLabel=(v, t)=>seek(v,x=>x.type==='button'&&x.props['aria-label']===t)
const form=(tree)=>seek(tree,x=>x.type==='form')
const metricField=(v)=>seek(v,x=>x.type==='Field'&&x.props.name==='value')
const row={id:'teacher01',name:'Преподаватель 01',subject:'Физика',archived:false}
const t={id:'t1',title:'Тестовая задача',description:'',plan:'2025-01-02',due:'2025-01-02',status:'В работе',version:3,dir:'dr1',assignee:'u1',period:'День',color:'#4479FA'}
const d={me:{id:'u1',readOnly:false,admin:true},counts:[
  {id:'c10',day:'2025-01-02',teacher:row.id,source:null,value:10},
  {id:'c08',day:'2025-01-01',teacher:row.id,source:null,value:8}],
  sources:[],teachers:[row],people:[{id:'u1',alias:'Участник 01',active:true}],tasks:[t],
  dirs:[{id:'dr1',name:'Методика',color:'#4479FA'}],events:[],files:[]}
env.ctx={d,go:()=>{},edit:()=>!d.me.readOnly,save:(p,cb)=>{
  env.sent.push({...p})
  if(p.action==='count') {let found=d.counts.find(r=>r.id===p.id);if(!found)d.counts.unshift(found={id:'cnew'});Object.assign(found,{teacher:p.teacher,source:p.source,day:p.day,value:Number(p.value)})}
  if(p.action==='remove'&&p.kind==='count') d.counts=d.counts.filter(r=>r.id!==p.id)
  if(p.action==='remove'&&p.kind==='task') d.tasks=d.tasks.filter(r=>r.id!==p.id)
  cb?.({})
}}
let s=render(School);byText(s,'Изменить число учеников').props.onClick();s=render(School)
assert.equal(metricField(s).props.defaultValue,10)
form(s).props.onSubmit({preventDefault(){},fields:{key:row.id,day:'2025-01-02',value:'12'}})
assert.equal(env.sent.at(-1).id,'c10');assert.equal(d.counts.length,2);assert.equal(d.counts[0].value,12)
s=render(School);let del=byLabel(s,'Удалить: Преподаватель 01, 2025-01-02')
env.yes=false;let n=env.sent.length;del.props.onClick();assert.equal(env.sent.length,n)
env.yes=true;del.props.onClick();s=render(School);byText(s,'Изменить число учеников').props.onClick();s=render(School)
assert.equal(metricField(s).props.defaultValue,8)
form(s).props.onSubmit({preventDefault(){},fields:{key:row.id,day:'2025-01-01',value:'0'}})
s=render(School);byText(s,'Изменить число учеников').props.onClick();s=render(School);assert.equal(metricField(s).props.defaultValue,0)
byText(s,'Удалить запись').props.onClick();s=render(School);byText(s,'Внести число учеников').props.onClick();s=render(School)
assert.equal(metricField(s).props.defaultValue,'');assert.equal(metricField(s).props.min,0);assert.equal(metricField(s).props.step,1)
reset();let a=render(Tasks,{home:false});byLabel(a,'Изменить задачу «Тестовая задача»').props.onClick();a=render(Tasks,{home:false})
assert.ok([...nodes(a)].some(x=>x.type==='Modal'&&x.props.title==='Карточка задачи'))
byText(a,'Отмена').props.onClick();a=render(Tasks,{home:false});del=byLabel(a,'Удалить задачу «Тестовая задача»')
env.yes=false;n=env.sent.length;del.props.onClick();assert.equal(env.sent.length,n)
env.yes=true;del.props.onClick();assert.deepEqual(env.sent.at(-1),{action:'remove',kind:'task',id:'t1',version:3})
assert.equal(textOf(render(Tasks,{home:false})).includes('Тестовая задача'),false)
d.me.readOnly=true;d.tasks=[t];reset()
assert.equal([...nodes(render(Tasks,{home:false}))].some(x=>x.props.title==='Удалить задачу'),false)
reset();assert.equal([...nodes(render(School))].some(x=>x.type==='button' && /Добавить|Изменить|Удалить/.test(textOf(x))),false)
console.log('PASS: UI controls for task edit/removal & cancellation, count replacement, deletion fallback, zero/empty state, read-only controls (isolated fixtures).')
delete globalThis.__taskSchoolUI;delete globalThis.window
