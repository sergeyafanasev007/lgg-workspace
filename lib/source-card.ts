export type SourceReview = {
  reviewId: string; checkedOn: string; savedAt?: string; typicalViews: number|null; engagement: string;
  conclusion: string; evidenceUrl: string; terms: string; owner: string|null; nextStep: string;
}
export type PublicSourceLink = {
  id: string; name: string; url: string; source?: string|null; section?: string|null; color?: string|null; rating?: string|null;
  review?: SourceReview|null; reviewHistory?: SourceReview[]; reviewVersion?: number;
}
// Do not accept private credentials embedded in a public proof URL, or link to a script scheme.
export function proofUrl(value?: string|null) {
  if (!value) return ''
  try { const u=new URL(value); return ['https:','http:'].includes(u.protocol) && !u.username && !u.password ? u.href : '' } catch { return '' }
}
export function orderedChecks(link: PublicSourceLink) {
  const checks = [link.review, ...(link.reviewHistory || [])].filter((r): r is SourceReview => !!r)
  return [...checks].sort((a,b) => b.checkedOn.localeCompare(a.checkedOn) || (b.savedAt || '').localeCompare(a.savedAt || ''))
}
export function checkFields(form: Record<string,string>) {
  const s=(key:string)=>(form[key] || '').trim()
  const raw=s('typicalViews'), n=raw === '' ? null : Number(raw)
  if(n !== null && (!/^\d+$/.test(raw) || !Number.isSafeInteger(n) || n > 1e9)) throw Error('Введите число просмотров от 0 до 1 000 000 000 или оставьте поле пустым.')
  const evidenceUrl=s('evidenceUrl'); if(evidenceUrl && !proofUrl(evidenceUrl)) throw Error('Нужна публичная ссылка http или https без данных для входа.')
  const fields={checkedOn:s('checkedOn'), typicalViews:n, engagement:s('engagement'), conclusion:s('conclusion'), evidenceUrl, terms:s('terms'), owner:s('owner') || null, nextStep:s('nextStep')}
  if(n === null && !fields.engagement && !fields.conclusion && !fields.terms && !fields.evidenceUrl && !fields.nextStep) throw Error('Добавьте хотя бы одно наблюдение, условие или следующий шаг.')
  return fields
}
