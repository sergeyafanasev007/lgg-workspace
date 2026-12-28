import { useEffect, useRef, useState } from 'react'
import { Plus, ExternalLink, Pencil, Trash2, Compass, Layers, Folder, Link2, ThumbsUp, ThumbsDown } from 'lucide-react'
import { useApp, values, Modal, Field, Select, Tabs, Empty, find } from './base'
import { directoryHref, sectionHref, suggestLinkSource } from '../lib/ad-directory'
import { rub, today } from '../lib/common'
import { balance, summary, keys, columns } from '../lib/metrics'
import Import from './Import'
import AcquisitionFunnel, { PlacementAttribution } from './AcquisitionFunnel'
import {PriorityLegend, PriorityMark, PriorityEditor} from './AdPriority'
import SourceCard from './SourceCard'
const titles = ['Размещения', 'Аналитика', 'Справочник', 'Бюджет']
const adColors: Record<string,string> = { Источник: '#3b74c8', Подраздел: '#8057b6', Ссылка: '#27886e' }
function marker(kind: string, record?: any) {
  const value = typeof record?.color === 'string' && /^#[a-f0-9]{6}$/i.test(record.color) ? record.color : adColors[kind]
  return { '--ad-marker': value } as React.CSSProperties
}
function AdTag({kind, record, children}: {kind:string,record?:any,children:React.ReactNode}) {
  return <span className="ad-tag" style={marker(kind,record)}><i aria-hidden="true" />{children}</span>
}
// Keep a readable address beside the title; two publications may have identical names.
function addressLabel(value: string) {
  try {
    const url = new URL(value)
    return url.hostname + (url.pathname === '/' ? '' : url.pathname)
  } catch { return '' }
}
function DirectoryPanel({kind, id, title, count, add, children}: {
  kind: 'source' | 'section' | 'link'; id: string; title: string; count: number
  add: React.ReactNode; children: React.ReactNode
}) {
  const Icon = kind === 'source' ? Compass : kind === 'section' ? Layers : Link2
  return <section className={'ad-directory-panel ad-directory-' + kind} aria-labelledby={id}>
    <div className="ad-panel-heading">
      <h2 id={id}><span className="ad-panel-icon" aria-hidden="true"><Icon /></span>{title}
        <span className="ad-panel-count" aria-label={'Количество записей: ' + count}>{count}</span>
      </h2>
      {add}
    </div>
    <div className="ad-panel-list">{children}</div>
  </section>
}
export default function Ads({ budgetFirst, directoryRoute, exitDirectory, initialTab }: { initialTab?:number; budgetFirst: boolean; directoryRoute: string|null; exitDirectory: () => void }) {
  const { d, save, edit } = useApp()
  const [tab, T] = useState(budgetFirst && d.ads ? 3 : d.ads&&initialTab!=null&&(initialTab<3||d.budget)?initialTab:0),
    [modal, M] = useState(''),
    [source, S] = useState(''),
    [section, C] = useState(''),
    [from, F] = useState(''),
    [to, D] = useState(''),
    [group, G] = useState('Источник'),
    [msg, B] = useState(''),
    [metric, K] = useState('Просмотры'),
    [rec, R] = useState<any>(null),
    [del, Z] = useState<{ kind: string; id: string; label: string; notice?: string } | null>(null),
    [unlink, U] = useState<any>(null),
    [ratingPending, setRatingPending] = useState(false),
    [priorityEditing, setPriorityEditing] = useState(false)
  const budget = d.budget
  const tabs = d.ads ? titles.slice(0, budget ? 4 : 3) : ['Бюджет']
  const showingDirectory = !!d.ads && directoryRoute != null
  const shownTab = showingDirectory ? titles.indexOf('Справочник') : tab
  const mode = tabs[shownTab]
  const scoped = showingDirectory && !!directoryRoute
  const folder = scoped ? d.sections.find(s => s.id === directoryRoute) : null
  const visibleLinks = scoped ? d.links.filter(l => l.section === directoryRoute) : d.links
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (scoped && heading.current) heading.current.focus()
  }, [scoped, directoryRoute])
  const folderCounts = new Map<string,number>()
  for (const link of d.links) if (link.section) folderCounts.set(link.section, (folderCounts.get(link.section)||0)+1)
  function changeTab(n: number) {
    if (tabs[n] === 'Справочник') { window.location.hash = directoryHref; return }
    exitDirectory(); T(n)
  }
  const range = (v: { day: string }) => (!from || v.day >= from) && (!to || v.day <= to)
  const tx = budget?.items.filter(range) || []
  const total = (fn: (v: (typeof tx)[number]) => boolean) =>
    rub(tx.filter(fn).reduce((a, v) => a + v.amount, 0))
  const src = (id: string) => find(d.sources, id)
  const rows = d.placements.filter(
    (v) => range(v) && (!source || source === v.source) && (!section || section === v.section),
  )
  const groups = new Map<string, typeof rows>()
  for (const v of rows) {
    const key =
      group === 'Источник'
        ? src(v.source)
        : group === 'Площадка'
          ? v.platform
          : group === 'Месяц'
            ? v.day.slice(0, 7)
            : v.day
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(v)
  }
  const series = [...groups].map(([key, v]) => ({ key, ...summary(v), estimated: v.some(p=>p.costEstimated) }))
  const value = (r: (typeof series)[number]) =>
    metric === 'Просмотры' ? r.views : metric === 'Переходы' ? r.clicks : metric === 'Расходы' ? r.cost : metric === 'Записи' ? r.leads : r.started
  const max = Math.max(1, ...series.map((v) => value(v) ?? 0))
  const formAction: Record<string, string> = {
    Размещение: 'placement', Источник: 'source', Подраздел: 'section', Ссылка: 'link',
    Операция: 'transaction', 'Начальный остаток': 'opening',
  }
  function openForm(kind: string, record: any = null) {
    B(''); R(record); M(kind)
  }
  function actions(title: string, record: any, label: string, notice?: string) {
    if (d.me.readOnly) return null
    return <div className="inline row-actions">
      <button type="button" title={'Изменить: ' + label} aria-label={'Изменить: ' + label}
        onClick={() => openForm(title, record)}><Pencil /> Изменить</button>
      <button type="button" className="red" title={'Удалить: ' + label} aria-label={'Удалить: ' + label}
        onClick={() => Z({ kind: formAction[title], id: record.id, label, notice })}><Trash2 /> Удалить</button>
    </div>
  }
  async function rateLink(record: any, next: 'good' | 'bad') {
    if (ratingPending || d.me.readOnly) return
    setRatingPending(true)
    try {
      await save({ action: 'link_rating', id: record.id, rating: record.rating === next ? null : next })
    } finally { setRatingPending(false) }
  }
  function linkRating(record: any) {
    const rating = record.rating === 'good' || record.rating === 'bad' ? record.rating : null
    if (d.me.readOnly) return <small className={'ad-rating-status ' + (rating || 'neutral')}>{rating === 'good' ? 'Подходит' : rating === 'bad' ? 'Не подходит' : 'Не оценена'}</small>
    return <div className="ad-link-rating" role="group" aria-label={'Оценка ссылки: ' + record.name}>
      {([['good', 'Подходит', ThumbsUp], ['bad', 'Не подходит', ThumbsDown]] as const).map(([key, label, Icon]) => (
        <button type="button" key={key} className={'ad-rating-button ' + key} aria-pressed={rating === key}
          aria-label={label + ': ' + record.name}
          title={rating === key ? 'Снять оценку' : label} disabled={ratingPending}
          onClick={() => rateLink(record, key)}><Icon aria-hidden="true" />{label}</button>
      ))}
    </div>
  }
  function buttons(...items: string[]) {
    if (d.me.readOnly) return null
    return (
      <div className="inline">
        {items.map((v) => (
          <button
            key={v}
            onClick={() => openForm(v)}
          >
            {v === 'Начальный остаток' ? <Pencil /> : <Plus />}
            {({ 'Начальный остаток': 'Изменить начальный остаток', 'Размещение': 'Добавить размещение', 'Источник': 'Добавить источник', 'Подраздел': 'Добавить подраздел', 'Ссылка': 'Добавить ссылку', 'Операция': 'Добавить операцию' } as Record<string, string>)[v] || v}
          </button>
        ))}
      </div>
    )
  }
  const close = () => { M(''); R(null) }
  function publicLinksPanel() {
    return <DirectoryPanel kind="link" id="ad-dir-links" title="Публичные ссылки" count={visibleLinks.length} add={buttons('Ссылка')}>
      <PriorityLegend onEdit={!d.me.readOnly && visibleLinks.length ? ()=>setPriorityEditing(true) : undefined}/>
      {visibleLinks.map(v => <div className="ad-directory-row" style={marker('Ссылка',v)} key={v.id}>
        <div className="ad-record-main">
          <AdTag kind="Ссылка" record={v}><a target="_blank" rel="noreferrer" href={v.url}>{v.name}<ExternalLink aria-hidden="true" /></a></AdTag>
          <PriorityMark color={v.color}/>
          <SourceCard link={v}/>
          {addressLabel(v.url) && <small className="ad-record-url" dir="auto">{addressLabel(v.url)}</small>}
        </div>
        <small className="ad-record-affiliation">{[src(v.source), !scoped && v.section && find(d.sections,v.section)].filter(Boolean).join(' · ')}</small>
        {linkRating(v)}
        {actions('Ссылка', v, v.name, d.placements.some(p=>p.sourceLink===v.id) ? 'К ссылке привязаны размещения. Сначала перенесите или снимите привязку в каждом размещении.' : v.review || v.reviewHistory?.length ? 'Вместе со ссылкой будет удалена вся история её проверок.' : undefined)}
      </div>)}
      {!visibleLinks.length && <Empty>{scoped ? 'В этом подразделе пока нет публичных ссылок.' : 'Публичных ссылок пока нет'}</Empty>}
    </DirectoryPanel>
  }
  return (
    <>
      <div className="between">
        <Tabs items={tabs} value={shownTab} set={changeTab} />
        {mode === 'Размещения'
          ? buttons('Размещение', 'Импорт')
          : mode === 'Бюджет' && edit('finance')
            ? buttons('Начальный остаток', 'Операция')
            : null}
      </div>
      {msg && <small>{msg}</small>}
      {mode !== 'Справочник' && (
        <section>
          <div className="inline">
            <Field
              label="С даты"
              type="date"
              value={from}
              max={to}
              required={false}
              onChange={(e) => F(e.target.value)}
            />
            <Field
              label="По дату"
              type="date"
              min={from}
              value={to}
              required={false}
              onChange={(e) => D(e.target.value)}
            />
            {mode !== 'Бюджет' && (
              <>
                <Select
                  label="Источник"
                  options={d.sources}
                  blank="Все источники"
                  value={source}
                  onChange={(e) => S(e.target.value)}
                />
                <Select
                  label="Подраздел"
                  options={d.sections}
                  blank="Все подразделы"
                  value={section}
                  onChange={(e) => C(e.target.value)}
                />
              </>
            )}
          </div>
        </section>
      )}
      {mode === 'Бюджет' && budget ? (
        <>
          <div className="stats">
            {['Текущий баланс', 'Доходы', 'Расходы', 'Из них реклама'].map((k, i) => (
              <section key={k}>
                <small>{k}</small>
                <h2>
                  {
                    [
                      rub(balance(budget, today())),
                      total((t) => t.amount > 0),
                      total((t) => t.amount < 0),
                      total((t) => !!t.placement),
                    ][i]
                  }
                </h2>
              </section>
            ))}
          </div>
          <section>
            <h2>Операции</h2>
            <small>Начальный остаток {rub(budget.opening)} · период влияет только на обороты</small>
            {tx.map((v) => (
              <div key={v.id} className="row">
                <small>{v.day}</small>
                <div className="grow">
                  {v.category}
                  <small>{v.note}</small>
                </div>
                <strong>{rub(v.amount)}</strong>
                {edit('finance') && (v.placement ? (
                  d.ads && d.placements.some(p => p.id === v.placement) ? <div className="inline row-actions"><button type="button"
                    onClick={() => openForm('Размещение', d.placements.find(p => p.id === v.placement))}>
                    <Pencil /> Изменить размещение</button>
                    <button type="button" className="red" onClick={() => U(d.placements.find(p => p.id === v.placement))}><Trash2 /> Убрать расход</button></div> : <small>Связано с рекламным размещением</small>
                ) : actions('Операция', v, v.category + ' · ' + v.day + ' · ' + rub(v.amount)))}
              </div>
            ))}
            {!tx.length && <Empty />}
          </section>
        </>
      ) : mode === 'Справочник' && scoped ? (
        <div className="ad-directory ad-folder-page">
          <div className="ad-folder-intro">
            <nav aria-label="Навигация по справочнику"><a href={directoryHref}>Справочник</a><span aria-hidden="true"> / </span><span aria-current="page">{folder?.name || 'Подраздел недоступен'}</span></nav>
            <h2 tabIndex={-1} ref={heading}><Folder aria-hidden="true" />{folder?.name || 'Подраздел недоступен'}</h2>
          </div>
          {folder ? publicLinksPanel() : <Empty>Подраздел не найден. Вернитесь в справочник, чтобы выбрать другой.</Empty>}
        </div>
      ) : mode === 'Справочник' ? (
        <div className="ad-directory">
          <DirectoryPanel kind="source" id="ad-dir-sources" title="Источники" count={d.sources.length} add={buttons('Источник')}>
            {d.sources.map(s => <div className="ad-directory-row" style={marker('Источник',s)} key={s.id}>
              <div className="ad-record-main"><AdTag kind="Источник" record={s}><strong>{s.name}</strong></AdTag>
                {s.url && <a className="ad-record-site" href={s.url} target="_blank" rel="noreferrer">Перейти на площадку <ExternalLink aria-hidden="true" /></a>}
              </div>
              {actions('Источник', s, s.name, 'Источник можно удалить только после переноса связанных размещений, ссылок и показателей.')}
            </div>)}
            {!d.sources.length && <Empty>Источников пока нет</Empty>}
          </DirectoryPanel>
          <DirectoryPanel kind="section" id="ad-dir-sections" title="Подразделы" count={d.sections.length} add={buttons('Подраздел')}>
            {d.sections.map(s => <div className="ad-directory-row" style={marker('Подраздел',s)} key={s.id}>
              <a className="ad-section-folder" href={sectionHref(s.id)} aria-label={'Открыть подраздел: ' + s.name}>
                <span className="ad-section-folder-icon"><Folder aria-hidden="true" /></span>
                <span><strong>{s.name}</strong><small>Публичные ссылки: {folderCounts.get(s.id) || 0}</small></span>
              </a>
              {actions('Подраздел', s, s.name, 'Если подраздел используется в записях, сначала перенесите их в другой подраздел.')}
            </div>)}
            {!d.sections.length && <Empty>Подразделов пока нет</Empty>}
          </DirectoryPanel>
          {publicLinksPanel()}
        </div>
      ) : (
        <section>
          {mode === 'Аналитика' ? (
            <>
              <AcquisitionFunnel rows={rows} links={d.links} source={source} section={section} editPlacement={d.me.readOnly ? undefined : r=>openForm('Размещение',r)} />
              <div className="between">
                <h2>Сводка</h2>
                <div className="inline">
                  <Select
                    aria-label="Группировка"
                    options={['Источник', 'Площадка', 'День', 'Месяц']}
                    value={group}
                    onChange={(e) => G(e.target.value)}
                  />
                  <Select
                    aria-label="Показатель"
                    options={['Просмотры', 'Переходы', 'Расходы', 'Записи', 'Начали']}
                    value={metric}
                    onChange={(e) => K(e.target.value)}
                  />
                </div>
              </div>
              {series.map((r) => (
                <div key={r.key} className="row">
                  <div style={{ width: '25%' }}>{r.key}</div>
                  <div className="grow">
                    <div
                      style={{
                        background: group === 'Источник' ? (d.sources.find(s => s.name === r.key)?.color || adColors.Источник) : '#487bfc',
                        borderRadius: 5,
                        height: 14,
                        width: (100 * (value(r) || 0)) / max + '%',
                      }}
                    />
                  </div>
                  {metric === 'Расходы' ? (r.estimated && r.cost != null ? '≈ ' : '') + rub(r.cost) : (value(r) ?? '—')}
                </div>
              ))}
              <div className="scroll">
                <table className="ad-analytics-table">
                  <thead>
                    <tr>
                      {[
                        group,
                        'Просмотры',
                        'Переходы',
                        'Расходы',
                        'Записи',
                        'Начали',
                        'Цена записи',
                        'Цена ученика',
                        'Конверсия',
                      ].map((k) => (
                        <th key={k}>{k}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[...series, { key: 'Итого', ...summary(rows), estimated: rows.some(p=>p.costEstimated) }].map((v, i) => (
                      <tr key={i} className={i === series.length ? 'ad-total' : ''}>
                        {[
                          group === 'Источник' && i !== series.length ? <AdTag kind="Источник" record={d.sources.find(s => s.name === v.key)}>{v.key}</AdTag> : v.key,
                          v.views,
                          v.clicks,
                          (v.estimated && v.cost != null ? '≈ ' : '') + rub(v.cost),
                          v.leads,
                          v.started,
                          rub(v.cpl),
                          rub(v.cac),
                          v.conversion == null
                            ? '—'
                            : v.conversion.toLocaleString('ru', { maximumFractionDigits: 2 }) + ' %',
                        ].map((n, j) => (
                          <td key={j}>{n ?? '—'}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p>
                <small>
                  Если в группе нет части данных или знаменатель равен нулю, показатель отмечен прочерком.
                </small>
              </p>
            </>
          ) : (
            <div className="scroll">
              <table className="ad-placement-table">
                <thead>
                  <tr>
                    {[
                      'Дата',
                      'Источник',
                      'Площадка',
                      'Подраздел',
                      'Просмотры',
                      'Переходы',
                      'Расходы',
                      'Записи',
                      'Начали',
                      'Действия',
                    ].map((k) => (
                      <th key={k}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((v) => (
                    <tr key={v.id}>
                      {[
                        v.day,
                        <AdTag kind="Источник" record={d.sources.find(s=>s.id===v.source)}>{src(v.source)}</AdTag>,
                        v.url ? (
                          <a href={v.url} rel="noreferrer" target="_blank">
                            {v.platform}
                            <ExternalLink />
                          </a>
                        ) : (
                          v.platform
                        ),
                        v.section ? <AdTag kind="Подраздел" record={d.sections.find(s=>s.id===v.section)}>{find(d.sections,v.section)}</AdTag> : '—',
                        v.views,
                        v.clicks,
                        <>{v.costEstimated && v.cost != null ? '≈ ' : ''}{rub(v.cost)}{v.alreadyAccounted && v.cost != null && <small>Учтено ранее</small>}</>,
                        v.leads,
                        v.started,
                      ].map((n, i) => (
                        <td key={i}>{n ?? '—'}</td>
                      ))}
                      <td>{actions('Размещение', v, v.platform + ' · ' + v.day,
                        v.cost && !v.alreadyAccounted ? 'Связанный рекламный расход тоже будет убран из бюджета. Баланс и статистика пересчитаются.' : 'Статистика по источнику будет пересчитана.')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!rows.length && <Empty />}
        </section>
      )}
      {priorityEditing && mode==='Справочник' && !d.me.readOnly && (!scoped || folder) && <PriorityEditor key={directoryRoute || ''} links={visibleLinks} section={folder?.id || null} save={save} close={()=>setPriorityEditing(false)} done={n=>{setPriorityEditing(false);B('Приоритеты сохранены: '+n)}}/>}
      {unlink && <Modal title="Убрать рекламный расход?" close={() => U(null)}>
        <p>Убрать расход {rub(unlink.cost)} по размещению «{unlink.platform}» от {unlink.day}? Само размещение и его статистика останутся, баланс пересчитается.</p>
        <div className="inline"><button type="button" autoFocus onClick={() => U(null)}>Отмена</button>
          <button type="button" className="red" onClick={() => save({ ...unlink, action:'placement', cost:'',section:unlink.section || '',url:unlink.url || '' }, () => {U(null); B('Расход убран')})}>Убрать расход</button></div>
      </Modal>}
      {del && <Modal title="Подтвердите удаление" close={() => Z(null)}>
        <p>Удалить «{del.label}»?</p>{del.notice && <p>{del.notice}</p>}
        <div className="inline"><button type="button" autoFocus onClick={() => Z(null)}>Отмена</button>
          <button type="button" className="red" onClick={() => save({ action: 'remove', kind: del.kind, id: del.id }, () => {
            if (del.kind === 'source' && source === del.id) S('')
            if (del.kind === 'section' && section === del.id) C('')
            Z(null); B('Запись удалена')
          })}>Удалить</button></div>
      </Modal>}
      {modal && (
        <Modal title={modal === 'Импорт' ? 'Импорт размещений' :
          (rec || modal === 'Начальный остаток' ? 'Изменить: ' : 'Добавить: ') + modal.toLowerCase()} close={close}>
          {modal === 'Импорт' ? (
            <Import manual={false} cancel={close} done={(v) => { B(v); close() }} />
          ) : (
            <form key={modal + (rec?.id || '')} onSubmit={(e) => {
              const fields = values(e)
              save({ ...fields, action: formAction[modal], ...(modal === 'Размещение' && edit('finance') ? {alreadyAccounted:!!fields.alreadyAccounted,costEstimated:!!fields.costEstimated} : {}), ...(rec ? { id: rec.id, version: rec.version } : {}) }, () => {
                B(rec || modal === 'Начальный остаток' ? 'Изменения сохранены' : 'Запись добавлена'); close()
              })
            }}>
              {modal === 'Размещение' ? <>
                <small>Одна строка соответствует одному размещению. По умолчанию расход учитывается в бюджете один раз.</small>
                {!d.sources.length && <small className="red">Сначала добавьте источник в справочник.</small>}
                <PlacementAttribution sources={d.sources} sections={d.sections} links={d.links} record={rec}/>
                <div className="grid">{keys.filter(k=>k!=='source').map(k =>
                  <Field key={k} name={k} label={columns[k] + (k === 'cost' ? ', ₽' : '')}
                    type={k === 'day' ? 'date' : k === 'platform' ? 'text' : k === 'url' ? 'url' : 'number'}
                    min={['views','leads','cost','started','clicks'].includes(k) ? 0 : undefined}
                    max={k === 'day' ? today() : undefined} step={k === 'cost' ? '0.01' : '1'}
                    required={['day','platform'].includes(k)} readOnly={k === 'cost' && !edit('finance')}
                    defaultValue={k === 'cost' ? (rec?.cost == null ? '' : rec.cost / 100) : (rec?.[k] ?? (k === 'day' ? today() : ''))} />)}</div>
                <fieldset className="aq-form-block"><legend>Воронка привлечения</legend>
                  <div className="grid">{([['contacts','Обращения'],['attended','Прошли диагностику'],['paidStarts','Начали платно']] as const).map(([k,label])=><Field key={k} name={k} label={label} type="number" step="1" min="0" max="1000000000" required={false} defaultValue={rec?.[k] ?? ''}/>)}</div>
                  <small>Только количества: укажите 0, если результат измерен и равен нулю. Неизвестное оставьте пустым. Первую оплату не подменяем записью или началом занятий.</small>
                </fieldset>
                {edit('finance') ? <>
                  <label className="inline"><input type="checkbox" name="alreadyAccounted" defaultChecked={!!rec?.alreadyAccounted} />Расход уже учтён в бюджете (не списывать повторно)</label>
                  <label className="inline"><input type="checkbox" name="costEstimated" defaultChecked={!!rec?.costEstimated} />Приблизительная сумма</label>
                  <small>Если расход уже отражён в текущем остатке, сумма показывается в аналитике, не изменяя баланс.</small>
                </> : <small>Сумму расхода меняет сотрудник с правом редактирования финансов.</small>}
              </> : modal === 'Операция' ? <>
                <Field label="Дата" name="day" type="date" max={today()} defaultValue={rec?.day || today()} />
                <Select label="Тип" name="type" options={['Доход', 'Расход']} defaultValue={rec && rec.amount < 0 ? 'Расход' : 'Доход'} />
                <Field label="Категория" name="category" defaultValue={rec?.category || ''} maxLength={120} />
                <Field label="Комментарий" name="note" required={false} defaultValue={rec?.note || ''} maxLength={500} />
                <Field label="Сумма, ₽" name="amount" type="number" step="0.01" min="0.01" defaultValue={rec ? Math.abs(rec.amount) / 100 : ''} />
                <small>Для рекламы используйте «Размещение», чтобы не списывать расход дважды.</small>
              </> : modal === 'Начальный остаток' ? <>
                <Field label="Начальный остаток, ₽" name="amount" type="number" step="0.01" defaultValue={budget!.opening / 100} />
                <small>Доходы и расходы не меняются. Текущий баланс пересчитается.</small>
              </> : <>
                <Field label="Название" name="name" defaultValue={rec?.name || ''} maxLength={120} />
                {adColors[modal] && <Field label="Цвет метки" name="color" type="color" defaultValue={rec?.color || adColors[modal]} />}
                {modal === 'Ссылка' && <>
                  <Select label="Источник" options={d.sources} name="source" blank={folder && !rec ? "Выберите источник" : undefined} required defaultValue={rec ? rec.source : folder ? suggestLinkSource(folder, d.sources, d.links) : undefined} />
                  <Select label="Подраздел" options={d.sections} name="section" blank="Без подраздела" defaultValue={rec ? rec.section || '' : folder?.id || ''} />
                </>}
                {['Источник','Ссылка'].includes(modal) && <Field label="Публичная ссылка" name="url" type="url" placeholder="https://…"
                   required={modal === 'Ссылка'} defaultValue={rec?.url || ''} />}
              </>}
              <div className="inline"><button className="primary" disabled={['Размещение','Ссылка'].includes(modal) && !d.sources.length}>Сохранить</button>
                <button type="button" onClick={close}>Отмена</button></div>
            </form>
          )}
        </Modal>
      )}
    </>
  )
}
