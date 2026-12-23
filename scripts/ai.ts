// Runs the widgets in examples/ai/ and examples/ai/repair/ and writes down what broke.
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { run } from '../src/index.ts'
import { line } from '../src/report/text.ts'

const here = (file: string) => fileURLToPath(new URL(`../${file}`, import.meta.url))
let browser = ''
let date = ''

async function results(folder: string, names: string[]) {
  const found: Record<string, { broke: string[]; first: Record<string, string>; manners: string[] }> = {}
  for (const name of names) {
    const report = await run(here(`${folder}/${name}.js`), { check: here('examples/feedback/feedback.check.js') })
    const broken = report.results.filter((result) => !result.ok)
    found[name] = {
      broke: broken.map((result) => result.page.id),
      first: Object.fromEntries(broken.map((result) => [result.page.id, line(result.problems[0]!)])),
      manners: report.manners,
    }
    ;({ browser, date } = report)
    console.log(`${name}: breaks on ${broken.length} of ${report.results.length} pages`)
    for (const result of broken) console.log(`  ${result.page.id}\n    ${result.problems.map(line).join('\n    ')}`)
    for (const manner of report.manners) console.log(`  manners: ${manner}`)
  }
  return found
}

const models = await results('examples/ai', ['haiku', 'sonnet', 'opus'])
const repair = await results('examples/ai/repair', ['without-1', 'without-2', 'without-3', 'advice-1', 'advice-2', 'advice-3', 'with-1', 'with-2', 'with-3'])
writeFileSync(here('examples/ai/results.json'), `${JSON.stringify({ date, browser, pages: 14, models, repair }, null, 2)}\n`)
