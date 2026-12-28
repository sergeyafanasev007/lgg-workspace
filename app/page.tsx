'use client'
import { useEffect, useState, useRef } from 'react'
import {
  House,
  CalendarDays,
  ListChecks,
  FolderClosed,
  Megaphone,
  ChartNoAxesCombined,
  Settings2,
  PanelsTopLeft,
  LogOut,
  Wallet,
  Menu,
  PanelLeft,
  ChevronRight,
  LockKeyhole,
} from 'lucide-react'
import { Context, values, Avatar, Field, Password, Save } from '../ui/base'
import type { Data } from '../lib/work'
import { readDirectoryRoute } from '../lib/ad-directory'
import { rub, today } from '../lib/common'
import Tasks from '../ui/Tasks'
import ContentPlan from '../ui/ContentPlan'
import WeeklySummary from '../ui/WeeklySummary'
import { balance } from '../lib/metrics'
import Ads from '../ui/Ads'
import School from '../ui/School'
import Files from '../ui/Files'
import Settings from '../ui/Settings'
import LeaderCabinets from '../ui/LeaderCabinets'
import {parseWorkRoute,workHref, type WorkTarget} from '../lib/work-route'
const pages = ['Главная', 'Задачи', 'Файлы', 'Реклама и бюджет', 'Статистика школы', 'Настройки', 'Контент-план', 'Руководители']
const icons = [House, ListChecks, FolderClosed, Megaphone, ChartNoAxesCombined, Settings2, CalendarDays, PanelsTopLeft]
const logo = (
  <div className="logo" aria-label="LGG Workspace">
    <div className="brand-art"><img src="/lgg-winter-small.webp" alt="LGG" width={384} height={384} decoding="async" /></div>
    <span>Workspace</span>
  </div>
)
export default function App() {
  const [d, data] = useState<Data | null>(),
    [hash, setHash] = useState(() => window.location.hash),
    [menu, toggle] = useState(false),
    [busy, wait] = useState(false),
    [err, error] = useState('')
  const seq = useRef(0)
  const [jump, J] = useState(0)
  const directoryRoute=readDirectoryRoute(hash)
  const route=parseWorkRoute(hash)
  const page=directoryRoute!==null ? (d?.ads?3:0) : (route.page===3 && d && !d.ads && !d.budget ? 0 : route.page===4 && d && !d.school ? 0 : route.page)
  useEffect(()=>{
    const sync=()=>{setHash(window.location.hash);toggle(false);window.scrollTo(0,0)}
    window.addEventListener('hashchange',sync);return()=>window.removeEventListener('hashchange',sync)
  },[])
  const exitDirectory = () => {
    if(readDirectoryRoute(window.location.hash)!==null){
      window.history.replaceState(window.history.state,'',workHref(3));setHash(window.location.hash)
    }
  }
  const openWork=(i:number,target:WorkTarget={})=>{
    if((i===3&&!d?.ads&&!d?.budget)||(i===4&&!d?.school))return
    const next=workHref(i,target)
    J(0);toggle(false);window.location.hash=next;setHash(next);window.scrollTo(0,0)
  }
  const go=(i:number)=>openWork(i)
  async function load() {
    const n = ++seq.current
    const res = await fetch('/api', { cache: 'no-store' })
    if (n !== seq.current) return
    if (res.status === 401) {
      data(null)
      return
    }
    if (!res.ok) throw Error('Сервер недоступен. Повторите попытку.')
    data(await res.json())
  }
  useEffect(() => {
    const refresh = () => load().catch(() => error('Нет связи с сервером'))
    refresh()
    const id = setInterval(() => {
      if (!document.hidden) refresh()
    }, 60000)
    return () => clearInterval(id)
  }, [])
  const save: Save = async (x, after) => {
    if (busy) return
    wait(true)
    error('')
    try {
      const r = await fetch('/api', {
        method: 'POST',
        body: x instanceof FormData ? x : JSON.stringify(x),
        headers: x instanceof FormData ? {} : { 'Content-Type': 'application/json' },
      })
      const result = await r.json()
      if (!r.ok) {
        if (r.status === 401) data(null)
        throw Error(result.error)
      }
      await load()
      after?.(result)
    } catch (e) {
      error(e instanceof Error ? e.message : 'Ошибка соединения')
    } finally {
      wait(false)
    }
  }
  useEffect(() => {
    const dia = document.querySelector('dialog[open]')
    if (!dia || !err) return
    const msg = document.createElement('button')
    msg.className = 'error'
    msg.textContent = err + ' ×'
    msg.onclick = () => error('')
    dia.prepend(msg)
    return () => msg.remove()
  }, [err])
  const budget = d?.budget
  const edit = (k: 'school' | 'finance') =>
    !!d && (d.me.admin || (!d.me.readOnly && d.me.rights.includes(k === 'finance' ? 'financeEdit' : 'schoolEdit')))
  return (
    <>
      {busy && <div className="loading" />}
      {err && (
        <button
          className="error"
          onClick={() => {
            error('')
            if (d === undefined) location.reload()
          }}
        >
          {err} ×
        </button>
      )}
      {!d || d.me.temporary ? (
        <main className="login">
          <section>
            {logo}
            {d === undefined ? (
              'Загрузка…'
            ) : d ? (
              <>
                <Password save={save} />
                <button onClick={() => save({ action: 'logout' })}>Выйти</button>
              </>
            ) : (
              <form onSubmit={(e) => save({ ...values(e), action: 'login' })}>
                <h1>Вход в команду</h1>
                <Field label="Рабочий логин" name="login" autoComplete="username" />
                <Field label="Пароль" name="password" type="password" autoComplete="current-password" />
                <button className="primary" disabled={busy}>
                  Войти
                </button>
                <small className="inline">
                  <LockKeyhole />
                  Только по приглашению администратора
                </small>
              </form>
            )}
          </section>
        </main>
      ) : (
        <Context.Provider value={{ d, go, save, edit, openWork }}>
          {menu && <div className="scrim" onClick={() => toggle(false)} />}
          <aside className={menu ? 'open' : ''}>
            {logo}
            <small className="cap">Пространство</small>
            {[0,7,1,6,2,3,4,5].map(i => {
              const p = pages[i]
              const Icon = icons[i]
              return (i === 7 && !d.leaderProfiles?.length) || (i === 3 && !d.ads && !budget) || (i === 4 && !d.school) ? null : (
                <button key={p} className={page === i ? 'active' : ''} onClick={() => go(i)}>
                  <Icon />
                  {p}
                </button>
              )
            })}
            <div className="grow" />
            <div className="profile">
              <Avatar name={d.me.alias} />
              <div className="grow">
                <strong>{d.me.alias}</strong>
                <small>{d.me.admin ? 'Администратор' : d.me.readOnly ? 'Читатель' : 'Сотрудник'}</small>
              </div>
              <button title="Выйти" onClick={() => save({ action: 'logout' })}>
                <LogOut />
              </button>
            </div>
          </aside>
          <div className="main">
            <header>
              <button aria-label="Меню" className="mobile" onClick={() => toggle(true)}>
                <Menu />
              </button>
              <div className="crumb">
                <PanelLeft /> LGG Workspace <ChevronRight />
              </div>
              <strong>{pages[page]}</strong>
              <div className="grow" />
              {budget && (
                <button
                  className="balance"
                  onClick={() => {
                    go(3)
                    J(Date.now())
                  }}
                >
                  <Wallet />
                  <span>Баланс</span>
                  <strong>{rub(balance(budget, today()))}</strong>
                </button>
              )}
            </header>
            <main key={hash.startsWith('#work/') && hash.includes('?') ? hash : page}>
              {page < 2 ? (
                <Tasks target={route.target} home={!page} homeSummary={!page ? <WeeklySummary /> : null} />
              ) : (
                <>
                  {page!==7 && <h1>{pages[page]}</h1>}
                  {page===7 && <LeaderCabinets key={route.leader||'all'} leader={route.leader} />}
                  {page === 3 && (d.ads || budget) && <Ads initialTab={route.target.adsTab} key={jump} budgetFirst={jump > 0} directoryRoute={directoryRoute} exitDirectory={exitDirectory} />}
                  {page === 4 && d.school && <School />}
                  {page === 2 && <Files initialFolder={route.target.folderId} />}
                  {page === 6 && <ContentPlan target={route.target} />}
                  {page === 5 && <Settings />}
                </>
              )}
            </main>
          </div>
        </Context.Provider>
      )}
    </>
  )
}
