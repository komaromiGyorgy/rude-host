import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import type { Browser, Page } from 'playwright-core'
import { differ, look, pair } from './look.ts'
import { launch, open, resolveEmbed, Stuck } from './open.ts'
import type { Embed, Guest } from './open.ts'
import { pages, polite } from './pages/index.ts'
import type { Box, CheckModule, Look, Part, Problem, PageResult, Report, RudePage, Shot } from './types.ts'

/** The embed already fails on the normal page, so the other pages would tell nothing. */
export class PoliteError extends Error {}

export interface RunOptions { check?: string | CheckModule; only?: string[] }

/** How long one page may take, however busy the embed keeps it. */
const PAGE_LIMIT = 60_000
const AT_A_TIME = 3
const MARGIN = 40
const WINDOW: Box = { x: 0, y: 0, width: 1280, height: 720 }

interface Check { module: CheckModule; file?: string }
interface Baseline {
  look: Look; crop: Box
  full: boolean // the embed is longer than the window: `image` is the crop, not the window
  image: string
  took: number // ms the normal page needed to show this
}
/** What the normal page showed at each moment, and what a security policy refused there: an iframe may have its own. */
interface Normal { moments: Map<string, Baseline>; refused: Set<string>; desk: Page }

export async function run(arg: string, options: RunOptions = {}): Promise<Report> {
  const known = pages.map((page) => page.id)
  const unknown = options.only?.find((id) => !known.includes(id))
  if (options.only && !options.only.length) throw new Error('--only names no page')
  if (unknown !== undefined) throw new Error(`unknown page "${unknown}". Known pages: ${known.join(', ')}`)
  const chosen = options.only ? pages.filter((page) => options.only!.includes(page.id)) : pages

  const embed = await resolveEmbed(arg)
  const check = await loadCheck(options.check)
  const browser = await launch()
  try {
    const baselines = await normal(browser, embed, check)
    const manners = await mannersOf(browser, embed, check)
    const results = new Array<PageResult>(chosen.length)
    let next = 0
    const worker = async () => {
      while (next < chosen.length) {
        const index = next++
        results[index] = await rudely(browser, embed, chosen[index]!, check, baselines)
      }
    }
    await Promise.all(Array.from({ length: AT_A_TIME }, worker))
    return {
      embed: embed.name,
      browser: `Chromium ${browser.version()}`,
      date: new Date().toLocaleDateString('sv-SE'),
      results,
      manners,
    }
  } finally {
    await browser.close()
  }
}

async function loadCheck(check: RunOptions['check']): Promise<Check> {
  if (typeof check !== 'string') return { module: check ?? {} }
  const file = resolve(check)
  if (!existsSync(file)) throw new Error(`no such file: ${check}`)
  let module: CheckModule
  try {
    module = await import(pathToFileURL(file).href)
  } catch (error) {
    throw new Error(describeImport(error as Error, file))
  }
  if (module.default !== undefined && typeof module.default !== 'function') {
    throw new Error(`${basename(file)}: the default export is not a function`)
  }
  return { module, file }
}

function lineIn(stack: string | undefined, file: string): string | undefined {
  const url = pathToFileURL(file).href
  for (const line of (stack ?? '').split('\n')) {
    for (const name of [url, file]) {
      const at = line.indexOf(`${name}:`)
      if (at !== -1) return /^\d+/.exec(line.slice(at + name.length + 1))?.[0]
    }
  }
  return undefined
}

function describeImport(error: Error, file: string): string {
  let line = lineIn(error.stack, file)
  if (error.name === 'SyntaxError') {
    // import() does not say where. node --check does.
    try {
      execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' })
    } catch (failure) {
      line = lineIn(String((failure as { stderr: Buffer }).stderr), file) ?? line
    }
  }
  return `${basename(file)}${line ? ` line ${line}` : ''}: ${error.name}: ${error.message.split('\n')[0]}`
}

const plain = (value: unknown): string =>
  typeof value === 'string' ? value : JSON.stringify(value) ?? String(value)

/** What went wrong in the check function, without the stack of this tool. */
function checkProblem(error: unknown, moment: string, check: Check): Problem {
  const problem: Problem = { kind: 'check', moment, message: '' }
  const { name, message, stack } = error instanceof Error ? error : new Error(String(error))
  // Colour codes from Playwright.
  const clean = message.replace(/\u001b\[[0-9;]*m/g, '')
  const first = clean.split('\n')[0]!

  if (name === 'AssertionError') {
    const { actual, expected, operator, generatedMessage } = error as import('node:assert').AssertionError
    if (operator && /equal/i.test(operator) && !isDeepStrictEqual(actual, expected)) {
      problem.expected = plain(expected)
      problem.actual = plain(actual)
      const quoted = (value: unknown, text: string) => typeof value === 'string' ? `"${text}"` : text
      problem.message = `expected ${quoted(expected, problem.expected)}, got ${quoted(actual, problem.actual)}`
      if (!generatedMessage) problem.message = `${first}: ${problem.message}`
    } else {
      problem.message = first
    }
    return problem
  }

  const strict = /strict mode violation: (.+) resolved to (\d+) elements/.exec(clean)
  if (strict) {
    problem.message = `could not use: ${strict[1]} matches ${strict[2]} elements`
    return problem
  }
  if (name === 'TimeoutError') {
    problem.late = true
    const wanted = /waiting for ((?:getBy|locator\().+?)(?: to be \w+)?$/m.exec(clean)?.[1]
    problem.message = wanted ? `could not use: ${wanted}` : `timed out: ${first}`
    return problem
  }

  const line = check.file ? lineIn(stack, check.file) : undefined
  problem.message = `${line ? `line ${line}: ` : ''}${name}: ${first}`
  return problem
}

function deadline<T>(work: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Stuck(`the page did not finish in ${PAGE_LIMIT / 1000} s`)), PAGE_LIMIT)
  })
  return Promise.race([work, late]).finally(() => clearTimeout(timer))
}

/** Runs the check on an open page. Returns what it threw, if anything, and the last moment it named. */
async function follow(guest: Guest, check: Check, same: (moment: string) => Promise<void>) {
  let moment = 'start'
  const named = async (name: string) => {
    moment = name
    await same(name)
  }
  const sent = async (urlPart: string) => {
    const matching = () => guest.sent.filter((request) => request.url.includes(urlPart))
    const until = Date.now() + (check.module.timeout ?? 2500)
    while (!matching().length && Date.now() < until) await guest.page.waitForTimeout(25)
    return matching()
  }
  try {
    await named('start')
    await check.module.default?.({ page: guest.page, same: named, sent })
  } catch (error) {
    return { moment, error }
  }
  return { moment, error: undefined }
}

const visit = (browser: Browser, embed: Embed, page: RudePage, check: Check, swapAfter?: number) =>
  open(browser, embed, page, { routes: check.module.routes, timeout: check.module.timeout, swapAfter })

/** The crop: where the embed is, plus a margin. */
function cropOf(parts: Look, window: Box): { crop: Box; full: boolean } {
  const shown = parts.filter((part) => !part.off)
  if (!shown.length) return { crop: window, full: false }
  const boxes = shown.flatMap((part) => part.surface ? [part.box, part.surface] : [part.box])
  const left = Math.min(...boxes.map((b) => b.x)) - MARGIN
  const top = Math.min(...boxes.map((b) => b.y)) - MARGIN
  const right = Math.max(...boxes.map((b) => b.x + b.width)) + MARGIN
  const bottom = Math.max(...boxes.map((b) => b.y + b.height)) + MARGIN
  // Something that scrolls with the page may be further down than the window is high.
  const full = shown.every((part) => part.flow) && bottom > window.height
  const x = Math.max(0, left)
  const y = Math.max(0, top)
  const width = Math.min(right, window.width) - x
  const height = (full ? bottom : Math.min(bottom, window.height)) - y
  return { crop: { x, y, width, height }, full }
}

/** For an embed that scrolls with the page: follow it to where this page has put it. */
function follows(baseline: Baseline, now: Look): Box {
  for (const before of baseline.look) {
    const after = before.flow && now.find((part) => part.name === before.name && part.flow)
    if (!after) continue
    const x = baseline.crop.x + (after.box.x - after.flow!.x) - (before.box.x - before.flow!.x)
    const y = baseline.crop.y + (after.box.y - after.flow!.y) - (before.box.y - before.flow!.y)
    return { ...baseline.crop, x: Math.max(0, x), y: Math.max(0, y) }
  }
  return baseline.crop
}

/** What to show of both pages: as much as is needed to see where the embed is on each. */
function views(baseline: Baseline, now: Look): { crop: Box; rudeCrop: Box; full: boolean } {
  const { crop } = baseline
  const rudeCrop = follows(baseline, now)
  const bottom = rudeCrop.y + rudeCrop.height
  if (baseline.full || (rudeCrop !== crop && bottom > WINDOW.height)) return { crop, rudeCrop, full: true }

  const everything = { crop: WINDOW, rudeCrop: WINDOW, full: false }
  const inside = ({ box }: Part) => {
    const [x, y] = [box.x + box.width / 2 - rudeCrop.x, box.y + box.height / 2 - rudeCrop.y]
    return x >= 0 && y >= 0 && x <= rudeCrop.width && y <= rudeCrop.height
  }
  const shown = now.filter((part) => !part.off && !part.below)
  if (shown.filter(inside).length * 2 <= shown.length) return everything

  // It may have grown. Both pictures get the same extra on each side, as far as the window goes.
  const wanted = cropOf(shown, WINDOW).crop
  const extra = (side: (box: Box) => number, room: (box: Box) => number) =>
    Math.max(0, Math.min(side(rudeCrop) - side(wanted), room(crop), room(rudeCrop)))
  const left = extra((b) => b.x, (b) => b.x)
  const top = extra((b) => b.y, (b) => b.y)
  const right = extra((b) => -b.x - b.width, (b) => WINDOW.width - b.x - b.width)
  const below = extra((b) => -b.y - b.height, (b) => WINDOW.height - b.y - b.height)
  const grown = (b: Box): Box => ({ x: b.x - left, y: b.y - top, width: b.width + left + right, height: b.height + top + below })
  return { crop: grown(crop), rudeCrop: grown(rudeCrop), full: false }
}

/** Cuts a box out of a picture. */
const cut = (desk: Page, image: string, box: Box): Promise<string> =>
  desk.evaluate(async ([source, { x, y, width, height }]) => {
    const picture = new Image()
    picture.src = source
    await picture.decode()
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    canvas.getContext('2d')!.drawImage(picture, -x, -y)
    return canvas.toDataURL('image/png')
  }, [image, box] as const)

/** For each box, the contrast between its lightest and its darkest pixel: 1 for an even surface, 21 for black on white. */
const contrasts = (desk: Page, image: string, boxes: Box[]): Promise<number[]> =>
  desk.evaluate(async ([source, places]) => {
    const picture = new Image()
    picture.src = source
    await picture.decode()
    const canvas = document.createElement('canvas')
    canvas.width = picture.width
    canvas.height = picture.height
    const context = canvas.getContext('2d', { willReadFrequently: true })!
    context.drawImage(picture, 0, 0)
    const linear = (value: number) => value <= 10 ? value / 3294 : ((value / 255 + 0.055) / 1.055) ** 2.4
    return places.map(({ x, y, width, height }) => {
      const { data } = context.getImageData(x, y, Math.max(1, width), Math.max(1, height))
      let [least, most] = [1, 0]
      for (let i = 0; i < data.length; i += 4) {
        const light = 0.2126 * linear(data[i]!) + 0.7152 * linear(data[i + 1]!) + 0.0722 * linear(data[i + 2]!)
        least = Math.min(least, light)
        most = Math.max(most, light)
      }
      return (most + 0.05) / (least + 0.05)
    })
  }, [image, boxes] as const)

/** Texts that can be read on the normal page, and here have the colour of what is around them, or are covered or cut away. */
async function unseen(desk: Page, before: Baseline, now: Look, image: string, moment: string): Promise<Problem[]> {
  const inWindow = (box: Box | undefined) =>
    box && box.x >= 0 && box.y >= 0 && box.x + box.width <= WINDOW.width && box.y + box.height <= WINDOW.height
  const pairs = pair(before.look, now).pairs.filter(([a, b]) => !a.moving && !b.moving && inWindow(a.words) && inWindow(b.words))
  if (!pairs.length) return []
  const was = await contrasts(desk, before.image, pairs.map(([a]) => a.words!))
  const is = await contrasts(desk, image, pairs.map(([, b]) => b.words!))
  return pairs.filter((_, i) => was[i]! >= 3 && is[i]! < 1.5).map(([a, b]) => (
    { kind: 'missing', moment, message: `${a.name} is there, but it cannot be seen`, polite: a.box, rude: b.box }
  ))
}

async function picture(page: Page, crop: Box, full: boolean): Promise<string> {
  let clip = crop
  if (full) {
    const size = await page.evaluate(() => ({
      x: scrollX, y: scrollY,
      width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight,
    }))
    clip = {
      ...crop,
      x: Math.min(crop.x + size.x, Math.max(0, size.width - crop.width)),
      y: Math.min(crop.y + size.y, Math.max(0, size.height - crop.height)),
    }
  } else {
    clip = {
      ...crop,
      x: Math.min(crop.x, WINDOW.width - crop.width),
      y: Math.min(crop.y, WINDOW.height - crop.height),
    }
  }
  // caret "initial": hiding it would add a style, which a strict page refuses and counts against the embed.
  const png = await page.screenshot({ clip, fullPage: full, caret: 'initial', timeout: 15_000 })
  return `data:image/png;base64,${png.toString('base64')}`
}

async function normal(browser: Browser, embed: Embed, check: Check): Promise<Normal> {
  const baselines = new Map<string, Baseline>()
  let open: Guest | undefined
  try {
    const guest = open = await visit(browser, embed, polite, check)
    const { moment, error } = await deadline(follow(guest, check, async (name) => {
      const started = Date.now()
      const parts = await look(guest.page, { atLeast: name === 'start' ? 1 : 0 })
      const took = Date.now() - started
      const { crop, full } = cropOf(parts, WINDOW)
      if (name === 'start' && !parts.length) throw new Nothing()
      baselines.set(name, { look: parts, crop, full, took, image: await picture(guest.page, full ? crop : WINDOW, full) })
    }))
    const failed = `${embed.name} already fails on a normal page: `
    if (guest.errors.length) throw new PoliteError(failed + tellError(guest.errors[0]!))
    if (error instanceof Nothing) throw new PoliteError(`${embed.name} shows nothing on a normal page.`)
    if (error !== undefined) {
      const { message } = checkProblem(error, moment, check)
      const where = check.file ? basename(check.file) : 'the check'
      throw new PoliteError(`${failed}${where}${message.startsWith('line ') ? ' ' : ': '}${message}`)
    }
    return { moments: baselines, refused: new Set(guest.refused.map(tellRefused)), desk: await browser.newPage() }
  } catch (error) {
    if (error instanceof Stuck) throw new PoliteError(`${embed.name}: ${error.message.replace('the page', 'the normal page')}.`)
    throw error
  } finally {
    await open?.close()
  }
}

class Nothing extends Error {}

const tellError = (error: string) =>
  (error.startsWith('the script did not load') ? error : `the script threw: ${error.split('\n')[0]!.replace(/^Uncaught /, '')}`).slice(0, 200)

const REFUSED: Record<string, string> = {
  'style-src': 'a stylesheet', 'script-src': 'a script', 'connect-src': 'a connection', 'img-src': 'an image',
  'font-src': 'a font', 'frame-src': 'a frame', 'default-src': 'something', 'media-src': 'a media file',
}

/** The browser's console line in plain words. */
function tellRefused(line: string): string {
  const refused = 'the security policy refused '
  if (/TrustedHTML|TrustedScript/.test(line)) return `${refused}an HTML string (Trusted Types)`
  const directive = /directive:?\s+['"]+([a-z-]+)/.exec(line)?.[1]?.replace(/-(elem|attr)$/, '')
  if (!directive) return line.split('\n')[0]!.slice(0, 200)
  if (/inline style/i.test(line)) return `${refused}an inline style`
  if (/inline (script|event handler)/i.test(line)) return `${refused}an inline script`
  // The address comes before the directive; after it the browser quotes the policy.
  const url = /(?:https?|wss?|data|blob):[^'"\s]*/.exec(line.slice(0, line.indexOf('directive')))?.[0]
  // A frame without a rule of its own is refused by default-src.
  const thing = /^(Framing|Refused to frame)\b/.test(line) ? 'a frame' : REFUSED[directive] ?? `something (${directive})`
  return refused + thing + (url ? ` ${directive === 'connect-src' ? 'to' : 'from'} ${url.slice(0, 80)}` : '')
}

function counted(lines: string[]): string[] {
  const times = new Map<string, number>()
  for (const line of lines) times.set(line, (times.get(line) ?? 0) + 1)
  return [...times].map(([line, n]) => n === 1 ? line : `${line} (${n} times)`)
}

/** Ran out of time although nothing was missing. That can also be a busy machine. */
const doubtful = ({ problems }: PageResult) =>
  problems.some((problem) => problem.late) && !problems.some((problem) => problem.kind === 'missing')

async function rudely(...visit: Parameters<typeof once>): Promise<PageResult> {
  const result = await once(...visit)
  return doubtful(result) ? once(...visit) : result
}

async function once(
  browser: Browser, embed: Embed, page: RudePage, check: Check, normal: Normal,
): Promise<PageResult> {
  const baselines = normal.moments
  const seen: Problem[] = []
  const failed: Problem[] = []
  const shots: Shot[] = []
  let alike = true // every picture is the same as on the normal page
  let guest: Guest | undefined
  let moment = 'start'
  try {
    // Swap the body only once the embed has had the time it needs to show up.
    const open = await visit(browser, embed, page, check, baselines.get('start')!.took + 300)
    guest = open
    const outcome = await deadline(follow(open, check, async (name) => {
      const baseline = baselines.get(name)
      if (!baseline) throw new Error(`the normal page never reached same('${name}')`)
      // A rude page gets the time the normal page needed, and some more.
      const parts = await look(open.page, { atLeast: baseline.look.length, patience: baseline.took + 1500 })
      seen.push(...differ(baseline.look, parts, name))
      const { crop, rudeCrop, full } = views(baseline, parts)
      const image = await picture(open.page, full ? rudeCrop : WINDOW, full)
      if (!full) seen.push(...await unseen(normal.desk, baseline, parts, image, name))
      if (image !== baseline.image) alike = false
      shots.push({
        moment: name, crop, rudeCrop,
        polite: baseline.full ? baseline.image : await cut(normal.desk, baseline.image, crop),
        rude: full ? image : await cut(normal.desk, image, rudeCrop),
      })
    }))
    moment = outcome.moment
    if (outcome.error !== undefined) failed.push(checkProblem(outcome.error, moment, check))
  } catch (error) {
    if (!(error instanceof Stuck)) throw error
    failed.push({ kind: 'error', moment, message: error.message })
  } finally {
    await guest?.close()
  }

  // Causes first, then what is gone, then what changed, then what a visitor could no longer do.
  const rank = ({ kind, message }: Problem) => kind === 'missing' || message.endsWith('is off the screen') ? 0 : 1
  seen.sort((a, b) => rank(a) - rank(b))
  const refused: Problem[] = counted((guest?.refused ?? []).map(tellRefused).filter((line) => !normal.refused.has(line)))
    .map((message) => ({ kind: 'refused', moment: 'start', message }))
  // An embed may try a style and have another way when it is refused. Then nothing broke.
  const harmless = alike && !failed.length && shots.length === baselines.size
  const causes = refused.filter(({ message }) => !(harmless && /refused (an inline style|a stylesheet)/.test(message)))
  const errors: Problem[] = counted((guest?.errors ?? []).filter((e) => !/TrustedHTML|TrustedScript/.test(e)).map(tellError))
    .map((message) => ({ kind: 'error', moment: 'start', message }))
  const problems = [...causes, ...errors, ...seen, ...failed]
  return { page, ok: problems.length === 0, problems, shots }
}

interface Surroundings { globals: string[]; host: { name: string; values: Record<string, string> }[] }

// Runs in the page: the host's own elements, and the names on window.
function surroundings(): Surroundings {
  const styles = [
    'display', 'position', 'visibility', 'overflow', 'box-sizing', 'margin', 'padding', 'border', 'border-radius',
    'color', 'background-color', 'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing',
    'text-transform', 'text-align', 'direction', 'cursor',
  ]
  const host: Surroundings['host'] = []
  const elements = document.querySelectorAll('html, [data-host]')
  for (let i = 0; i < elements.length; i++) {
    const element = elements[i]!
    const tag = element.localName
    const whole = tag === 'html' || tag === 'body'
    const computed = getComputedStyle(element)
    const values: Record<string, string> = {}
    for (let s = 0; s < styles.length; s++) values[styles[s]!] = computed.getPropertyValue(styles[s]!)
    for (let a = 0; a < element.attributes.length; a++) {
      const attribute = element.attributes[a]!
      values[`attribute ${attribute.name}`] = attribute.value
    }
    if (!whole) {
      const rect = element.getBoundingClientRect()
      values['x'] = String(Math.round(rect.x + scrollX))
      values['y'] = String(Math.round(rect.y + scrollY))
      values['width'] = String(Math.round(rect.width))
      values['height'] = String(Math.round(rect.height))
    }
    const label = tag === 'input' ? 'search field' : tag === 'button' ? `button "${element.textContent}"` : tag
    host.push({ name: whole ? tag : label, values })
  }
  return { globals: Object.getOwnPropertyNames(window), host }
}

const some = (items: string[], most: number) =>
  items.slice(0, most).join(', ') + (items.length > most ? ` and ${items.length - most} more` : '')

async function mannersOf(browser: Browser, embed: Embed, check: Check): Promise<string[]> {
  const around = async (snippet: string) => {
    const guest = await visit(browser, { ...embed, snippet }, polite, check)
    try {
      await look(guest.page, { atLeast: snippet ? 1 : 0 })
      return await guest.page.evaluate(surroundings)
    } finally {
      await guest.close()
    }
  }
  const without = await around('')
  const with_ = await around(embed.snippet)
  const lines: string[] = []

  const globals = with_.globals.filter((name) => !without.globals.includes(name) && !/^\d+$/.test(name))
  if (globals.length > 1) lines.push(`It leaves ${globals.length} new globals on window: ${some(globals, 6)}.`)

  for (const { name, values } of without.host) {
    const after = with_.host.find((element) => element.name === name)
    if (!after) {
      lines.push(`It removes or renames the page's ${name}.`)
      continue
    }
    const changes: string[] = []
    for (const key of new Set([...Object.keys(values), ...Object.keys(after.values)])) {
      const [from, to] = [values[key] ?? 'none', after.values[key] ?? 'none']
      const sized = ['x', 'y', 'width', 'height'].includes(key)
      if (from !== to && !(sized && Math.abs(Number(from) - Number(to)) <= 2)) changes.push(`${key} ${from} → ${to}`)
    }
    if (changes.length) lines.push(`It changes the page's own ${name}: ${some(changes, 4)}.`)
  }
  return lines
}
