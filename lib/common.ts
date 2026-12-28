export const statuses = ['Не начата', 'В работе', 'Выполнена']
export const periods = ['День', 'Неделя', 'Месяц']
export const colors = ['#4479FA', '#9162EC', '#F3963E', '#18AE90', '#E85E85', '#8093B1']
export const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow' }).format(new Date())
export function shift(day: string, n: number) {
  const d = new Date(day)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
export const monday = (d: string) => shift(d, -((new Date(d).getUTCDay() + 6) % 7))
export const fmt = (d: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) =>
  new Date(d).toLocaleDateString('ru-RU', { timeZone: 'UTC', ...opts }).replace(/\.$/, '')
export const rub = (v: number | null) =>
  v == null ? '—' : (v / 100).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' ₽'
export type Task = typeof import('./schema').tasks.$inferSelect
export const late = (t: Task) => t.status !== statuses[2] && t.due < today()
export const warning = 'Не добавляйте персональные сведения в файлы, названия и комментарии.'
