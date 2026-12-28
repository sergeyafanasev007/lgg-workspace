import { useState } from 'react'
import { useApp, Field, values, Modal, Password, Avatar } from './base'
const names = {
  ads: 'Реклама и аналитика. Для списаний нужны права изменения финансов',
  finance: 'Просмотр финансов',
  financeEdit: 'Просмотр и изменение финансов',
  school: 'Просмотр статистики школы',
  schoolEdit: 'Просмотр и изменение статистики',
}
export default function Settings() {
  const { d, save } = useApp()
  const [id, set] = useState('')
  const m = d.team.find((v) => v.id === id)
  return (
    <div className="columns">
      <section>
        <div className="between">
          <h2>Команда</h2>
          {d.me.admin && (
            <button className="primary" onClick={() => set('new')}>
              Пригласить
            </button>
          )}
        </div>
        {d.people.map((p) => (
          <div key={p.id} className="row">
            <Avatar name={p.alias} />
            <strong>{p.alias}</strong>
            {!p.active && 'Отключён'}
            <div className="grow" />
            {d.me.admin &&
              (d.team.find((t) => t.id === p.id)?.admin ? (
                'Администратор'
              ) : (
                <button onClick={() => set(p.id)}>Права</button>
              ))}
          </div>
        ))}
      </section>
      <section>
        <Password save={save} />
      </section>
      {id && (
        <Modal title={m ? 'Сотрудник' : 'Приглашение'} close={() => set('')}>
          <form
            onSubmit={(e) => {
              const x = values(e)
              save(
                {
                  ...x,
                  action: 'member',
                  id: m?.id,
                  active: !!x.active,
                  readOnly: !!x.readOnly,
                  rights: Object.keys(names).filter((k) => x[k]),
                },
                () => set(''),
              )
            }}
          >
            <Field label="Рабочий псевдоним без ФИО" name="alias" defaultValue={m?.alias} />
            <Field
              label="Логин · латиница, цифры, _ или -"
              name="login"
              pattern="[a-z0-9_\-]{3,30}"
              defaultValue={m?.login}
            />
            <Field
              label={'Временный пароль · от 12 символов' + (m ? ' (необязательно)' : '')}
              type="password"
              name="password"
              autoComplete="new-password"
              minLength={12}
              required={!m}
            />
            <small>
              Передайте данные лично. При входе сотрудник задаст свой пароль. Изменение прав завершит его
              сеансы.
            </small>
            {Object.entries(names).map(([k, n]) => (
              <label key={k} className="inline">
                <input
                  name={k}
                  type="checkbox"
                  defaultChecked={m ? m.rights.some((r) => r === k) : k === 'school'}
                />
                {n}
              </label>
            ))}
            <label className="inline">
              <input type="checkbox" name="readOnly" defaultChecked={m?.readOnly ?? false} />
              Только просмотр — без изменения рабочих записей
            </label>
            <label className="inline">
              <input type="checkbox" name="active" defaultChecked={m?.active ?? true} />
              Доступ включён
            </label>
            <button className="primary">Сохранить</button>
          </form>
        </Modal>
      )}
    </div>
  )
}
