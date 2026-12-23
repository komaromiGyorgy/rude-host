// Puts embeds that companies ship, and two drafts by an AI, on the pages. Writes down what broke, and draws
// docs/shipped.png: every page a row, every embed a column, and in each cell the embed as it looked there.
//   node scripts/shipped.ts [name,name]      only these embeds, without drawing
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Browser } from 'playwright-core'
import { launch, look, open, pages, polite, resolveEmbed, run } from '../src/index.ts'
import type { Box, CheckModule, Embed, Look, PageResult, RudePage } from '../src/index.ts'
import { line } from '../src/report/text.ts'
import { sheet } from './sheet.ts'
import type { Cell, Drawn } from './sheet.ts'

const here = (file: string) => fileURLToPath(new URL(`../${file}`, import.meta.url))
const RESULTS = here('examples/shipped/results.json')

/** A strict site has to let an embed in, and each vendor asks for that in its own way. The other page has no public example. */
const LEFT_OUT = ['strict-csp', 'important-reset']
const chosen = pages.filter((page) => !LEFT_OUT.includes(page.id))

const columns: { id: string; file: string; check?: string; name: string; what: string }[] = [
  { id: 'sentry', file: 'examples/shipped/sentry.html', name: 'Sentry', what: 'user feedback' },
  { id: 'calendly', file: 'examples/shipped/calendly.html', name: 'Calendly', what: 'badge' },
  { id: 'docsearch', file: 'examples/shipped/docsearch.html', name: 'Algolia', what: 'DocSearch' },
  { id: 'turnstile', file: 'examples/shipped/turnstile.html', check: 'examples/shipped/turnstile.check.js', name: 'Cloudflare', what: 'Turnstile' },
  { id: 'addtoany', file: 'examples/shipped/addtoany.html', name: 'AddToAny', what: 'share buttons' },
  { id: 'n8n', file: 'examples/shipped/n8n.html', name: 'n8n', what: 'chat' },
  { id: 'haiku', file: 'examples/ai/drafts/haiku-1.js', name: 'Haiku 5.5', what: 'first draft' },
  { id: 'haiku-with-rules', file: 'examples/ai/drafts/haiku-with-rules-1.js', name: 'Haiku 5.5', what: 'given 14 rules' },
]

interface Results {
  date: string
  browser: string
  pages: string[]
  embeds: Record<string, { broke: string[]; first: Record<string, string> }>
}

const AIR = 6
const WINDOW: Box = { x: 0, y: 0, width: 1280, height: 720 }

function bounds(parts: Look): Box | undefined {
  const boxes = parts.filter((part) => !part.off && !part.below && !part.hidden)
    .flatMap((part) => part.surface ? [part.box, part.surface] : [part.box])
  if (!boxes.length) return undefined
  const x = Math.max(0, Math.min(...boxes.map((box) => box.x)) - AIR)
  const y = Math.max(0, Math.min(...boxes.map((box) => box.y)) - AIR)
  return {
    x, y,
    width: Math.min(WINDOW.width, Math.max(...boxes.map((box) => box.x + box.width)) + AIR) - x,
    height: Math.min(WINDOW.height, Math.max(...boxes.map((box) => box.y + box.height)) + AIR) - y,
  }
}

async function snap(browser: Browser, embed: Embed, page: RudePage, { ready, timeout }: CheckModule, normal?: { parts: Look; box: Box }) {
  const guest = await open(browser, embed, page, { swapAfter: 3000, timeout })
  try {
    try { await ready?.({ page: guest.page }) } catch { /* the picture shows what is there */ }
    await guest.page.waitForTimeout(1500)
    const parts = await look(guest.page, normal ? { expect: normal.parts, patience: 1500 } : { atLeast: 1 })
    const box = bounds(parts)
    if (!box) return { parts, box, image: '' }
    // Only the embed, not the page around it.
    await guest.page.evaluate(() => {
      const own = document.querySelectorAll<HTMLElement>('body > [data-host]')
      for (let i = 0; i < own.length; i++) own[i]!.style.visibility = 'hidden'
    })
    const height = Math.min(box.height, normal?.box.height ?? box.height)
    const png = await guest.page.screenshot({ clip: { ...box, height } })
    return { parts, box: { ...box, height }, image: `data:image/png;base64,${png.toString('base64')}` }
  } finally {
    await guest.close()
  }
}

/** What the picture alone does not say. */
function captionOf({ ok, problems }: PageResult, box: Box | undefined, normal: Box): string {
  if (ok) return ''
  if (!box) return problems.some((problem) => problem.message.endsWith('is off the screen')) ? 'off screen' : 'gone'
  if (problems.some((problem) => problem.kind === 'extra')) return 'there twice'
  const [dx, dy] = [Math.abs(box.x + box.width - normal.x - normal.width), Math.abs(box.y + box.height - normal.y - normal.height)]
  const same = Math.abs(box.width - normal.width) <= 2 && Math.abs(box.height - normal.height) <= 2
  return same && (dx || dy) ? `moved ${Math.max(dx, dy)} px` : ''
}

async function cells(browser: Browser, embed: Embed, check: CheckModule, results: PageResult[]): Promise<{ normal: Cell; rude: Cell[] }> {
  const first = await snap(browser, embed, polite, check)
  if (!first.box) throw new Error(`${embed.name} shows nothing on a normal page`)
  const normal = { parts: first.parts, box: first.box }
  const rude: Cell[] = new Array(results.length)
  let next = 0
  const worker = async () => {
    while (next < results.length) {
      const index = next++
      const result = results[index]!
      const { box, image } = await snap(browser, embed, result.page, check, normal)
      rude[index] = { ok: result.ok, box, image, caption: captionOf(result, box, normal.box) }
    }
  }
  await Promise.all([worker(), worker(), worker()])
  return { normal: { ok: true, box: first.box, image: first.image, caption: '' }, rude }
}

const only = process.argv[2]?.split(',')
const wanted = columns.filter((column) => !only || only.includes(column.id))
const drawn: Drawn[] = []
const results: Results = only
  ? JSON.parse(readFileSync(RESULTS, 'utf8'))
  : { date: '', browser: '', pages: chosen.map((page) => page.id), embeds: {} }

const browser = await launch()
try {
  for (const column of wanted) {
    const check: CheckModule = column.check ? await import(here(column.check)) : {}
    const report = await run(here(column.file), { only: chosen.map((page) => page.id), check })
    const broken = report.results.filter((result) => !result.ok)
    results.embeds[column.id] = {
      broke: broken.map((result) => result.page.id),
      first: Object.fromEntries(broken.map((result) => [result.page.id, line(result.problems[0]!)])),
    }
    results.date = report.date
    results.browser = report.browser
    console.log(`${column.name}, ${column.what}: breaks on ${broken.length} of ${chosen.length} pages`)
    for (const result of broken) console.log(`  ${result.page.id}: ${line(result.problems[0]!)}`)
    if (!only) drawn.push({ name: column.name, what: column.what, ...await cells(browser, await resolveEmbed(here(column.file)), check, report.results) })
  }
  writeFileSync(RESULTS, `${JSON.stringify(results, null, 2)}\n`)
  if (!only) {
    const page = await browser.newPage({ viewport: { width: 908, height: 100 }, deviceScaleFactor: 2 })
    await page.setContent(sheet(drawn, chosen))
    await page.screenshot({ path: here('docs/shipped.png'), fullPage: true })
  }
} finally {
  await browser.close()
}
