// Uses the widgets that models wrote, in examples/ai/, on all 14 pages like a visitor would, and writes down what broke.
//   node scripts/ai.ts [start of a name]     all of them, or only drafts/haiku-with-rules and the like
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { PoliteError, run } from '../src/index.ts'
import { line } from '../src/report/text.ts'

interface Verdict {
  broke: string[] | null // null when it fails on a normal page already
  first?: Record<string, string>
  failed?: string
  manners?: string[]
}

const here = (file: string) => fileURLToPath(new URL(`../examples/ai/${file}`, import.meta.url))
const RESULTS = here('results.json')
const check = fileURLToPath(new URL('../examples/feedback/feedback.check.js', import.meta.url))

const names = ['drafts', 'repair'].flatMap((folder) => (
  readdirSync(here(folder)).filter((file) => file.endsWith('.js')).sort().map((file) => `${folder}/${file.slice(0, -3)}`)
))
const start = process.argv[2] ?? ''
const found: Record<string, Verdict> = {}
let about = {}

for (const name of names.filter((one) => one.startsWith(start))) {
  try {
    const report = await run(here(`${name}.js`), { check })
    const broken = report.results.filter((result) => !result.ok)
    found[name] = {
      broke: broken.map((result) => result.page.id),
      first: Object.fromEntries(broken.map((result) => [result.page.id, line(result.problems[0]!)])),
      ...report.manners.length ? { manners: report.manners } : {},
    }
    about = { date: report.date, browser: report.browser, pages: report.results.length }
    console.log(`${name}: ${broken.length} of ${report.results.length}${broken.length ? `: ${found[name].broke!.join(', ')}` : ''}`)
  } catch (error) {
    if (!(error instanceof PoliteError)) throw error
    found[name] = { broke: null, failed: error.message }
    console.log(`${name}: ${error.message}`)
  }
}

// Read again just before writing, so that two parts can run side by side.
const before = JSON.parse(readFileSync(RESULTS, 'utf8')) as { widgets?: Record<string, Verdict> }
const widgets = { ...before.widgets, ...found }
writeFileSync(RESULTS, `${JSON.stringify({
  ...about, widgets: Object.fromEntries(names.filter((name) => widgets[name]).map((name) => [name, widgets[name]])),
}, null, 2)}\n`)
