import { useApp } from './base'
import { CalendarDays } from 'lucide-react'
import { fmt, today, rub } from '../lib/common'
import { adLedgerFlow, weekReport, weekChange, type Observation } from '../lib/acquisition'
const n=(x:number)=>x.toLocaleString('ru-RU')
const labelDate=(x:string)=>fmt(x,{day:'2-digit',month:'2-digit',year:'numeric'})
function WeeklyMetric({title,pair,money=false}:{title:string;pair:{current:Observation;previous:Observation};money?:boolean}) {
  const {current:c,previous:p}=pair, delta=weekChange(c,p)
  const format=(x:number)=>money?rub(x):n(x)
  const trend=delta==null?'Без сравнения':(c.estimated||p.estimated?'≈ ':'')+(delta>0?'+':delta<0?'−':'')+format(Math.abs(delta))+' к прошлой неделе'
  return <div className="aq-week-metric">
    <span>{title}</span>
    <strong>{c.value==null?'—':(c.estimated?'≈ ':'')+format(c.value)}</strong>
    <small>{!c.total?'Нет размещений':!c.known?'Не заполнено':!c.complete?'Частично: '+c.known+' из '+c.total:c.estimated?'Есть оценочные суммы':'По всем размещениям'}</small>
    <span className="aq-change">{trend}</span>
  </div>
}
export default function WeeklySummary() {
  const {d}=useApp()
  const day=today(), ads=!!d.ads, hasFinances=ads && !!d.budget
  const w=weekReport(ads?d.placements:[], d.tasks,day)
  const cash=hasFinances && Array.isArray(d.budget?.items) ? adLedgerFlow(d.budget.items,w.start,w.end) : null
  const periods=(a:string,b:string)=>a===b?labelDate(a):labelDate(a)+' – '+labelDate(b)
  return <section className="aq-week" aria-labelledby="aq-week-title">
    <div className="aq-week-head"><div className="aq-intro"><span className="aq-emblem" aria-hidden="true"><CalendarDays/></span><div><h2 id="aq-week-title">Недельная сводка</h2><small>С понедельника по сегодня · Москва</small></div></div><b className="aq-range">{periods(w.start,w.end)}</b></div>
    <div className="aq-week-grid">
      {hasFinances && <WeeklyMetric title="Расход на размещения" pair={w.cost} money/>}
      {ads && <><WeeklyMetric title="Обращения" pair={w.contacts}/><WeeklyMetric title="Начали платно" pair={w.paid}/></>}
      <div className="aq-week-metric"><span>Просроченные задачи</span><strong>{n(w.overdue)}</strong><small>Не завершены, срок прошёл</small><span className="aq-change">На {labelDate(day)}</span></div>
    </div>
    {ads && <details className="aq-help"><summary>Период и сравнение</summary><p>В расчёт входят размещения по дате публикации, а не по дате обращения или оплаты. Сравнение с теми же днями прошлой недели ({periods(w.previousStart,w.previousEnd)}) доступно только при заполненном показателе в обоих периодах. Без истории статусов задач сравнения по просрочке нет.</p>{hasFinances && <p>Расход берётся один раз из каждого размещения, включая отмеченные «учтено ранее». Это не списание с баланса. Знак ≈ означает, что есть приблизительные суммы.{cash!=null && <> <b>Списано из бюджета за те же дни: {rub(cash)}.</b> Здесь посчитаны только отрицательные операции с привязкой к размещению или категорией «Реклама». Эти две суммы не складываются.</>}</p>}</details>}
  </section>
}
