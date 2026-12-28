import { monday, shift, statuses } from './common'

// All metrics are aggregate observations for a placement, never individual pupils.
// An absent value, including fields omitted by pre-v13 clients, is not a measured zero.
export const funnelSteps = [
  ['views', 'Просмотры'], ['clicks', 'Переходы'], ['contacts', 'Обращения'],
  ['attended', 'Прошли диагностику'], ['paidStarts', 'Начали платно'],
] as const
export type Stage = typeof funnelSteps[number][0]
export type Metric = Stage | 'cost'
export type PlacementObservation = Partial<Record<Metric, number | null>> & {
  id: string; day: string; platform: string; source?: string | null; section?: string | null
  sourceLink?: string | null; costEstimated?: boolean; alreadyAccounted?: boolean
}
export type Observation = {value:number|null; known:number; total:number; complete:boolean; estimated:boolean}
export function observed(rows: PlacementObservation[], key: Metric): Observation {
  let total = 0, known = 0, estimated = false
  for (const row of rows) {
    const n = row[key]
    if (typeof n === 'number' && Number.isSafeInteger(n) && n >= 0) {
      total += n; known++
      if (key === 'cost' && row.costEstimated) estimated = true
    }
  }
  return {value:known ? total : null, known, total:rows.length, complete:!!known && known===rows.length, estimated}
}
export function intervalConversion(rows:PlacementObservation[], previous:Stage, next:Stage) {
  const den = observed(rows, previous), num = observed(rows, next)
  // Different coverage / inconsistent cohorts must not produce a made-up percentage.
  if (!den.complete || !num.complete || !den.value || rows.some(r => r[next]! > r[previous]!)) return null
  return 100 * num.value! / den.value
}
export function acquisitionSteps(rows:PlacementObservation[]) {
  return funnelSteps.map(([key,label],i)=>({key,label,...observed(rows,key),rate:i?intervalConversion(rows, funnelSteps[i-1][0],key):null}))
}
export function selectPlacements(rows:PlacementObservation[], linkId:string, placementId:string) {
  return rows.filter(r=>(!linkId || (linkId==='@no-link' ? !r.sourceLink : r.sourceLink===linkId)) && (!placementId || r.id===placementId))
}
export function periodRows(rows:PlacementObservation[], from:string,to:string) {
  return rows.filter(r=>r.day>=from && r.day<=to)
}
export function weekReport(rows:PlacementObservation[],tasks:{status:string;due:string}[], day:string) {
  const start = monday(day), previousStart = shift(start,-7), previousEnd = shift(day,-7)
  const current = periodRows(rows,start,day), previous = periodRows(rows,previousStart,previousEnd)
  const metric = (key:Metric)=>({current:observed(current,key), previous:observed(previous,key)})
  return { start, end:day, previousStart,previousEnd, n:current.length,
    cost:metric('cost'), contacts:metric('contacts'), paid:metric('paidStarts'),
    overdue:tasks.filter(t=>!!t.due && t.due<day && t.status!==statuses[2]).length }
}
export function weekChange(current:Observation, previous:Observation) {
  return current.complete && previous.complete ? current.value! - previous.value! : null
}

// Budget flow is displayed separately from placement-attributed spend. Only stored
// negative ledger rows that are explicitly linked or categorised as advertising count.
export function adLedgerFlow(items:{day:string;amount:number;placement?:string|null;category?:string}[], from:string,to:string) {
  return items.filter(t=>t.day>=from && t.day<=to && Number.isSafeInteger(t.amount) && t.amount<0
    && (!!t.placement || t.category?.trim().toLocaleLowerCase('ru-RU')==='реклама')).reduce((n,t)=>n-t.amount,0)
}
