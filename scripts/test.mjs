// Offline functional suites, excluding the long-running local preview.
import { readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
const suites = readdirSync('tests').filter(f => f.endsWith('.mjs') && f !== 'preview.mjs').sort().map(f => 'tests/' + f)
for (const file of [...suites, 'scripts/test-task-school-ui.mjs']) {
  console.log('\n' + file)
  const p = spawnSync(process.execPath, [file], {stdio:'inherit'})
  if (p.error) throw p.error
  if (p.status !== 0) process.exit(p.status ?? 1)
}
console.log('PASS: ' + (suites.length + 1) + ' isolated suites')
