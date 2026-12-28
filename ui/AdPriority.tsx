import {useState} from 'react'
import {Modal} from './base'
import type {Save} from './base'
import {priorityLevels, levelForColor} from '../lib/ad-priority'
import type {Priority} from '../lib/ad-priority'
type Link={id:string; name:string; url:string; color?:string|null}
type Level=typeof priorityLevels[number]
function Chip({level}: {level?:Level}){
  return <span className={'ad-priority-chip '+(level?.id || 'none')}><i aria-hidden="true"/>{level?.label || 'Без приоритета'}</span>
}
export const PriorityMark=({color}:{color?:string|null})=><Chip level={levelForColor(color)}/>
export function PriorityLegend({onEdit}:{onEdit?:()=>void}){
  return <div className="ad-priority-legend" role="note" aria-label="Памятка: приоритет ссылок">
    <div className="ad-priority-heading"><strong>Приоритет площадок</strong>
      {onEdit && <button type="button" onClick={onEdit}>Расставить приоритеты</button>}</div>
    <div className="ad-priority-key">{priorityLevels.map(v=><Chip key={v.id} level={v}/>)}</div>
    <small>Цвет показывает, с кого начать. «Подходит / Не подходит» — отдельная оценка.</small>
  </div>
}
export function PriorityEditor({links,section,save,close,done}:{links:Link[];section:string|null;save:Save;close:()=>void;done:(n:number)=>void}){
  const [snapshot]=useState(links.map(l=>({...l})))
  const [draft,setDraft]=useState<Record<string,Priority>>({}), [pending,setPending]=useState(false)
  const original=(l:Link)=>levelForColor(l.color)?.id || 'none'
  const changes=snapshot.filter(l=>draft[l.id]!==undefined && draft[l.id]!==original(l)).map(l=>({id:l.id,priority:draft[l.id],before:l.color?.toLowerCase() || null}))
  return <Modal title="Приоритеты площадок" close={()=>{if(!pending)close()}}>
    <p className="priority-hint">Выберите очередь для каждой ссылки. Изменения применятся только после сохранения.</p>
    <div className="priority-tools"><small>Ссылок: {snapshot.length}</small><button type="button" disabled={pending} onClick={()=>setDraft(Object.fromEntries(snapshot.map(l=>[l.id,'reserve'])))}>Всем показанным: резерв</button></div>
    <div className="priority-editor-list">{snapshot.map(l=><label key={l.id} className="priority-edit-row">
      <span><b>{l.name}</b><small>{l.url}</small></span>
      <select aria-label={'Приоритет: '+l.name+' · '+l.url} value={draft[l.id]??original(l)} disabled={pending} onChange={e=>setDraft({...draft,[l.id]:e.target.value as Priority})}>
        <option value="none">Без приоритета</option>{priorityLevels.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}
      </select>
    </label>)}</div>
    <div className="priority-footer"><small aria-live="polite">Изменено: {changes.length}</small><div className="inline">
      <button type="button" disabled={pending} onClick={close}>Отмена</button>
      <button type="button" className="primary" disabled={!changes.length||pending} onClick={async()=>{if(!changes.length||pending)return;setPending(true);try{await save({action:'link_priorities',scope:section,changes},()=>done(changes.length))}finally{setPending(false)}}}>
        Сохранить приоритеты
      </button></div></div>
  </Modal>
}
