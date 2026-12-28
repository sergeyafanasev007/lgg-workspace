import { build } from 'esbuild'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
async function bundle(entry, platform, format, define = {}) {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format,
    platform,
    target: 'es2022',
    jsx: 'automatic',
    minify: true,
    define: { 'process.env.NODE_ENV': '"production"', ...define },
  })
  return result.outputFiles[0].text
}
// Local installation metadata is optional; the public template has no real bindings.
// In particular, account IDs must never be defined while compiling the browser bundle.
const local = 'config/installation.local.json'
const installation = JSON.parse(readFileSync(existsSync(local) ? local : 'config/installation.example.json', 'utf8'))
const js = await bundle('app/index.tsx', 'browser', 'iife', {
  LGG_SECTION_IDS: JSON.stringify(installation.sectionIds || {}),
})
const css = [
  readFileSync('app/style.css', 'utf8'),
  ...['files-explorer','source-card','acquisition','content-plan','leader-cabinets','workspace-relief','brand-relief','cabinet-relief'].map(file => readFileSync('ui/' + file + '.css', 'utf8')),
].join('\n')
writeFileSync(
  'worker/index.js',
  await bundle('worker/server.js', 'browser', 'esm', {
    LGG_JS: JSON.stringify(js),
    LGG_LEADER_NAMES: JSON.stringify(installation.leaderNames || {}),
    LGG_INITIAL_STAFF: JSON.stringify(installation.initialStaff || {}),
    LGG_CSS: JSON.stringify(css),
    LGG_LOGO: JSON.stringify(readFileSync('assets/lgg-winter-small.webp').toString('base64')),
  }),
)
