import { z } from 'zod'
export const columns = {
  day: 'Дата',
  source: 'Источник',
  platform: 'Площадка',
  url: 'Ссылка',
  views: 'Просмотры',
  clicks: 'Переходы',
  cost: 'Расходы',
  leads: 'Записи',
  started: 'Начали',
}
export type Key = keyof typeof columns
export const keys = Object.keys(columns) as Key[]
export function clean(x: unknown) {
  return String(x ?? '').trim()
}
const amount = (value: unknown) => clean(value).replace(/[\s₽]/g, '').replace(',', '.')
export function cents(v: unknown) {
  const s = amount(v)
  return s === '' ? null : /^\d{1,10}(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : NaN
}
const integer = z.preprocess(
  (v) => (!clean(v) ? null : /^\d+$/.test(clean(v)) ? Number(v) : NaN),
  z.int().min(0).max(1e9).nullable(),
)
export const link = z
  .url({ protocol: /^https?$/ })
  .max(1200)
  .refine((v) => {
    try {
      const u = new URL(v)
      return !u.username && !u.password
    } catch {
      return false
    }
  })
const title = z.string().trim().min(1).max(120)
export const placement = z
  .object({
    day: z.preprocess((v) => clean(v).replace(/^(\d\d)\.(\d\d)\.(\d{4})$/, '$3-$2-$1'), z.iso.date()),
    source: title,
    platform: title,
    url: z.union([link, z.literal('')]).default(''),
    cost: z.preprocess(cents, z.int().nonnegative().nullable()),
    views: integer,
    clicks: integer,
    leads: integer,
    started: integer,
  })
  .refine((v) => v.started == null || v.leads == null || v.started <= v.leads, { path: ['started'] })
export const identity = (v: { source: string; day: string; platform: string; url: string }) =>
  JSON.stringify([v.day, v.source.trim().toLowerCase(), v.platform.trim().toLowerCase(), v.url.trim()])
type Metrics = Pick<z.output<typeof placement>, 'views' | 'clicks' | 'cost' | 'leads' | 'started'>
export function summary(rows: Metrics[]) {
  function sum(k: keyof Metrics) {
    return !rows.length || rows.some((r) => r[k] === null) ? null : rows.reduce((n, r) => n + r[k]!, 0)
  }
  const cost = sum('cost'),
    leads = sum('leads'),
    started = sum('started')
  return {
    views: sum('views'),
    clicks: sum('clicks'),
    cost,
    leads,
    started,
    cpl: cost != null && leads ? cost / leads : null,
    cac: cost != null && started ? cost / started : null,
    conversion: started != null && leads ? (100 * started) / leads : null,
  }
}
export const balance = (budget: { opening: number; items: { day: string; amount: number }[] }, day: string) =>
  budget.opening + budget.items.filter((t) => t.day <= day).reduce((a, t) => a + t.amount, 0)
