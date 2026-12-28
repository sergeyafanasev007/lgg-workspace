// Read-only navigation hints. Storage and permissions remain in the canonical modules.
export const taskPresets = {
 idea: ['Проработать идею', 'Идея:\nКому поможет:\nКак проверить результат:\nПервый шаг:'],
 platform: ['Запланировать доработку платформы', 'Пользовательская задача:\nЧто нужно изменить:\nКак проверить результат:'],
 material: ['Подготовить учебный материал', 'Предмет и тема:\nДля какого уровня:\nФормат:\nКритерий готовности:'],
 placement: ['Согласовать рекламное размещение', 'Площадка:\nФормат и условия:\nДата размещения:\nСледующий шаг:'],
 teacher: ['Связаться с преподавателем', 'Тема:\nЧто нужно согласовать:\nСрок обратной связи:'],
 partner: ['Обсудить сотрудничество', 'Партнёр или название площадки:\nФормат сотрудничества:\nО чём договорились:\nСледующий шаг:']
} as const
export type WorkTarget={preset?:keyof typeof taskPresets,taskId?:string,newTask?:boolean,staffId?:string,dirId?:string,postId?:string,newPost?:boolean,adsTab?:number,folderId?:string}
export const leaderKeys=['strategy','product','media','partners'] as const
const uuid=/^[a-zA-Z0-9_-]{1,100}$/
export function parseWorkRoute(hash:string){
  const [base,query='']=hash.split('?',2),path=base.slice(1).split('/'),target:WorkTarget={}
  if(path[0]==='leaders')return {page:7,leader:leaderKeys.includes(path[1] as any)?path[1]:null,target}
  if(path[0]!=='work'||!/^([0-6])$/.test(path[1]||''))return {page:0,leader:null,target}
  const p=new URLSearchParams(query)
  for(const key of ['taskId','staffId','dirId','postId','folderId'] as const){const v=p.get(key);if(v&&uuid.test(v))target[key]=v}
  const preset=p.get('preset');if(preset && Object.hasOwn(taskPresets,preset))target.preset=preset as keyof typeof taskPresets
  if(p.get('newTask')==='1')target.newTask=true
  if(p.get('newPost')==='1')target.newPost=true
  if(/^[0-3]$/.test(p.get('adsTab')||''))target.adsTab=Number(p.get('adsTab'))
  return {page:Number(path[1]),leader:null,target}
}
export function workHref(page:number,target:WorkTarget={}){
  if(page===7)return '#leaders'
  if(!Number.isInteger(page)||page<0||page>6)return '#work/0'
  const p=new URLSearchParams()
  for(const [k,v] of Object.entries(target))if(v!==undefined&&v!==false&&v!==null)p.set(k,v===true?'1':String(v))
  return '#work/'+page+(p.size?'?'+p.toString():'')
}
