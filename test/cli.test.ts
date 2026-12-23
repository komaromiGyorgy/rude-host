// The real command, run as a process.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { join } from 'node:path'
import { folder, root } from './fixtures.ts'
import { text } from '../src/report/text.ts'
import { pages } from '../src/pages/index.ts'
import type { Report } from '../src/types.ts'

const cli = join(root, 'src/cli.ts')
const widget = (name: string) => join(root, 'examples/feedback', name)
const check = widget('feedback.check.js')
const dir = folder({ 'throws.js': `throw new Error('boom')` })

function command(...args: string[]): Promise<{ code: number; out: string; err: string }> {
  return new Promise((done) => {
    execFile(process.execPath, [cli, ...args], { cwd: root, timeout: 120_000 }, (error, out, err) => {
      done({ code: error ? Number(error.code) : 0, out, err })
    })
  })
}

test('exit 1 and what to do, when something broke', async () => {
  const { code, out, err } = await command(widget('half.js'), '--check', check, '--only', 'shortcuts')
  assert.equal(code, 1, err)
  assert.equal(out, `half.js breaks on 1 of 1 page.

Page shortcuts (shortcuts)
  panel check: expected "It was so-so / fine", got "It wa o-o  fine"
  This page: takes the S and / keys unless the event comes from a text field.
  To survive it: ${pages.find((p) => p.id === 'shortcuts')!.survive}
`)
})

test('exit 0 when the embed is fine everywhere it was tried', async () => {
  const { code, out, err } = await command(widget('sturdy.js'), '--check', check, '--only', 'shortcuts,moving-body')
  assert.equal(code, 0, err)
  assert.equal(out, 'sturdy.js is fine on all 2 pages.\n\nFine on: Page shortcuts, Transformed body.\n')
})

test('without a check file it says that nothing was clicked', async () => {
  const { code, out } = await command(widget('sturdy.js'), '--only', 'dark')
  assert.equal(code, 0)
  assert.match(out, /\nNo --check file, so nothing was clicked or typed\.\n$/)
})

test('exit 2 when the embed fails on the normal page', async () => {
  const { code, out, err } = await command(join(dir, 'throws.js'))
  assert.equal(code, 2)
  assert.equal(out, '')
  assert.equal(err, 'rude-host: throws.js already fails on a normal page: the script threw: Error: boom\n')
})

test('--json prints the report without screenshots', async () => {
  const { code, out } = await command(widget('half.js'), '--check', check, '--only', 'shortcuts,old-prototype', '--json')
  assert.equal(code, 1)
  const report = JSON.parse(out)
  assert.equal(report.embed, 'half.js')
  assert.deepEqual(report.results.map((r: any) => [r.page.id, r.ok]), [['old-prototype', false], ['shortcuts', false]])
  assert.doesNotMatch(out, /data:image|Sam Stephenson/)
})

test('wrong usage is exit 2 with a reason', async () => {
  const none = await command()
  assert.equal(none.code, 2)
  assert.match(none.err, /Usage: rude-host <embed>/)
  const id = await command(widget('half.js'), '--only', 'nope')
  assert.equal(id.code, 2)
  assert.match(id.err, /unknown page "nope"\. Known pages: tiny-rem, .*old-charset/)
  const file = await command('nothing.js')
  assert.equal(file.code, 2)
  assert.equal(file.err, 'rude-host: no such file: nothing.js\n')
  const flag = await command(widget('half.js'), '--jsn')
  assert.equal(flag.code, 2)
  assert.match(flag.err, /--jsn/)
})

test('--list names every page, what it does and where it was seen', async () => {
  const { code, out } = await command('--list')
  assert.equal(code, 0)
  for (const page of pages) {
    assert.ok(out.includes(`${page.id}  ${page.title}\n  ${page.does}\n`), page.id)
    for (const link of page.links) assert.ok(out.includes(link.url), link.url)
  }
  // Every page has a source, except the one that says it has none.
  assert.deepEqual(pages.filter((page) => !page.links.length).map((page) => page.id), ['important-reset'])
  assert.match(out, /important-reset  Important reset\n.*\n  No public example found\.\n/)
  assert.doesNotMatch(out, /\u001b/)
})

test('--rules prints one line per page, ready to paste into a prompt', async () => {
  const { code, out } = await command('--rules')
  assert.equal(code, 0)
  const [first, empty, ...lines] = out.trimEnd().split('\n')
  assert.equal(first, 'This script gets pasted into websites that we do not control. It has to survive these 14 pages:')
  assert.equal(empty, '')
  assert.equal(lines.length, pages.length)
  assert.equal(lines[0], '1. A page that makes 1rem 10 px instead of 16. Use px inside the embed. A shadow root does not protect you from rem.')
  pages.forEach((page, i) => assert.ok(lines[i]!.startsWith(`${i + 1}. A page that `) && lines[i]!.endsWith(page.survive), page.id))
})

test('the rules are word for word the ones that were tested on a model', async () => {
  const { out } = await command('--rules')
  const prompts = await readFile(join(root, 'examples/ai/repair/PROMPTS.md'), 'utf8')
  assert.ok(prompts.includes(out.trimEnd().split('\n').map((line) => `> ${line}`.trimEnd()).join('\n')))
})

test('what was not compared is said', () => {
  const report: Report = { embed: 'x.js', browser: 'b', date: 'd', manners: [], unsteady: ['p "Hello"', 'img'], results: [] }
  assert.match(text(report), /\nNot compared, because two normal pages already differ there: p "Hello", img\.\n/)
})

test('a page shows at most three problems, and always the check', () => {
  const problem = (message: string, kind = 'missing' as const) => ({ kind, moment: 'start', message })
  const report: Report = {
    embed: 'x.js', browser: 'b', date: 'd', manners: ['It leaves 2 new globals on window: a, b.'], unsteady: [],
    results: [{
      page: pages[0]!, ok: false, shots: [],
      problems: [...['one', 'two', 'three', 'four', 'five'].map((m) => problem(m)),
        { kind: 'check', moment: 'panel', message: 'could not use: x' }],
    }],
  }
  const out = text(report)
  assert.match(out, /\n {2}one\n {2}two\n {2}panel check: could not use: x\n {2}and 3 more\n/)
  assert.match(out, /\nIt also changes the page around it:\n {2}It leaves 2 new globals/)
  assert.doesNotMatch(out, /\u001b/)
  assert.match(text(report, true), /\u001b\[/)
})
