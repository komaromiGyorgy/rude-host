// The numbers and the example in the READMEs are the ones that were measured.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { pages, run } from '../src/index.ts'
import { text } from '../src/report/text.ts'
import { folder, root } from './fixtures.ts'

const read = (file: string) => readFileSync(join(root, file), 'utf8')
const json = (file: string) => JSON.parse(read(file))

const readme = read('README.md')
const about = read('examples/ai/README.md')
const { widgets } = json('examples/ai/results.json') as { widgets: Record<string, { broke: string[] | null }> }
const sessions = json('examples/ai/drafts/sessions.json') as Record<string, { usd: number; output_tokens: number; seconds: number }>

/** haiku-with-rules: the drafts haiku-with-rules-1 and so on, in that order. */
const drafts = (group: string) => (
  Object.keys(widgets).filter((name) => name.startsWith(`drafts/${group}-`) && /^\d+$/.test(name.slice(`drafts/${group}-`.length)))
    .map((name) => widgets[name]!.broke)
)
const repairs = (kind: string) => [1, 2, 3].map((n) => widgets[`repair/${kind}-${n}`]!.broke!.length)
const average = (group: string, of: 'usd' | 'output_tokens' | 'seconds') => {
  const all = Object.keys(sessions).filter((name) => name.replace(/-\d+$/, '') === group).map((name) => sessions[name]![of])
  return all.reduce((sum, one) => sum + one, 0) / all.length
}
const row = (text: string, start: string) => {
  const found = text.split('\n').filter((line) => line.startsWith(`| ${start} |`))
  assert.equal(found.length, 1, `one row that starts with "${start}"`)
  return found[0]!.split('|').slice(1, -1).map((cell) => cell.trim())
}

test('the table of drafts says what broke, and what a draft cost', () => {
  for (const [name, group] of [
    ['Haiku 5.5', 'haiku'], ['Haiku 5.5 with the rules', 'haiku-with-rules'], ['Sonnet 5.6', 'sonnet'], ['Opus 5.6', 'opus'],
  ] as const) {
    const [, count, broke, price] = row(readme, name)
    const all = drafts(group)
    const lost = all.filter((one) => !one).length
    const numbers = all.filter((one) => one !== null).map((one) => one.length).sort((a, b) => b - a).join(', ')
    assert.equal(count, String(all.length))
    assert.equal(broke, numbers + (lost === 1 ? ', and one was off the screen even on a normal page' : ''))
    assert.equal(price, `$${average(group, 'usd').toFixed(2)}`)
  }
})

test('with half of the rules, only pages broke whose rule was missing', () => {
  const ids = pages.map((page) => page.id)
  for (const [group, told] of [['haiku-with-odd-rules', 0], ['haiku-with-even-rules', 1]] as const) {
    const all = drafts(group)
    assert.equal(all.length, 5)
    for (const broke of all) {
      assert.ok(broke!.length === 1 || broke!.length === 2, 'one or two pages')
      for (const id of broke!) assert.equal(ids.indexOf(id) % 2, 1 - told, id)
    }
  }
})

test('the longer account has the same numbers', () => {
  const numbers = (group: string) => drafts(group).map((one) => one ? one.length : '-').join(', ')
  for (const [start, group] of [
    ['`haiku-1` to `-6`', 'haiku'], ['`haiku-with-rules`', 'haiku-with-rules'],
    ['`haiku-with-odd-rules`', 'haiku-with-odd-rules'], ['`haiku-with-even-rules`', 'haiku-with-even-rules'],
    ['`sonnet-1` to `-5`', 'sonnet'], ['`opus-1` to `-5`', 'opus'],
  ] as const) {
    assert.equal(row(about, start)[2], numbers(group))
    const titles = new Set(drafts(group).flatMap((one) => one ?? []).map((id) => pages.find((page) => page.id === id)!.title))
    for (const title of titles) assert.ok(row(about, start)[3]!.includes(title.replace(' from 2008', '')), `${group}: ${title}`)
  }
  const measured = about.slice(about.indexOf('| Average of a draft'))
  for (const [name, group] of [
    ['Haiku 5.5', 'haiku'], ['Haiku 5.5 with the rules', 'haiku-with-rules'], ['Sonnet 5.6', 'sonnet'], ['Opus 5.6', 'opus'],
  ] as const) {
    assert.deepEqual(row(measured, name).slice(1), [
      `$${average(group, 'usd').toFixed(3)}`,
      Math.round(average(group, 'output_tokens')).toLocaleString('en-US'),
      `${Math.round(average(group, 'seconds'))} s`,
    ])
  }
  const kinds = { without: 'the task to find and fix what would break', advice: 'the same task and the rules', with: 'rude-host to run, and no rules' }
  for (const [kind, start] of Object.entries(kinds)) {
    assert.deepEqual(row(about, start).slice(1), [repairs(kind).join(', '), `\`${kind}-1\` to \`-3\``])
  }
})

test('the picture of the shipped embeds is described with the numbers behind it', () => {
  const { pages: tried, embeds } = json('examples/shipped/results.json') as { pages: string[]; embeds: Record<string, { broke: string[] }> }
  const count = (id: string) => embeds[id]!.broke.length
  const alt = readme.slice(readme.indexOf('!['), readme.indexOf('](docs/shipped.png)'))
  assert.ok(alt.includes(`stand on ${tried.length} pages`))
  assert.ok(alt.includes(`Sentry's feedback button breaks on ${count('sentry')} of them`))
  assert.deepEqual(['calendly', 'docsearch', 'turnstile', 'addtoany', 'n8n'].map(count), [3, 3, 3, 3, 3])
  assert.ok(alt.includes('break on 3 each'))
  assert.ok(alt.includes(`Haiku's first draft on ${count('haiku')}`))
  assert.equal(count('haiku-with-rules'), 0)
})

test('every page is in the table, in the words of the tool', () => {
  for (const page of pages) assert.equal(row(readme, page.title)[1], page.does)
})

test('the finding in the README is what the terminal says, and half.js breaks where it says', async () => {
  const report = await run(join(root, 'examples/feedback/half.js'), { check: join(root, 'examples/feedback/feedback.check.js') })
  const [, shown] = /^( *)```\n(.*?)^ *```$/ms.exec(readme.slice(readme.indexOf('**Read what broke.**')))!.slice(1)
  // The README breaks the long line, as a terminal would.
  const flat = (said: string) => said.replace(/\s+/g, ' ').trim()
  assert.ok(flat(text(report)).includes(flat(shown!)), shown)
  const broken = report.results.filter((result) => !result.ok).length
  assert.ok(readme.includes(`It still breaks on ${broken} of the ${pages.length}.`))
})

test('the check file in the README works', async () => {
  const code = /```js\n(\/\/ widget\.check\.mjs\n.*?)```/s.exec(readme)![1]!
  const check = join(folder({ 'widget.check.mjs': code }), 'widget.check.mjs')
  const broken = async (name: string) => (
    (await run(join(root, 'examples/feedback', name), { check, only: ['shortcuts'] })).results.filter((result) => !result.ok).length
  )
  assert.equal(await broken('sturdy.js'), 0)
  assert.equal(await broken('half.js'), 1)
})
