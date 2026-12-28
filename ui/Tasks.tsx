import { taskPresets } from '../lib/work-route'
import { Summary } from './School'
import StudyStillLife from './StudyStillLife'
import { Attach, FileRow } from './Files'
import { useState } from 'react'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  Clock3,
  CircleCheck,
  AlertTriangle,
  ListTodo,
  ArrowUpRight,
  Check,
  ChevronDown,
  Pencil,
  Trash2,
  SlidersHorizontal,
} from 'lucide-react'
import { useApp, values, Modal, Empty, Avatar, Select, Field, Tabs, find } from './base'
import { Task, late, today, shift, monday, colors, periods, statuses, fmt, warning } from '../lib/common'
export default function Tasks({ home, homeSummary, target={} }: { target?:import('../lib/work-route').WorkTarget; home: boolean; homeSummary?: React.ReactNode }) {
  const { d, go, save } = useApp()
  const [dir, D] = useState(d.dirs.some(v=>v.id===target.dirId)?target.dirId!:''),
    [who, W] = useState(d.people.some(v=>v.id===target.staffId)?target.staffId!:''),
    [period, P] = useState(home ? 0 : 3),
    [start, S] = useState(monday(today())),
    [filter, F] = useState(-1),
    [selected, T] = useState<Task | null | undefined>(target.newTask&&!d.me.readOnly?null:target.taskId?d.tasks.find(t=>t.id===target.taskId):undefined),
    [manageDirs, showDirs] = useState(false),
    [dirForm, setDirForm] = useState<string | null>(null),
    [commentId, setCommentId] = useState(''),
    [q, Q] = useState('')
  const readOnly = !!d.me.readOnly
  const editingDir = d.dirs.find((v) => v.id === dirForm)
  const openTask = (task: Task | null) => { setCommentId(''); T(task) }
  const removeTask = (t: Task) => {
    if (!window.confirm('Удалить задачу «' + t.title + '» из списка и календаря? Обсуждение и история задачи будут удалены. Прикреплённые файлы останутся в библиотеке.')) return
    save({ action: 'remove', kind: 'task', id: t.id, version: t.version }, () => { T(undefined); setCommentId('') })
  }
  const people = d.people.filter((p) => p.active).map((p) => ({ ...p, name: p.alias }))
  const day = today()
  const rows = d.tasks.filter(
    (t) =>
      (!dir || t.dir === dir) &&
      (!who || t.assignee === who) &&
      t.title.toLowerCase().includes(q.toLowerCase()),
  )
  const inPeriod = rows.filter(
    (t) =>
      period === 3 ||
      (period === 0
        ? t.plan === day
        : period === 1
          ? monday(t.plan) === monday(day)
          : t.plan.slice(0, 7) === day.slice(0, 7)),
  )
  const stats = [
    { label: 'Выполнено', icon: CircleCheck, test: (t: Task) => t.status === statuses[2] },
    { label: 'В работе', icon: Clock3, test: (t: Task) => t.status === statuses[1] },
    { label: 'Просрочено', icon: AlertTriangle, test: late },
    { label: 'Не завершено', icon: ListTodo, test: (t: Task) => t.status !== statuses[2] },
  ]
  const visible = inPeriod.filter((t) => filter < 0 || stats[filter].test(t))
  const update = (t: Task, x: Partial<Task>) => save({ ...t, ...x, action: 'task' })
  const alias = (id: string) => d.people.find((p) => p.id === id)?.alias || '—'
  return (
    <>
      <div className={home ? "between heading workspace-relief-home" : "between heading"}>
        <div className={home ? "workspace-relief-copy" : undefined}>
          {home && <span className="workspace-relief-label">Рабочий стол команды</span>}
          <h1>{home ? 'Главная' : 'Задачи'}</h1>
          <small className="date">
            {fmt(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </small>
        </div>
        {home && <div className="workspace-relief-art" aria-hidden="true"><StudyStillLife /></div>}
        {!readOnly && <button className="primary" onClick={() => openTask(null)}>
          <Plus />
          Добавить задачу
        </button>}
      </div>
      {home && homeSummary}
      <div className="stats">
        {stats.map(({ icon: Icon, label, test }, i) => (
          <button
            key={label}
            onClick={() => F(filter === i ? -1 : i)}
            className={'stat s' + i + (filter === i ? ' picked' : '')}
          >
            <i>
              <Icon />
            </i>
            <div>
              {label}
              <b>{inPeriod.filter(test).length}</b>
            </div>
          </button>
        ))}
      </div>
      <div className={home && d.school ? 'columns' : 'stack'}>
        <section>
          <div className="between">
            <h2>
              {home ? 'Задачи' : 'Все задачи'} <sup>{visible.length}</sup>
            </h2>
            <Tabs items={home ? periods : [...periods, 'Все']} value={period} set={P} />
          </div>
          <div className="filters">
            {!home && <input placeholder="Поиск задач" value={q} onChange={(e) => Q(e.target.value)} />}
            <Select
              options={d.dirs}
              blank="Все направления"
              value={dir}
              onChange={(e) => D(e.target.value)}
            />
            <Select
              options={people}
              blank="Все исполнители"
              value={who}
              onChange={(e) => W(e.target.value)}
            />
            {!readOnly && <button title="Управление направлениями" aria-label="Управление направлениями" onClick={() => { setDirForm(null); showDirs(true) }}>
              <SlidersHorizontal />
            </button>}
          </div>
          {!visible.length && <Empty>Нет задач по выбранным условиям</Empty>}
          {visible.slice(0, home ? 5 : undefined).map((t) => {
            const i = statuses.indexOf(t.status)
            return (
              <div
                className="row task"
                key={t.id}
                draggable={!readOnly}
                onDragStart={(e) => e.dataTransfer.setData('text/plain', t.id)}
              >
                <button
                  disabled={readOnly}
                  aria-label={i === 2 ? 'Вернуть в работу' : 'Завершить'}
                  className={'tick t' + i}
                  onClick={() => update(t, { status: statuses[i === 2 ? 1 : 2] })}
                >
                  {i === 2 && <Check />}
                </button>
                <button className={'name grow ' + (i === 2 ? 'done' : '')} onClick={() => openTask(t)}>
                  <strong>{t.title}</strong>
                  <small>
                    <i style={{ background: d.dirs.find((v) => v.id === t.dir)?.color }} />
                    {find(d.dirs, t.dir)}
                  </small>
                </button>
                <Avatar name={alias(t.assignee)} />
                <span className={'due ' + (late(t) ? 'red' : '')}>
                  <CalendarDays />
                  {t.due === day ? 'Сегодня' : fmt(t.due)}
                </span>
                <div className={'pill p' + i}>
                  <select
                    disabled={readOnly}
                    aria-label="Быстрый статус"
                    value={t.status}
                    onChange={(e) => update(t, { status: e.target.value })}
                  >
                    {statuses.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                  <ChevronDown />
                </div>
                {!readOnly && <div className="row-actions task-action-strip">
                  <button type="button" aria-label={'Изменить задачу «' + t.title + '»'} title="Изменить задачу" onClick={() => openTask(t)}><Pencil /></button>
                  <button type="button" className="danger" aria-label={'Удалить задачу «' + t.title + '»'} title="Удалить задачу" onClick={() => removeTask(t)}><Trash2 /></button>
                </div>}
              </div>
            )
          })}
          {home && (
            <button className="link all" onClick={() => go(1)}>
              Все задачи <ArrowUpRight />
            </button>
          )}
        </section>
        {home && d.school && <Summary />}
      </div>
      <section className="calendar">
        <div className="between">
          <h2>
            <CalendarDays />
            Календарь
          </h2>
          <div className="inline">
            <button aria-label="Предыдущая неделя" onClick={() => S(shift(start, -7))}>
              <ChevronLeft />
            </button>
            <strong>
              {fmt(start)} — {fmt(shift(start, 6))}
            </strong>
            <button aria-label="Следующая неделя" onClick={() => S(shift(start, 7))}>
              <ChevronRight />
            </button>
            <button onClick={() => S(monday(day))}>Сегодня</button>
          </div>
        </div>
        <div className="week">
          {Array.from({ length: 7 }, (_, i) => shift(start, i)).map((date) => (
            <div
              key={date}
              data-date={date}
              className={date === day ? 'today' : ''}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                const t = rows.find((t) => t.id === e.dataTransfer.getData('text/plain'))
                if (t && !readOnly) update(t, { plan: date })
              }}
            >
              <small>
                {fmt(date, { weekday: 'short' })} <b>{Number(date.slice(-2))}</b>
              </small>
              {rows
                .filter((t) => t.plan === date)
                .map((t) => (
                  <button
                    key={t.id}
                    style={{ background: t.color + '18', borderLeft: '3px solid ' + t.color }}
                    draggable={!readOnly}
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', t.id)}
                    onClick={() => openTask(t)}
                  >
                    {t.title}
                  </button>
                ))}
            </div>
          ))}
        </div>
      </section>
      {selected !== undefined && (
        <Modal title={selected ? 'Карточка задачи' : 'Новая задача'} close={() => T(undefined)}>
          <form
            onSubmit={(e) =>
              save({ ...values(e), action: 'task', id: selected?.id, version: selected?.version }, () =>
                T(undefined),
              )
            }
          >
            <fieldset disabled={readOnly} style={{display:"contents"}}>
            <Field label="Название" name="title" defaultValue={selected?.title??(target.newTask&&target.preset?taskPresets[target.preset][0]:'')} maxLength={120} />
            <label>
              Описание
              <textarea name="description" defaultValue={selected?.description??(target.newTask&&target.preset?taskPresets[target.preset][1]:'')} />
            </label>
            <div className="grid">
              <Select name="dir" label="Направление" options={d.dirs} defaultValue={selected?.dir||dir} />
              <Select
                name="assignee"
                label="Исполнитель"
                options={people}
                defaultValue={selected?.assignee || who || d.me.id}
              />
              <Field name="plan" label="Плановая дата" type="date" defaultValue={selected?.plan || day} />
              <Field name="due" label="Срок" type="date" defaultValue={selected?.due || day} />
              <Select
                name="period"
                label="Горизонт"
                options={periods}
                defaultValue={selected?.period || periods[period] || periods[0]}
              />
              <Select name="status" label="Статус" options={statuses} defaultValue={selected?.status} />
            </div>
            <div className="between">
              <Field
                label="Цвет в календаре"
                name="color"
                type="color"
                defaultValue={selected?.color || colors[0]}
              />
              {!readOnly && <div className="row-actions">
                {selected && <button type="button" className="danger" onClick={() => removeTask(selected)}><Trash2 /> Удалить</button>}
                <button type="button" onClick={() => T(undefined)}>Отмена</button>
                <button className="primary">Сохранить</button>
              </div>}
            </div>
            </fieldset>
          </form>
          {selected && (
            <>
              <div className="between">
                <h3>Вложения</h3>
                {!readOnly && <Attach task={selected.id} />}
              </div>
              {d.files
                .filter((f) => f.task === selected.id)
                .map((f) => (
                  <FileRow key={f.id} f={f} />
                ))}
              <h3>Обсуждение и история</h3>
              <small>{warning}</small>
              {!readOnly && <form
                onSubmit={(e) => {
                  const f = e.currentTarget
                  save({ ...values(e), action: 'comment', task: selected.id }, () => f.reset())
                }}
              >
                <input name="body" placeholder="Написать комментарий" required />
                <button>Добавить комментарий</button>
              </form>}
              {d.events
                .filter((v) => v.task === selected.id)
                .map((v) => (
                  <div className="row" key={v.id}><div className="grow">
                    <small>
                      {v.kind} · {alias(v.author)} · {new Date(v.at).toLocaleString('ru')}
                    </small>
                    {commentId === v.id ? (
                      <form onSubmit={(e) => save({ ...values(e), action: 'comment', id: v.id, task: selected.id }, () => setCommentId(''))}>
                        <textarea aria-label="Текст комментария" name="body" defaultValue={v.body} maxLength={3000} required />
                        <div className="row-actions">
                          <button type="button" onClick={() => setCommentId('')}>Отмена</button>
                          <button className="primary">Сохранить</button>
                        </div>
                      </form>
                    ) : <p>{v.body}</p>}
                    </div>
                    {!readOnly && v.kind === 'Комментарий' && (v.author === d.me.id || d.me.admin) && commentId !== v.id && (
                      <div className="row-actions">
                        <button title="Изменить комментарий" aria-label="Изменить комментарий" onClick={() => setCommentId(v.id)}><Pencil /></button>
                        <button title="Удалить комментарий" aria-label="Удалить комментарий" className="danger" onClick={() => {
                          if (window.confirm('Удалить этот комментарий? История задачи и файлы останутся.')) save({ action: 'remove', kind: 'comment', id: v.id })
                        }}><Trash2 /></button>
                      </div>
                    )}
                  </div>
                ))}
            </>
          )}
        </Modal>
      )}
      {manageDirs && (
        <Modal title="Направления задач" close={() => showDirs(false)}>
          {dirForm === null ? (
            <>
              <button type="button" className="primary" onClick={() => setDirForm('')}><Plus /> Добавить направление</button>
              {d.dirs.map((v) => (
                <div className="row" key={v.id}>
                  <strong className="grow">{v.name}</strong>
                  <div className="row-actions">
                    <button onClick={() => setDirForm(v.id)}>Изменить</button>
                    <button className="danger" onClick={() => {
                      if (!window.confirm('Удалить направление «' + v.name + '»? Если к нему привязаны материалы или задачи, сначала измените их направление.')) return
                      save({ action: 'remove', kind: 'dir', id: v.id }, () => { if (dir === v.id) D('') })
                    }}>Удалить</button>
                  </div>
                </div>
              ))}
              {!d.dirs.length && <Empty>Пока нет направлений</Empty>}
            </>
          ) : (
            <form key={dirForm} onSubmit={(e) => save({ ...values(e), action: 'dir', id: dirForm || undefined }, () => setDirForm(null))}>
              <Field label="Название" name="name" maxLength={120} defaultValue={editingDir?.name || ''} />
              <Field label="Цвет" name="color" type="color" defaultValue={editingDir?.color || colors[0]} />
              <div className="row-actions">
                <button type="button" onClick={() => setDirForm(null)}>Отмена</button>
                <button className="primary">{dirForm ? 'Сохранить' : 'Добавить'}</button>
              </div>
            </form>
          )}
        </Modal>
      )}
    </>
  )
}
