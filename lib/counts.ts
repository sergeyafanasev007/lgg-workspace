import type { Data } from './work'
// A date slice is the most recent recorded headcount inside the selected period.
// Never add repeated time snapshots or treat missing figures as zero.
export function overview(d: Pick<Data, 'counts' | 'teachers'>, from?: string, through?: string) {
  const counts = d.counts.filter(c => (!from || c.day >= from) && (!through || c.day <= through))
  const active = d.teachers
    .filter((t) => !t.archived)
    .map((t) => {
      const latest = counts.find(c => c.teacher === t.id)
      return {...t, value: latest?.value, day: latest?.day}
    })
  const unique = counts.filter((c) => !c.teacher && !c.source)
  const days = [...new Set(unique.map((c) => c.day))]
  const series = days.slice(0, 14).map(day => unique.find(c => c.day === day)!).reverse()
  const total = unique[0]?.value
  const known = active.filter(t => t.value != null)
  const knownSum = known.length ? known.reduce((a,t) => a + t.value!, 0) : null
  return { active, total, series, knownCount: known.length, knownSum,
    connections: active.length && known.length === active.length ? knownSum : null }
}
