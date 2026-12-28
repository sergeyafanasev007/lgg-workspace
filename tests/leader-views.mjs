// Render actual React views with synthetic in-memory data. No production reads or writes.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {build} from 'esbuild'
const require=createRequire(import.meta.url),React=require('react'),{renderToStaticMarkup}=require('react-dom/server')
const compiled=await build({stdin:{contents:"export {default as Cabinet} from './ui/LeaderCabinets'; export {Context} from './ui/base'; export * from './lib/work-route';export {default as Tasks} from './ui/Tasks';export {default as Plan} from './ui/ContentPlan'",resolveDir:process.cwd()},bundle:true,format:'cjs',jsx:'automatic',platform:'node',packages:'external',write:false})
const mod={exports:{}};new Function('module','exports','require',compiled.outputFiles[0].text)(mod,mod.exports,require)
const {Cabinet,Context,parseWorkRoute,workHref,leaderKeys,Tasks,Plan}=mod.exports
const put=(comp,props={},extra={})=>renderToStaticMarkup(React.createElement(Context.Provider,{value:{d:{...data,...extra},edit:()=>true,save:()=>{throw Error('Never write in a read render')},go(){},openWork(){}}},React.createElement(comp,props)))
const data={me:{id:'s',alias:'QA',admin:true,readOnly:false},leaderProfiles:leaderKeys.map(id=>({id,name:'Руководитель '+id,canReadReports:true,canWriteReports:true})),leaderBindings:leaderKeys.map(id=>({id,leader:id,staffId:id==='strategy'?'s':null,dirIds:[],version:0})),leaderReports:[{id:'r',leader:'strategy',day:'2026-10-01',result:'Принято решение',version:1}],dirs:[{id:'dir',name:'Методика'}],people:[{id:'s',alias:'Координатор',active:true}],tasks:[{id:'t',title:'Проверить публикацию',plan:'2026-12-28',due:'2026-12-29',assignee:'s',dir:'dir',status:'В работе'}],files:[],folders:[],events:[],ads:true,sources:[],placements:[],links:[],sections:[],contentPosts:[{id:'p',day:'2026-12-28',channel:'ВКонтакте',status:'Готово',title:'Редакционная публикация',body:'Набросок',attachments:[]}]}
const index=put(Cabinet,{leader:null})
for(const id of leaderKeys){assert.ok(index.includes(workHref(7)+'/'+id)); assert.equal(parseWorkRoute('#leaders/'+id).leader,id);const block=put(Cabinet,{leader:id});assert.ok(block.includes('Руководитель '+id));assert.ok(block.includes('Рабочие отчёты'))}
const strategy=put(Cabinet,{leader:'strategy'});['Проверить публикацию','Редакционная публикация','Принято решение'].forEach(v=>assert.ok(strategy.includes(v),v))
const own=put(Cabinet,{leader:'media'},{leaderProfiles:data.leaderProfiles.filter(p=>p.id==='partners')});assert.ok(own.includes('Кабинет недоступен'));assert.ok(!own.includes('Размещения ВК и Авито'))
assert.deepEqual(parseWorkRoute(workHref(1,{newTask:true,staffId:'s',dirId:'dir',preset:'platform'})).target,{staffId:'s',dirId:'dir',preset:'platform',newTask:true})
const task=put(Tasks,{home:false,target:{newTask:true,staffId:'s',dirId:'dir',preset:'platform'}})
assert.ok(task.includes('Пользовательская задача'));assert.ok(task.includes('Запланировать доработку платформы'))
const plan=put(Plan,{target:{postId:'p'}});assert.ok(plan.includes('Набросок'))
console.log('PASS: role routes, four real views, selected canonical task/post forms, report/record visibility, foreign cabinet unavailable; isolated SSR.')
