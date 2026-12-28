// Exercise the real Ads component's entry points using synthetic state and server callbacks.
// No browser session, network requests or hosted records are involved.
import assert from 'node:assert/strict'
import {build} from 'esbuild'
const ui=globalThis.__adFolderTest={state:[], i:0}
const mocks={
  'react':`const ui=globalThis.__adFolderTest; export const useState=v=>{const i=ui.i++;if(!(i in ui.state))ui.state[i]=v;return[ui.state[i],x=>ui.state[i]=typeof x==='function'?x(ui.state[i]):x]},useRef=v=>({current:v}),useEffect=()=>{}`,
  'react/jsx-runtime':`export const Fragment=Symbol("Fragment"), jsx=(type,props,key)=>({type,props:props||{},key}),jsxs=jsx`,
  './base':`export const useApp=()=>globalThis.__adFolderTest.ctx,values=e=>e.fields,find=(a,id)=>a.find(x=>x.id===id)?.name||'—', Modal='Modal',Field='Field',Select='Select',Tabs='Tabs',Empty='Empty'`,
  './Import':`export default 'Import'`,
  'lucide-react': 'export const '+ 'Plus ExternalLink Pencil Trash2 Compass Layers Folder Link2 ThumbsUp ThumbsDown Filter BookOpen CalendarCheck ChevronRight History'.split(' ').map(x=>x+'="'+x+'"').join(','),
}
const b=await build({stdin:{contents:"export {default as Ads} from './ui/Ads';export * from './lib/ad-directory'",resolveDir:process.cwd()},bundle:true,jsx:'automatic',format:'esm',write:false,platform:'node',plugins:[{name:'fixture',setup(b){
 b.onResolve({filter:/.*/},x=>x.path in mocks?{path:x.path,namespace:'fixture'}:undefined)
 b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({contents:mocks[path]}))
}}]})
const {Ads,sectionHref,directoryHref,readDirectoryRoute,suggestLinkSource}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].contents).toString('base64'))
const link=(id,name,section,source)=>({id,name,section,source,url:'https://example.test/'+id,rating:null})
const vk={id:'vk',name:'ВКонтакте'},av={id:'av',name:'Авито'},other={id:'mixed',name:'Сборная'},empty={id:'empty',name:'Новая'}
const d={me:{readOnly:false},ads:true,budget:null,placements:[],sources:[{id:'src-av',name:'Avito'},{id:'src-vk',name:'VK'}],sections:[vk,av,other,empty],
 links:[link('a','Группа А','vk','src-vk'),link('b','Группа Б','av','src-av'),link('c','Без папки',null,'src-av')]}
const sent=[]
ui.ctx={d,edit:()=>true,save:async(v,cb)=>{sent.push(v)
 if(v.action==='link_priorities')for(const c of v.changes)d.links.find(l=>l.id===c.id).color=({first:'#238451',second:'#d4a017',reserve:'#d97706',none:'#87909a'})[c.priority]
 if(v.action==='link_rating')d.links.find(l=>l.id===v.id).rating=v.rating
 if(v.action==='link'){const l=d.links.find(l=>l.id===v.id);if(l)Object.assign(l,v);else d.links.push({...v,id:'newId'})}
 if(v.action==='remove')d.links=d.links.filter(l=>l.id!==v.id)
 cb?.()
}}
globalThis.window={location:{hash:''}}
function expand(x){
 if(x==null||typeof x!=='object')return x
 if(Array.isArray(x))return x.map(expand)
 if(typeof x.type==='function')return expand(x.type(x.props))
 return {...x,props:{...x.props,children:expand(x.props.children)}}
}
const render=()=>{ui.i=0;return expand(Ads({budgetFirst:false,directoryRoute:readDirectoryRoute(window.location.hash),exitDirectory:()=>{window.location.hash=''}}))}
function* els(t){if(!t||typeof t!=='object')return;if(Array.isArray(t)){for(const e of t)yield* els(e)}else{yield t;yield*els(t.props.children)}}
const content=x=>x==null||typeof x==='boolean'?'':typeof x==='object'?(Array.isArray(x)?x.map(content).join(''):content(x.props.children)):String(x)
const seek=(v,fn)=>{const a=[...els(v)].find(fn);assert.ok(a,'Expected visible control');return a}
const button=(v,name)=>seek(v,x=>x.type==='button'&&content(x).trim()===name)
const aria=(v,name)=>seek(v,x=>x.props['aria-label']===name)
const field=(v,name)=>seek(v,x=>x.type==='Select'&&x.props.name===name)
const form=(v)=>seek(v,x=>x.type==='form')
const go=(href)=>{window.location.hash=href;return render()}
let t=render()
const tab=seek(t,x=>x.type==='Tabs');tab.props.set(tab.props.items.indexOf('Справочник'));t=render()
assert.equal(window.location.hash,directoryHref)
for(const name of ['Группа А','Группа Б','Без папки'])assert.ok(content(t).includes(name))
const row=aria(t,'Открыть подраздел: ВКонтакте');assert.equal(row.props.href,sectionHref(vk.id));assert.match(content(row),/Публичные ссылки: 1/)
assert.ok(aria(t,'Изменить: ВКонтакте'));assert.ok(aria(t,'Удалить: ВКонтакте'));assert.ok(button(t,'Добавить подраздел'))
t=go(row.props.href);assert.match(content(t),/Группа А/);assert.doesNotMatch(content(t),/Группа Б|Без папки/)
assert.ok([...els(t)].some(x=>x.type==='a'&&x.props.href===directoryHref))
button(t,'Добавить ссылку').props.onClick();t=render()
assert.equal(field(t,'section').props.defaultValue,'vk');assert.equal(field(t,'source').props.defaultValue,'src-vk')
form(t).props.onSubmit({fields:{source:'src-vk',section:'vk',url:'https://example.test/new',name:'Новая группа'}});t=render();assert.match(content(t),/Новая группа/)
await aria(t,'Подходит: Новая группа').props.onClick();t=render();assert.equal(aria(t,'Подходит: Новая группа').props['aria-pressed'],true)
aria(t,'Изменить: Новая группа').props.onClick();t=render()
assert.equal(field(t,'section').props.defaultValue,'vk');form(t).props.onSubmit({fields:{source:'src-av',section:'av',url:'https://example.test/new',name:'Перенесена'}})
t=render();assert.doesNotMatch(content(t),/Новая группа|Перенесена/)
t=go(sectionHref('av'));assert.match(content(t),/Перенесена/);aria(t,'Удалить: Перенесена').props.onClick();t=render();button(t,'Отмена').props.onClick();assert.ok(d.links.some(l=>l.id==='newId'))
t=render();aria(t,'Удалить: Перенесена').props.onClick();t=render();button(seek(t,x=>x.type==='Modal'),'Удалить').props.onClick();assert.ok(!d.links.some(l=>l.id==='newId'))
t=go(sectionHref(empty.id));assert.match(content(t),/В этом подразделе пока нет публичных ссылок/)
button(t,'Добавить ссылку').props.onClick();t=render();assert.equal(field(t,'section').props.defaultValue,'empty');assert.equal(field(t,'source').props.defaultValue,'');assert.equal(field(t,'source').props.required,true)
button(t,'Отмена').props.onClick()
t=go(sectionHref('removed'));assert.match(content(t),/Подраздел не найден/);assert.ok(![...els(t)].some(x=>x.type==='button'&&content(x).trim()==='Добавить ссылку'))
d.me.readOnly=true;t=go(sectionHref('vk'));assert.match(content(t),/Не оценена/);assert.ok(![...els(t)].some(x=>x.type==='button'&&/Изменить|Удалить|Добавить|Подходит/.test(content(x))))
// Reload an existing deep link with clean UI state.
ui.state=[];t=render();assert.match(content(t),/Группа А/);assert.doesNotMatch(content(t),/Группа Б|Без папки/)
assert.equal(readDirectoryRoute(sectionHref('кириллица / %')),'кириллица / %');assert.equal(readDirectoryRoute('#ads/directory/section/%zz'),null)
assert.equal(suggestLinkSource(other,d.sources,[link('z','Z','mixed','src-av')]),'src-av')
assert.equal(suggestLinkSource(other,d.sources,[link('z','Z','mixed','src-av'),link('x','X','mixed','src-vk')]),'')
console.log('PASS: directory → scoped folder, exact link IDs and counts, breadcrumb, reload route, add defaults, edit/move, rating, delete/cancel, empty/deleted folders, all-links and reader access.')

// Overview and scoped priority controls are independent of the 👍 rating and do not autosave.
d.me.readOnly=false; d.links[0].color='#27886e'; d.links[0].rating='good'
d.links[1].name=d.links[0].name // duplicate labels across folders still identify a distinct URL.
ui.state=[]; t=go(directoryHref)
const unassigned=()=>seek(t,x=>x.props.className==='ad-priority-chip none')
assert.ok(unassigned())
const countBefore=sent.length
button(t,'Расставить приоритеты').props.onClick();t=render()
const pick=(l,level)=>aria(t,'Приоритет: '+l.name+' · '+l.url).props.onChange({target:{value:level}})
assert.equal(button(t,'Сохранить приоритеты').props.disabled,true)
button(t,'Всем показанным: резерв').props.onClick();t=render()
pick(d.links[0],'first');t=render();pick(d.links[1],'second');t=render()
assert.equal(sent.length,countBefore)
assert.notEqual(aria(t,'Приоритет: '+d.links[1].name+' · '+d.links[1].url).props.value,aria(t,'Приоритет: '+d.links[0].name+' · '+d.links[0].url).props.value)
await button(t,'Сохранить приоритеты').props.onClick(); t=render()
assert.equal(sent.length,countBefore+1);assert.equal(sent.at(-1).scope,null);assert.equal(sent.at(-1).changes.length,3)
assert.equal(d.links[0].rating,'good');assert.equal(d.links[0].color,'#238451');assert.equal(d.links[1].color,'#d4a017');assert.equal(d.links[2].color,'#d97706')
ui.state=[];t=go(sectionHref('vk'))
assert.ok(aria(t,'Памятка: приоритет ссылок'));button(t,'Расставить приоритеты').props.onClick();t=render()
const selects=[...els(t)].filter(x=>x.type==='select');assert.equal(selects.length,1);assert.equal(selects[0].props.value,'first')
pick(d.links[0],'reserve');t=render();button(t,'Отмена').props.onClick();assert.equal(sent.length,countBefore+1);assert.equal(d.links[0].color,'#238451')
ui.state=[];d.me.readOnly=true;t=render()
assert.ok(aria(t,'Памятка: приоритет ссылок'));assert.ok(![...els(t)].some(x=>x.type==='button'&&content(x)==='Расставить приоритеты'))
console.log('PASS: legend, independent labelled priorities, overview/scoped batch edit with duplicate names, no implicit writes, cancellation, persisted marks/read-only view.')
