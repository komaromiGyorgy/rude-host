import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { join } from 'node:path'
import type { Browser } from 'playwright-core'
import { launch, open, resolveEmbed } from '../src/open.ts'
import { pages, polite } from '../src/pages/index.ts'
import { folder } from './fixtures.ts'

const dir = folder({
  'mark.js': `
    window.runs = (window.runs || 0) + 1
    window.bodyWasNull = document.body === null
    window.firstBody = window.firstBody || document.body
  `,
  'send.js': `
    fetch('https://api.example.test/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rating: 4 }) })
      .then((r) => r.json()).then((j) => { window.answer = j })
  `,
  'closed.js': `
    const host = document.createElement('x-guest')
    document.documentElement.append(host)
    host.attachShadow({ mode: 'closed' }).append('inside')
  `,
  'snippet.html': '<script src="https://embed.test/mark.js" data-key="x"></script>\n',
})

let browser: Browser
before(async () => { browser = await launch() })
after(() => browser.close())

const rude = (id: string) => pages.find((p) => p.id === id)!

async function visit(file: string, id: string, routes = {}) {
  const embed = await resolveEmbed(join(dir, file))
  return open(browser, embed, id === 'polite' ? polite : rude(id), { routes, timeout: 2500 })
}

test('there are 14 pages, in the order of the plan', () => {
  assert.deepEqual(pages.map((p) => p.id), [
    'tiny-rem', 'loud-body', 'important-reset', 'hidden-empties', 'strict-csp', 'old-prototype', 'shortcuts',
    'twice', 'moving-body', 'swapped-body', 'head', 'rtl', 'dark', 'old-charset',
  ])
})

test('the normal page has the host elements and can scroll', async () => {
  const guest = await visit('mark.js', 'polite')
  const found = await guest.page.evaluate(() => ({
    heading: document.querySelector('h1[data-host]')?.textContent,
    line: document.querySelector('p[data-host]')?.textContent,
    search: document.querySelector('#search[data-host]')?.tagName,
    order: document.querySelector('button[data-host]')?.textContent,
    scrolls: document.documentElement.scrollHeight > innerHeight,
    runs: (window as any).runs,
  }))
  assert.deepEqual(found, {
    heading: "Somebody else's website", line: 'Your embed is a guest here.',
    search: 'INPUT', order: 'Order', scrolls: true, runs: 1,
  })
  await guest.close()
})

test('a page is served with its CSS', async () => {
  const guest = await visit('mark.js', 'tiny-rem')
  assert.equal(await guest.page.evaluate(() => getComputedStyle(document.documentElement).fontSize), '10px')
  await guest.close()
})

test('a page is served with its html attributes and charset', async () => {
  const rtl = await visit('mark.js', 'rtl')
  assert.equal(await rtl.page.evaluate(() => document.documentElement.dir), 'rtl')
  assert.equal(await rtl.page.evaluate(() => document.characterSet), 'UTF-8')
  await rtl.close()
  const old = await visit('mark.js', 'old-charset')
  assert.equal(await old.page.evaluate(() => document.characterSet), 'windows-1250')
  await old.close()
})

test('a local script without a charset is read in the encoding of the page', async () => {
  const text = folder({ 'dots.js': "window.dots = 'more\u2026'" })
  const embed = await resolveEmbed(join(text, 'dots.js'))
  const read = async (id: string) => {
    const guest = await open(browser, embed, id === 'polite' ? polite : rude(id), {})
    const value = await guest.page.evaluate(() => (window as any).dots)
    await guest.close()
    return value
  }
  assert.equal(await read('polite'), 'more\u2026')
  assert.notEqual(await read('old-charset'), 'more\u2026')
})

test('a page is served with its header, and what it refuses is collected', async () => {
  const styled = folder({
    'styled.js': `
      addEventListener('DOMContentLoaded', () => {
        const style = document.createElement('style')
        style.textContent = 'p { color: red }'
        document.body.append(style)
        document.body.insertAdjacentHTML('beforeend', '<b>hello</b>')
      })
    `,
  })
  const guest = await open(browser, await resolveEmbed(join(styled, 'styled.js')), rude('strict-csp'), {})
  await guest.page.waitForTimeout(100)
  assert.ok(guest.refused.some((line) => line.includes('style-src')), guest.refused.join('\n'))
  assert.ok(guest.refused.some((line) => line.includes('TrustedHTML')), guest.refused.join('\n'))
  assert.equal(await guest.page.evaluate(() => getComputedStyle(document.querySelector('p')!).color), 'rgb(0, 0, 0)')
  await guest.close()
})

test('twice holds two tags', async () => {
  const guest = await visit('mark.js', 'twice')
  assert.equal(await guest.page.locator('script[src$="mark.js"]').count(), 2)
  assert.equal(await guest.page.evaluate(() => (window as any).runs), 2)
  await guest.close()
})

test('head runs the script before the body exists', async () => {
  const guest = await visit('mark.js', 'head')
  assert.equal(await guest.page.evaluate(() => (window as any).bodyWasNull), true)
  await guest.close()
})

test('swapped-body ends with a different body than it started with', async () => {
  const guest = await visit('mark.js', 'swapped-body')
  assert.equal(await guest.page.evaluate(() => document.body !== (window as any).firstBody), true)
  assert.equal(await guest.page.evaluate(() => (window as any).runs), 1)
  assert.equal(await guest.page.locator('[data-host]#search').count(), 1)
  await guest.close()
})

test('a mocked route answers and lands in sent with parsed json', async () => {
  const guest = await visit('send.js', 'polite', { 'https://api.example.test/': { json: { ok: true } } })
  await guest.page.waitForFunction(() => (window as any).answer)
  assert.deepEqual(await guest.page.evaluate(() => (window as any).answer), { ok: true })
  assert.equal(guest.sent.length, 1)
  assert.equal(guest.sent[0]!.method, 'POST')
  assert.equal(guest.sent[0]!.url, 'https://api.example.test/feedback')
  assert.deepEqual(guest.sent[0]!.json, { rating: 4 })
  await guest.close()
})

test('a strict page lets the script talk to a mocked API', async () => {
  const guest = await visit('send.js', 'strict-csp', { 'https://api.example.test/feedback': { json: { ok: true } } })
  await guest.page.waitForFunction(() => (window as any).answer)
  assert.deepEqual(guest.refused, [])
  await guest.close()
})

test('old-prototype does to arrays what its text says', async () => {
  const guest = await visit('mark.js', 'old-prototype')
  const found = await guest.page.evaluate(() => {
    const list: any = [1, 2, 3]
    return {
      json: JSON.stringify(['a']),
      from: (Array as any).from([1, 2], (n: number) => n * 10).join(),
      entries: list.entries() instanceof Array,
      reduce: list.reduce((a: number, b: number) => a + b) === list,
    }
  })
  assert.deepEqual(found, { json: '"[\\"a\\"]"', from: '1,2', entries: true, reduce: true })
  await guest.close()
})

test('a snippet keeps its attributes', async () => {
  const guest = await visit('snippet.html', 'polite')
  assert.equal(await guest.page.locator('script[src$="mark.js"]').getAttribute('data-key'), 'x')
  assert.equal(await guest.page.evaluate(() => (window as any).runs), 1)
  await guest.close()
})

test('a closed shadow root is open to the tool', async () => {
  const guest = await visit('closed.js', 'polite')
  assert.equal(await guest.page.evaluate(() => document.querySelector('x-guest')!.shadowRoot?.textContent), 'inside')
  await guest.close()
})

test('resolveEmbed says what is wrong with a file it cannot use', async () => {
  await assert.rejects(resolveEmbed(join(dir, 'nothing.js')), /no such file/)
  await assert.rejects(resolveEmbed(join(dir, '../')), /\.js file, a \.html file or a URL/)
})

test('a snippet with letters outside ASCII is saved in the encoding of the page', async () => {
  const words = '\u00c9rt\u00e9kel\u00e9s \u2026 \u65e5'
  const embed = { name: 'x.html', snippet: `<p id="x" title="${words}">${words}</p>` }
  for (const id of ['old-charset', 'dark']) {
    const guest = await open(browser, embed, rude(id), {})
    const [text, title] = await guest.page.locator('#x').evaluate((node: HTMLElement) => [node.textContent, node.title])
    assert.deepEqual([text, title], [words, words], id)
    await guest.close()
  }
})

test('on the page that swaps its body, a snippet that cannot be deferred stays at the end of the body', async () => {
  const embed = { name: 'x.html', snippet: '<script>window.bodyWasNull = document.body === null</script>' }
  const guest = await open(browser, embed, rude('swapped-body'), {})
  assert.equal(await guest.page.evaluate(() => (window as any).bodyWasNull), false)
  await guest.close()
})

test('a closed shadow root that is written in the snippet is open to the tool', async () => {
  const embed = { name: 'x.html', snippet: '<x-w><template shadowrootmode="closed">inside</template></x-w>' }
  const guest = await open(browser, embed, polite, {})
  assert.equal(await guest.page.evaluate(() => document.querySelector('x-w')!.shadowRoot?.textContent), 'inside')
  await guest.close()
})
