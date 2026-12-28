// Exercise the real component entry and interactive handlers with an isolated state adapter.
// This complements the backend/role suite: no network or production data.
import assert from 'node:assert/strict'
import {build} from 'esbuild'
const ui=globalThis.__contentCheck={state:[],i:0}
const mocks={
'react':`const ui=globalThis.__contentCheck;export const useState=v=>{const i=ui.i++;if(!(i in ui.state))ui.state[i]=v;return[ui.state[i],x=>ui.state[i]=typeof x==='function'?x(ui.state[i]):x]},useRef=v=>({current:v}),useEffect=()=>{},useId=()=>'cp-dialog'`,
'react/jsx-runtime':`export const Fragment=Symbol('Fragment'),jsx=(type,props,key)=>({type,props:props||{},key}),jsxs=jsx`,
'./base':`export const useApp=()=>globalThis.__contentCheck.ctx`,
'lucide-react':'export const '+'CalendarDays ChevronLeft ChevronRight Clock3 FileText ListChecks LockKeyhole Paperclip Pencil Plus Trash2 X'.split(' ').map(s=>s+'="'+s+'"').join(',')}
const b=await build({entryPoints:['ui/ContentPlan.tsx'],bundle:true,jsx:'automatic',format:'esm',write:false,platform:'node',plugins:[{name:'fixture',setup(b){b.onResolve({filter:/.*/},v=>v.path in mocks?{path:v.path,namespace:'mock'}:undefined);b.onLoad({filter:/.*/,namespace:'mock'},({path})=>({contents:mocks[path]}))}}]})
const {default:ContentPlan,planRange,autoRemovalDate}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].contents).toString('base64'))
assert.deepEqual(planRange('week','2027-01-02'),['2026-12-28','2027-01-03']);assert.deepEqual(planRange('month','2028-02-29'),['2028-02-01','2028-02-29']);assert.deepEqual(planRange('month','2026-12-26'),['2026-12-01','2026-12-31'])
const d={me:{readOnly:false},contentPosts:[],tasks:[{id:'t',title:'Проверить макет'}],files:[{id:'f',name:'Макет.webp'}]};const sent=[];ui.ctx={d,save:async(v,cb)=>{sent.push(v);if(v.action==='content_post'){if(v.id){const p=d.contentPosts.find(p=>p.id===v.id);assert.equal(v.version,p.version);Object.assign(p,v,{version:v.version+1})}else d.contentPosts.push({...v,id:'p',version:1})}else{assert.equal(v.kind,'content_post');d.contentPosts=d.contentPosts.filter(p=>p.id!==v.id)}cb?.()}}
function expand(x){if(x==null||typeof x!=='object')return x;if(Array.isArray(x))return x.map(expand);if(typeof x.type==='function')return expand(x.type(x.props));return {...x,props:{...x.props,children:expand(x.props.children)}}}
const render=()=>{ui.i=0;return expand(ContentPlan())};const text=x=>x==null||typeof x==='boolean'?'':typeof x==='object'?(Array.isArray(x)?x.map(text).join(''):text(x.props.children)):String(x)
function* nodes(x){if(!x||typeof x!=='object')return;if(Array.isArray(x)){for(const a of x)yield*nodes(a)}else{yield x;yield*nodes(x.props.children)}}
const find=(x,fn)=>{const a=[...nodes(x)].find(fn);assert.ok(a,'Expected visible control: '+fn);return a};const button=(x,s)=>find(x,n=>n.type==='button'&&text(n)===s);const aria=(x,s)=>find(x,n=>n.props['aria-label']===s);const field=(x,name)=>find(x,n=>n.props.name===name);const write=(x,k,v)=>{aria(x,k).props.onChange({target:{value:v}});return render()};
let r=render();button(r,'Добавить публикацию').props.onClick();r=render();assert.equal(field(r,'title').props.maxLength,120);assert.equal(field(r,'body').props.maxLength,10000);assert.match(text(r),/Сохранение не отправляет/);find(r,n=>n.type==='input'&&n.props.type==='checkbox').props.onChange({target:{checked:true}});r=render();
const nativeFormData=globalThis.FormData;globalThis.FormData=class{constructor(el){this.fields=el}get(k){return this.fields[k]}};
const values={title:'Разбор',day:'2099-12-29',time:'16:30',channel:'ВКонтакте',status:'В работе',body:'Анонс',task:'t'}
try {
 const submit=async(x,vals)=>{await find(x,n=>n.type==='form').props.onSubmit({preventDefault(){},currentTarget:vals});return render()}
 r=await submit(r,values);assert.equal(sent[0].task,'t');assert.deepEqual(sent[0].attachments,['f']);assert.equal(sent[0].time,'16:30');assert.ok(button(r,'Разбор'));assert.equal(find(r,n=>n.type==='article'&&text(n).includes('Разбор')).props.className,'cp-post cp-st1');assert.equal(find(r,n=>n.props.className==='cp-preview cp-st1').props.children,'Разбор');button(r,'Разбор').props.onClick();r=render();assert.ok(find(r,n=>n.type==='a'&&n.props.href==='/files/f'));assert.match(text(r),/Задача: Проверить макет/);aria(r,'Закрыть').props.onClick();r=render();ui.state.length=5;
 r=render();aria(r,'Изменить: Разбор').props.onClick();r=render();r=await submit(r,{...values,day:'2100-01-02',status:'Готово',channel:'Telegram'});assert.equal(d.contentPosts.length,1);assert.equal(sent[1].version,1);assert.equal(sent[1].id,'p');assert.ok(button(r,'Разбор'));assert.equal(find(r,n=>n.type==='article'&&text(n).includes('Разбор')).props.className,'cp-post cp-st2');assert.equal(find(r,n=>n.props.className==='cp-preview cp-st2').props.children,'Разбор');button(r,'Месяц').props.onClick();r=render();assert.equal([...nodes(r)].filter(n=>n.props.className?.startsWith?.('cp-cell')).length,35);const day=find(r,n=>n.props['aria-label']?.includes('2 января 2100')&&n.props['aria-label'].endsWith('публикаций: 1'));day.props.onClick();r=render();assert.match(text(r),/Публикации на день/);
 r=write(r,'Фильтр по площадке','Авито');assert.match(text(r),/По этим фильтрам публикаций нет/);button(r,'Сбросить фильтры').props.onClick();r=render();button(r,'Опубликовано0').props.onClick();r=render();assert.match(text(r),/По этим фильтрам публикаций нет/);button(r,'Сбросить фильтры').props.onClick();r=render();
 ui.state=[];r=render();r=write(r,'Перейти к дате','2100-01-02');assert.ok(button(r,'Разбор'));d.me.readOnly=true;r=render();assert.match(text(r),/Только просмотр/);assert.ok(![...nodes(r)].some(n=>n.props['aria-label']==='Изменить: Разбор'||text(n)==='Добавить публикацию'));button(r,'Разбор').props.onClick();r=render();assert.match(text(r),/Анонс/);aria(r,'Закрыть').props.onClick();d.me.readOnly=false;r=render();aria(r,'Удалить: Разбор').props.onClick();r=render();button(r,'Отмена').props.onClick();r=render();assert.ok(button(r,'Разбор'));aria(r,'Удалить: Разбор').props.onClick();r=render();await button(r,'Удалить запись').props.onClick();r=render();assert.equal(d.contentPosts.length,0);assert.equal(d.tasks.length,1);assert.equal(d.files.length,1);assert.equal(sent[2].version,2)
 console.log('PASS content plan: calendar/year/leap month, create/edit without duplicate, file+task refs, filters, read-only view, cancellation/delete, reload of saved state.')
} finally {globalThis.FormData=nativeFormData}

// Retention UI checks use extreme dates so they do not depend on clock time.
assert.equal(autoRemovalDate('2026-12-31'),'2027-01-07')
assert.equal(autoRemovalDate('2028-02-25'),'2028-03-03')
assert.equal(autoRemovalDate('2027-02-25'),'2027-03-04')
assert.equal(autoRemovalDate('2027-02-30'),'')
assert.equal(autoRemovalDate(''),'')
ui.state=[]
let retention=render()
const notice=(tree)=>find(tree,n=>n.props.className?.startsWith?.('cp-retention'))
const deadline=(tree,iso)=>find(tree,n=>n.type==='time'&&n.props.dateTime===iso)
assert.match(text(notice(retention)),/всех статусов.*7 календарных дней.*МСК/)
assert.match(text(notice(retention)),/удаляются из облака, если больше нигде не используются/)
button(retention,'Добавить публикацию').props.onClick();retention=render()
const editorNotice=tree=>find(tree,n=>n.props.role==='status'&&n.props.className?.startsWith('cp-retention'))
let dayField=field(retention,'day');dayField.props.onChange({target:{value:'2099-12-31'}});retention=render()
assert.equal(text(deadline(editorNotice(retention),'2100-01-07')),'07.01.2100')
assert.doesNotMatch(text(editorNotice(retention)),/Срок уже наступил/)
assert.match(text(editorNotice(retention)),/удаляются из облака/)
dayField=field(retention,'day');dayField.props.onChange({target:{value:'2001-12-31'}});retention=render()
assert.equal(text(deadline(editorNotice(retention),'2002-01-07')),'07.01.2002')
assert.match(text(editorNotice(retention)),/Срок уже наступил.*Эту дату уже нельзя сохранить/)
assert.match(editorNotice(retention).props.className,/cp-retention-due/)
assert.equal(button(retention,'Сохранить').props.disabled,true)
// Directly invoke submit too, to test that the disabled button isn't the only guard.
const fakeForm=async(tree,vals)=>{globalThis.FormData=class{constructor(el){this.fields=el}get(k){return this.fields[k]}};try{await find(tree,n=>n.type==='form').props.onSubmit({preventDefault(){},currentTarget:vals});return render()}finally{globalThis.FormData=nativeFormData}}
retention=await fakeForm(retention,{...values,day:'2001-12-31'});assert.match(text(find(retention,n=>n.props.role==='alert')),/Выберите дату/)
assert.equal(sent.length,3)
dayField=field(retention,'day');dayField.props.onChange({target:{value:''}});retention=render()
assert.doesNotMatch(text(editorNotice(retention)),/Invalid Date|Срок уже наступил/)
assert.match(text(editorNotice(retention)),/7 календарных дней/)
// Every status keeps its card color regardless of the automatic-removal date.
const names=['Идея','В работе','Готово','Опубликовано']
const statusesFixture=(date)=>names.map((status,i)=>({id:'retention-'+i,version:1,title:'Публикация '+i,day:date,time:'16:30',channel:'ВКонтакте',status,body:'Текст',task:null,attachments:[]}))
for(const [date,expires,due] of [['2099-12-31','2100-01-07',false],['2001-12-31','2002-01-07',true]]) {
 d.contentPosts=statusesFixture(date);d.me.readOnly=true;ui.state=[];retention=render();retention=write(retention,'Перейти к дате',date)
 for(let i=0;i<names.length;i++) {
  const card=find(retention,n=>n.type==='article'&&text(n).includes('Публикация '+i));assert.equal(card.props.className,'cp-post cp-st'+i)
  assert.ok(deadline(card,expires));assert.equal(text(card).includes('срок наступил'),due)
 }
 button(retention,'Публикация 0').props.onClick();retention=render();const dialog=find(retention,n=>n.type==='dialog');assert.ok(deadline(dialog,expires));assert.match(text(dialog),/удаляются из облака, если больше нигде не используются/);assert.equal(text(dialog).includes('Срок уже наступил'),due);ui.state=[]
}
// A stale edit must not suggest resurrecting an already-expired record by moving its date.
d.contentPosts=statusesFixture('2001-12-31');d.me.readOnly=false;ui.state=[];retention=render();retention=write(retention,'Перейти к дате','2001-12-31');aria(retention,'Изменить: Публикация 0').props.onClick();retention=render();field(retention,'day').props.onChange({target:{value:'2099-12-31'}});retention=render();assert.match(text(editorNotice(retention)),/Срок хранения этой записи уже закончился.*Перенос даты не продлит его/)
assert.ok(deadline(editorNotice(retention),'2002-01-07'))
assert.equal(button(retention,'Сохранить').props.disabled,true)
retention=await fakeForm(retention,{...values,day:'2099-12-31'});assert.match(text(find(retention,n=>n.props.role==='alert')),/Срок хранения публикации закончился/)

assert.equal(sent.length,3,'Retention hints must not themselves write or delete records')
d.contentPosts=[];d.me.readOnly=false
console.log('PASS retention UI: Moscow calendar +7 days, year/leap rollover, reactive date warning, expired and blank dates, all statuses and reader details; stale and expired submit guards; no UI writes/deletions.')
