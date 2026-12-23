// Runs the three widgets in examples/ai/ and writes down what broke.
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { run } from '../src/index.ts'
import { line } from '../src/report/text.ts'

const here = (file: string) => fileURLToPath(new URL(`../${file}`, import.meta.url))
const models: Record<string, { broke: string[]; first: Record<string, string>; manners: string[] }> = {}
let browser = ''
let date = ''

for (const model of ['haiku', 'sonnet', 'opus']) {
  const report = await run(here(`examples/ai/${model}.js`), { check: here('examples/feedback/feedback.check.js') })
  const broken = report.results.filter((result) => !result.ok)
  models[model] = {
    broke: broken.map((result) => result.page.id),
    first: Object.fromEntries(broken.map((result) => [result.page.id, line(result.problems[0]!)])),
    manners: report.manners,
  }
  ;({ browser, date } = report)
  console.log(`${model}: breaks on ${broken.length} of ${report.results.length} pages`)
  for (const result of broken) console.log(`  ${result.page.id}\n    ${result.problems.map(line).join('\n    ')}`)
  for (const manner of report.manners) console.log(`  manners: ${manner}`)
}

writeFileSync(here('examples/ai/results.json'), `${JSON.stringify({ date, browser, pages: 14, models }, null, 2)}\n`)
