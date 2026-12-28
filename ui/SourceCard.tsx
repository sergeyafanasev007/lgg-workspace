import {useState} from 'react'
import {BookOpen,CalendarCheck,ChevronRight,ExternalLink,History,Pencil,Plus,Trash2} from 'lucide-react'
import {Field,Modal,Select,find,useApp,values} from './base'
import {PriorityMark} from './AdPriority'
import {fmt,today} from '../lib/common'
import {checkFields,orderedChecks,proofUrl,type PublicSourceLink,type SourceReview} from '../lib/source-card'

type Editor={mode:'add'|'edit'|'remove'; version:number; record?:SourceReview}
type Person={id:string;alias:string;active:boolean}
const dateText=(day:string)=>fmt(day,{year:'numeric',month:'short',day:'numeric'})
const ownerName=(p:Person[],id?:string|null)=>id ? p.find(v=>v.id===id)?.alias || 'Участник недоступен' : 'Не назначен'

function CheckBody({r,people}:{r:SourceReview;people:Person[]}){
  const evidence=proofUrl(r.evidenceUrl)
  return <div className="sc-check-body">
    <div className="sc-stats"><div><small>Обычные просмотры за пост</small><strong>{r.typicalViews == null ? '—' : r.typicalViews.toLocaleString('ru-RU')}</strong></div>
      <div><small>Реакции и комментарии</small><span>{r.engagement || 'Нет данных'}</span></div></div>
    <dl className="sc-notes"><div><dt>Вывод команды</dt><dd>{r.conclusion || 'Пока нет вывода'}</dd></div>
      <div><dt>Цена и условия размещения</dt><dd>{r.terms || 'Не подтверждены'}</dd></div>
      <div><dt>Следующий шаг</dt><dd>{r.nextStep || 'Не указан'}</dd></div>
      <div><dt>Ответственный</dt><dd>{ownerName(people,r.owner)}</dd></div></dl>
    {evidence && <a className="sc-evidence" href={evidence} target="_blank" rel="noreferrer">Посмотреть пример или статистику <ExternalLink size={14} aria-hidden="true"/></a>}
  </div>
}
function EditCheck({editor,people,onSubmit,onBack,busy}:{editor:Editor;people:Person[];onSubmit:(form:Record<string,string>)=>void;onBack:()=>void;busy:boolean}){
  const r=editor.record
  return <form className="sc-check-form" onSubmit={e=>onSubmit(values(e))}>
    <fieldset disabled={busy}><legend>{editor.mode==='edit'?'Изменить проверку':'Новая проверка'}</legend>
      <p className="sc-muted">Записывайте только общие показатели площадки. Неизвестные значения можно пропустить.</p>
      <div className="sc-pair"><Field label="Дата проверки" name="checkedOn" type="date" max={today()} defaultValue={r?.checkedOn || today()}/>
        <Field label="Обычные просмотры за пост" name="typicalViews" type="number" min="0" max="1000000000" step="1" placeholder="Неизвестно" required={false} defaultValue={r?.typicalViews ?? ''}/></div>
      <Field label="Реакции и комментарии на обычных постах" name="engagement" required={false} maxLength={300} placeholder="Например: 10–20 реакций, 2–5 комментариев" defaultValue={r?.engagement || ''}/>
      <label>Вывод команды<textarea name="conclusion" rows={2} maxLength={1500} placeholder="Аудитория подходит? Что это подтверждает?" defaultValue={r?.conclusion || ''}/></label>
      <Field label="Ссылка на пример поста или статистику" name="evidenceUrl" type="url" maxLength={1200} required={false} placeholder="https://…" defaultValue={r?.evidenceUrl || ''}/>
      <label>Подтверждённая цена и условия<textarea name="terms" rows={2} maxLength={1500} placeholder="Заполните, только если площадка назвала условия" defaultValue={r?.terms || ''}/></label>
      <Field label="Следующий шаг" name="nextStep" required={false} maxLength={500} defaultValue={r?.nextStep || ''} placeholder="Например: уточнить охват рекламного поста"/>
      <Select label="Ответственный" name="owner" blank="Не назначен" options={people.filter(p=>p.active || p.id===r?.owner).map(p=>({id:p.id,name:p.alias+(p.active?'':' (неактивен)')}))} defaultValue={r?.owner||''}/>
      <div className="inline sc-actions"><button className="primary" disabled={busy}>{busy?'Сохраняем…':'Сохранить проверку'}</button><button type="button" onClick={onBack} disabled={busy}>Отмена</button></div>
    </fieldset></form>
}
export default function SourceCard({link}:{link:PublicSourceLink}){
  const {d,save}=useApp(); const people:Person[]=d.people
  const [open,setOpen]=useState(false),[editor,setEditor]=useState<Editor|null>(null),[busy,setBusy]=useState(false),[note,setNote]=useState(''),[err,setErr]=useState('')
  const checks=orderedChecks(link), [latest,...older]=checks,canEdit=!!d.ads && !d.me.readOnly
  function begin(mode:Editor['mode'],record?:SourceReview){if(!canEdit||busy)return;setEditor({mode,record,version:link.reviewVersion || 0});setNote('');setErr('')}
  function clear(){setEditor(null);setErr('')}
  function close(){if(busy)return;setOpen(false);clear();setNote('')}
  async function submit(form?:Record<string,string>){
    if(!editor || !canEdit || busy)return
    setErr('');setBusy(true)
    try{
      const fields=editor.mode==='remove'?{}:checkFields(form||{}); let ok=false
      await save({action:'link_review',id:link.id,version:editor.version,mode:editor.mode,...(editor.record?{reviewId:editor.record.reviewId}:{}),...fields},()=>{ok=true;clear();setNote(editor.mode==='remove'?'Проверка удалена.':'Проверка сохранена.')})
      if(!ok)setErr('Не удалось сохранить. Запись не закрыта: проверьте сообщение сервера и повторите попытку.')
    }catch(e){setErr(e instanceof Error?e.message:'Не удалось сохранить проверку.')}finally{setBusy(false)}
  }
  function actions(r:SourceReview){return canEdit?<div className="inline sc-actions"><button type="button" onClick={()=>begin('edit',r)}><Pencil size={14} aria-hidden="true"/> Изменить</button><button className="red" type="button" onClick={()=>begin('remove',r)}><Trash2 size={14} aria-hidden="true"/> Удалить</button></div>:null}
  const linked=d.placements.filter((p:{sourceLink?:string})=>p.sourceLink===link.id)
  const publicUrl=proofUrl(link.url)
  return <><button type="button" className="sc-open" aria-label={'Карточка источника: '+link.name} onClick={()=>{setOpen(true);setNote('');setErr('')}}><BookOpen size={15} aria-hidden="true"/> Карточка</button>
    {open && <Modal title="Карточка источника" close={close}><div className="sc-detail">
      <div className="sc-head"><small>{[link.source && find(d.sources,link.source),link.section && find(d.sections,link.section)].filter(Boolean).join(' · ') || 'Справочник рекламы'}</small><h3>{link.name}</h3>
        {publicUrl && <a href={publicUrl} target="_blank" rel="noreferrer">Открыть площадку <ExternalLink size={14} aria-hidden="true"/></a>}
        <div className="sc-badges"><PriorityMark color={link.color}/><span className="sc-rating">{link.rating==='good'?'Подходит':link.rating==='bad'?'Не подходит':'Без оценки'}</span></div>
      </div>
      {note && <p className="sc-feedback" role="status">{note}</p>}{err && <p className="sc-fail" role="alert">{err}</p>}
      {editor?.mode==='remove' && editor.record ? <div className="sc-confirm"><h3>Удалить проверку от {dateText(editor.record.checkedOn)}?</h3><p>Публичная ссылка, её приоритет и оценка останутся. Если это последняя проверка, в карточке будет показана предыдущая.</p>
          <div className="inline sc-actions"><button type="button" autoFocus onClick={clear} disabled={busy}>Отмена</button><button type="button" className="red" disabled={busy} onClick={()=>submit()}>Удалить проверку</button></div></div>
        : editor ? <EditCheck key={editor.mode+(editor.record?.reviewId||'')} editor={editor} people={people} onSubmit={submit} onBack={clear} busy={busy}/>
        : <><div className="sc-bar"><h3><CalendarCheck size={17} aria-hidden="true"/>Последняя проверка</h3>{canEdit && <button type="button" onClick={()=>begin('add')}><Plus size={15} aria-hidden="true"/> Добавить проверку</button>}</div>
          {latest ? <article className="sc-latest"><h4>{dateText(latest.checkedOn)}</h4><CheckBody r={latest} people={people}/>{actions(latest)}</article>
            : <div className="sc-empty"><strong>Проверок пока нет</strong><p>Здесь появятся обычные просмотры, условия размещения и решение команды.</p></div>}
          {older.length>0 && <div className="sc-history"><h3><History size={17} aria-hidden="true"/>Предыдущие проверки <small>({older.length})</small></h3>
            {older.map(r=><details key={r.reviewId}><summary><ChevronRight size={16} aria-hidden="true"/><strong>{dateText(r.checkedOn)}</strong><span>{r.conclusion||'Проверка площадки'}</span></summary><CheckBody r={r} people={people}/>{actions(r)}</details>)}</div>}
          <div className="sc-placements"><strong>Связанные размещения: {linked.length}</strong>{linked.length ? <ul>{[...linked].sort((a,b)=>b.day.localeCompare(a.day)).slice(0,3).map(p=><li key={p.id}>{dateText(p.day)} · {p.platform}</li>)}</ul> : <p>Пока ни одно размещение не привязано именно к этой ссылке.</p>}</div>
        </>}
    </div></Modal>}
  </>
}
