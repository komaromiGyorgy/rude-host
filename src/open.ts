import { readFileSync, statSync } from 'node:fs'
import { basename, dirname, extname, join, resolve, sep } from 'node:path'
import { chromium } from 'playwright-core'
import type { Browser, BrowserContext, Page, Route } from 'playwright-core'
import type { CheckModule, RudePage, Sent } from './types.ts'

/** The host page lives here. */
const HOST = 'https://host.test'
/** Local files of the embed are served from here. */
const FILES = 'https://embed.test'

export interface Embed {
  name: string // for messages: the file name or the URL
  snippet: string // the HTML a customer pastes
  folder?: string // local files are served from this folder
}

export interface Guest {
  page: Page
  sent: Sent[] // requests that are neither the host page nor the embed
  refused: string[] // what the browser's security policy refused
  errors: string[] // uncaught errors, and scripts that did not load
  close(): Promise<void>
}

export class BrowserMissing extends Error {}

/** The page stopped answering, for example because the embed never leaves a loop. */
export class Stuck extends Error {}

export async function launch(): Promise<Browser> {
  try {
    return await chromium.launch()
  } catch (error) {
    if (!/Executable doesn't exist/.test(String(error))) throw error
  }
  try {
    return await chromium.launch({ channel: 'chrome' })
  } catch {
    throw new BrowserMissing('no browser found. Run: npx playwright-core install --only-shell chromium')
  }
}

export async function resolveEmbed(arg: string): Promise<Embed> {
  if (/^https?:\/\//i.test(arg)) {
    return { name: arg, snippet: `<script src="${arg.replaceAll('"', '%22')}"></script>` }
  }
  const file = resolve(arg)
  const stat = statSync(file, { throwIfNoEntry: false })
  if (!stat) throw new Error(`no such file: ${arg}`)
  const type = extname(file).toLowerCase()
  if (!stat.isFile() || !['.js', '.html', '.htm'].includes(type)) {
    throw new Error(`give a .js file, a .html file or a URL, not ${arg}`)
  }
  const snippet = type === '.js'
    ? `<script src="${FILES}/${encodeURIComponent(basename(file))}"></script>`
    : readFileSync(file, 'utf8').trim()
  return { name: basename(file), snippet, folder: dirname(file) }
}

const BASE_CSS = 'body{min-height:200vh}'

function body(snippet: string): string {
  return `<body data-host>
<h1 data-host>Somebody else's website</h1>
<p data-host>Your embed is a guest here.</p>
<input data-host id="search" type="search" aria-label="Search">
<button data-host type="button">Order</button>
${snippet}
</body>`
}

/** Only tags that load a script can be put off with "defer". */
const loadsOnly = (snippet: string) =>
  !snippet.replace(/<script(?=[^>]*\ssrc\s*=)[^>]*>\s*<\/script>|<!--[^]*?-->/gi, '').trim()

const NONCE = 'rude'

/** A site with a strict policy has to put its nonce on the tags it pastes. What is inside a script stays as it is. */
const withNonce = (snippet: string) => snippet.replace(
  /(<script)(?=[\s>])([^>]*>[^]*?<\/script\s*>)|(<(?:style|link))(?=[\s>])/gi,
  (_, script?: string, rest?: string, other?: string) => script ? `${script} nonce="${NONCE}"${rest}` : `${other} nonce="${NONCE}"`,
)

function html(rude: RudePage, pasted: string): string {
  const snippet = rude.headers ? withNonce(pasted) : pasted
  const wanted = rude.tag ?? 'end'
  const tag = wanted === 'deferred' && !loadsOnly(snippet) ? 'end' : wanted
  const inHead = tag === 'head' ? snippet
    : tag === 'deferred' ? snippet.replace(/<script(?=[^>]*\ssrc\s*=)/gi, '<script defer')
    : ''
  const atEnd = tag === 'end' ? snippet : tag === 'twice' ? `${snippet}\n${snippet}` : ''
  const attributes = Object.entries(rude.html ?? {}).map(([name, value]) => ` ${name}="${value}"`).join('')
  return `<!doctype html>
<html${attributes}>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Somebody else's website</title>
<link rel="stylesheet" href="/page.css">
${rude.script ? '<script src="/page.js"></script>\n' : ''}${inHead}
</head>
${body(atEnd)}
</html>
`
}

/** The page as bytes in its own encoding. What the encoding does not have becomes a character reference. */
function encoded(page: string, charset: string): Buffer {
  if (charset === 'utf-8') return Buffer.from(page)
  const letters = [...new TextDecoder(charset).decode(Uint8Array.from({ length: 256 }, (_, byte) => byte))]
  const parts = [...page].map((letter) => {
    const byte = letter < '\u0080' ? letter.charCodeAt(0) : letters.indexOf(letter)
    return byte === -1 ? Buffer.from(`&#${letter.codePointAt(0)};`) : Buffer.of(byte)
  })
  return Buffer.concat(parts)
}

function originOf(url: string): string | undefined {
  try {
    return new URL(url, HOST).origin
  } catch {
    return undefined
  }
}

function headersFor(rude: RudePage, embed: Embed, options: OpenOptions): Record<string, string> {
  const sources = [...embed.snippet.matchAll(/<script[^>]*?\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)]
  const unique = (urls: string[]) => [...new Set(urls.map(originOf))].filter((o) => o && o !== HOST).join(' ')
  const embedOrigins = unique(sources.map((m) => m[1] ?? m[2] ?? m[3]!))
  const apiOrigins = unique(Object.keys(options.routes ?? {}))
  const allowed = (options.allow ?? []).join(' ')
  const headers: Record<string, string> = {}
  for (const [name, value] of Object.entries(rude.headers ?? {})) {
    headers[name] = value.replaceAll('{nonce}', NONCE).replaceAll('{allow}', allowed)
      .replace('{embed}', embedOrigins).replace('{api}', apiOrigins)
  }
  return headers
}

// No charset on scripts: that is what nginx sends by default.
const TYPES: Record<string, string> = {
  '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.html': 'text/html',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff',
}

function serveFile(route: Route, folder: string): Promise<void> {
  let content: Buffer
  let file: string
  try {
    file = join(folder, decodeURIComponent(new URL(route.request().url()).pathname))
    if (!file.startsWith(resolve(folder) + sep)) throw new Error('outside the folder')
    content = readFileSync(file)
  } catch {
    return route.fulfill({ status: 404, body: '' })
  }
  return route.fulfill({
    body: content,
    headers: {
      'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'access-control-allow-origin': '*',
    },
  })
}

// The tool and the check file have to see into closed shadow roots.
const OPEN_SHADOWS = `{
  const attach = Element.prototype.attachShadow
  Element.prototype.attachShadow = function (init) { return attach.call(this, { ...init, mode: 'open' }) }
}`

const LOCAL = /https?:\/\/(localhost|127\.|\[::1\]|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|[\w-]+\.local\b)/i

const SECURITY = /Content Security Policy|Trusted ?Types?|TrustedHTML|TrustedScript/i

export interface OpenOptions {
  routes?: CheckModule['routes']
  allow?: CheckModule['allow']
  timeout?: number
  swapAfter?: number // ms after loading before the body is swapped, default 300
}

export async function open(browser: Browser, embed: Embed, rude: RudePage, options: OpenOptions): Promise<Guest> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' })
  try {
    return await visit(context, embed, rude, options)
  } catch (error) {
    await context.close()
    throw error
  }
}

async function visit(context: BrowserContext, embed: Embed, rude: RudePage, options: OpenOptions): Promise<Guest> {
  const routes = options.routes ?? {}
  const sent: Sent[] = []
  const refused: string[] = []
  const errors: string[] = []
  const charset = rude.charset ?? 'utf-8'
  // A closed shadow root that is written as HTML has to be opened here; OPEN_SHADOWS sees only calls.
  const snippet = embed.snippet.replace(/(\sshadowrootmode\s*=\s*["']?)closed\b/gi, '$1open')
  // The URL as the browser will ask for it. A file name is not a URL.
  const address = URL.canParse(embed.name) ? new URL(embed.name).href : undefined
  const isEmbed = (url: string) => url === address || (!!embed.folder && url.startsWith(`${FILES}/`))

  // Chrome asks the visitor before a public page may load from this machine or network. A development
  // server is where an embed usually is while it is being worked on.
  if (LOCAL.test(embed.snippet)) await context.grantPermissions(['local-network-access']).catch(() => {})

  await context.addInitScript(OPEN_SHADOWS)
  await context.route('**/*', async (route) => {
    const request = route.request()
    const url = request.url()
    if (url === `${HOST}/`) {
      return route.fulfill({
        body: encoded(html(rude, snippet), charset),
        headers: { 'content-type': `text/html; charset=${charset}`, ...headersFor(rude, embed, options) },
      })
    }
    if (url === `${HOST}/page.css`) return route.fulfill({ contentType: 'text/css', body: BASE_CSS + (rude.css ?? '') })
    if (url === `${HOST}/page.js`) {
      return route.fulfill({ contentType: 'text/javascript; charset=utf-8', body: rude.script ?? '' })
    }

    const key = Object.keys(routes).filter((k) => url.startsWith(k)).sort((a, b) => b.length - a.length)[0]
    if (key === undefined && embed.folder && url.startsWith(`${FILES}/`)) return serveFile(route, embed.folder)
    if (!isEmbed(url)) {
      const text = request.postData() ?? ''
      let json: unknown
      try {
        json = JSON.parse(text)
      } catch {
        json = undefined
      }
      sent.push({ method: request.method(), url, body: text, json })
    }
    if (key !== undefined) {
      const mock = routes[key]!
      return route.fulfill({
        status: mock.status ?? 200,
        contentType: mock.json === undefined ? 'text/plain' : 'application/json',
        body: mock.json === undefined ? mock.body ?? '' : JSON.stringify(mock.json),
        headers: {
          'access-control-allow-origin': request.headers()['origin'] ?? '*',
          'access-control-allow-credentials': 'true',
        },
      })
    }
    if (url.startsWith(`${HOST}/`)) return route.fulfill({ status: 404, body: '' })
    return route.continue().catch(() => {})
  })

  const page = await context.newPage()
  page.setDefaultTimeout(options.timeout ?? 2500)
  page.on('console', (message) => {
    if (message.type() === 'error' && SECURITY.test(message.text())) refused.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(`${error.name}: ${error.message}`))
  page.on('requestfailed', (request) => {
    if (request.resourceType() === 'script') errors.push(`the script did not load: ${request.url()}`)
  })
  page.on('response', (response) => {
    if (response.status() >= 400 && response.request().resourceType() === 'script') {
      errors.push(`the script did not load: ${response.url()} (${response.status()})`)
    }
  })

  await page.goto(`${HOST}/`, { waitUntil: 'domcontentloaded', timeout: 10_000 }).catch((error: Error) => {
    throw error.name === 'TimeoutError' ? new Stuck('the page did not finish loading in 10 s') : error
  })
  // A picture that never arrives must not stop the run.
  await page.waitForLoadState('load', { timeout: 10_000 }).catch(() => {})

  if (rude.after === 'swap-body') {
    // Time for the embed to show up, then the swap, then time for it to come back.
    await page.waitForTimeout(options.swapAfter ?? 300)
    await page.evaluate((markup) => {
      const next = new DOMParser().parseFromString(markup, 'text/html').body
      document.documentElement.replaceChild(document.adoptNode(next), document.body)
    }, body(''))
    await page.waitForTimeout(500)
  }

  return { page, sent, refused, errors, close: () => context.close() }
}
