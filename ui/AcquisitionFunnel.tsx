import { useState } from 'react'
import { Filter, Pencil } from 'lucide-react'
import { Select } from './base'
import { acquisitionSteps, selectPlacements, type PlacementObservation } from '../lib/acquisition'
import { fmt } from '../lib/common'
type Link = {id:string; name:string; url?:string; source?:string|null; section?:string|null}
const number = (v:number) => v.toLocaleString('ru-RU')
export function PlacementAttribution({sources,sections,links,record}:{sources:Link[];sections:Link[];links:Link[];record?:any}) {
  const [source,S]=useState(record?.source || sources[0]?.id || '')
  const [section,C]=useState(record?.section || '')
  const [link,L]=useState(record?.sourceLink || '')
  const candidates=links.filter(g=>g.source===source && (!section || g.section===section))
  const options=candidates.map(g=>({id:g.id,name:g.name+(candidates.some(h=>h.id!==g.id && h.name===g.name)&&g.url?' · '+g.url:'')}))
  const valid=options.some(g=>g.id===link) ? link : ''
  return <div className="grid aq-origin">
    <Select label="Источник" name="source" required value={source} options={sources} onChange={e=>{S(e.target.value);L('')}} />
    <Select name="section" label="Подраздел" options={sections} blank="Без подраздела" value={section} onChange={e=>{const s=e.target.value;C(s);if(s && links.find(g=>g.id===link)?.section!==s)L('')}} />
    <Select name="sourceLink" label="Ссылка из справочника" options={options} blank="Не привязана" value={valid} onChange={e=>{const id=e.target.value;L(id);const sub=links.find(g=>g.id===id)?.section;if(id && sub && !section)C(sub)}} />
  </div>
}
export default function AcquisitionFunnel({rows,links,source,section,editPlacement}:{rows:PlacementObservation[];links:Link[];source:string;section:string;editPlacement?:(r:PlacementObservation)=>void}) {
  const [linkId,L]=useState(''), [placement,P]=useState('')
  const matchingLinks=links.filter(l=>(!source||l.source===source)&&(!section||l.section===section))
  const activeLink=linkId==='@no-link' || matchingLinks.some(l=>l.id===linkId) ? linkId : ''
  const possible=selectPlacements(rows,activeLink,'')
  const activePlacement=possible.some(r=>r.id===placement)?placement:''
  const records = selectPlacements(possible,'',activePlacement), steps=acquisitionSteps(records)
  const listedLinks=matchingLinks.map(l=>({id:l.id,name:l.name+(matchingLinks.some(other=>other.id!==l.id && other.name===l.name)&&l.url?' · '+l.url:'')}))
  return <div className="aq-funnel" role="region" aria-labelledby="aq-funnel-title">
    <div className="aq-intro"><span className="aq-emblem" aria-hidden="true"><Filter/></span><div><h2 id="aq-funnel-title">Воронка привлечения</h2><small>Путь от просмотра до первого оплаченного занятия</small></div></div>
    <div className="aq-filters">
      <Select label="Группа или партнёр" blank="Все публичные ссылки" options={[{id:'@no-link',name:'Без привязки к ссылке'},...listedLinks]} value={activeLink} onChange={e=>{L(e.target.value);P('')}} />
      <Select label="Размещение" blank="Все размещения" options={possible.map(r=>({id:r.id,name:r.platform+' · '+fmt(r.day,{day:'2-digit',month:'2-digit',year:'numeric'})}))} value={activePlacement} onChange={e=>P(e.target.value)} />
    </div>
    {records.length ? <>
      <div className="aq-caption"><span>Размещений в выборке: <b>{number(records.length)}</b></span>{editPlacement && records.length===1 && <button type="button" onClick={()=>editPlacement(records[0])}><Pencil/> Изменить показатели</button>}</div>
      <ol className="aq-steps">{steps.map((s,i)=><li key={s.key} data-step={i+1}>
        <div className="aq-step-title"><span>{String(i+1).padStart(2,'0')}</span>{s.label}</div>
        <strong>{s.value==null?'—':number(s.value)}</strong>
        <small>{!s.known?'Нет данных':!s.complete?'Частично: '+s.known+' из '+s.total:'По всем размещениям'}</small>
        {i>0 && <span className="aq-rate">К пред. этапу: {s.rate==null?'—':s.rate.toLocaleString('ru-RU',{maximumFractionDigits:2})+' %'}</span>}
      </li>)}</ol>
    </>:<p className="aq-empty">По этим фильтрам размещений нет. Смените период или выберите другую площадку.</p>}
    <details className="aq-help"><summary>Как читать воронку</summary><p>Период задаётся по дате размещения. Обращения, состоявшиеся диагностики и первые оплаты указываются отдельно. Запись на диагностику не означает явку, а «Начали» не подтверждает оплату. Без явной привязки статистика не распределяется по группам.</p><p>Прочерк вместо числа означает «нет данных»; 0 означает измеренный ноль. Частичная сумма учитывает только заполненные размещения. Доля двух соседних этапов считается только при полном учёте и ненулевом первом этапе, если в каждом размещении следующий показатель не больше предыдущего. Это отношение агрегатов, не отслеживание конкретных людей. На Авито открытия могут учитываться и как переходы.</p></details>
  </div>
}
