import { createContext, useContext, useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import type { Data } from '../lib/work'
export type Save = (x: any, after?: (result: any) => void) => Promise<void>
export const Context = createContext<{
  d: Data
  save: Save
  go: (i: number) => void
  openWork: (page:number,target?:import('../lib/work-route').WorkTarget) => void
  edit: (type: 'finance' | 'school') => boolean
}>(null!)
export const useApp = () => useContext(Context)
export const values = (e: React.FormEvent<HTMLFormElement>) => {
  e.preventDefault()
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
}
export function Field({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label>
      {label}
      <input required {...props} />
    </label>
  )
}
export function Select({
  label,
  options,
  blank,
  ...props
}: {
  label?: string
  options: (string | { id: string; name: string })[]
  blank?: string
} & React.SelectHTMLAttributes<HTMLSelectElement>) {
  const input = (
    <select aria-label={label || blank} required={!blank} {...props}>
      {blank && <option value="">{blank}</option>}
      {options.map((o) =>
        typeof o === 'string' ? (
          <option key={o}>{o}</option>
        ) : (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ),
      )}
    </select>
  )
  return label ? (
    <label>
      {label}
      {input}
    </label>
  ) : (
    input
  )
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog ref={ref} onCancel={close}>
      <div className="between">
        <h2>{title}</h2>
        <button aria-label="Закрыть" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  )
}
export function Empty({ children = 'Пока нет записей' }: { children?: React.ReactNode }) {
  return <div className="empty">{children}</div>
}
export function Tabs({ items, value, set }: { items: string[]; value: number; set: (n: number) => void }) {
  return (
    <div className="tabs">
      {items.map((s, i) => (
        <button key={s} className={value === i ? 'on' : ''} onClick={() => set(i)}>
          {s}
        </button>
      ))}
    </div>
  )
}
export function Avatar({ name }: { name: string }) {
  return (
    <span title={name} className={'avatar a' + (name.charCodeAt(0) % 4)}>
      {name
        .split(' ')
        .map((v) => v[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()}
    </span>
  )
}
export const find = (options: { id: string; name: string }[], id?: string | null) =>
  options.find((i) => i.id === id)?.name || '—'
export function Password({ save }: { save: Save }) {
  return (
    <form onSubmit={(e) => save({ action: 'password', ...values(e) }, () => location.reload())}>
      <h2>Смена пароля</h2>
      <Field label="Текущий или временный пароль" name="old" type="password" />
      <Field label="Новый пароль · от 12 символов" name="password" type="password" minLength={12} />
      <button className="primary">Сохранить и выйти</button>
    </form>
  )
}
