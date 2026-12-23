// Puts the embed on the normal page, then on every rude one, and compares.
import { basename } from 'node:path'
import type { Browser, Page } from 'playwright-core'
import { checkProblem, follow, loadCheck, visit } from './check.ts'
import type { Check } from './check.ts'
import { agreed, differ, look } from './look.ts'
import { around, mannersOf } from './manners.ts'
import type { Surroundings } from './manners.ts'
import { launch, resolveEmbed, Stuck } from './open.ts'
import type { Embed, Guest } from './open.ts'
import { pages, polite } from './pages/index.ts'
import { cropOf, cut, picture, unseen, views, WINDOW } from './picture.ts'
import type { Baseline } from './picture.ts'
import type { CheckModule, PageResult, Problem, Report, RudePage, Shot } from './types.ts'
import { counted, tellError, tellRefused } from './words.ts'

/** The embed already fails on the normal page, so the other pages would tell nothing. */
export class PoliteError extends Error {}

export interface RunOptions { check?: string | CheckModule; only?: string[] }

/** How long one page may take, however busy the embed keeps it. */
const PAGE_LIMIT = 60_000
const AT_A_TIME = 3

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
    const { surroundings, unsteady } = await again(browser, embed, check, baselines)
    const manners = await mannersOf(browser, embed, check, surroundings)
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
      unsteady,
    }
  } finally {
    await browser.close()
  }
}

function deadline<T>(work: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Stuck(`the page did not finish in ${PAGE_LIMIT / 1000} s`)), PAGE_LIMIT)
  })
  return Promise.race([work, late]).finally(() => clearTimeout(timer))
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
      if (name === 'start' && !parts.length) throw new Nothing('on a normal page. If it hides from automated browsers, turn that off for the test.')
      if (name === 'start' && parts.every((part) => part.off)) {
        throw new Nothing(`inside the window of a normal page: ${parts[0]!.name} lies outside it.`)
      }
      baselines.set(name, { look: parts, sometimes: [], crop, full, took, image: await picture(guest.page, full ? crop : WINDOW, full) })
    }))
    const failed = `${embed.name} already fails on a normal page: `
    if (guest.errors.length) throw new PoliteError(failed + tellError(guest.errors[0]!))
    if (error instanceof Nothing) throw new PoliteError(`${embed.name} shows nothing ${error.message}`)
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

/** Visits the normal page once more. What differs from the first time is taken out of the baselines. */
async function again(browser: Browser, embed: Embed, check: Check, normal: Normal): Promise<{ surroundings: Surroundings; unsteady: string[] }> {
  const guest = await visit(browser, embed, polite, check)
  const unsteady = new Set<string>()
  let surroundings: Surroundings | undefined
  try {
    // A check that passes only now and then is left to the rude pages: they try it twice when it ran out of time.
    await deadline(follow(guest, check, async (name) => {
      const baseline = normal.moments.get(name)
      if (!baseline) return
      const parts = await look(guest.page, { expect: baseline.look, patience: baseline.took + 1500 })
      const both = agreed(baseline.look, parts)
      for (const part of both.unsteady) unsteady.add(part)
      normal.moments.set(name, { ...baseline, look: both.look, sometimes: both.sometimes })
      surroundings ??= await around(guest.page)
    }))
    return { surroundings: surroundings ?? await around(guest.page), unsteady: [...unsteady] }
  } catch (error) {
    if (error instanceof Stuck) throw new PoliteError(`${embed.name}: ${error.message.replace('the page', 'the normal page')}.`)
    throw error
  } finally {
    await guest.close()
  }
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
      const parts = await look(open.page, { expect: baseline.look, patience: baseline.took + 1500 })
      seen.push(...differ(baseline.look, parts, name, baseline.sometimes))
      const { crop, rudeCrop, full } = views(baseline, parts)
      const image = await picture(open.page, full ? rudeCrop : WINDOW, full)
      if (!full) seen.push(...await unseen(normal.desk, baseline, parts, image, name))
      if (image !== baseline.image) alike = false
      shots.push({
        moment: name, crop, rudeCrop,
        polite: baseline.full ? baseline.image : await cut(normal.desk, baseline.image, crop),
        rude: full ? image : await cut(normal.desk, image, rudeCrop),
      })
    }, true))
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
