import { z } from 'zod'
import { handleRetentionMcp } from './content-retention-mcp.js'
import {colorForLevel} from '../lib/ad-priority'
import { statuses, periods, today, shift, colors } from '../lib/common'
import { placement, cents, identity, link } from '../lib/metrics'

const policy = {
  'cache-control': 'private, no-store',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
  'x-robots-tag': 'noindex, nofollow',
  'content-security-policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'; object-src 'none'",
}
const json = (v, status = 200, cookie) =>
  new Response(JSON.stringify(v), {
    status,
    headers: {
      ...policy,
      'content-type': 'application/json;charset=UTF-8',
      ...(cookie ? { 'set-cookie': cookie } : {}),
    },
  })
const asset = (v, mime) =>
  new Response(v, { headers: { ...policy, 'content-type': mime + '; charset=utf-8' } })
const page =
  '<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LGG Workspace</title><link rel="stylesheet" href="/lgg.css"><div id="app">Загрузка…</div><script defer src="/lgg.js"></script></html>'
class Failure extends Error {
  constructor(msg, status) {
    super(msg)
    this.status = status
  }
}
function check(ok, msg = 'Недостаточно прав', status = 403) {
  if (!ok) throw new Failure(msg, status)
}
const id = () => crypto.randomUUID()
const text = new TextEncoder()
const hex = (buf) => Array.from(new Uint8Array(buf), (v) => v.toString(16).padStart(2, '0')).join('')
const digest = async (v) => hex(await crypto.subtle.digest('SHA-256', text.encode(v)))
async function hash(pass, salt = id()) {
  const key = await crypto.subtle.importKey('raw', text.encode(pass), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: text.encode(salt), iterations: 100000 },
    key,
    256,
  )
  return salt + '.' + hex(bits)
}
async function valid(v, stored) {
  if (!stored) return false
  const got = await hash(v, stored.split('.')[0])
  let diff = stored.length ^ got.length
  for (let i = 0; i < got.length; i++) diff |= got.charCodeAt(i) ^ stored.charCodeAt(i)
  return diff === 0
}
const kinds = [
  'staff',
  'dirs',
  'tasks',
  'events',
  'folders',
  'files',
  'drafts',
  'contentPosts',
  'leaderReports',
  'leaderBindings',
  'contentRetentionObjects', // internal durable R2 deletion queue, never part of API view
  'sources',
  'sections',
  'placements',
  'links',
  'ledger',
  'settings',
  'teachers',
  'counts',
]
const aggregateInput = z.preprocess(value => value === '' || value === null ? null :
  ((typeof value === 'string' || typeof value === 'number') && /^\d+$/.test(String(value)) ? Number(value) : NaN),
  z.int().min(0).max(1e9).nullable())
const name = z.string().trim().min(1).max(120),
  color = z.string().regex(/^#[a-f0-9]{6}$/i)
const password = z.string().min(12).max(72)
const login = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_-]{3,30}$/)
const date = z.iso.date().refine((d) => d <= today())
const eventTime = () => new Date().toISOString()
const can = (u, k) =>
  u.admin || u.rights.includes(k) || (['finance', 'school'].includes(k) && u.rights.includes(k + 'Edit'))
const brief = ({ password, epoch, ...u }) => u
const get = (arr, k) => arr.find((v) => v.id === k)
function ref(arr, k, optional = false) {
  if (optional && !k) return null
  check(get(arr, k), 'Запись не найдена', 400)
  return k
}
// A legacy (global) direction is a label, not a parent: it works in any folder.
function fileLocation(d, folderId, dirId) {
  const dir = ref(d.dirs, dirId, true)
  const parent = get(d.dirs, dir)?.folder || null
  const folder = ref(d.folders, folderId || parent, true)
  check(!parent || parent === folder, 'Выберите направление из этой папки или общее направление.', 400)
  return { folder, dir }
}
// Role pages are shared staff workspaces, not new accounts or access roles.
// Only the authenticated response includes the display names; no new staff or directions are seeded.
const leaderNames = Object.freeze({strategy:'Координатор',product:'Методист',media:'Реклама',partners:'Партнёрства',...(typeof LGG_LEADER_NAMES === 'undefined' ? {} : LGG_LEADER_NAMES)})
const leaderKey = z.enum(['strategy','product','media','partners'])
// Optional verified account mappings are supplied privately when building; never assign by name.
const initialStaff = Object.freeze(typeof LGG_INITIAL_STAFF === 'undefined' ? {} : LGG_INITIAL_STAFF)
function effectiveBindings(d) {
  return Object.keys(leaderNames).map(leader => {
    const saved = get(d.leaderBindings,leader)
    if (saved) return saved // An explicitly cleared binding stays cleared.
    const staffId=initialStaff[leader], active=get(d.staff,staffId)?.active
    return {id:leader,leader,staffId:active && !d.leaderBindings.some(b=>b.staffId===staffId) ? staffId : null,dirIds:[],version:0}
  })
}
const ownsCabinet = (d,u,leader) => Object.hasOwn(leaderNames,leader) && (u.admin || effectiveBindings(d).some(b=>b.leader===leader && b.staffId===u.id))
const reportAccess = (d,u,leader) => ownsCabinet(d,u,leader) && (leader === 'product' || can(u,'ads'))
const sortDay = (a, b) => b.day.localeCompare(a.day)
// An original import remains recognizable after a date/source/platform/link correction.
const placementKeys = p => [identity(p), ...(p.importAliases || [])]
function view(d, u) {
  const ads = can(u, 'ads'),
    finance = can(u, 'finance'),
    school = can(u, 'school')
  const { dirs, tasks, events, folders, files, drafts } = d
  const bindings=effectiveBindings(d).filter(b=>u.admin || b.staffId===u.id)
  return {
    me: brief(u),
    ads,
    finance,
    school,
    dirs,
    tasks: tasks.sort((a, b) => a.plan.localeCompare(b.plan)),
    events,
    folders,
    files,
    drafts,
    contentPosts: d.contentPosts,
    leaderProfiles: bindings.map(({leader:id})=>{
      const canReadReports=reportAccess(d,u,id)
      return {id,name:leaderNames[id],canReadReports,canWriteReports:canReadReports && !!(u.admin || !u.readOnly)}
    }),
    leaderBindings: bindings,
    leaderReports: d.leaderReports.filter(r=>reportAccess(d,u,r.leader)).sort(sortDay),
    people: d.staff.map(({ id, alias, active }) => ({ id, alias, active })),
    team: u.admin ? d.staff.map(brief) : [],
    sources: ads || school ? d.sources : [],
    sections: ads ? d.sections : [],
    placements: ads ? d.placements.sort(sortDay) : [],
    links: ads ? d.links : [],
    teachers: school ? d.teachers.sort((a, b) => a.name.localeCompare(b.name)) : [],
    counts: school ? d.counts.sort(sortDay) : [],
    ...(finance ? { budget: { opening: get(d.settings, 'opening')?.opening ?? 0, items: d.ledger.sort(sortDay) } } : {}),
  }
}
function seed(d, secret) {
  const now = today()
  d.staff.push({
    id: id(),
    alias: 'Админ LGG',
    admin: true,
    login: 'admin',
    active: true,
    rights: [],
    epoch: id(),
    password: secret,
    temporary: true,
  })
  d.dirs = ['Разработка', 'Методика', 'Реклама', 'Контент'].map((name, i) => ({
    id: id(),
    name,
    color: colors[i],
  }))
  d.sources = ['ВК', 'Telegram', 'Instagram', 'Авито', 'Офлайн', 'Сайты'].map((name) => ({ id: id(), name }))
  d.settings.push({ id: 'opening', opening: 1000000 })
  d.ledger.push({ id: id(), amount: 200000, day: now, category: 'Поступление', note: 'Демо' })
  d.tasks = [
    'Обновить лендинг курса',
    'Подготовить креативы для ВК',
    'Проверить программу вебинара',
    'Согласовать контент-план',
    'Настроить форму записи',
    'Подготовить отчёт по рекламе',
  ].map((title, i) => {
    const j = [0, 2, 1, 3, 0, 2][i]
    return {
      id: id(),
      title,
      description: 'Демонстрационная задача',
      assignee: d.staff[0].id,
      dir: d.dirs[j].id,
      plan: shift(now, i > 4 ? 1 : 0),
      due: shift(now, [0, 0, -1, 1, 0, 2][i]),
      status: statuses[[1, 0, 1, 0, 2, 0][i]],
      period: periods[0],
      color: colors[j],
      version: 1,
    }
  })
  d.teachers = ['Математика', 'Английский', 'Физика', 'Информатика'].map((subject, i) => ({
    id: id(),
    name: 'Преподаватель 0' + (i + 1),
    subject,
    archived: false,
  }))
  d.counts = [128, 124, 125, 120, 113, 115, 109, 105, 108, 101, 95, 96, 92].map((value, i) => ({
    id: id(),
    day: shift(now, -2 * i),
    value,
    teacher: null,
    source: null,
  }))
  d.teachers.forEach((t, i) =>
    d.counts.push({ id: id(), teacher: t.id, source: null, day: now, value: [42, 36, 32, 28][i] }),
  )
}
// All changes in one atomic batch. Concurrent writes collide on the next revision.
async function state(db) {
  const [v, rows] = await db.batch([
    db.prepare('SELECT max(version) AS n FROM lgg_versions'),
    db.prepare('SELECT kind,id,data FROM lgg_records ORDER BY rowid DESC'),
  ])
  const version = v.results[0].n || 0
  const d = Object.fromEntries(kinds.map((k) => [k, []])),
    previous = new Map()
  for (const r of rows.results) {
    if (!Object.hasOwn(d, r.kind)) continue // Preserve records from newer/unknown modules.
    d[r.kind].push(JSON.parse(r.data))
    previous.set(JSON.stringify([r.kind, r.id]), r.data)
  }
  async function save() {
    const changes = [], removed = new Map(previous)
    for (const k of kinds)
      for (const entry of [...d[k]].reverse()) {
        const data = JSON.stringify(entry)
        const key = JSON.stringify([k, entry.id])
        removed.delete(key)
        if (data !== previous.get(key)) changes.push([k, entry.id, data])
      }
    if (!changes.length && !removed.size) return
    const batch = [db.prepare('INSERT INTO lgg_versions (version) VALUES (?)').bind(version + 1)]
    for (let i = 0; i < changes.length; i += 100) {
      batch.push(
        db
          .prepare(
            "INSERT INTO lgg_records (kind,id,data) SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]'),json_extract(value,'$[2]') FROM json_each(?) WHERE 1 ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data",
          )
          .bind(JSON.stringify(changes.slice(i, i + 100))),
      )
    }
    const del = [...removed.keys()].map((k) => JSON.parse(k))
    for (let i = 0; i < del.length; i += 100) {
      batch.push(db.prepare("DELETE FROM lgg_records WHERE (kind,id) IN (SELECT json_extract(value,'$[0]'), json_extract(value,'$[1]') FROM json_each(?))").bind(JSON.stringify(del.slice(i,i+100))))
    }
    try {
      await db.batch(batch)
    } catch (e) {
      if (String(e).includes('UNIQUE'))
        throw new Failure('Данные изменились. Обновите страницу и повторите.', 409)
      throw e
    }
  }
  return { d, save }
}
// The retention boundary is midnight in Moscow: 28 December is due on 4 January.
// Compare against a calendar-day cutoff; do not subtract a rolling 168-hour interval.
const expiredContentDay = (day, todayDate) =>
  typeof day === 'string' && z.iso.date().safeParse(day).success && day <= shift(todayDate, -7)
const attachmentIds = rows => rows.flatMap(r => Array.isArray(r.attachments) ? r.attachments : [])
function retentionPlan(d, day) {
  const expired = d.contentPosts.filter(p => expiredContentDay(p.day, day))
  const expiredIds = new Set(expired.map(p => p.id))
  const left = d.contentPosts.filter(p => !expiredIds.has(p.id))
  const owned = new Set(attachmentIds(expired))
  const shared = new Set([...attachmentIds(left), ...attachmentIds(d.drafts)])
  // A file can itself hold a task reference independently of its publication.
  const files = d.files.filter(f => owned.has(f.id) && !shared.has(f.id) && !f.task)
  return {expired, left, files}
}
async function retentionCAS(db, mutate, first) {
  // All staff edits, retention planning and queue acknowledgements share the same
  // revision. Re-plan after a conflict instead of deleting a newly shared file.
  for (let attempt = 0; attempt < 4; attempt++) {
    const snapshot = attempt === 0 && first ? first : await state(db)
    const result = mutate(snapshot.d)
    try { await snapshot.save(); return {d:snapshot.d, result} }
    catch (e) { if (!(e instanceof Failure && e.status === 409) || attempt === 3) throw e }
  }
}
export async function inspectContentRetention(env, {day = today()} = {}) {
  z.iso.date().parse(day)
  const {d} = await state(env.DB)
  const plan = retentionPlan(d, day)
  return {expiredPosts:plan.expired.length, candidateFiles:plan.files.length, pendingObjects:d.contentRetentionObjects.length}
}
export async function cleanupContentRetention(env, {day = today(), initial} = {}) {
  z.iso.date().parse(day)
  const {DB:db, BUCKET:bucket} = env
  const {d, result} = await retentionCAS(db, current => {
    const plan = retentionPlan(current, day)
    if (!plan.expired.length) return {expiredPosts:0, removedFiles:0}
    const fileIds = new Set(plan.files.map(f => f.id))
    const queued = new Set(current.contentRetentionObjects.map(q => q.id))
    current.contentPosts = plan.left
    current.files = current.files.filter(f => !fileIds.has(f.id))
    // Same D1 transaction: the queue is durable before a byte can be removed.
    // Keyed by the actual file ID, not post ID, deduplicating shared expired posts.
    for (const key of fileIds)
      if (!queued.has(key)) current.contentRetentionObjects.push({id:key})
    return {expiredPosts:plan.expired.length, removedFiles:fileIds.size}
  }, initial)
  const present = new Set(d.files.map(f=>f.id))
  const refs = new Set([...attachmentIds(d.contentPosts), ...attachmentIds(d.drafts)])
  // Each object key is a randomly generated immutable ID; normal upload never
  // reuses a removed ID. A defensive check also protects against inconsistent
  // old metadata. Delete is idempotent if requests race or acknowledgement fails.
  const pending = d.contentRetentionObjects.filter(q => !present.has(q.id) && !refs.has(q.id)).slice(0, 40)
  const removed = new Set()
  let failedObjects = 0
  // Limit R2 operations per cleanup, allowing regular requests to finish promptly.
  for (let i=0; i<pending.length; i+=10) {
    await Promise.all(pending.slice(i,i+10).map(async q => {
      try { await bucket.delete(q.id); removed.add(q.id) }
      catch { failedObjects++ }
    }))
  }
  let pendingObjects = d.contentRetentionObjects.length
  if (removed.size) {
    const ack = await retentionCAS(db, current => {
      current.contentRetentionObjects = current.contentRetentionObjects.filter(q => !removed.has(q.id))
      return current.contentRetentionObjects.length
    })
    pendingObjects = ack.result
  }
  return {...result, deletedObjects:removed.size, pendingObjects, failedObjects}
}
const cookie = (v, age) => '__Host-lgg=' + v + '; Secure; HttpOnly; Path=/; SameSite=Lax; Max-Age=' + age
async function signin(db, secret, x) {
  const user = login.parse(x.login),
    pass = z.string().min(1).max(72).parse(x.password)
  const key = await digest(user),
    time = Date.now()
  const count = await db
    .prepare(
      'INSERT INTO lgg_attempts VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET failures=CASE WHEN expires<? THEN 1 ELSE failures+1 END, expires=CASE WHEN expires<? THEN excluded.expires ELSE expires END RETURNING failures',
    )
    .bind(key, time + 900000, time, time)
    .first()
  check(count.failures <= 10, 'Повторите через 15 минут', 429)
  const { d, save } = await state(db)
  if (!d.staff.length) {
    check(secret, 'Начальная настройка не завершена', 503)
    seed(d, secret)
  }
  const u = d.staff.find((t) => t.login === user)
  const correct = await valid(pass, u?.password || secret)
  check(u?.active && correct, 'Неверный логин или пароль', 401)
  await save()
  const token = id() + id()
  await db.batch([
    db.prepare('DELETE FROM lgg_attempts WHERE key=? OR expires<?').bind(key, time),
    db.prepare('DELETE FROM lgg_sessions WHERE expires<?').bind(time),
    db
      .prepare('INSERT INTO lgg_sessions VALUES (?,?,?,?)')
      .bind(await digest(token), u.id, u.epoch, time + 43200000),
  ])
  return json({ ok: true }, 200, cookie(token, 43200))
}
function existing(list, key) {
  const row = get(list, key)
  check(row, 'Запись не найдена. Обновите страницу.', 404)
  return row
}
function upsert(list, key, data, fixedId) {
  if (key) return Object.assign(existing(list, key), data)
  const row = { ...data, id: fixedId || id() }
  list.unshift(row)
  return row
}
function removeRecord(d, u, x) {
  const kind = x.kind, key = x.id
  const collections = { leader_report:'leaderReports', content_post:'contentPosts', task:'tasks', dir:'dirs', folder:'folders', file:'files', draft:'drafts', comment:'events', teacher:'teachers', count:'counts', source:'sources', section:'sections', link:'links', placement:'placements', transaction:'ledger' }
  check(Object.hasOwn(collections, kind), 'Неизвестный тип записи', 400)
  if (kind === 'teacher') check(u.admin)
  if (kind === 'count') check(can(u, 'schoolEdit'))
  if (kind === 'transaction') check(can(u, 'financeEdit'))
  if (['source','section','link','placement'].includes(kind)) check(can(u, 'ads'))
  const collection = collections[kind], row = existing(d[collection], key)
  if (kind === 'leader_report') {
    check(reportAccess(d,u,row.leader))
    check(row.version === x.version, 'Отчёт изменился. Откройте его заново.', 409)
  }
  if (kind === 'content_post') check(row.version === x.version, 'Публикация изменилась. Откройте её заново.', 409)
  if (kind === 'task') {
    check(row.version === x.version, 'Задача изменилась. Обновите страницу.', 409)
    d.events = d.events.filter(e => e.task !== key)
    // Keep the historical report when the source task is removed, as with content posts.
    for (const r of d.leaderReports) if (r.taskId === key) { r.taskId = null; r.version++ }
    for (const post of d.contentPosts) if (post.task === key) { post.task = null; post.version++ }
    for (const f of d.files) if (f.task === key) f.task = null // Files remain in the library.
  }
  if (kind === 'comment') check(row.kind === 'Комментарий' && (u.admin || row.author === u.id))
  if (kind === 'teacher') check(!d.counts.some(c => c.teacher === key), 'У преподавателя есть история. Архивируйте его либо удалите записи явно.', 409)
  // A directory binding is a view filter, not an owner of a task/file.
  if (kind === 'dir') for (const b of d.leaderBindings) if (b.dirIds.includes(key)) {
    b.dirIds = b.dirIds.filter(id=>id!==key); b.version++
  }
  if (kind === 'dir') check(!d.tasks.some(t => t.dir === key) && !d.files.some(f => f.dir === key), 'Направление используется. Перенесите связанные задачи и файлы.', 409)
  if (kind === 'folder') check(!d.files.some(f => f.folder === key) && !d.dirs.some(v => v.folder === key), 'Папка не пуста. Сначала перенесите файлы и направления или удалите их явно.', 409)
  if (kind === 'file') check(!row.task && !d.drafts.some(draft => draft.attachments.includes(key)) && !d.contentPosts.some(post => post.attachments.includes(key)), 'Файл используется в задаче, черновике или контент-плане. Сначала отвяжите его.', 409)
  if (kind === 'link') check(!d.leaderReports.some(r=>r.linkId===key), 'Ссылка прикреплена к отчёту руководителя. Сначала отвяжите её в отчёте.', 409)
  if (kind === 'link') check(!d.placements.some(p => p.sourceLink === key), 'Эта ссылка привязана к размещениям. Сначала отвяжите её в размещениях.', 409)
  if (kind === 'source') check(!d.links.some(l => l.source === key) && !d.placements.some(p => p.source === key) && !d.counts.some(c => c.source === key), 'Источник используется. Сначала измените связанные записи.', 409)
  if (kind === 'section') check(!d.links.some(l => l.section === key) && !d.placements.some(p => p.section === key), 'Подраздел используется. Сначала перенесите ссылки и размещения.', 409)
  if (kind === 'transaction') check(!row.placement, 'Измените или удалите связанное рекламное размещение', 409)
  if (kind === 'placement') {
    if (row.cost || d.ledger.some(t => t.placement === key)) check(can(u, 'financeEdit'), 'Для удаления связанного расхода нужны финансовые права')
    d.ledger = d.ledger.filter(t => t.placement !== key)
  }
  d[collection] = d[collection].filter(item => item.id !== key)
  return { ok:true, id:key }
}
async function modify(d, u, x) {
  const a = x.action
  check(u.admin || !u.readOnly, 'Доступ только для чтения')
  if (a === 'remove') return removeRecord(d, u, x)
  if (a === 'leader_binding') {
    check(u.admin)
    const v = z.object({leader:leaderKey, staffId:z.uuid().nullable(), dirIds:z.array(z.uuid()).max(250), version:z.int().nonnegative()}).parse(x)
    const old = get(d.leaderBindings,v.leader)
    check(v.version === (old?.version || 0), 'Привязки изменились. Откройте настройку заново.', 409)
    if (v.staffId) {
      const person = get(d.staff,v.staffId)
      check(person && (person.active || old?.staffId===v.staffId), 'Выберите действующего участника.', 400)
      check(!effectiveBindings(d).some(b=>b.leader!==v.leader && b.staffId===v.staffId),'Этот участник уже привязан к другому кабинету.',409)
    }
    check(new Set(v.dirIds).size===v.dirIds.length, 'Направление выбрано дважды.', 400)
    v.dirIds.forEach(k=>ref(d.dirs,k))
    return {id:upsert(d.leaderBindings,old?.id,{...v,version:v.version+1},v.leader).id}
  }
  if (a === 'leader_report') {
    const leader = leaderKey.parse(x.leader)
    check(reportAccess(d,u,leader))
    const v = z.object({leader:leaderKey, day:date, result:z.string().trim().min(1).max(2000),
      nextStep:z.string().trim().max(1000).default(''),taskId:z.uuid().nullable().optional(),linkId:z.uuid().nullable().optional()}).parse(x)
    const old = x.id ? existing(d.leaderReports,x.id) : null
    if (old) {
      check(reportAccess(d,u,old.leader) && old.leader===leader)
      check(old.version===x.version,'Отчёт изменился. Откройте его заново.',409)
    }
    const taskId = v.taskId===undefined ? old?.taskId || null : v.taskId
    const linkId = v.linkId===undefined ? old?.linkId || null : v.linkId
    ref(d.tasks,taskId,true)
    if (linkId) { check(leader!=='product' && can(u,'ads'),'Источник доступен только в рекламных кабинетах.'); ref(d.links,linkId) }
    return {id:upsert(d.leaderReports,x.id,{...v,taskId,linkId,version:(old?.version||0)+1}).id}
  }
  if (a === 'member') {
    check(u.admin)
    const data = z
      .object({
        login,
        alias: z.string().trim().min(2).max(35),
        active: z.boolean(),
        readOnly: z.boolean().optional(),
        rights: z.array(z.enum(['finance', 'financeEdit', 'school', 'schoolEdit', 'ads'])).max(5),
      })
      .parse(x)
    const old = get(d.staff, x.id)
    check(!x.id || (old && !old.admin))
    check(
      !d.staff.some((t) => t.id !== x.id && (t.login === data.login || t.alias === data.alias)),
      'Логин или обозначение занято',
      409,
    )
    const creds =
      !old || x.password ? { password: await hash(password.parse(x.password)), temporary: true } : {}
    if (old) Object.assign(old, data, creds, { epoch: id() })
    else d.staff.push({ ...data, ...creds, id: id(), admin: false, epoch: id() })
    return
  }
  if (['dir', 'folder', 'source', 'section'].includes(a)) {
    if (a === 'source' || a === 'section') check(can(u, 'ads'))
    const list = d[a + 's'], title = name.parse(x.name), data = { name: title }
    if (a === 'dir') {
      const old = x.id ? existing(list, x.id) : null
      const parent = x.folder === undefined ? old?.folder || null : ref(d.folders, x.folder, true)
      if (parent && old && parent !== (old.folder || null))
        check(!d.files.some(f => f.dir === old.id && f.folder !== parent), 'Сначала перенесите или отвяжите файлы этого направления.', 409)
      // Old clients that rename a direction must not accidentally move or recolor it.
      if (x.folder !== undefined) data.folder = parent
      if (!old || x.color !== undefined) data.color = color.parse(x.color)
    }
    check(!list.some(v => v.id !== x.id && v.name.toLowerCase() === title.toLowerCase()), 'Название занято', 409)
    if (a === 'source' && x.url !== undefined) data.url = x.url ? link.parse(x.url) : ''
    if (['folder', 'source', 'section'].includes(a) && x.color !== undefined) data.color = color.parse(x.color)
    return { id: upsert(list, x.id, data).id }
  }
  if (a === 'task') {
    const data = z
      .object({
        title: name,
        description: z.string().max(8000),
        dir: z.uuid(),
        assignee: z.uuid(),
        plan: z.iso.date(),
        due: z.iso.date(),
        period: z.enum(periods),
        status: z.enum(statuses),
        color,
      })
      .parse(x)
    const person = get(d.staff, data.assignee)
    check(person?.active && get(d.dirs, data.dir), 'Проверьте направление и исполнителя', 400)
    const old = get(d.tasks, x.id),
      task = old?.id || id()
    check(!x.id || (old && old.version === x.version), 'Обновите карточку задачи', 409)
    const labels = {
      title: 'Название',
      description: 'Описание',
      dir: 'Направление',
      assignee: 'Исполнитель',
      plan: 'План',
      due: 'Срок',
      status: 'Статус',
      color: 'Цвет',
      period: 'Горизонт',
    }
    const body = old
      ? Object.keys(data)
          .filter((k) => old[k] !== data[k])
          .map(
            (k) =>
              labels[k] +
              ' → ' +
              (k === 'assignee'
                ? person.alias
                : k === 'dir'
                  ? get(d.dirs, data.dir).name
                  : k === 'description'
                    ? 'изменено'
                    : data[k]),
          )
          .join(' · ')
      : 'Создана задача · ' + person.alias
    if (old) Object.assign(old, data, { version: old.version + 1 })
    else d.tasks.unshift({ ...data, id: task, version: 1 })
    if (body) d.events.unshift({ id: id(), task, body, at: eventTime(), kind: 'История', author: u.id })
    return { id: task }
  }
  if (a === 'comment') {
    const body = z.string().trim().min(1).max(3000).parse(x.body)
    if (x.id) {
      const old = existing(d.events, x.id)
      check(old.kind === 'Комментарий' && (u.admin || old.author === u.id))
      if (x.task) check(old.task === x.task, 'Неверная задача', 400)
      old.body = body
      old.editedAt = eventTime()
      return {id: old.id}
    }
    const comment = { id: id(), task: ref(d.tasks, x.task), body, at: eventTime(), kind: 'Комментарий', author: u.id }
    d.events.unshift(comment)
    return { id: comment.id }
  }
  if (a === 'file') {
    const old = existing(d.files, x.id), filename = name.parse(x.name)
    check(!/[\/\\\x00-\x1f]/.test(filename) && filename.includes('.') && filename.split('.').pop().toLowerCase() === old.name.split('.').pop().toLowerCase(), 'Сохраните исходное расширение файла', 400)
    const dir = x.dir === undefined ? old.dir : x.dir
    const folder = x.folder === undefined ? old.folder : x.folder
    // Leave even historical unmatched links unchanged when only metadata is edited.
    const moved = (dir || null) !== (old.dir || null) || (folder || null) !== (old.folder || null)
    Object.assign(old, { name: filename, kind: name.parse(x.kind),
      ...(x.task !== undefined ? { task: ref(d.tasks, x.task, true) } : {}),
      ...(moved ? fileLocation(d, folder, dir) : {}) })
    return { id: old.id }
  }
  if (a === 'content_post') {
    // All staff already share tasks and files. Only editors (gate above) can change the plan.
    // No contacts, external credentials, publishing API or independent blob store.
    const v = z.object({
      title: name, day: z.iso.date(),
      time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).nullable().or(z.literal('')).optional(),
      channel: z.enum(['ВКонтакте','Telegram','Instagram','Авито','Другое']),
      status: z.enum(['Идея','В работе','Готово','Опубликовано']),
      body: z.string().max(10000), task: z.uuid().nullable(),
      attachments: z.array(z.uuid()).max(10),
    }).parse(x)
    const old = x.id ? existing(d.contentPosts, x.id) : null
    const now = today()
    check(!expiredContentDay(v.day, now), 'Эта дата уже вышла за 7-дневный срок хранения.', 400)
    if (old) check(!expiredContentDay(old.day, now), 'Срок хранения публикации закончился. Обновите страницу.', 409)
    if (old) check(old.version === x.version, 'Публикация изменилась. Откройте её заново.', 409)
    ref(d.tasks, v.task, true)
    check(new Set(v.attachments).size === v.attachments.length, 'Файл выбран дважды', 400)
    v.attachments.forEach(key => ref(d.files,key))
    return {id:upsert(d.contentPosts,x.id,{...v, time:v.time||'',version:(old?.version || 0)+1}).id}
  }
  if (a === 'draft') {
    const data = z
      .object({ body: z.string().trim().min(1).max(10000), attachments: z.array(z.uuid()).max(10) })
      .parse(x)
    data.attachments.forEach((i) => ref(d.files, i))
    if (x.id) Object.assign(get(d.drafts, ref(d.drafts, x.id)), data)
    else d.drafts.unshift({ ...data, id: id(), at: eventTime(), author: u.id })
    return
  }
  if (a === 'transaction' || a === 'opening') {
    check(can(u, 'financeEdit'))
    const n = z
      .int()
      .nonnegative()
      .parse(cents(String(x.amount).replace(/^-/, '')))
    if (a === 'opening') {
      upsert(d.settings, get(d.settings, 'opening') ? 'opening' : null, { opening: String(x.amount).startsWith('-') ? -n : n }, 'opening')
      return
    }
    const v = z
      .object({ day: date, category: name, note: z.string().max(500), type: z.enum(['Доход', 'Расход']) })
      .parse(x)
    check(n > 0 && !String(x.amount).startsWith('-'), 'Нужна положительная сумма', 400)
    if (x.id) check(!existing(d.ledger, x.id).placement, 'Измените связанный расход в рекламном размещении', 409)
    return { id: upsert(d.ledger, x.id, { ...v, amount: v.type === 'Доход' ? n : -n }).id }
  }
  if (a === 'teacher') {
    check(u.admin)
    const v = z
      .object({ name: z.string().regex(/^Преподаватель [0-9]{2,6}$/), subject: name, archived: z.boolean() })
      .parse(x)
    check(!d.teachers.some((t) => t.name === v.name && t.id !== x.id), 'Обозначение занято', 409)
    if (x.id) Object.assign(get(d.teachers, ref(d.teachers, x.id)), v)
    else d.teachers.push({ ...v, id: id() })
    return
  }
  if (a === 'count') {
    check(can(u, 'schoolEdit'))
    check(
      !(x.teacher && x.source) &&
        /^\d+$/.test(String(x.value)) &&
        (!x.teacher || get(d.teachers, x.teacher)?.archived === false || (x.id && existing(d.counts,x.id).teacher === x.teacher)),
      'Проверьте численность',
      400,
    )
    const entry = upsert(d.counts, x.id, {
      day: date.parse(x.day),
      teacher: ref(d.teachers, x.teacher, true),
      source: ref(d.sources, x.source, true),
      value: z.coerce.number().int().nonnegative().max(1e7).parse(x.value),
    })
    return { id: entry.id }
  }
  check(can(u, 'ads'))
  if (a === 'link_priorities') {
    // All values validated before mutating; state.save writes one D1 transaction.
    const scope = z.uuid().nullable().parse(x.scope)
    if (scope) existing(d.sections,scope)
    const changes=z.array(z.object({id:z.uuid(),priority:z.enum(['first','second','reserve','none']),before:z.string().regex(/^#[0-9a-f]{6}$/i).nullable()}).strict()).min(1).max(500).parse(x.changes)
    check(new Set(changes.map(r=>r.id)).size===changes.length, 'Ссылка указана несколько раз',400)
    const updates=changes.map(r=>{
      const entry=existing(d.links,r.id)
      check(!scope || entry.section===scope,'Ссылка была перемещена. Обновите справочник.',409)
      check((entry.color?.toLowerCase() || null)===(r.before?.toLowerCase() || null),'Цвет уже изменён. Обновите справочник.',409)
      return [entry,colorForLevel(r.priority)]
    })
    for (const [entry,value] of updates) entry.color=value
    return {updated:updates.length}
  }
  if (a === 'link_review') {
    const entry = existing(d.links, x.id)
    const version = z.int().nonnegative().parse(x.version)
    check(version === (entry.reviewVersion || 0), 'Карточка уже изменилась. Откройте её заново.', 409)
    const mode = z.enum(['add','edit','remove']).parse(x.mode)
    const snapshots = [entry.review, ...(entry.reviewHistory || [])].filter(Boolean)
    const reviewId = mode !== 'add' ? z.uuid().parse(x.reviewId) : null
    const old = reviewId ? snapshots.find(r => r.reviewId === reviewId) : null
    if (mode !== 'add') check(old, 'Проверка не найдена. Откройте карточку заново.', 404)
    const rows = snapshots.filter(r => r !== old)
    if (mode !== 'remove') {
      const v = z.object({checkedOn:date, typicalViews:z.int().min(0).max(1e9).nullable(),
        engagement:z.string().trim().max(300), conclusion:z.string().trim().max(1500),
        evidenceUrl:z.union([link,z.literal('')]), terms:z.string().trim().max(1500),
        owner:z.uuid().nullable(), nextStep:z.string().trim().max(500)}).parse(x)
      check(v.typicalViews !== null || v.engagement || v.conclusion || v.evidenceUrl || v.terms || v.nextStep, 'Добавьте хотя бы одно наблюдение, условие или следующий шаг.', 400)
      if (v.owner && v.owner !== old?.owner) check(get(d.staff,v.owner)?.active, 'Выберите действующего участника.', 400)
      check(rows.length < 200, 'В карточке уже 200 проверок. Отредактируйте или удалите одну из них.', 409)
      rows.unshift({...v,reviewId:old?.reviewId || id(), savedAt:eventTime()})
    }
    rows.sort((a,b) => b.checkedOn.localeCompare(a.checkedOn) || b.savedAt.localeCompare(a.savedAt))
    entry.review = rows[0] || null
    entry.reviewHistory = rows.slice(1)
    entry.reviewVersion = version + 1
    return {id:entry.id,version:entry.reviewVersion}
  }
  if (a === 'link_rating') {
    const entry = existing(d.links, x.id)
    const rating = z.enum(['good', 'bad']).nullable().parse(x.rating)
    // Change only this record's shared evaluation, not its URL, color or associations.
    if (rating === null) delete entry.rating
    else entry.rating = rating
    return { id: entry.id }
  }
  const section = ref(d.sections, x.section, true)
  if (a === 'link') {
    if (x.id) check(!d.placements.some(p => p.sourceLink === x.id && (p.source !== x.source || (p.section && p.section !== section))), 'Сначала обновите привязку в связанных размещениях.', 409)
    const entry = upsert(d.links, x.id, {
      name: name.parse(x.name),
      url: link.parse(x.url),
      source: ref(d.sources, x.source),
      section,
      ...(x.color !== undefined ? { color: color.parse(x.color) } : {}),
    })
    return { id: entry.id }
  }
  if (a === 'placement') {
    const v = placement.parse(x), source = ref(d.sources, v.source)
    check(v.day <= today(), 'Дата не может быть в будущем', 400)
    const old = x.id ? existing(d.placements, x.id) : null
    const alreadyAccounted = v.cost !== null && (x.alreadyAccounted === undefined ? !!old?.alreadyAccounted : z.boolean().parse(x.alreadyAccounted))
    const costEstimated = v.cost !== null && (x.costEstimated === undefined ? !!old?.costEstimated : z.boolean().parse(x.costEstimated))
    const sourceLink = x.sourceLink === undefined ? old?.sourceLink : (x.sourceLink || null)
    if (sourceLink) {
      const target = existing(d.links, sourceLink)
      check(target.source === source && (!section || target.section === section), 'Ссылка должна принадлежать выбранному источнику и подразделу.', 400)
    }
    const row = {...v, source, section, alreadyAccounted, costEstimated}
    if (sourceLink !== undefined) row.sourceLink = sourceLink
    // Older clients and imports do not set these stages; never turn that into zero or erase newer data.
    for (const field of ['contacts','attended','paidStarts']) if (Object.hasOwn(x,field))
      row[field] = aggregateInput.parse(x[field])
    const key = identity(row)
    check(!d.placements.some(p => p.id !== x.id && placementKeys(p).includes(key)), 'Исходный или текущий ключ совпадает с другим размещением', 409)
    if (old) {
      row.importAliases = [...new Set(placementKeys(old))].filter(k => k !== key)
      check(row.importAliases.length <= 512, 'Достигнут предел истории ключей размещения', 409)
    }
    const linked = old ? d.ledger.filter(t => t.placement === old.id) : []
    const expected = row.cost && !row.alreadyAccounted ? -row.cost : 0
    const affectsFinance = linked.length !== (expected ? 1 : 0) || (expected && (!old || old.day !== row.day || old.platform !== row.platform || linked[0]?.amount !== expected)) || ((old?.cost || 0) !== (row.cost || 0)) || (!!old?.alreadyAccounted !== row.alreadyAccounted) || (!!old?.costEstimated !== row.costEstimated)
    if (affectsFinance) check(can(u, 'financeEdit'), 'Для изменения связанного расхода нужны финансовые права')
    const saved = upsert(d.placements, x.id, row)
    if (affectsFinance) {
      if (expected) {
        const t = {amount: expected, day: row.day, note: row.platform, category: 'Реклама', placement: saved.id}
        if (linked.length) Object.assign(linked[0], t)
        else d.ledger.unshift({...t, id:id()})
        d.ledger = d.ledger.filter(v => v.placement !== saved.id || !linked.length || v.id === linked[0].id)
      } else d.ledger = d.ledger.filter(v => v.placement !== saved.id)
    }
    return {id: saved.id}
  }
  check(a === 'import')
  const rows = z.array(placement).min(1).max(500).parse(x.rows)
  let inserted = 0
  const index = new Map(d.placements.flatMap(p => placementKeys(p).map(key => [key, p])))
  for (const v of rows) {
    const source = d.sources.find((s) => s.name.toLowerCase() === v.source.toLowerCase())?.id
    check(source && v.day <= today(), 'Проверьте источник и дату', 400)
    check(!v.cost || can(u, 'financeEdit'), 'Для списания нужны права на изменение финансов')
    const row = { ...v, id: id(), section, source },
      key = identity(row),
      old = index.get(key)
    if (old) {
      check(
        ['views', 'clicks', 'cost', 'leads', 'started'].every((k) => old[k] === row[k]),
        'Конфликт размещений. Пакет отменён.',
        409,
      )
      continue
    }
    index.set(key, row)
    d.placements.unshift(row)
    inserted++
    if (row.cost)
      d.ledger.unshift({
        id: id(),
        note: row.platform,
        category: 'Реклама',
        day: row.day,
        placement: row.id,
        amount: -row.cost,
      })
  }
  return { inserted, skipped: rows.length - inserted }
}
async function upload(bucket, d, u, form, save) {
  const file = form.get('file')
  check(file instanceof File && file.size && file.size <= 10485760, 'Нужен файл до 10 МБ', 400)
  const filename = name.parse(file.name),
    ext = filename.split('.').pop().toLowerCase()
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer()),
    sig = hex(head)
  const types = {
    jpg: ['image/jpeg', 'ffd8'],
    jpeg: ['image/jpeg', 'ffd8'],
    png: ['image/png', '89504e470d0a1a0a'],
    webp: ['image/webp', '52494646'],
    pdf: ['application/pdf', '255044462d'],
    txt: ['text/plain', ''],
    csv: ['text/csv', ''],
    docx: ['application/octet-stream', '504b03'],
    xlsx: ['application/octet-stream', '504b03'],
    pptx: ['application/octet-stream', '504b03'],
  }
  check(
    Object.hasOwn(types, ext) && sig.startsWith(types[ext][1]) && !/[\/\\\x00-\x1f]/.test(filename),
    'Проверьте формат и название файла',
    400,
  )
  const task = ref(d.tasks, form.get('task'), true),
    key = id()
  const folder = form.get('folder'), inheritedDir = get(d.dirs, get(d.tasks, task)?.dir)
  // An explicit folder wins over an incompatible *implicit* task label.
  // Explicit invalid folder/direction pairs are still rejected by fileLocation.
  const dir = form.get('dir') || (!folder || !inheritedDir?.folder || inheritedDir.folder === folder ? inheritedDir?.id : null)
  const item = {
    id: key,
    name: filename,
    mime: types[ext][0],
    kind: name.parse(form.get('kind')),
    size: file.size,
    task,
    ...fileLocation(d, folder, dir),
    author: u.id,
    at: eventTime(),
  }
  d.files.unshift(item)
  if (task) d.events.unshift({ id: id(), kind: 'Вложение', author: u.id, body: filename, task, at: item.at })
  await bucket.put(key, await file.arrayBuffer())
  try {
    await save()
  } catch (e) {
    await bucket.delete(key)
    throw e
  }
  return json({ id: key })
}
async function handle(req, env) {
  const url = new URL(req.url),
    path = url.pathname
  if (path === '/mcp') return handleRetentionMcp(req, env, cleanupContentRetention, inspectContentRetention)
  if (path === '/') return asset(page, 'text/html')
  if (path === '/lgg.js') return asset(LGG_JS, 'text/javascript')
  if (path === '/lgg.css') return asset(LGG_CSS, 'text/css')
  if (path === '/lgg-winter-small.webp' && ['GET', 'HEAD'].includes(req.method)) {
    const bytes = Uint8Array.from(atob(LGG_LOGO), ch => ch.charCodeAt(0))
    return new Response(req.method === 'HEAD' ? null : bytes, { headers: {...policy, 'content-type':'image/webp', 'content-length':String(bytes.length)} })
  }
  check(path === '/api' || path.startsWith('/files/'), 'Не найдено', 404)
  const db = env.DB,
    post = req.method === 'POST'
  let x = {}
  const multi = req.headers.get('content-type')?.startsWith('multipart/form-data')
  if (post) {
    check(path === '/api' && req.headers.get('origin') === url.origin, 'Неверный адрес приложения')
    check(
      Number(req.headers.get('content-length')) <= (multi ? 11 : 2) * 1024 * 1024,
      'Слишком большой запрос',
      413,
    )
    if (!multi) x = await req.json()
    if (x.action === 'login') return signin(db, env.LGG_BOOTSTRAP_HASH, x)
  } else check(req.method === 'GET')
  const token = (req.headers.get('cookie') || '').match(/(?:^|;\s*)__Host-lgg=([a-f0-9-]+)/)?.[1]
  check(token, 'Войдите в аккаунт', 401)
  const k = await digest(token)
  const session = await db
    .prepare('SELECT staff,epoch FROM lgg_sessions WHERE digest=? AND expires>?')
    .bind(k, Date.now())
    .first()
  check(session, 'Сессия завершена', 401)
  const snapshot = await state(db)
  let { d, save } = snapshot, u = get(d.staff, session.staff)
  check(u?.active && u.epoch === session.epoch, 'Войдите снова', 401)
  if (post && ['password', 'logout'].includes(x.action)) {
    if (x.action === 'password') {
      const next = password.parse(x.password)
      check(
        x.old !== next && (await valid(password.parse(x.old), u.password)),
        'Проверьте текущий и новый пароли',
        400,
      )
      u.password = await hash(next)
      u.temporary = false
      u.epoch = id()
      await save()
    }
    await db.prepare('DELETE FROM lgg_sessions WHERE digest=?').bind(k).run()
    return json({ ok: true }, 200, cookie('', 0))
  }
  if (u.temporary) {
    check(!post && path === '/api' && !url.search)
    return json({ me: brief(u) })
  }
  if (path.startsWith('/files/')) {
    const f = get(d.files, path.slice(7))
    check(f, 'Нет файла', 404)
    const obj = await env.BUCKET.get(f.id)
    check(obj, 'Нет файла', 404)
    const inline = !url.searchParams.has('download') && /^(image\/|application\/pdf|text\/plain)/.test(f.mime)
    return new Response(obj.body, {
      headers: {
        ...policy,
        'content-type': f.mime,
        'content-disposition':
          (inline ? 'inline' : 'attachment') + "; filename*=UTF-8''" + encodeURIComponent(f.name),
      },
    })
  }
  if (!post) {
    // No maintenance action is publicly exposed by this API. A legitimate
    // authenticated workspace read triggers the same policy for all roles.
    if (d.contentRetentionObjects.length || d.contentPosts.some(p => expiredContentDay(p.day, today()))) {
      await cleanupContentRetention(env, {initial:snapshot})
      ;({d,save} = await state(db))
      u = get(d.staff, session.staff)
      check(u?.active && u.epoch === session.epoch && !u.temporary, 'Войдите снова', 401)
    }
    const data = view(d, u)
    if (url.searchParams.has('budget')) {
      check(data.budget)
      return json(data.budget)
    }
    return json(data)
  }
  if (multi) {
    check(u.admin || !u.readOnly, 'Доступ только для чтения')
    return upload(env.BUCKET, d, u, await req.formData(), save)
  }
  const result = await modify(d, u, x)
  await save()
  return json(result || { ok: true })
}
export default {
  async fetch(request, env) {
    try {
      return await handle(request, env)
    } catch (e) {
      if (e instanceof Failure) return json({ error: e.message }, e.status)
      if (e instanceof z.ZodError || e instanceof SyntaxError)
        return json({ error: 'Проверьте формат полей' }, 400)
      return json({ error: 'Не удалось выполнить запрос. Повторите позднее.' }, 500)
    }
  },
}
