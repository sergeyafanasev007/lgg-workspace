import { useState, useEffect, useRef, useLayoutEffect } from 'react'
import { Download, Paperclip, FolderPlus, Upload, FileText, Pencil, Trash2, Plus, Folder, ChevronRight, ArrowLeft, Layers, Search, ZoomIn, ZoomOut, Maximize, Image as ImageIcon, Check, Library } from 'lucide-react'
import { useApp, Modal, Field, values, Select, Empty, find, Tabs } from './base'
import { warning, colors } from '../lib/common'
import type { Data } from '../lib/work'
type FileItem = Data['files'][number]
type Entry = { id: string; name: string; folder?: string|null; color?: string|null }
const folderDefault = '#C88C45'
const tint = (v?: string|null, fallback=folderDefault) => /^#[0-9a-f]{6}$/i.test(v || '') ? v! : fallback
function LocationFields({ folder='', dir='', attaching=false }: { folder?: string; dir?: string; attaching?: boolean }) {
  const { d } = useApp()
  const [parent, F] = useState(folder), [direction, D] = useState(dir)
  const options = d.dirs.filter((item: Entry) => !item.folder || item.folder === parent)
  return <>
    <Select label="Папка" name="folder" value={parent} options={d.folders} blank="Без папки" onChange={e => {
      const next=e.target.value, current=d.dirs.find((item: Entry) => item.id === direction)
      if(current?.folder && current.folder !== next) D('')
      F(next)
    }} />
    <Select label="Направление" name="dir" value={direction} options={options} onChange={e=>D(e.target.value)}
      blank={attaching?'Из задачи или без направления':'Без направления'} />
  </>
}
export function Attach({ task, folder='', dir='' }: { task?: string; folder?: string; dir?: string }) {
  const { d, save } = useApp()
  const [open, set] = useState(false)
  if (d.me.readOnly) return null
  return (
    <>
      <button onClick={() => set(true)} className={task ? '' : 'primary'}>
        <Upload />
        {task ? 'Прикрепить' : 'Добавить файл'}
      </button>
      {open && (
        <Modal close={() => set(false)} title="Загрузка материала">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              save(new FormData(e.currentTarget), () => set(false))
            }}
          >
            <small className="red">{warning}</small>
            <Field
              label="До 10 МБ · JPG, PNG, WebP, PDF, DOCX, XLSX, PPTX, CSV, TXT"
              type="file"
              name="file"
              accept=".jpeg,.jpg,.png,.webp,.pdf,.docx,.xlsx,.pptx,.csv,.txt"
            />
            <Field name="kind" label="Тип материала" placeholder="Например, презентация" />
            <LocationFields folder={folder} dir={dir} attaching />
            {task ? (
              <input type="hidden" name="task" value={task} />
            ) : (
              <Select
                label="Задача"
                name="task"
                blank="Без задачи"
                options={d.tasks.map((t) => ({ ...t, name: t.title }))}
              />
            )}
            <div className="inline"><button className="primary">Загрузить</button>
              <button type="button" onClick={() => set(false)}>Отмена</button></div>
          </form>
        </Modal>
      )}
    </>
  )
}
function Plain({ path }: { path: string }) {
  const [text, set] = useState('Загрузка…')
  useEffect(() => {
    fetch(path)
      .then((r) => r.text())
      .then((t) => set(t.slice(0, 20000)))
      .catch(() => set('Ошибка загрузки'))
  }, [path])
  return <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{text}</pre>
}
export function FileRow({ f, thumbnail=false }: { f: FileItem; thumbnail?: boolean }) {
  const { d, save } = useApp(),
    [open, set] = useState(false), [change, setChange] = useState<''|'edit'|'delete'>('')
  const path = '/files/' + f.id,
    photo = f.mime.startsWith('image/')
  return (
    <div className="row" style={{flexWrap:'wrap'}}>
      <button className="grow name fx-file-button" onClick={() => set(true)}>
        {thumbnail && photo && <img className="fx-thumb" alt="" loading="lazy" src={path}/>}
        <span className="fx-file-caption"><strong>{f.name}</strong>
        <small>
          {[
            f.kind,
            find(d.folders, f.folder),
            find(d.dirs, f.dir),
            d.tasks.find((t) => t.id === f.task)?.title,
          ]
            .filter((s) => s && s !== '—')
            .join(' · ')}
        </small></span>
      </button>
      <small>{Math.ceil(f.size / 1024)} КБ</small>
      <a title="Скачать" href={path + '?download'}>
        <Download />
      </a>
      {!d.me.readOnly && <div className="inline row-actions">
        <button type="button" onClick={() => setChange('edit')} aria-label={'Изменить файл ' + f.name}><Pencil /> Изменить</button>
        <button type="button" className="red" onClick={() => setChange('delete')} aria-label={'Удалить файл ' + f.name}><Trash2 /> Удалить</button>
      </div>}
      {change === 'edit' && <Modal title="Изменить материал" close={() => setChange('')}>
        <form onSubmit={e => save({ ...values(e), action:'file', id:f.id }, () => setChange(''))}>
          <Field label="Название файла с расширением" name="name" defaultValue={f.name} maxLength={120}/>
          <small>Изменяется только описание файла. Исходное расширение и содержимое сохраняются.</small>
          <Field label="Тип материала" name="kind" defaultValue={f.kind} maxLength={120}/>
          <LocationFields folder={f.folder || ''} dir={f.dir || ''} />
          <Select label="Задача" name="task" options={d.tasks.map(t => ({id:t.id,name:t.title}))} blank="Без задачи" defaultValue={f.task || ''}/>
          <div className="inline"><button className="primary">Сохранить</button><button type="button" onClick={() => setChange('')}>Отмена</button></div>
        </form>
      </Modal>}
      {change === 'delete' && <Modal title="Убрать материал из библиотеки?" close={() => setChange('')}>
        <p>«{f.name}» исчезнет из библиотеки. Если файл связан с задачей или черновиком, сначала отвяжите его через «Изменить». Содержимое файла не удаляется из хранилища.</p>
        <div className="inline"><button type="button" autoFocus onClick={() => setChange('')}>Отмена</button>
          <button type="button" className="red" onClick={() => save({action:'remove',kind:'file',id:f.id}, () => setChange(''))}>Убрать из библиотеки</button></div>
      </Modal>}
      {open && (
        <Modal title={f.name} close={() => set(false)}>
          {photo ? (
            <PhotoViewer path={path} name={f.name} />
          ) : ['text/plain', 'text/csv'].includes(f.mime) ? (
            <Plain path={path} />
          ) : f.mime === 'application/pdf' ? (
            <iframe title={f.name} src={path} />
          ) : (
            <Empty>Откройте скачанный файл в офисном приложении</Empty>
          )}
          <a href={path + '?download'}>
            <Download />
            Скачать оригинал
          </a>
        </Modal>
      )}
    </div>
  )
}
function Draft() {
  const { d, save } = useApp()
  const [body, B] = useState(''), [id, I] = useState(''), [attachments, A] = useState<string[]>([]),
    [confirm, Z] = useState(false), [editing, E] = useState(false)
  const canWrite = !d.me.readOnly
  function select(key: string) {
    const t = d.drafts.find(v => v.id === key)
    I(t?.id || ''); B(t?.body || ''); A(t?.attachments || []); E(false); Z(false)
  }
  return <div className="columns">
    <section>
      <h2>Черновики публикаций</h2>
      {canWrite && <button type="button" onClick={() => {select(''); E(true)}}><Plus /> Добавить черновик</button>}
      <Select label="Открыть черновик" value={id} onChange={e => select(e.target.value)}
        options={d.drafts.map(t => ({id:t.id,name:t.body.slice(0,60)}))} blank="Выберите черновик" />
      {id && canWrite && !editing && <div className="inline row-actions">
        <button type="button" onClick={() => E(true)}><Pencil /> Изменить</button>
        <button type="button" className="red" onClick={() => Z(true)}><Trash2 /> Удалить</button>
      </div>}
      {canWrite && editing && <form onSubmit={e => {
        e.preventDefault(); save({ action: 'draft', ...(id ? {id} : {}), body, attachments }, () => select(''))
      }}>
        <label>Текст поста<textarea value={body} rows={6} maxLength={10000} onChange={e => B(e.target.value)} required /></label>
        <small>{warning} До 10 вложений.</small>
        {d.files.map(f => <label key={f.id} className="inline"><input type="checkbox" checked={attachments.includes(f.id)}
          disabled={!attachments.includes(f.id) && attachments.length >= 10}
          onChange={e => A(e.target.checked ? [...attachments, f.id] : attachments.filter(i => i !== f.id))} />{f.name}</label>)}
        <div className="inline"><button className="primary">Сохранить черновик</button><button type="button" onClick={() => select(id)}>Отмена</button></div>
      </form>}
      {!d.drafts.length && !editing && <Empty>Пока нет черновиков</Empty>}
      {confirm && <Modal title="Удалить черновик?" close={() => Z(false)}><p>Удалить «{body.slice(0,60)}»? Файлы останутся в библиотеке.</p>
        <div className="inline"><button type="button" autoFocus onClick={() => Z(false)}>Отмена</button>
          <button type="button" className="red" onClick={() => save({action:'remove',kind:'draft',id}, () => select(''))}>Удалить</button></div>
      </Modal>}
    </section>
    <section><small>Предпросмотр ВКонтакте · без публикации</small><h3>Онлайн-школа LGG</h3>
      <p style={{whiteSpace:'pre-wrap'}}>{body || 'Здесь появится текст выбранного черновика.'}</p>
      {attachments.map(id => d.files.find(f => f.id === id)).filter(Boolean).map(f => f!.mime.startsWith('image/') ?
        <img key={f!.id} src={'/files/'+f!.id} alt={f!.name} /> : <p key={f!.id} className="inline"><Paperclip /> {f!.name}</p>)}
    </section>
  </div>
}
function PhotoViewer({path,name}: {path:string; name:string}) {
  const stage = useRef<HTMLDivElement>(null)
  const [space,S] = useState([0,0]), [natural,N] = useState([0,0]), [zoom,Z] = useState<number|null>(null), [failed,B] = useState(false)
  useLayoutEffect(() => {
    const node=stage.current; if (!node) return
    const resize=()=>S([node.clientWidth,node.clientHeight])
    resize()
    if(typeof ResizeObserver==='undefined') {window.addEventListener('resize',resize); return ()=>window.removeEventListener('resize',resize)}
    const ro=new ResizeObserver(resize); ro.observe(node); return ()=>ro.disconnect()
  },[])
  const fit=natural[0] && space[0] ? Math.min(1,space[0]/natural[0],space[1]/natural[1]) : 1
  const scale=zoom ?? fit
  const step=(up:boolean)=>Z(up?Math.min(4,scale*1.5):Math.max(.05,scale/1.5))
  return <div className="fx-photo">
    <div className="fx-photo-tools" role="group" aria-label="Масштаб фотографии">
      <button type="button" aria-pressed={zoom===null} onClick={()=>Z(null)}><Maximize/> Вписать</button>
      <button type="button" onClick={()=>Z(1)} aria-pressed={zoom===1}>1:1</button>
      <span className="fx-photo-steps">
        <button type="button" aria-label="Уменьшить фото" disabled={failed||scale<=.05} onClick={()=>step(false)}><ZoomOut/></button>
        <output aria-live="polite">{natural[0]?Math.round(scale*100)+'%':'…'}</output>
        <button type="button" aria-label="Увеличить фото" disabled={failed||scale>=4} onClick={()=>step(true)}><ZoomIn/></button>
      </span>
    </div>
    <div className="fx-photo-stage" ref={stage} tabIndex={0} role="region" aria-label="Просмотр фотографии">
      <div className="fx-photo-paper">
        {failed ? <span role="alert">Не удалось показать фото. Можно скачать оригинал ниже.</span> :
          <img src={path} alt={name} onError={()=>B(true)} onLoad={e=>N([e.currentTarget.naturalWidth,e.currentTarget.naturalHeight])}
            style={natural[0]?{width:Math.max(1,Math.floor(natural[0]*scale)),height:Math.max(1,Math.floor(natural[1]*scale))}:{visibility:'hidden',width:1,height:1}} />}
      </div>
    </div>
  </div>
}
function FolderGlyph({color}: {color?: string|null}) {
  return <svg className="fx-folder-glyph" aria-hidden="true" viewBox="0 0 56 45" style={{'--fx-tint':tint(color)} as React.CSSProperties}>
    <path className="fx-folder-back" d="M3 9a5 5 0 015-5h12l6 5h20a5 5 0 015 5v21a5 5 0 01-5 5H8a5 5 0 01-5-5z"/>
    <path className="fx-folder-front" d="M4 17a4 4 0 014-4h39a4 4 0 014 4l-2 17a5 5 0 01-5 5H10a5 5 0 01-5-5z"/>
    <path className="fx-folder-line" d="M11 18h32"/>
  </svg>
}
function Palette({value,folder}: {value?:string|null;folder:boolean}) {
  const [color,C]=useState(tint(value,folder?folderDefault:colors[1]))
  return <fieldset className="fx-palette"><legend>{folder?'Цвет папки':'Цвет направления'}</legend>
    {[folderDefault,...colors].map((c,i)=><button type="button" key={c} aria-pressed={c.toLowerCase()===color.toLowerCase()}
      aria-label={['Охра','Синий','Сиреневый','Оранжевый','Зелёный','Розовый','Серо-синий'][i]}
      style={{'--fx-tint':c} as React.CSSProperties} onClick={()=>C(c)}>{c.toLowerCase()===color.toLowerCase()&&<Check/>}</button>)}
    <label className="fx-custom">Свой цвет <input type="color" name="color" value={color} onChange={e=>C(e.target.value)}/></label>
  </fieldset>
}
const low=(s:string)=>s.toLocaleLowerCase('ru').trim()
export default function Files({initialFolder=''}:{initialFolder?:string}={}) {
  const {d,save}=useApp()
  const [tab,T]=useState(0),[folder,F]=useState(d.folders.some(f=>f.id===initialFolder)?initialFolder:''),[dir,D]=useState(''),[all,All]=useState(false)
  const [q,Q]=useState(''),[sort,S]=useState('Сначала новые'),[kind,K]=useState('')
  const [thumbnails,Thumb]=useState(()=>{try{return localStorage.getItem('lgg.files.thumbnails')!=='off'}catch{return true}})
  const [action,A]=useState<{type:'folder'|'dir';row?:Entry;remove?:boolean}|null>(null)
  const editable=!d.me.readOnly, folders:Entry[]=d.folders, dirs:Entry[]=d.dirs
  const current=folders.find(f=>f.id===folder), direction=dirs.find(x=>x.id===dir)
  const fid=current?.id||'', did=direction?.id||''
  const opening=(next='',sub='',every=false)=>{F(next);D(sub);All(every);Q('');K('')}
  const search=low(q), root=!fid&&!did&&!all, scoped=!search&&!all
  const listedFolder=root?folders.filter(f=>!search||low(f.name).includes(search)):[]
  const listedDirs=did||all?[]:dirs.filter(e=>{
    if(search && !low(e.name).includes(search)) return false
    if(fid) return e.folder===fid || (!e.folder && d.files.some(f=>f.folder===fid&&f.dir===e.id))
    return !e.folder || !!search
  })
  const rows=d.files.filter(f=>{
    if(fid && f.folder!==fid) return false
    if(did && f.dir!==did) return false
    // At library root show loose files; search and "Все файлы" deliberately span folders.
    if(root && scoped && f.folder && folders.some(x=>x.id===f.folder)) return false
    return (!kind||kind===f.kind)&&(!search||low(f.name).includes(search))
  })
  if(sort==='По имени') rows.sort((a,b)=>a.name.localeCompare(b.name,'ru'))
  if(sort==='По размеру') rows.sort((a,b)=>b.size-a.size)
  const actions=(type:'folder'|'dir',row:Entry)=><div className="fx-row-actions">
    <button type="button" aria-label={'Изменить: '+row.name} title="Изменить" onClick={()=>A({type,row})}><Pencil/></button>
    <button type="button" aria-label={'Удалить: '+row.name} title="Удалить" onClick={()=>A({type,row,remove:true})}><Trash2/></button>
  </div>
  const togglePhoto=()=>{const v=!thumbnails;Thumb(v);try{localStorage.setItem('lgg.files.thumbnails',v?'on':'off')}catch{}}
  const linkDir=(e:Entry)=>opening(fid||e.folder||'',e.id)
  return <>
    <div className="between fx-tabs"><Tabs items={['Библиотека','Черновики ВК','Папки и направления']} value={tab} set={T}/>
      <Attach folder={tab===0?fid:''} dir={tab===0?did:''}/></div>
    {tab===1?<Draft/>:tab===2?<div className="columns fx-manage">
      {(['folder','dir'] as const).map(type=><section key={type}>
        <div className="between"><h2>{type==='folder'?'Папки':'Направления'}</h2>
          {editable&&<button type="button" onClick={()=>A({type})}><Plus/>{type==='folder'?'Добавить папку':'Добавить направление'}</button>}</div>
        {(type==='folder'?folders:dirs).map(row=><div key={row.id} className="fx-manage-row">
          {type==='folder'?<FolderGlyph color={row.color}/>:<Layers style={{color:tint(row.color)}}/>}
          <button type="button" className="fx-manage-open" onClick={()=>{T(0);type==='folder'?opening(row.id):opening(row.folder||'',row.id)}}>{row.name}
            {type==='dir'&&<small>{row.folder?find(folders,row.folder):'Общее направление'}</small>}</button>
          {editable&&actions(type,row)}</div>)}
        {!(type==='folder'?folders:dirs).length&&<Empty/>}
      </section>)}</div>:<section className="fx-library">
      <nav className="fx-path" aria-label="Расположение в библиотеке"><button type="button" aria-current={root?'page':undefined} onClick={()=>opening()}><Library/> Библиотека</button>
        {current&&<><ChevronRight/><button type="button" aria-current={!did?'page':undefined} onClick={()=>opening(fid)}>{current.name}</button></>}
        {(direction||all)&&<><ChevronRight/><span aria-current="page">{direction?.name||'Все файлы'}</span></>}
      </nav>
      <div className="fx-heading">
        <div><h2>{direction?.name||current?.name||(all?'Все файлы':'Проводник файлов')}</h2>
          <p>{did?'Материалы выбранного направления.':fid?'Направления и файлы, привязанные к этой папке.':all?'Материалы из всех папок и направлений.':'Откройте папку, чтобы увидеть её материалы и направления.'}</p></div>
        <div className="fx-library-actions">
          {!root&&<button type="button" onClick={()=>opening(did&&fid?fid:'')}><ArrowLeft/> Назад</button>}
          {root&&<button type="button" onClick={()=>opening('','',true)}><FileText/> Все файлы</button>}
          {editable&&!fid&&!did&&!all&&<button type="button" onClick={()=>A({type:'folder'})}><FolderPlus/> Добавить папку</button>}
          {editable&&!did&&!all&&<button type="button" onClick={()=>A({type:'dir'})}><Plus/> Добавить направление</button>}
        </div>
      </div>
      <div className="fx-toolbar"><label className="fx-search"><Search/><input aria-label="Поиск по названию" placeholder={root||all?'Поиск по библиотеке':'Поиск в этом разделе'} type="search" value={q} onChange={e=>Q(e.target.value)}/></label>
        <Select blank="Все типы" value={kind} options={Array.from(new Set<string>(d.files.map(f=>f.kind).filter(Boolean)))} onChange={e=>K(e.target.value)}/>
        <Select aria-label="Сортировка" value={sort} options={['Сначала новые','По имени','По размеру']} onChange={e=>S(e.target.value)}/>
        <button type="button" className="fx-thumb-toggle" title="Показывать миниатюры фотографий" aria-pressed={thumbnails} onClick={togglePhoto}><ImageIcon/> Миниатюры</button></div>
      {root&&(listedFolder.length>0||(!search&&!folders.length))&&<div className="fx-group">
        <h3><Folder/> Папки <span>{listedFolder.length}</span></h3>
        {listedFolder.length?<div className="fx-folder-grid">{listedFolder.map(row=><article key={row.id} className="fx-folder-card" style={{'--fx-tint':tint(row.color)} as React.CSSProperties}>
          <button type="button" className="fx-folder-open" aria-label={'Открыть папку: '+row.name} onClick={()=>opening(row.id)}>
            <FolderGlyph color={row.color}/><span><strong>{row.name}</strong><small>Файлы: {d.files.filter(f=>f.folder===row.id).length} · Направления: {dirs.filter(x=>x.folder===row.id).length}</small></span>
          </button>{editable&&actions('folder',row)}</article>)}</div>:<p className="fx-note">Папок пока нет. Материалы без папки доступны ниже.</p>}
      </div>}
      {listedDirs.length>0&&<div className="fx-group"><h3><Layers/> {fid?'Направления в папке':search?'Направления':'Общие направления'} <span>{listedDirs.length}</span></h3>
        <div className="fx-dir-list">{listedDirs.map(row=><div key={row.id} className="fx-dir" style={{'--fx-tint':tint(row.color,colors[1])} as React.CSSProperties}>
          <button type="button" className="fx-dir-open" aria-label={'Открыть направление: '+row.name} onClick={()=>linkDir(row)}>
            <Layers/><span>{row.name}{!fid&&search&&row.folder?<small>{find(folders,row.folder)}</small>:null}</span><ChevronRight/></button>
          {editable&&actions('dir',row)}
        </div>)}</div></div>}
      <div className="fx-group"><h3><FileText/> {root&&!search?'Файлы без папки':search?'Найденные файлы':'Файлы'} <span>{rows.length}</span></h3>
        {rows.length?rows.map(f=><FileRow key={f.id} f={f} thumbnail={thumbnails}/>):<Empty>{q||kind?'Нет файлов по заданным условиям.':did?'В этом направлении пока нет файлов.':fid?'В этой папке пока нет файлов.':root?'Все материалы разложены по папкам или ещё не загружены.':'Пока нет файлов.'}</Empty>}
      </div>
    </section>}
    {action&&<Modal title={action.remove?'Удалить '+(action.type==='folder'?'папку?':'направление?'):(action.row?'Изменить ':'Добавить ')+(action.type==='folder'?'папку':'направление')} close={()=>A(null)}>
      {action.remove&&action.row?<><p>Удалить «{action.row.name}»? Пока есть связанные файлы, направления или задачи, удаление недоступно. Материалы не удаляются.</p>
        <div className="inline"><button type="button" autoFocus onClick={()=>A(null)}>Отмена</button><button type="button" className="red" onClick={()=>save({action:'remove',kind:action.type,id:action.row!.id},()=>{
          if(action.type==='folder'&&fid===action.row!.id) opening()
          if(action.type==='dir'&&did===action.row!.id) opening(fid)
          A(null)
        })}>Удалить</button></div></>:<form onSubmit={e=>save({...values(e),action:action.type,...(action.row?{id:action.row.id}:{})},()=>A(null))}>
        <Field label="Название" name="name" defaultValue={action.row?.name||''} maxLength={120}/>
        {action.type==='dir'&&<Select label="Расположение" name="folder" blank="Общее направление" options={folders} defaultValue={action.row?(action.row.folder||''):tab===0?fid:''}/>}
        <Palette folder={action.type==='folder'} value={action.row?.color}/>
        <div className="inline"><button className="primary">Сохранить</button><button type="button" onClick={()=>A(null)}>Отмена</button></div>
      </form>}
    </Modal>}
  </>
}
