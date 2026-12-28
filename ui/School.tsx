import { useState } from 'react'
import { ArrowUpRight, Users, GraduationCap, TrendingUp, TrendingDown, Plus } from 'lucide-react'
import { useApp, Empty, Field, values, Modal, Select, find } from './base'
import { fmt, today, colors } from '../lib/common'
import { overview } from '../lib/counts'
function Chart({ series }: { series: ReturnType<typeof overview>['series'] }) {
  if (!series.length) return null
  if (series.length === 1) {
    const point = series[0]
    return <div className="school-snapshot-chart" role="img" aria-label={'Уникальные ученики на '+fmt(point.day)+': '+point.value}>
      <div className="between"><small>Уникальные ученики — один срез</small><strong>{point.value}</strong></div>
      <div className="school-bar-track"><div className="school-bar" style={{width:point.value ? '100%' : '0%',background:'#326ff8'}} /></div>
      <small>На {fmt(point.day)}. Для сравнения роста нужен ещё один фактический срез.</small>
    </div>
  }
  const vals = series.map((c) => c.value),
    max = Math.max(...vals),
    min = Math.min(...vals),
    diff = max - min || 1
  const pts = vals.map((v, i) => [(i * 300) / (vals.length - 1), 78 - (64 * (v - min)) / diff])
  let line = 'M' + pts[0].join(' ')
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = pts[i],
      [a, b] = pts[i - 1],
      m = (x + a) / 2
    line += ' C' + m + ' ' + b + ' ' + m + ' ' + y + ' ' + x + ' ' + y
  }
  const delta = vals.at(-1)! - vals[0]
  return (
    <>
      <div className="between">
        <small>Динамика учеников</small>
        <span className={'trend ' + (delta < 0 ? 'negative' : '')}>
          {delta >= 0 ? <TrendingUp /> : <TrendingDown />}
          {delta > 0 ? '+' : ''}
          {delta}
        </span>
      </div>
      <svg
        className="chart"
        role="img"
        aria-label={'Уникальные ученики по датам: ' + vals.join(', ')}
        viewBox="-4 0 310 94"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="tint" x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="#518cff" stopOpacity=".28" />
            <stop offset="100%" stopColor="#518cff" stopOpacity=".015" />
          </linearGradient>
        </defs>
        {[15, 47, 78].map((y) => (
          <path key={y} d={'M0 ' + y + 'h300'} stroke="#e4ebf6" strokeDasharray="3,4" />
        ))}
        <path d={line + ' L300 94 H0 Z'} fill="url(#tint)" />
        <path d={line} fill="none" stroke="#326ff8" strokeWidth="2.6" vectorEffect="non-scaling-stroke" />
        {pts.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={i === pts.length - 1 ? 4 : 2.5} fill="#326ff8" stroke="white">
            <title>
              {fmt(series[i].day)} · {vals[i]}
            </title>
          </circle>
        ))}
      </svg>
      <div className="between">
        {series
          .filter(
            (s, i) =>
              !i || i === series.length - 1 || (series.length > 3 && i === Math.floor(series.length / 2)),
          )
          .map((c) => (
            <small key={c.day}>{fmt(c.day)}</small>
          ))}
      </div>
    </>
  )
}
export function Summary() {
  const { d, go } = useApp()
  const [from,setFrom]=useState('2026-10-01'), [through,setThrough]=useState(today())
  const { active, total, series, connections, knownCount, knownSum } = overview(d,from,through)
  const max = Math.max(1,...active.map(t=>t.value ?? 0))
  const partial = knownCount < active.length
  return (
    <section className="summary">
      <div className="between">
        <h2>Статистика школы</h2>
        <button className="link" aria-label="Открыть статистику" onClick={() => go(4)}><ArrowUpRight /></button>
      </div>
      <div className="school-period">
        <Field label="С даты" type="date" value={from} max={through || today()} onChange={e=>setFrom(e.target.value)} required={false} />
        <Field label="По дату" type="date" value={through} min={from||undefined} max={today()} onChange={e=>setThrough(e.target.value)} required={false} />
      </div>
      <div className="numbers">
        <div>
          <small><Users />{total != null ? 'Уникальные ученики' : 'Ученики по преподавателям'}</small>
          <b>{total ?? knownSum ?? '—'}</b>
          {total == null && knownSum != null && <small>{partial ? `По ${knownCount} из ${active.length} преподавателей · неполные данные` : 'Сумма по преподавателям, не уникальные'}</small>}
        </div>
        <div><small><GraduationCap />Преподаватели</small><b>{active.length}</b></div>
      </div>
      <Chart series={series} />
      <div className="teachers school-distribution">
        <div className="between"><small>Распределение учеников по преподавателям</small></div>
        {active.map((t,i)=><div className="school-distribution-row" key={t.id}>
          <div className="between"><span className="inline"><i style={{background:colors[i%6]}} />{t.name}</span><strong>{t.value ?? '—'}</strong></div>
          {t.value != null ? <div className="school-bar-track"><div className="school-bar" style={{width:(100*t.value/max)+'%',background:colors[i%6]}}/></div> : <small>Нет среза в выбранном периоде</small>}
        </div>)}
        {!knownCount && <Empty>Добавьте фактическое число учеников за выбранный период</Empty>}
      </div>
      <div className="between"><small>{partial && knownSum != null ? 'Сумма внесённых значений' : 'Учебных связей'}</small><strong>{connections ?? knownSum ?? '—'}</strong></div>
      {total == null && <small>Уникальное число учеников школы можно внести отдельно; сумма по преподавателям может учитывать одного ученика несколько раз.</small>}
    </section>
  )
}
type Editor = { kind: 'teacher' | 'count'; id?: string; target?: string }

export default function School() {
  const { d, save, edit } = useApp()
  const [dialog, open] = useState<Editor | null>(null)
  const [filter, setFilter] = useState('')
  const close = () => open(null)
  const manageTeachers = d.me.admin && !d.me.readOnly
  const canEditCounts = edit('school') && !d.me.readOnly
  const teacher = dialog?.kind === 'teacher' ? d.teachers.find((t) => t.id === dialog.id) : undefined
  const count = dialog?.kind === 'count' ? d.counts.find((r) => r.id === dialog.id) : undefined
  const metric = (r: {teacher?: string | null; source?: string | null}) => r.teacher || r.source || 'total'
  const options = [
    { id: 'total', name: 'Уникальные ученики школы' },
    ...d.teachers.map((t) => ({ id: t.id, name: t.name + (t.archived ? ' · архив' : '') })),
    ...d.sources.map((v) => ({ id: v.id, name: 'Источник · ' + v.name })),
  ]
  const allCounts = [...d.counts].sort((a,b) => b.day.localeCompare(a.day))
  const visible = allCounts.filter((r) => !filter || metric(r) === filter)
  const metricName = (r: {teacher?: string | null; source?: string | null}) => find(options, metric(r))
  const removeCount = (id: string) => {
    const row = d.counts.find((r) => r.id === id)
    if (!row || !window.confirm('Удалить запись «' + metricName(row) + '» за ' + row.day + ' со значением ' + row.value + '? Сводка будет пересчитана по оставшейся истории.')) return
    save({action:'remove', kind:'count', id}, close)
  }
  const numbers = new Set(d.teachers.map((t) => t.name))
  let nextTeacher = 1
  while (numbers.has('Преподаватель ' + String(nextTeacher).padStart(2, '0'))) nextTeacher++
  const hasMissing = !!dialog?.id && !(teacher || count)
  return (
    <>
      <div className="columns">
        <section>
          <div className="between">
            <h2>Преподаватели</h2>
            {manageTeachers && (
              <button onClick={() => open({kind:'teacher'})}><Plus /> Добавить</button>
            )}
          </div>
          <p><small>Численность преподавателя берётся из последнего среза. Уникальное число учеников школы вводится отдельно: у одного ученика может быть несколько преподавателей. Архив не входит в текущие итоги.</small></p>
          {d.teachers.map((t) => {
            const latest = allCounts.find((r) => r.teacher === t.id)
            return <div key={t.id} className="row teacher-row">
              <div className="grow">
                <strong>{t.name}</strong>
                <small>{t.subject}{t.archived ? ' · В архиве' : ''}</small>
              </div>
              <div>
                <strong>{latest?.value ?? '—'}</strong>
                <small>{latest ? 'на ' + latest.day : 'нет срезов'}</small>
              </div>
              <div className="row-actions">
                {canEditCounts && (!t.archived || latest) && (
                  <button type="button" onClick={() => open({kind:'count', id:latest?.id, target:t.id})}>
                    {latest ? 'Изменить число учеников' : 'Внести число учеников'}
                  </button>
                )}
                {manageTeachers && <button aria-label={'Изменить карточку: ' + t.name} onClick={() => open({kind:'teacher', id:t.id})}>Карточка</button>}
              </div>
            </div>
          })}
          {!d.teachers.length && <Empty>Преподавателей пока нет</Empty>}
        </section>
        <Summary />
      </div>
      <section>
        <div className="between">
          <h2>История численности</h2>
          {canEditCounts && <button className="primary" onClick={() => open({kind:'count', target:d.teachers.some((t) => t.id===filter && t.archived) ? 'total' : filter || 'total'})}><Plus /> Добавить запись</button>}
        </div>
        <div className="filters"><Select blank="Все показатели" options={options} value={filter} onChange={(e) => setFilter(e.target.value)} /></div>
        <small>«Изменить» исправляет выбранную строку. «Добавить запись» создаёт новый срез. Если удалить последний срез, текущим станет предыдущий.</small>
        {visible.map((r) => (
          <div className="row" key={r.id}>
            <small>{r.day}</small>
            <div className="grow">{metricName(r)}</div>
            <strong>{r.value}</strong>
            {canEditCounts && <div className="row-actions">
              <button aria-label={'Изменить: ' + metricName(r) + ', ' + r.day} onClick={() => open({kind:'count', id:r.id})}>Изменить</button>
              <button className="danger" aria-label={'Удалить: ' + metricName(r) + ', ' + r.day} onClick={() => removeCount(r.id)}>Удалить</button>
            </div>}
          </div>
        ))}
        {!visible.length && <Empty>Для этого показателя записей нет</Empty>}
      </section>
      {dialog && (
        <Modal title={dialog.kind === 'teacher' ? (dialog.id ? 'Карточка преподавателя' : 'Новый преподаватель') : (dialog.id ? 'Изменить численность' : 'Новый срез численности')} close={close}>
          {hasMissing ? <Empty>Запись больше недоступна. Закройте окно и обновите список.</Empty> : (
            <form key={dialog.kind + ':' + (dialog.id || dialog.target || 'new')} onSubmit={(e) => {
              const v = values(e)
              if (dialog.kind === 'teacher') {
                save({ action:'teacher', id:dialog.id, name:v.name, subject:v.subject, archived:!!v.archived }, close)
              } else {
                save({
                  action:'count', id:dialog.id, day:v.day, value:v.value,
                  teacher:d.teachers.some((t) => t.id === v.key) ? v.key : null,
                  source:d.sources.some((t) => t.id === v.key) ? v.key : null,
                }, close)
              }
            }}>
            {dialog.kind === 'teacher' ? (
              <>
                <Field label="Обозначение · Преподаватель 01" name="name" pattern="Преподаватель [0-9]{2,6}" defaultValue={teacher?.name || 'Преподаватель ' + String(nextTeacher).padStart(2,'0')} />
                <Field label="Предмет" name="subject" maxLength={120} defaultValue={teacher?.subject} />
                <label className="inline"><input name="archived" type="checkbox" defaultChecked={teacher?.archived} />В архиве</label>
                {teacher && <small>Архивирование сохраняет историю. Удалить карточку можно только без связанных записей.</small>}
              </>
            ) : (
              <>
                <Select name="key" label="Показатель" options={options.filter((o) => !d.teachers.some((t) => t.archived && t.id === o.id) || o.id === count?.teacher)} defaultValue={count ? metric(count) : dialog.target || 'total'} />
                <Field label="Дата среза (на конец периода)" type="date" name="day" max={today()} defaultValue={count?.day || today()} />
                <small>Указывайте итоговое фактическое число на выбранную дату. Для сравнения двух дат добавьте новый срез, а не исправляйте старый.</small>
                <Field label="Число активных учеников" type="number" min={0} step={1} max={10000000} name="value" defaultValue={count?.value ?? ''} />
              </>
            )}
            <div className="row-actions">
              {teacher && <button type="button" className="danger" onClick={() => {
                if (window.confirm('Удалить карточку «' + teacher.name + '»? При наличии истории используйте архивирование.')) save({action:'remove', kind:'teacher', id:teacher.id}, close)
              }}>Удалить карточку</button>}
              {count && <button type="button" className="danger" onClick={() => removeCount(count.id)}>Удалить запись</button>}
              <button type="button" onClick={close}>Отмена</button>
              <button className="primary">{dialog.id ? 'Сохранить изменения' : 'Добавить'}</button>
            </div>
          </form>)}
        </Modal>
      )}
    </>
  )
}
