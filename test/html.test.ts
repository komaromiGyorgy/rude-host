import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Browser, Page } from 'playwright-core'
import { html } from '../src/report/html.ts'
import { launch } from '../src/open.ts'
import { pages } from '../src/pages/index.ts'
import { run } from '../src/run.ts'
import type { Report } from '../src/types.ts'
import { folder, root } from './fixtures.ts'

const dir = folder({})
const widget = (name: string) => join(root, 'examples/feedback', name)
let browser: Browser
let report: Report
let page: Page
const requests: string[] = []

before(async () => {
  report = await run(widget('half.js'), {
    check: widget('feedback.check.js'), only: ['tiny-rem', 'loud-body', 'hidden-empties', 'shortcuts'],
  })
  writeFileSync(join(dir, 'report.html'), html(report))
  browser = await launch()
  page = await browser.newPage()
  await page.route(/^(?!file:|data:|about:)/, (route) => route.abort())
  page.on('request', (request) => {
    if (/^(https?|wss?):/.test(request.url())) requests.push(request.url())
  })
  await page.goto(pathToFileURL(join(dir, 'report.html')).href)
})
after(() => browser.close())

test('opening the report makes no request to the network', async () => {
  await page.waitForLoadState('networkidle')
  assert.deepEqual(requests, [])
})

test('the code of a page is shown without the gaps that are filled in later', () => {
  const problems = [{ kind: 'missing' as const, moment: 'start', message: 'button is not there' }]
  const all = html({ ...report, results: pages.map((page) => ({ page, ok: false, problems, shots: [] })) })
  const codes = [...all.matchAll(/<pre class="strip"><code>(.*?)<\/code>/gs)].map((match) => match[1]!)
  assert.ok(codes.some((code) => code.includes('nonce-…')))
  for (const code of codes) assert.doesNotMatch(code, /\{\w+\}/)
})

test('the first line says how much broke', async () => {
  assert.equal(await page.locator('h1').textContent(), 'half.js breaks on 3 of 4 pages')
  assert.equal(await page.title(), 'half.js breaks on 3 of 4 pages')
})

test('every broken page has two pictures with alt text and a ring on each', async () => {
  const bands = page.locator('section')
  assert.deepEqual(await bands.locator('h2').allTextContents(), ['Loud body', 'Empty things hidden', 'Page shortcuts'])
  for (const band of await bands.all()) {
    const images = await band.locator('img').all()
    assert.equal(images.length, 2)
    for (const image of images) {
      assert.ok((await image.getAttribute('alt'))!.length > 10)
      assert.ok(await image.evaluate((node: HTMLImageElement) => node.naturalWidth > 0))
    }
  }
  assert.equal(await bands.nth(1).locator('.ring').count(), 2)
  assert.equal(await page.locator('body > p').last().textContent(), 'Fine on: Tiny rem.')
})

test('a failed text check strikes out the lost letters', async () => {
  const lost = await page.locator('section').nth(2).locator('del').allTextContents()
  assert.equal(lost.join(''), 'sss/')
})

test('letters that should not be there are marked in the second text', () => {
  const out = html({
    embed: 'x.js', browser: 'b', date: 'd', manners: [], unsteady: [],
    results: [{
      page: pages[5]!, ok: false, shots: [],
      problems: [{ kind: 'check', moment: 'start', message: 'm', expected: '["a"]', actual: '"[\\"a\\"]"' }],
    }],
  })
  assert.match(out, /got:<span class="diff"><ins>&quot;<\/ins>\[<ins>\\<\/ins>&quot;a<ins>\\<\/ins>&quot;\]<ins>&quot;<\/ins><\/span>/)
})

test('a page that does something to a sentence shows the sentence its way', async () => {
  const strip = page.locator('section').first().locator('iframe')
  assert.equal(await strip.getAttribute('sandbox'), '')
  const sentence = strip.contentFrame().locator('p')
  assert.equal(await sentence.textContent(), 'Your embed is a guest here.')
  assert.equal(await sentence.evaluate((node) => getComputedStyle(node).textTransform), 'uppercase')
  assert.match((await page.locator('section').nth(1).locator('pre').textContent())!, /div:empty/)
})

test('the Tab key stops at links and at "and N more", nowhere else', async () => {
  await page.evaluate(() => { document.body.tabIndex = -1; document.body.focus() })
  const stops = new Set<string>()
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Tab')
    stops.add(await page.evaluate(() => document.activeElement!.localName))
  }
  assert.deepEqual([...stops].filter((name) => name !== 'body').sort(), ['a', 'summary'])
})

test('headings are in order', async () => {
  const levels = await page.locator('h1, h2, h3, h4, h5, h6').evaluateAll((nodes) => nodes.map((n) => Number(n.tagName[1])))
  assert.equal(levels[0], 1)
  levels.slice(1).forEach((level, i) => assert.ok(level > 1 && level <= levels[i]! + 1, String(levels)))
})

test('nothing scrolls sideways, on a phone or on a desktop', async () => {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    const [scroll, client] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])
    assert.ok(scroll! <= client!, `${width}: ${scroll} > ${client}`)
  }
})

test('what the embed or the check says is text, not markup', async () => {
  const nasty = '<img src=https://evil.test/x onerror=alert(1)>"\'&'
  const out = html({
    embed: nasty, browser: 'b', date: 'd', manners: [nasty], unsteady: [nasty],
    results: [{
      page: pages[1]!, ok: false, shots: [],
      problems: [{ kind: 'check', moment: nasty, message: nasty, expected: nasty, actual: nasty }],
    }],
  })
  assert.doesNotMatch(out, /<img src=https/)
  assert.match(out, /&lt;img src=https/)
})

test('the picture is of the moment with most to see, and the ring is on something that moved', () => {
  const shot = (moment: string) => ({
    moment, polite: `data:,${moment}`, rude: `data:,${moment}`,
    crop: { x: 0, y: 0, width: 200, height: 200 }, rudeCrop: { x: 0, y: 0, width: 200, height: 200 },
  })
  const box = (x: number) => ({ x, y: 100, width: 20, height: 20 })
  const report = (start: string): Report => ({
    embed: 'x.js', browser: 'b', date: 'd', manners: [], unsteady: [],
    results: [{
      page: pages[11]!, ok: false, shots: [shot('start'), shot('panel')],
      problems: [
        { kind: 'changed', moment: 'start', message: start, polite: box(20), rude: box(20) },
        { kind: 'changed', moment: 'panel', message: '5 parts changed: direction ltr → rtl', polite: box(40), rude: box(40) },
        { kind: 'changed', moment: 'panel', message: 'checkbox "Staff" changed: x 100 → 150', polite: box(100), rude: box(150) },
      ],
    }],
  })
  const changed = html(report('button "Go" changed: direction ltr → rtl'))
  assert.match(changed, /src="data:,panel"/)
  assert.doesNotMatch(changed, /src="data:,start"/)
  assert.match(changed, /class="ring"[^>]*left:max\(0px,50\.00% - 8px\)/) // box(100)
  assert.match(changed, /class="ring"[^>]*left:max\(0px,75\.00% - 8px\)/) // box(150)
  assert.match(html(report('button "Go" is off the screen')), /src="data:,start"/)
})

test('--html writes the file', async () => {
  const file = join(dir, 'from-cli.html')
  await new Promise<void>((done) => {
    execFile(process.execPath, [join(root, 'src/cli.ts'), widget('sturdy.js'), '--only', 'dark', '--html', file], () => done())
  })
  assert.ok(existsSync(file))
  assert.match(readFileSync(file, 'utf8'), /sturdy\.js is fine on 1 page/)
})

test('the ring lies over a part that moved to another corner, at the same scale on both sides', async () => {
  const away = folder({ 'away.js': `addEventListener('DOMContentLoaded', () => {
    const b = document.createElement('button')
    b.textContent = 'Chat'
    b.style.cssText = 'position:fixed;box-sizing:border-box;width:100px;height:40px;' +
      (document.dir === 'rtl' ? 'left:30px;top:20px' : 'left:1100px;top:600px')
    document.body.append(b)
  })` })
  const moved = await run(join(away, 'away.js'), { only: ['rtl'] })
  const tab = await browser.newPage()
  await tab.setContent(html(moved))
  for (const width of [390, 1280]) {
    await tab.setViewportSize({ width, height: 800 })
    const seen = await tab.locator('.shot').evaluateAll((shots) => shots.map((shot) => {
      const image = shot.querySelector('img')!.getBoundingClientRect()
      const ring = shot.querySelector('.ring')!.getBoundingClientRect()
      const scale = image.width / 1280
      const at = (value: number) => Math.round(value / scale)
      return {
        scale: Math.round(scale * 1000), top: image.top,
        box: [at(ring.left - image.left), at(ring.top - image.top), at(ring.right - image.left), at(ring.bottom - image.top)],
      }
    }))
    assert.equal(seen[0]!.scale, seen[1]!.scale)
    if (width === 1280) assert.equal(seen[0]!.top, seen[1]!.top)
    const over = ([l, t, r, b]: number[], x: number, y: number) =>
      l! <= x && t! <= y && r! >= x + 100 && b! >= y + 40 && r! - l! < 160 && b! - t! < 100
    assert.ok(over(seen[0]!.box, 1100, 600), String(seen[0]!.box))
    assert.ok(over(seen[1]!.box, 30, 20), String(seen[1]!.box))
  }
  await tab.close()
})

test('at most three problems are open, and the check is one of them', async () => {
  const problem = (message: string) => ({ kind: 'missing' as const, moment: 'start', message })
  const tab = await browser.newPage()
  await tab.setContent(html({
    embed: 'x.js', browser: 'b', date: 'd', manners: [], unsteady: [],
    results: [{
      page: pages[0]!, ok: false, shots: [],
      problems: [...['one', 'two', 'three', 'four'].map(problem), { kind: 'check', moment: 'panel', message: 'could not use: x' }],
    }],
  }))
  assert.deepEqual(await tab.locator('.told > ul > li').allTextContents(), ['one', 'two', 'panel check: could not use: x'])
  assert.equal(await tab.locator('summary').textContent(), 'and 2 more')
  assert.deepEqual(await tab.locator('details li').allTextContents(), ['three', 'four'])
  await tab.close()
})
