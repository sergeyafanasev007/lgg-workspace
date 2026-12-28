// Folder navigation is a view over the existing section IDs. Never regroup by title.
export const directoryHref = '#ads/directory'
export const sectionHref = (id: string) => directoryHref + '/section/' + encodeURIComponent(id)
// null = outside the directory; empty string = directory overview.
export function readDirectoryRoute(hash: string): string | null {
  if (hash === directoryHref) return ''
  const prefix = directoryHref + '/section/'
  if (!hash.startsWith(prefix)) return null
  const segment = hash.slice(prefix.length)
  if (!segment || segment.includes('/')) return null
  try { return decodeURIComponent(segment) } catch { return null }
}
type Source = {id:string; name:string}
type Link = {section?:string|null; source:string}
export function suggestLinkSource(section:Source, sources:Source[], links:Link[]) {
  // Sections have no source FK. Never silently choose the first unrelated source.
  const norm = (s:string) => {
    const n=s.toLowerCase().trim().replace(/\s+/g,' ')
    if (['vk','вк','вконтакте','vkontakte'].includes(n)) return 'вконтакте'
    if (['avito','авито'].includes(n)) return 'авито'
    return n
  }
  const exact = sources.filter(s=>norm(s.name)===norm(section.name))
  if (exact.length===1) return exact[0].id
  const used = new Set(links.filter(l=>l.section===section.id && sources.some(s=>s.id===l.source)).map(l=>l.source))
  if (used.size===1) return [...used][0]
  return sources.length===1 ? sources[0].id : ''
}
