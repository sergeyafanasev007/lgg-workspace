// Source-free synthetic placements. No login, network, persistent storage, funds or customer data.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {build} from 'esbuild'
import {createElement as h} from 'react'
import {renderToStaticMarkup as render} from 'react-dom/server'
const output=await build({stdin:{contents:`export * from './lib/acquisition';export {today} from './lib/common';export {Context} from './ui/base';export {default as AcquisitionFunnel,PlacementAttribution} from './ui/AcquisitionFunnel';export {default as WeeklySummary} from './ui/WeeklySummary'`,resolveDir:process.cwd()},bundle:true,jsx:'automatic',platform:'node',format:'cjs',write:false,external:['react','react/jsx-runtime','lucide-react']})
const pkg={exports:{}}
new Function('module','exports','require',output.outputFiles[0].text)(pkg,pkg.exports,createRequire(import.meta.url))
const {adLedgerFlow,observed,acquisitionSteps:a,intervalConversion:conv,weekReport:week,weekChange:change,selectPlacements:sel,today,Context,WeeklySummary,AcquisitionFunnel,PlacementAttribution}=pkg.exports
const as=({id='p',day='2026-01-02',platform='Площадка',...rest}={})=>({id,day,platform,...rest})
const full=as({views:100,clicks:20,contacts:5,attended:2,paidStarts:1,sourceLink:'g',cost:120000}), historic=as({id:'historic',views:50, clicks:4, leads:3, started:2, cost:null,source:'vk'}), zero=as({id:'zero',views:0,clicks:0,contacts:0,attended:0,paidStarts:0, cost:0})
const legacy=a([historic]);assert.deepEqual(legacy.map(s=>s.value),[50,4,null,null,null]);assert.equal(legacy[2].known,0)
const mixed=a([full,historic]);assert.equal(mixed[0].value,150);assert.equal(mixed[2].value,5);assert.equal(mixed[2].known,1);assert.equal(mixed[2].complete,false);assert.equal(mixed[2].rate,null);assert.equal(mixed[3].rate,null);assert.equal(mixed[4].rate,null)
assert.deepEqual(a([full]).map(s=>s.rate),[null,20,25,40,50])
assert.deepEqual(a([zero]).map(s=>s.value),[0,0,0,0,0]);assert.deepEqual(a([zero]).map(s=>s.rate),[null,null,null,null,null]);assert.equal(observed([],'cost').value,null)
assert.equal(conv([as({clicks:1,contacts:5}),as({clicks:99,contacts:1})],'clicks','contacts'),null)
assert.equal(conv([as({clicks:10,contacts:0})],'clicks','contacts'),0);assert.equal(observed([as({paidStarts:-1})],'paidStarts').value,null)
assert.deepEqual(sel([full,historic],'g','').map(r=>r.id),['p']);assert.deepEqual(sel([full,historic],'@no-link','').map(r=>r.id),['historic'])
assert.deepEqual(sel([full,historic],'g','historic'),[]);assert.deepEqual(sel([full,historic],'','historic').map(r=>r.id),['historic'])
// Current Fri 02 Jan, previous Mon-Fri. Dec 27 Sat and Jan 3 Sat must not enter either cohort.
const prior=as({id:'old',contacts:3,paidStarts:0,cost:30000,day:'2025-12-26'}), est=as({id:'estimate',contacts:0,paidStarts:0,cost:30000,costEstimated:true,alreadyAccounted:true,day:'2025-12-29'})
const tasks=[{due:'2026-01-01',status:'В работе'},{due:'2026-01-02',status:'В работе'},{due:'2025-12-01',status:'Выполнена'},{due:'2025-12-31',status:'Не начата'}]
const w=week([full,prior,est,as({day:'2025-12-27',cost:99999}),as({day:'2026-01-03',cost:77777})],tasks,'2026-01-02')
assert.deepEqual([w.start,w.end,w.previousStart,w.previousEnd,w.overdue,w.n],['2025-12-29','2026-01-02','2025-12-22','2025-12-26',2,2])
assert.equal(w.cost.current.value,150000);assert.equal(w.cost.current.estimated,true);assert.equal(w.cost.previous.value,30000);assert.equal(change(w.cost.current,w.cost.previous),120000)
assert.equal(w.contacts.current.value,5);assert.equal(w.paid.current.value,1);assert.equal(change(w.contacts.current,w.contacts.previous),2);assert.equal(change(w.paid.current,w.paid.previous),1)
const missing=week([full,historic,prior],[],'2026-01-02');assert.equal(change(missing.paid.current,missing.paid.previous),null)
assert.equal(adLedgerFlow([{day:'2025-12-30',amount:-120000,placement:'placed',category:'Реклама'},{day:'2025-12-30',amount:-5000,category:' РЕКЛАМА '},{day:'2025-12-26',amount:-100,category:'Реклама'},{day:'2025-12-30',amount:120,category:'Реклама'},{day:'2025-12-30',amount:-10000,category:'Не реклама'},{day:'2025-12-30',amount:-1000,category:'Неизвестно'}],w.start,w.end),125000)
const monday=week([],[],'2026-01-05');assert.equal(monday.previousStart,monday.previousEnd);assert.equal(monday.paid.current.value,null)
const roleUI=(ads,budget)=>render(h(Context.Provider,{value:{d:{ads,budget,placements:[{...full,day:today()}],tasks:[]}}},h(WeeklySummary)))
const permitted=roleUI(true,{items:[{day:today(),amount:-8500,category:'Реклама'}]});assert.match(permitted,/Списано из бюджета за те же дни: 85 ₽/);assert.match(permitted,/Недельная сводка/);assert.match(permitted,/Расход на размещения/);assert.match(permitted,/Обращения/)
assert.doesNotMatch(roleUI(true,null),/Расход на размещения|₽/);assert.doesNotMatch(roleUI(false,{}),/Расход на размещения|Обращения|Начали платно|₽/);assert.match(roleUI(false,null),/Просроченные задачи/)
const funnel=(rows,editPlacement)=>render(h(AcquisitionFunnel,{rows,links:[],source:'',section:'',editPlacement}))
assert.match(funnel([],undefined),/По этим фильтрам размещений нет/);assert.doesNotMatch(funnel([full],undefined),/Изменить показатели/);assert.match(funnel([full],()=>{}),/Изменить показатели/);assert.match(funnel([full,historic],undefined),/Частично: 1 из 2/)
const attr=render(h(PlacementAttribution,{sources:[{id:'vk',name:'ВК'},{id:'a',name:'Авито'}],sections:[{id:'s',name:'Местные'}],links:[{id:'g',name:'Наша группа',source:'vk',section:'s'},{id:'other',name:'Чужой источник',source:'a'},{id:'other2',name:'Иной подраздел',source:'vk',section:'s2'}],record:{source:'vk',section:'s',sourceLink:'g'}}))
assert.match(attr,/Наша группа/);assert.match(attr,/name="sourceLink"/);assert.match(attr,/value="g" selected=""/);assert.doesNotMatch(attr,/Чужой источник|Иной подраздел/)
console.log('PASS acquisition and weekly summary: 5 independent stages, legacy semantics, zero/null/partial, guarded conversion, attribution/placement filters, current vs prior matching weekdays, estimated and historic cost once, overdue, role visibility and real rendered components.')
