import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import type { Browser, Page } from 'playwright-core'
import { launch } from '../src/open.ts'
import { differ, look } from '../src/look.ts'
import type { Look } from '../src/types.ts'

let browser: Browser
let page: Page
before(async () => {
  browser = await launch()
  page = await browser.newPage({ viewport: { width: 800, height: 600 } })
})
after(() => browser.close())

async function seen(html: string): Promise<Look> {
  await page.goto('about:blank') // no timers left over from the test before
  await page.setContent(`<!doctype html><body data-host style="margin:0">${html}</body>`)
  return look(page)
}

const fixed = 'position:fixed;left:100px;top:100px;box-sizing:border-box;padding:0;border:0'
const button = (style = '', text = 'Give feedback') => `<button style="${fixed};width:142px;height:30px;${style}">${text}</button>`
const messages = async (polite: string, rude: string) =>
  differ(await seen(polite), await seen(rude), 'start').map((p) => p.message)

test('a part is a visible element of the embed with text, or a control, image or svg', async () => {
  const parts = await seen(`
    <h1 data-host>Somebody else's website</h1>
    <div><h2>How was your visit?</h2><p>What was good?</p><div><span>   </span></div>
      <label><input type="checkbox">Staff</label>
      <label for="c">Comment</label><textarea id="c"></textarea>
      <button style="display:none">Hidden</button><button style="visibility:hidden">Hidden</button>
      <div style="opacity:0"><button>Hidden</button></div>
      <img alt="Logo" width="10" height="10"><svg width="10" height="10"><text>x</text></svg>
      <button aria-label="Shut">x</button><button>${'long '.repeat(20)}</button>
    </div>`)
  assert.deepEqual(parts.map((p) => p.name), [
    'heading "How was your visit?"', 'p "What was good?"', 'label "Staff"', 'checkbox "Staff"',
    'label "Comment"', 'textbox "Comment"', 'img "Logo"', 'svg', 'button "Shut"',
    `button "${'long '.repeat(20).slice(0, 40).trim()}"`,
  ])
})

test('a repeated name gets a number, and shadow roots are looked into', async () => {
  await page.setContent('<body data-host><x-a></x-a><x-a></x-a></body>')
  await page.evaluate(() => {
    for (const host of document.querySelectorAll('x-a')) host.attachShadow({ mode: 'open' }).innerHTML = '<button>OK</button>'
  })
  assert.deepEqual((await look(page)).map((p) => p.name), ['button "OK"', 'button "OK" (2)'])
})

test('nothing is reported for two identical looks', async () => {
  assert.deepEqual(await messages(button(), button()), [])
})

test('a part that is not there', async () => {
  assert.deepEqual(await messages(button(), ''), ['button "Give feedback" is not there'])
})

test('a part that should not be there', async () => {
  assert.deepEqual(await messages(button(), button() + button('top:200px')), [
    'button "Give feedback" (2) should not be there',
  ])
})

test('a part that changed', async () => {
  assert.deepEqual(await messages(button('font-size:16px'), button('font-size:10px;width:96px')), [
    'button "Give feedback" changed: font-size 16px → 10px, width 142 → 96',
  ])
})

test('a part that moved out of view', async () => {
  const [problem] = differ(await seen(button()), await seen(button('top:900px')), 'start')
  assert.equal(problem!.message, 'button "Give feedback" is off the screen')
  assert.equal(problem!.kind, 'changed')
  assert.equal(problem!.polite!.y, 100)
})

test('2 px is ignored and 3 px is not', async () => {
  assert.deepEqual(await messages(button(), button('left:102px;height:32px')), [])
  assert.deepEqual(await messages(button(), button('left:103px')), ['button "Give feedback" changed: x 100 → 103'])
})

test('several parts changed in the same way are one problem', async () => {
  const three = (style: string) => `<div style="position:fixed;top:0;left:0;${style}"><p>one</p><p>two</p><p>three</p></div>`
  assert.deepEqual(await messages(three(''), three('color:rgb(200, 0, 0)')), [
    '3 parts changed: color rgb(0, 0, 0) → rgb(200, 0, 0)',
  ])
})

test('a text that came out differently is one change, not a missing and an extra part', async () => {
  assert.deepEqual(await messages(button('', 'Tell us more\u2026'), button('', 'Tell us moreâ€¦')), [
    'button "Tell us more\u2026" changed: text "Tell us more\u2026" → "Tell us moreâ€¦"',
  ])
})

test('a part that scrolls with the page is placed inside its embed, not inside the window', async () => {
  const inline = (above: number) => `<div data-host style="height:${above}px"></div><div><button>Book</button></div>`
  assert.deepEqual(await messages(inline(100), inline(900)), [])
})

test('parts inside an iframe have positions on the main page', async () => {
  const parts = await seen(`<iframe style="position:fixed;left:200px;top:150px;width:300px;height:100px;border:5px solid;padding:10px"
    srcdoc="<body style='margin:0'><button style='position:absolute;left:7px;top:9px'>Inside</button></body>"></iframe>`)
  assert.deepEqual(parts.map((p) => p.name), ['button "Inside"'])
  assert.deepEqual([parts[0]!.box.x, parts[0]!.box.y], [222, 174])
})

test('what is inside a hidden iframe is not there', async () => {
  assert.deepEqual(await seen(`<iframe style="visibility:hidden" srcdoc="<button>Inside</button>"></iframe>`), [])
})

test('a look waits for the embed it expects', async () => {
  await page.setContent(`<body data-host><script data-host>setTimeout(() => {
    const b = document.createElement('button'); b.textContent = 'Late'; document.body.append(b) }, 600)</script></body>`)
  assert.equal((await look(page, { atLeast: 1 })).length, 1)
})

test('an embed that redraws a clock every 50 ms still gets a look', async () => {
  await page.setContent(`<body data-host><p style="position:fixed;top:0;left:0"></p><script data-host>
    setInterval(() => { document.querySelector('p').textContent = 'Time ' + performance.now() }, 50)</script></body>`)
  const started = Date.now()
  const first = await look(page)
  assert.ok(Date.now() - started < 4000)
  assert.equal(first.length, 1)
  await page.waitForTimeout(120)
  assert.deepEqual(differ(first, await look(page), 'start'), [])
})

test('parts that all moved by the same amount are one problem', async () => {
  const three = (place: string) => `<div style="position:fixed;${place}"><p>one</p><p>two</p><p>three</p></div>`
  assert.deepEqual(await messages(three('left:100px;top:100px'), three('left:92px;top:92px')), [
    '3 parts changed: moved 8 px left, 8 px up',
  ])
  assert.deepEqual(await messages(three('left:100px;top:100px'), three('left:100px;top:140px')), [
    '3 parts changed: moved 40 px down',
  ])
})

test('the ring of several parts goes round all of them, and 1 px of rounding does not split them', () => {
  const part = (name: string, x: number, y: number) => ({ name, css: {}, box: { x, y, width: 10, height: 10 } })
  const problems = differ([part('a', 100, 100), part('b', 200, 150)], [part('a', 92, 92), part('b', 192, 143)], 'start')
  assert.deepEqual(problems.map((p) => p.message), ['2 parts changed: moved 8 px left, 8 px up'])
  assert.deepEqual(problems[0]!.polite, { x: 100, y: 100, width: 110, height: 60 })
  assert.deepEqual(problems[0]!.rude, { x: 92, y: 92, width: 110, height: 61 })
})

test('what never stops animating is not reported as changed', async () => {
  const pulse = `<style data-host>@keyframes p { from { opacity: .2; color: red; transform: scale(.8) } to { opacity: 1; color: blue; transform: scale(1.2) } }</style>
    <button style="${fixed};width:100px;height:30px;animation:p .7s linear infinite alternate">Buy</button>`
  const first = await seen(pulse)
  await page.waitForTimeout(230)
  assert.deepEqual(differ(first, await look(page), 'start'), [])
})

test('a direction or an alignment that shows nowhere is not a change', async () => {
  assert.deepEqual(await messages(button(), button('direction:rtl')), [])
  assert.deepEqual(await messages(button('text-align:start'), button('text-align:center')), [
    'button "Give feedback" changed: text-align start → center',
  ])
  const snug = 'position:fixed;left:0;top:0;'
  assert.deepEqual(await messages(`<b style="${snug}">Staff</b>`, `<b style="${snug}text-align:center">Staff</b>`), [])
})

test('a direction that moves the question mark, or the place where typing starts, is a change', async () => {
  const words = 'position:fixed;left:0;top:0;width:300px;text-align:left;'
  assert.deepEqual(await messages(`<p style="${words}">How was it?</p>`, `<p style="${words}direction:rtl">How was it?</p>`), [
    'p "How was it?" changed: direction ltr → rtl',
  ])
  assert.deepEqual(await messages('<input style="position:fixed">', '<input style="position:fixed;direction:rtl">'), [
    'textbox changed: direction ltr → rtl',
  ])
})

const share = (style = '', fill = '#fff', label = 'width:1px;height:1px;overflow:hidden;clip-path:inset(50%)') => `
  <a href="#" style="position:fixed;left:0;top:0;width:32px;height:32px;${style}">
    <svg width="32" height="32"><rect width="32" height="32" fill="${fill}"/></svg>
    <span style="position:absolute;left:0;top:0;${label}">Share</span></a>`

test('how a label looks that nobody can see is not compared, but it has to be there', async () => {
  const loud = 'color:rgb(200, 0, 0);font-size:22px;text-transform:uppercase'
  assert.deepEqual(await messages(share(), share(loud)), [])
  assert.deepEqual(await messages(share(), share('', '#fff', 'display:none')), ['span "Share" is not there'])
  // The same words, for everybody to see.
  assert.deepEqual(await messages(share('', '#fff', ''), share('color:rgb(200, 0, 0)', '#fff', '')), [
    'span "Share" changed: color rgb(0, 0, 238) → rgb(200, 0, 0)',
  ])
})

test('the colour of a drawing is compared where it shows', async () => {
  assert.deepEqual(await messages(share('color:rgb(1, 1, 1)', 'currentColor'), share('color:rgb(200, 0, 0)', 'currentColor')), [
    'svg changed: color rgb(1, 1, 1) → rgb(200, 0, 0)',
  ])
})

test('a page may put an embed that scrolls with it somewhere else, as a whole', async () => {
  const box = (align: string, inner = '') => `<div style="text-align:${align}"><div style="display:inline-block;width:200px;text-align:left;${inner}">
    <b>Success!</b> <a href="#">Help</a></div></div>`
  assert.deepEqual(await messages(box('left'), box('center')), [])
  // But not take it apart.
  const turned = 'display:inline-flex;flex-direction:row-reverse'
  assert.equal((await messages(box('left', 'display:inline-flex'), box('center', turned))).length, 2)
})

test('an embed that mirrors itself where text runs from right to left is right to do so', async () => {
  const chip = (direction: string, words: string, left = 100) => `<div style="position:fixed;left:${left}px;top:100px;display:flex;gap:8px;direction:${direction}">
    <svg width="16" height="16"><rect width="16" height="16"/></svg><b>${words}</b></div>`
  assert.deepEqual(await messages(chip('ltr', 'Report a bug'), chip('rtl', 'Report a bug')), [])
  // But a question mark in front of the question is broken, and so is a move to somewhere else.
  assert.ok((await messages(chip('ltr', 'Found a bug?'), chip('rtl', 'Found a bug?'))).some((line) => /direction ltr → rtl/.test(line)))
  assert.ok((await messages(chip('ltr', 'Report a bug'), chip('rtl', 'Report a bug', 300))).length > 0)
})

test('a look waits for the parts it expects by name, not only for as many', async () => {
  const slow = `<div style="position:fixed;left:0;top:0"><b>Verifying...</b></div>
    <script data-host>setTimeout(() => { document.querySelector('b').textContent = 'Success!' }, 700)</script>`
  await page.setContent(`<body data-host>${slow}</body>`)
  const done = [{ name: 'b "Success!"', css: {}, box: { x: 0, y: 0, width: 9, height: 9 } }]
  assert.deepEqual((await look(page, { expect: done, patience: 3000 })).map((p) => p.name), ['b "Success!"'])
  // It gives up when its patience is over.
  assert.deepEqual((await look(page, { expect: [{ ...done[0]!, name: 'b "Never"' }], patience: 300 })).length, 1)
})

test('a line names at most four changes, and where the part went comes first', async () => {
  const styles = 'color:rgb(1, 1, 1);font-size:20px;letter-spacing:1px;font-weight:700;opacity:.5;width:200px;left:10px'
  assert.deepEqual(await messages(button('font-size:16px'), button(styles)), [
    'button "Give feedback" changed: x 100 → 10, width 142 → 200, color rgb(0, 0, 0) → rgb(1, 1, 1), ' +
    'font-size 16px → 20px and 3 more properties',
  ])
})

test('a fixed part that fell into the page below the window is off the screen', async () => {
  const fallen = '<div data-host style="height:900px"></div><button>Give feedback</button>'
  assert.deepEqual(await messages(button(), fallen), ['button "Give feedback" is off the screen'])
})
