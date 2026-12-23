// The check file: loading it, using the embed with it, and telling what went wrong in it.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import type { Browser } from 'playwright-core'
import { open } from './open.ts'
import type { Embed, Guest } from './open.ts'
import type { CheckModule, Problem, RudePage } from './types.ts'

export interface Check { module: CheckModule; file?: string }

export async function loadCheck(check: string | CheckModule | undefined): Promise<Check> {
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
  if (module.ready !== undefined && typeof module.ready !== 'function') {
    throw new Error(`${basename(file)}: ready is not a function`)
  }
  if (module.allow !== undefined && !(Array.isArray(module.allow) && module.allow.every((one) => /^[^\s;,]+$/.test(one)))) {
    throw new Error(`${basename(file)}: allow is not a list of addresses, such as ['https://cdn.example.test']`)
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
export function checkProblem(error: unknown, moment: string, check: Check): Problem {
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

/** Opens a page with the answers and the time limit that the check file asks for. */
export const visit = (browser: Browser, embed: Embed, page: RudePage, check: Check, swapAfter?: number) =>
  open(browser, embed, page, { routes: check.module.routes, allow: check.module.allow, timeout: check.module.timeout, swapAfter })

/** Runs the check on an open page. Returns what it threw, if anything, and the last moment it named. */
export async function follow(guest: Guest, check: Check, same: (moment: string) => Promise<void>, lenient = false) {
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
    try {
      await check.module.ready?.({ page: guest.page })
    } catch (error) {
      // On a rude page it may never come. Then the look tells what is missing.
      if (!lenient) throw error
    }
    await named('start')
    await check.module.default?.({ page: guest.page, same: named, sent })
  } catch (error) {
    return { moment, error }
  }
  return { moment, error: undefined }
}
