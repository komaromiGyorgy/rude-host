import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { PoliteError, run } from '../src/run.ts'
import { button, folder } from './fixtures.ts'

const dir = folder({
  'button.js': button,
  'throws.js': `throw new Error('boom')`,
  'nothing.js': `// shows nothing`,
  'lazy.js': `addEventListener('scroll', () => document.body.append(document.createElement('button')))`,
  'clock.js': `
    addEventListener('DOMContentLoaded', () => {
      const p = document.createElement('p')
      p.setAttribute('style', 'position:fixed;right:24px;bottom:24px;margin:0;width:200px')
      document.body.append(p)
      setInterval(() => { p.textContent = 'Time ' + Math.floor(performance.now()) }, 50)
    })`,
  'inline.js': `
    const box = document.createElement('div')
    box.setAttribute('style', 'all:initial;display:block')
    const b = document.createElement('button')
    b.textContent = 'Book'
    box.append(b)
    document.currentScript.before(box)`,
  'frame.js': `
    addEventListener('DOMContentLoaded', () => {
      const frame = document.createElement('iframe')
      frame.setAttribute('style', 'position:fixed;right:24px;bottom:24px;width:200px;height:80px;border:0')
      frame.srcdoc = '<button>Chat</button>'
      document.body.append(frame)
    })`,
  'throws.check.js': `export default async function check() {\n  const nothing = undefined\n  nothing.click()\n}\n`,
  'syntax.check.js': `export default async function check() {\n  const = 1\n}\n`,
  'wrong.check.js': `import assert from 'node:assert/strict'\nexport default async ({ page }) => {\n  assert.equal(await page.locator('[data-host]#search').evaluate((e) => getComputedStyle(document.documentElement).direction), 'ltr')\n}\n`,
})
const file = (name: string) => join(dir, name)

async function politely(embed: string, options = {}): Promise<string> {
  try {
    await run(file(embed), options)
  } catch (error) {
    assert.ok(error instanceof PoliteError, String(error))
    return error.message
  }
  assert.fail('no PoliteError')
}

test('an embed that throws on the normal page rejects with PoliteError', async () => {
  assert.match(await politely('throws.js'), /throws\.js already fails on a normal page: the script threw: Error: boom/)
})

test('an embed that shows nothing, now or until the user scrolls, is told so once', async () => {
  const hint = 'If it hides from automated browsers, turn that off for the test.'
  assert.equal(await politely('nothing.js'), `nothing.js shows nothing on a normal page. ${hint}`)
  assert.equal(await politely('lazy.js'), `lazy.js shows nothing on a normal page. ${hint}`)
})

test('an embed that nobody can see on the normal page is not fine', async () => {
  const away = folder(placed("'left:-124px;top:-64px'", 'away.js'))
  await assert.rejects(run(join(away, 'away.js')), (error: Error) => {
    assert.ok(error instanceof PoliteError)
    assert.equal(error.message, 'away.js shows nothing inside the window of a normal page: button "Chat" lies outside it.')
    return true
  })
})

test('an unknown page id names the known ones', async () => {
  await assert.rejects(run(file('button.js'), { only: ['nope'] }), /unknown page "nope".*tiny-rem.*old-charset/)
})

test('a check that throws a plain error shows its message and line', async () => {
  const message = await politely('button.js', { check: file('throws.check.js') })
  assert.match(message, /throws\.check\.js line 3: TypeError: Cannot read properties of undefined/)
  assert.doesNotMatch(message, /run\.ts|\n\s+at /)
})

test('a check with a syntax error shows its message and line', async () => {
  await assert.rejects(run(file('button.js'), { check: file('syntax.check.js') }), (error: Error) => {
    assert.match(error.message, /syntax\.check\.js line 2: SyntaxError: /)
    assert.doesNotMatch(error.message, /\n\s+at /)
    return true
  })
})

test('a check that fails only on a rude page is a problem of that page', async () => {
  const report = await run(file('button.js'), { check: file('wrong.check.js'), only: ['rtl', 'tiny-rem'] })
  assert.deepEqual(report.results.map((r) => [r.page.id, r.ok]), [['tiny-rem', true], ['rtl', false]])
  assert.deepEqual(report.results[1]!.problems.filter((p) => p.kind === 'check').map((p) => [p.kind, p.expected, p.actual]), [['check', 'ltr', 'rtl']])
})

test('a check can be an object, and a missing element is named', async () => {
  const report = await run(file('button.js'), {
    only: ['hidden-empties', 'twice'],
    check: { default: async ({ page }) => { await page.getByRole('button', { name: 'Give feedback' }).click() } },
  })
  assert.deepEqual(report.results[0]!.problems, [])
  assert.deepEqual(report.results[1]!.problems.map((p) => p.message), [
    'button "Give feedback" (2) should not be there',
    "could not use: getByRole('button', { name: 'Give feedback' }) matches 2 elements",
  ])
})

test('what the security policy refused is told in plain words', async () => {
  const styled = folder({ 'styled.js': button.replace("document.body.append(b)", "document.body.append(b)\n  b.insertAdjacentHTML('beforeend', '<i>!</i>')") })
  const report = await run(join(styled, 'styled.js'), { only: ['strict-csp'] })
  const refused = report.results[0]!.problems.filter((p) => p.kind === 'refused').map((p) => p.message)
  assert.deepEqual(refused, [
    'the security policy refused an inline style',
    'the security policy refused an HTML string (Trusted Types)',
  ])
})

test('a clock does not break every page, and does not hang the run', async () => {
  const report = await run(file('clock.js'), { only: ['tiny-rem'] })
  assert.deepEqual(report.results[0]!.problems, [])
})

test('an embed that sits in the text of the page is not broken by where the page puts it', async () => {
  const report = await run(file('inline.js'), { only: ['loud-body'] })
  assert.deepEqual(report.results[0]!.problems.map((p) => p.message), [])
  assert.equal(report.results[0]!.shots[0]!.crop.width, report.results[0]!.shots[0]!.rudeCrop.width)
})

test('an embed inside an iframe is looked at', async () => {
  const report = await run(file('frame.js'), { only: ['dark'] })
  assert.equal(report.results[0]!.shots.length, 1)
  assert.ok(report.results[0]!.shots[0]!.crop.x > 900)
})


test('the picture shows the whole box around the parts, not only the parts', async () => {
  const boxed = folder({
    'boxed.js': `addEventListener('DOMContentLoaded', () => {
      const panel = document.createElement('div')
      panel.setAttribute('style', 'position:fixed;left:400px;top:200px;width:300px;height:200px;background:#eee')
      const text = document.createElement('p')
      text.textContent = 'Hello'
      text.setAttribute('style', 'margin:80px 100px;width:50px')
      panel.append(text)
      document.body.append(panel)
    })`,
  })
  const report = await run(join(boxed, 'boxed.js'), { only: ['tiny-rem'] })
  assert.deepEqual(report.results[0]!.shots[0]!.crop, { x: 360, y: 160, width: 380, height: 280 })
})

test('an embed given as a URL of a development server is loaded and looked at', async () => {
  const server = createServer((request, response) => {
    response.writeHead(request.url === '/widget.js' ? 200 : 404, { 'content-type': 'text/javascript' })
    response.end(request.url === '/widget.js' ? button : '')
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/widget.js`
  try {
    const report = await run(url, { only: ['strict-csp', 'tiny-rem'] })
    assert.equal(report.embed, url)
    assert.deepEqual(report.results.map((r) => r.shots.length), [1, 1])
    assert.equal(report.results[0]!.ok, true)
    await assert.rejects(run(url.replace('widget', 'gone')), /the script did not load/)
  } finally {
    server.close()
    server.closeAllConnections()
  }
})

test('--only with no id at all is refused', async () => {
  await assert.rejects(run(file('button.js'), { only: [] }), /names no page/)
})

test('an embed that takes almost three seconds to appear is given the same time on every page', async () => {
  const slow = folder({
    'slow.js': button.replace("addEventListener('DOMContentLoaded', () => {", "addEventListener('load', () => setTimeout(() => {")
      .replace(/\}\)\n$/, '}, 2750))\n'),
  })
  const report = await run(join(slow, 'slow.js'), { only: ['tiny-rem', 'swapped-body'] })
  const [tiny, swapped] = report.results.map((r) => r.problems.map((p) => p.message))
  assert.deepEqual(tiny, [])
  // The swap waits for the embed, so an embed that is added to the body once is lost with it.
  assert.deepEqual(swapped, ['button "Give feedback" is not there'])
})

test('an embed that blocks one page for ever is a problem of that page, not the end of the run', async () => {
  const stuck = folder({ 'stuck.js': `if (document.dir === 'rtl') for (;;);${button}`, 'always.js': 'for (;;);' })
  const report = await run(join(stuck, 'stuck.js'), { only: ['tiny-rem', 'rtl'] })
  assert.deepEqual(report.results.map((r) => r.problems.map((p) => p.message)), [[], ['the page did not finish loading in 10 s']])
  await assert.rejects(run(join(stuck, 'always.js')), (error: Error) => {
    assert.ok(error instanceof PoliteError)
    assert.equal(error.message, 'always.js: the normal page did not finish loading in 10 s.')
    return true
  })
})

test('what the security policy refuses on the normal page too is not held against a rude page', async () => {
  const framed = folder({
    'framed.js': `addEventListener('DOMContentLoaded', () => {
      const frame = document.createElement('iframe')
      frame.style.cssText = 'position:fixed;right:24px;bottom:24px;border:0'
      frame.src = 'https://embed.test/inner.html'
      document.body.append(frame)
    })`,
    'inner.html': `<meta http-equiv="content-security-policy" content="style-src 'self'"><button>Chat</button><p style="color:red">Hi</p>`,
  })
  const report = await run(join(framed, 'framed.js'), { only: ['tiny-rem', 'strict-csp'] })
  assert.deepEqual(report.results[0]!.problems, [])
  // The strict page does refuse the frame itself.
  assert.equal(report.results[1]!.problems[0]!.message, 'the security policy refused a frame from https://embed.test/')
})

test('a click that ran out of time while everything was there is tried once more', async () => {
  const visits = new Map<string, number>()
  const slowOnce = async ({ page }: any) => {
    const size = await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)
    visits.set(size, (visits.get(size) ?? 0) + 1)
    if (size === '10px' && visits.get(size) === 1) await page.getByText('Too slow').click({ timeout: 50 })
  }
  const report = await run(file('button.js'), { only: ['tiny-rem'], check: { default: slowOnce } })
  assert.deepEqual(report.results[0]!.problems, [])
  assert.equal(visits.get('10px'), 2)
  const always = await run(file('button.js'), {
    only: ['tiny-rem'],
    check: { default: async ({ page }) => { if (await page.evaluate(() => innerWidth && getComputedStyle(document.documentElement).fontSize) === '10px') await page.getByText('Never').click({ timeout: 50 }) } },
  })
  assert.deepEqual(always.results[0]!.problems.map((p) => p.message), ["could not use: getByText('Never')"])
})

const placed = (style: string, name: string, text = 'Chat') => ({
  [name]: `addEventListener('DOMContentLoaded', () => {
    const b = document.createElement('button')
    b.textContent = '${text}'
    b.style.cssText = 'position:fixed;box-sizing:border-box;width:100px;height:40px;' + (${style})
    document.body.append(b)
  })`,
})
const home = 'left:1100px;top:600px'

test('when the embed went somewhere else, or is gone, the pictures show the whole window', async () => {
  const dir = folder({
    ...placed(`document.dir === 'rtl' ? 'left:30px;top:20px' : '${home}'`, 'corner.js'),
    ...placed(`document.dir === 'rtl' ? 'display:none' : '${home}'`, 'gone.js'),
  })
  const window = { x: 0, y: 0, width: 1280, height: 720 }
  for (const name of ['corner.js', 'gone.js']) {
    const [shot] = (await run(join(dir, name), { only: ['rtl'] })).results[0]!.shots
    assert.deepEqual([shot!.crop, shot!.rudeCrop], [window, window], name)
  }
})

test('when the embed only grew, both pictures are cut wide enough for it', async () => {
  const dir = folder(placed(`document.dir === 'rtl' ? 'left:1000px;top:600px;width:200px' : '${home}'`, 'grew.js'))
  const [shot] = (await run(join(dir, 'grew.js'), { only: ['rtl'] })).results[0]!.shots
  assert.deepEqual(shot!.crop, { x: 960, y: 560, width: 280, height: 120 })
  assert.deepEqual(shot!.rudeCrop, shot!.crop)
  // Both pictures really have that size (bytes 16 to 24 of a PNG).
  for (const image of [shot!.polite, shot!.rude]) {
    const png = Buffer.from(image.split(',')[1]!, 'base64')
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [280, 120])
  }
})

test('causes come before what they did, whenever they were seen', async () => {
  const dir = folder({ 'styled.js': `addEventListener('DOMContentLoaded', () => {
    const add = (name, left) => {
      const b = document.createElement('button')
      b.textContent = name
      b.style.cssText = 'position:fixed;top:0;left:' + left + 'px;color:' + (document.dir === 'rtl' ? 'red' : 'blue')
      document.body.append(b)
    }
    add('one', 0)
    addEventListener('more', () => { if (document.dir !== 'rtl') add('two', 200) })
  })` })
  const report = await run(join(dir, 'styled.js'), {
    only: ['rtl'],
    check: { default: async ({ page, same }) => {
      await page.evaluate(() => { dispatchEvent(new Event('more')) })
      await same('more')
    } },
  })
  assert.deepEqual(report.results[0]!.problems.map((p) => `${p.moment} ${p.kind}`), ['more missing', 'start changed', 'more changed'])
})

const seen = async (code: string, only: string) => {
  const dir = folder({ 'x.js': `addEventListener('DOMContentLoaded', () => {${code}})` })
  return (await run(join(dir, 'x.js'), { only: [only] })).results[0]!.problems.map((p) => p.message)
}
const text = `const p = document.createElement('p')
  p.textContent = 'What was good?'
  p.style.cssText = 'position:fixed;left:900px;top:300px;margin:0;color:#000;font:16px sans-serif;' + more
  document.body.append(p)`

test('black text without a background of its own is lost on the dark page', async () => {
  assert.deepEqual(await seen(`const more = ''; ${text}`, 'dark'), ['p "What was good?" is there, but it cannot be seen'])
  assert.deepEqual(await seen(`const more = 'background:#fff'; ${text}`, 'dark'), [])
  // The background may also come from an element beside it.
  assert.deepEqual(await seen(`const box = document.createElement('div')
    box.style.cssText = 'position:fixed;left:880px;top:280px;width:200px;height:80px;background:#fff'
    document.body.append(box)
    const more = ''; ${text}`, 'dark'), [])
})

test('a refused style that changes nothing on the screen is not a problem', async () => {
  const tries = `const style = document.createElement('style')
    style.textContent = 'p { box-shadow: 0 0 20px red }'
    document.head.append(style)
    const more = ''; ${text}`
  const adopts = `const sheet = new CSSStyleSheet()
    sheet.replaceSync('p { box-shadow: 0 0 20px red }')
    document.adoptedStyleSheets = [sheet];`
  assert.deepEqual(await seen(tries + ';' + adopts, 'strict-csp'), [])
  assert.deepEqual(await seen(tries, 'strict-csp'), ['the security policy refused an inline style'])
})

test('an embed that speaks the language of the page is not broken by a page that only runs from right to left', async () => {
  const dir = folder(placed(`'${home}'`, 'polyglot.js', "' + (document.documentElement.lang === 'ar' ? 'Marhaba' : 'Hello') + '"))
  assert.deepEqual((await run(join(dir, 'polyglot.js'), { only: ['rtl'] })).results[0]!.problems, [])
})

test('a strict page gives the pasted tags its nonce, as such a site has to, and still refuses the rest', async () => {
  const pasted = (inner: string) => `<style>.x { position: fixed; left: 1100px; top: 600px }</style>
<script>
  const b = document.createElement('button')
  b.className = 'x'
  b.textContent = 'Chat <script>'.slice(0, 4)
  document.body.append(b)
  ${inner}
</script>`
  const dir = folder({ 'fine.html': pasted(''), 'styled.html': pasted("b.setAttribute('style', 'color:red')") })
  const messages = async (name: string) => (await run(join(dir, name), { only: ['strict-csp'] })).results[0]!.problems.map((p) => p.message)
  assert.deepEqual(await messages('fine.html'), [])
  assert.equal((await messages('styled.html'))[0], 'the security policy refused an inline style')
})

test('a check says what to wait for before the first look', async () => {
  const dir = folder({ 'thinks.js': `addEventListener('DOMContentLoaded', () => {
    const p = document.createElement('p')
    p.style.cssText = 'position:fixed;left:900px;top:300px;margin:0'
    p.textContent = 'Verifying...'
    if (document.dir !== 'rtl') document.body.append(p)
    setTimeout(() => { p.textContent = 'Success!' }, Math.random() * 900)
  })` })
  const ready = async ({ page }: any) => { await page.getByText('Success!').waitFor() }
  const report = await run(join(dir, 'thinks.js'), { only: ['tiny-rem', 'rtl'], check: { ready } })
  assert.deepEqual(report.unsteady, [])
  // When what it waits for never comes, the look says what is missing.
  assert.deepEqual(report.results.map((r) => r.problems.map((p) => p.message)), [[], ['p "Success!" is not there']])
  await assert.rejects(run(join(dir, 'thinks.js'), { check: { timeout: 300, ready: async ({ page }) => { await page.getByText('Never').waitFor() } } }), (error: Error) => {
    assert.ok(error instanceof PoliteError)
    assert.equal(error.message, "thinks.js already fails on a normal page: the check: could not use: getByText('Never')")
    return true
  })
})

test('a strict page allows the addresses that customers are told to allow', async () => {
  const dir = folder({ 'framed.js': `addEventListener('DOMContentLoaded', () => {
    const frame = document.createElement('iframe')
    frame.style.cssText = 'position:fixed;right:24px;bottom:24px;border:0'
    frame.src = 'https://frames.example.test/inner'
    document.body.append(frame)
  })` })
  const routes = { 'https://frames.example.test/inner': { body: 'Chat' } }
  const problems = async (allow?: string[]) => (
    await run(join(dir, 'framed.js'), { only: ['strict-csp'], check: { routes, allow } })
  ).results[0]!.problems.map((p) => p.message)
  assert.equal((await problems())[0], 'the security policy refused a frame from https://frames.example.test/')
  assert.deepEqual(await problems(['https://frames.example.test']), [])
})

test('what already differs between two normal pages is not held against a rude one', async () => {
  const dir = folder({ 'changing.js': `addEventListener('DOMContentLoaded', () => {
    const any = () => Math.random().toString(36).replace(/[^a-z]/g, '')
    const add = (text, style) => {
      const p = document.createElement('p')
      p.textContent = text
      p.style.cssText = 'position:fixed;left:900px;margin:0;width:300px;' + style
      document.body.append(p)
    }
    add('Hello ' + any(), 'top:100px')
    // Never the same twice, and never so dark that nobody could read it on the dark page.
    const colour = [120, 0, 0].map((least) => least + Math.floor(Math.random() * 80))
    add('Same words', 'top:200px;font-size:1rem;color:rgb(' + colour + ')')
    add('Steady', 'top:300px')
  })` })
  const report = await run(join(dir, 'changing.js'), { only: ['tiny-rem', 'dark'] })
  const [tiny, dark] = report.results.map((r) => r.problems.map((p) => p.message))
  assert.ok(tiny!.every((message) => !/Hello|color/.test(message)), tiny!.join('\n'))
  assert.ok(tiny!.some((message) => /Same words.*font-size 16px → 10px/.test(message)), 'the rest of the part is still compared')
  // The page gives its light colour to the two parts that have none of their own.
  assert.deepEqual(dark, ['2 parts changed: color rgb(0, 0, 0) → rgb(238, 238, 238)'])
  assert.deepEqual(report.unsteady.map((name) => name.replace(/Hello .*"/, 'Hello"')).sort(), ['p "Hello"', 'p "Same words"'])
})

test('a part that is only sometimes there is neither missing nor extra', async () => {
  const dir = folder({ 'sometimes.js': `addEventListener('DOMContentLoaded', () => {
    const add = (text, left) => {
      const b = document.createElement('button')
      b.textContent = text
      b.style.cssText = 'position:fixed;top:600px;left:' + left + 'px'
      document.body.append(b)
    }
    add('Always', 1100)
  })` })
  // The first normal page is odd, the second is not, and neither is the rude one; then the other way round.
  for (const first of [true, false]) {
    let visits = 0
    const report = await run(join(dir, 'sometimes.js'), {
      only: ['tiny-rem'],
      check: { default: async ({ page, same }) => {
        visits += 1
        if ((visits === 1) === first) await page.evaluate(() => {
          const b = document.createElement('button')
          b.textContent = 'Offer'
          b.style.cssText = 'position:fixed;top:600px;left:900px'
          document.body.append(b)
        })
        await same('later')
      } },
    })
    assert.deepEqual(report.results[0]!.problems.map((p) => p.message), [], `odd first: ${first}`)
    assert.deepEqual(report.unsteady, ['button "Offer"'])
  }
})
