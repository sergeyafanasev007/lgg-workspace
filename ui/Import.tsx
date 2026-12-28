import { useState } from 'react'
import { useApp, Select, Field, values } from './base'
import { columns, keys, placement, identity, clean } from '../lib/metrics'
import { today, warning } from '../lib/common'
export default function Import({ manual, done, cancel }: { manual: boolean; done: (s: string) => void; cancel?: () => void }) {
  const { d, save, edit } = useApp()
  const [data, set] = useState<string[][]>([]),
    [map, M] = useState<Record<string, string>>({}),
    [error, E] = useState('')
  const names = d.sources.map((s) => s.name)
  async function read(f?: File) {
    E('')
    set([])
    if (!f) return
    try {
      if (f.size > 2e6) throw Error()
      let rows: unknown[][]
      if (/\.xlsx$/i.test(f.name)) {
        const { readSheet } = await import('read-excel-file/browser')
        rows = await readSheet(f)
      } else {
        const csv = await import('papaparse')
        const result = csv.default.parse<string[]>(await f.text(), { skipEmptyLines: 'greedy' })
        if (result.errors.length) throw Error()
        rows = result.data
      }
      if (rows.length < 2 || rows.length > 501 || rows[0].length > 60) throw Error()
      const a = rows.map((r) => r.map((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : clean(v))))
      set(a)
      M(
        Object.fromEntries(
          keys.map((k) => [
            k,
            String(a[0].findIndex((x) => [columns[k].toLowerCase(), k].includes(x.toLowerCase()))),
          ]),
        ),
      )
    } catch {
      E('Проверьте файл, заголовки и лимит в 500 строк и 60 столбцов.')
    }
  }
  const measures = (p: Record<string, any>) => JSON.stringify([p.views, p.clicks, p.cost, p.leads, p.started])
  const seen = new Map(
    d.placements.map((v) => [identity({ ...v, source: d.sources.find((s) => s.id === v.source)?.name || '' }), measures(v)] as const),
  )
  const rows = data.slice(1).map((r) => Object.fromEntries(keys.map((k) => [k, r[Number(map[k])] || ''])))
  const errors = rows.map((r) => {
    const p = placement.safeParse(r)
    if (!p.success) return p.error.issues.map((i) => columns[i.path[0] as keyof typeof columns]).join(', ')
    if (!names.some((n) => n.toLowerCase() === p.data.source.toLowerCase())) return 'Нет источника'
    if (p.data.day > today()) return 'Будущая дата'
    if (p.data.cost && !edit('finance')) return 'Нет прав на списание'
    const id = identity(p.data)
    if (seen.has(id)) return seen.get(id) === measures(p.data) ? 'Повтор' : 'Значения отличаются: исправьте запись в разделе «Размещения»'
    seen.set(id, measures(p.data))
    return ''
  })
  const cols = Object.values(map).filter((k) => k !== '-1')
  const duplicate = cols.length !== new Set(cols).size
  return (
    <form
      onSubmit={(e) => {
        const { section, ...row } = values(e)
        save({ action: 'import', section, rows: manual ? [row] : rows }, (r) =>
          done('Добавлено ' + r.inserted + ' · пропущено повторов ' + r.skipped),
        )
      }}
    >
      <small>
        Только агрегированные данные. {warning} Расходы в рублях спишутся с бюджета один раз. Для разных
        размещений в один день укажите отдельные ссылки или разные названия площадки.
      </small>
      <Select name="section" label="Подраздел" options={d.sections} blank="Без подраздела" />
      {manual ? (
        <div className="grid">
          {keys.map((k) =>
            k === 'source' ? (
              <Select key={k} label="Источник" name="source" options={names} />
            ) : (
              <Field
                key={k}
                name={k}
                label={columns[k]}
                required={['day', 'platform'].includes(k)}
                type={k === 'day' ? 'date' : k === 'platform' ? 'text' : k === 'url' ? 'url' : 'number'}
                step={k === 'cost' ? '0.01' : '1'}
                min={k === 'day' ? undefined : 0}
                max={k === 'day' ? today() : undefined}
                defaultValue={k === 'day' ? today() : ''}
                disabled={k === 'cost' && !edit('finance')}
              />
            ),
          )}
        </div>
      ) : (
        <>
          <Field
            label="CSV в UTF-8 или первый лист XLSX · до 2 МБ"
            type="file"
            accept=".xlsx,.csv"
            onChange={(e) => read(e.target.files?.[0])}
          />
          {error && <small className="red">{error}</small>}
          {!!data.length && (
            <>
              <div className="grid">
                {keys.map((k) => (
                  <Select
                    key={k}
                    label={columns[k]}
                    value={map[k]}
                    options={[
                      { id: '-1', name: 'Не задано' },
                      ...data[0].map((name, i) => ({ name: name || 'Столбец ' + (i + 1), id: String(i) })),
                    ]}
                    onChange={(e) => M({ ...map, [k]: e.target.value })}
                  />
                ))}
              </div>
              {duplicate && <small className="red">Выберите разные колонки</small>}
              <strong>Предпросмотр · {rows.length} строк</strong>
              <div className="scroll" style={{ maxHeight: 280 }}>
                <table>
                  <thead>
                    <tr>
                      <th>Проверка</th>
                      {keys.map((k) => (
                        <th key={k}>{columns[k]}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i}>
                        <td className={errors[i] ? 'red' : ''}>{errors[i] || 'Готово'}</td>
                        {keys.map((k) => (
                          <td key={k}>{r[k] || '—'}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
      <button
        className="primary"
        disabled={!manual && (!rows.length || duplicate || errors.some((e) => e && e !== 'Повтор'))}
      >
        {manual ? 'Добавить' : 'Импортировать'}
      </button>
      {cancel && <button type="button" onClick={cancel}>Отмена</button>}
    </form>
  )
}
