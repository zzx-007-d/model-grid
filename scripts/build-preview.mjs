// Puts the compiled panel into preview.html, between its two marker lines.
// Run from anywhere: node scripts/build-preview.mjs
import { execSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const page = join(root, 'preview.html')
const START = '// panel: start\n'
const END = '// panel: end\n'

const out = mkdtempSync(join(tmpdir(), 'model-grid-'))
let panel
let failure
try {
  // The app's type files may be missing, so this does not check types: tsc
  // then ends with an error, but still writes its output.
  try {
    execSync(
      'npx -y -p typescript@5.6.3 tsc hooks/options.ts hooks/grid.tsx --noResolve --target esnext'
      + ` --module esnext --jsx react --jsxFactory h --newLine lf --outDir "${out}"`,
      { cwd: root, encoding: 'utf8', stdio: 'pipe' },
    )
  } catch (error) {
    failure = error
  }
  if (!existsSync(join(out, 'grid.js'))) throw failure ?? new Error('tsc wrote nothing')
  panel = ['options.js', 'grid.js']
    .map(file => readFileSync(join(out, file), 'utf8'))
    .join('')
    .replace(/^import .*\n/gm, '')
    .replace(/^export (default )?/gm, '')
} finally {
  rmSync(out, { recursive: true, force: true })
}

const html = readFileSync(page, 'utf8')
const start = html.indexOf(START)
const end = html.indexOf(END)
if (start < 0 || end < start) throw new Error('preview.html has lost its marker lines')
writeFileSync(page, html.slice(0, start + START.length) + panel + html.slice(end))
