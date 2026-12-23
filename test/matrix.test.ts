// The three example widgets on all 14 pages.
import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { join } from 'node:path'
import { run } from '../src/run.ts'
import { pages } from '../src/pages/index.ts'
import type { PageResult, Report } from '../src/types.ts'
import { root } from './fixtures.ts'

const widget = (name: string) => join(root, 'examples/feedback', name)
const check = widget('feedback.check.js')
let sturdy: Report
let fragile: Report
let half: Report

const broken = (report: Report) => report.results.filter((r) => !r.ok).map((r) => r.page.id)
const told = (result: PageResult) => result.problems.map((p) => p.message).join('\n  ')
const on = (report: Report, id: string) => report.results.find((r) => r.page.id === id)!

before(async () => {
  sturdy = await run(widget('sturdy.js'), { check })
  fragile = await run(widget('fragile.js'), { check })
  half = await run(widget('half.js'), { check })
  for (const report of [fragile, half]) {
    console.log(`${report.embed}\n` + report.results.filter((r) => !r.ok)
      .map((r) => `- ${r.page.id}\n  ${told(r)}`).join('\n'))
  }
  console.log('page             sturdy  fragile  half')
  for (const { id } of pages) {
    const mark = (report: Report) => on(report, id).ok ? 'ok    ' : 'broken'
    console.log(`${id.padEnd(16)} ${mark(sturdy)}  ${mark(fragile)}   ${mark(half)}`)
  }
})

test('sturdy.js has no problem on any page, and no manners', () => {
  assert.deepEqual(sturdy.results.filter((r) => !r.ok).map((r) => `${r.page.id}: ${told(r)}`), [])
  assert.equal(sturdy.results.length, 14)
  assert.deepEqual(sturdy.manners, [])
})

test('every rude page breaks fragile.js or half.js', () => {
  const found = new Set([...broken(fragile), ...broken(half)])
  assert.deepEqual(pages.map((p) => p.id).filter((id) => !found.has(id)), [])
})

test('half.js breaks where the plan says it does', () => {
  for (const id of ['hidden-empties', 'strict-csp', 'shortcuts', 'loud-body', 'rtl', 'swapped-body']) {
    assert.ok(broken(half).includes(id), id)
  }
})

test('on the page with shortcuts, half.js loses the letters', () => {
  const problem = on(half, 'shortcuts').problems.find((p) => p.kind === 'check')!
  assert.equal(problem.expected, 'It was so-so / fine')
  assert.equal(problem.actual, 'It wa o-o  fine')
  assert.equal(problem.moment, 'panel')
  assert.equal(problem.message, 'expected "It was so-so / fine", got "It wa o-o  fine"')
})

test('fragile.js has bad manners and half.js has none', () => {
  assert.ok(fragile.manners.some((line) => line.includes('new globals')), fragile.manners.join('\n'))
  assert.ok(fragile.manners.some((line) => line.includes('button "Order"')), fragile.manners.join('\n'))
  assert.deepEqual(half.manners, [])
})

test('every page has a picture of each moment it reached', () => {
  for (const result of half.results) {
    assert.ok(result.shots.length >= 1, result.page.id)
    assert.match(result.shots[0]!.rude, /^data:image\/png;base64,/)
    assert.equal(result.shots[0]!.crop.width, result.shots[0]!.rudeCrop.width)
  }
})
