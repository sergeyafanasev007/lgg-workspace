// Run after npm run build. In-memory requests/SSR only; no external fetch, DB or R2.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { gzipSync } from 'node:zlib'
import { build } from 'esbuild'

const read = (path, encoding) => readFile(new URL('../' + path, import.meta.url), encoding)
const worker = (await import('data:text/javascript;base64,' + (await read('dist/server/index.js')).toString('base64'))).default
const get = path => worker.fetch(new Request(new URL(path, 'https://test.invalid')), {})
const htmlResponse = await get('/')
assert.equal(htmlResponse.status, 200)
const html = await htmlResponse.text()
const cssEntry = html.match(/<link\b[^>]*\brel=["']stylesheet["'][^>]*\bhref=["']([^"']+)["']/i)?.[1]
assert.ok(cssEntry, 'The same entry point as the team uses must load a stylesheet')
const styleResponse = await get(cssEntry)
assert.equal(styleResponse.status, 200)
assert.match(styleResponse.headers.get('content-type'), /text\/css/)
const deliveredStyles = await styleResponse.text()
const names = ['brand-relief', 'cabinet-relief', 'workspace-relief']
const styles = await Promise.all(names.map(async name => {
  const style = (await read(`ui/${name}.css`, 'utf8')).trim()
  assert.ok(style.length && deliveredStyles.includes(style), `${name} rules must ship in the production stylesheet`)
  const css = style.replace(/\/\*[\s\S]*?\*\//g, '')
  assert.doesNotMatch(css, /@import\b|url\(\s*['"]?(?:https?:|\/\/|data:)/i, 'No remote or embedded CSS payload for this refresh')
  assert.doesNotMatch(css, /\banimation(?:-iteration-count)?\s*:[^;}]*\binfinite\b/i, 'Workspace decoration must not loop while people work')
  if (/\b(?:transition|animation)(?:-duration)?\s*:/.test(css)) {
    assert.match(css, /prefers-reduced-motion\s*:/, 'Animated relief must honor a reduced-motion preference')
  }
  return css
}))

const logo = await get('/lgg-winter-small.webp')
assert.equal(logo.status, 200)
assert.match(logo.headers.get('content-type'), /image\/webp/)
assert.deepEqual(Buffer.from(await logo.arrayBuffer()), await read('assets/lgg-winter-small.webp'), 'Use the actual, unchanged compact logo asset')
assert.equal((await get('/api')).status, 401, 'Decorative assets do not bypass the private session')

// Render two instances together; gradients, shadows and clipping paths must not clash.
const compiled = await build({ stdin: { contents: "export {default as StudyStillLife} from './ui/StudyStillLife';export {default as CabinetGlyph} from './ui/CabinetGlyph'", resolveDir: new URL('..', import.meta.url).pathname }, bundle: true, packages: 'external', platform: 'node', format: 'cjs', jsx: 'automatic', write: false })
const require = createRequire(import.meta.url), mod = {exports:{}}
new Function('module', 'exports', 'require', compiled.outputFiles[0].text)(mod, mod.exports, require)
const { StudyStillLife, CabinetGlyph } = mod.exports
const React = require('react'), { renderToStaticMarkup } = require('react-dom/server')
const items = [React.createElement(StudyStillLife), React.createElement(StudyStillLife), ...['strategy','product','media','partners'].map(kind => React.createElement(CabinetGlyph, {kind}))]
const art = renderToStaticMarkup(React.createElement(React.Fragment, null, ...items))
assert.ok((art.match(/<svg\b/g) || []).length >= items.length)
assert.ok((art.match(/\baria-hidden="true"/g) || []).length >= items.length, 'Decorative art must not interrupt screen-reader navigation')
assert.doesNotMatch(art, /<(?:script|iframe|foreignObject|canvas|video|img|image|a|button|animate|animateTransform|set)\b|\btabindex="(?:0|[1-9]\d*)"/i, 'The illustration is passive, inline, and has no independent animation loop')
const ids = [...art.matchAll(/\sid="([^"]+)"/g)].map(match => match[1])
assert.equal(new Set(ids).size, ids.length, 'Two mounted illustrations cannot reuse SVG IDs')
for (const [, ref] of art.matchAll(/url\(#([^\)]+)\)/g)) assert.ok(ids.includes(ref), 'Every SVG paint/clip reference resolves')
const bytes = gzipSync([...styles, compiled.outputFiles[0].text].join('\n')).length
assert.ok(bytes < 24 * 1024, `Lightweight relief asset budget exceeded: ${bytes} bytes gzip`)
console.log(`PASS: delivered relief styles, static/reduced-motion safeguards, compact logo bytes, private API, duplicate-safe decorative illustration; approximately ${bytes} B gzip of new artwork and relief styles.`)
