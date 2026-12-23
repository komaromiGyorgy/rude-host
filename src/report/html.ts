import type { Box, PageResult, Problem, Report, RudePage, Shot } from '../types.ts'
import { chosen, headline, line, sentence, unsteady } from './text.ts'

const escape = (value: string) => value
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;')

/** Escaped, with `code` in backticks set as code. */
const prose = (value: string) => escape(value).replace(/`([^`]+)`/g, '<code>$1</code>')

const joined = (items: string[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`

const CSS = `
*{box-sizing:border-box}
body{margin:0;padding:0 20px 48px;background:#fff;color:#000;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;overflow-wrap:anywhere}
body>*{max-width:1240px;margin-left:auto;margin-right:auto}
h1{font-size:clamp(28px,5vw,44px);line-height:1.15;margin-top:40px;margin-bottom:8px}
h2{font-size:28px;line-height:1.2;margin:0 0 12px}
.small{margin-top:0;font-size:14px}
a{color:inherit}
a:focus-visible,summary:focus-visible{outline:3px solid #000;outline-offset:2px}
section{border-top:2px solid #000;margin-top:40px;padding-top:28px}
.strip{display:block;width:100%;margin:0 0 20px;border:0;border-top:1px solid #767676;border-bottom:1px solid #767676}
iframe.strip{height:70px}
iframe.strip.twice{height:104px}
iframe.strip.loud{height:112px}
pre.strip{padding:14px 0;font:15px/1.6 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap}
code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.93em}
.evidence{display:flex;flex-wrap:wrap;gap:20px 24px;align-items:flex-start}
figure{margin:0;max-width:100%}
.wide{width:calc(50% - 12px)}
figcaption{font-weight:700;margin-bottom:6px}
.shot{position:relative;border:1px solid #767676}
.shot img{display:block;width:100%;height:auto}
.ring{position:absolute;border:3px solid #d6006e;outline:2px solid #fff;box-shadow:inset 0 0 0 2px #fff}
.told{flex:1 1 280px;min-width:0}
.told ul{margin:0;padding-left:18px}
.told li{margin-bottom:8px}
.told summary{cursor:pointer;margin-bottom:8px}
.diff{display:block;font-size:18px;white-space:pre-wrap}
del,ins{text-decoration-thickness:2px;font-weight:700}
.about{max-width:75ch;margin:20px 0 0}
@media (max-width:760px){
  iframe.strip.loud{height:176px}
  .wide{width:100%}
}
`

/** What a rude page does to an ordinary sentence, or the one line of code that does it. */
function strip(page: RudePage): string {
  const code = CODE[page.id]
  if (code !== undefined) return `<pre class="strip"><code>${escape(code(page))}</code></pre>`
  const attributes = Object.entries(page.html ?? {}).map(([name, value]) => ` ${name}="${value}"`).join('')
  const say = '<p data-host>Your embed is a guest here.</p>'
  // Tiny rem: the sentence is set in 1rem, as an embed that trusts rem would set it.
  const own = page.id === 'tiny-rem' ? 'p{font-size:1rem}' : ''
  const document = `<!doctype html><html${attributes}><head><meta charset="utf-8">` +
    `<style>html{overflow:hidden}${page.css ?? ''}${own}</style></head>` +
    `<body data-host>${page.id === 'twice' ? say + say : say}</body></html>`
  const height = page.id === 'loud-body' ? ' loud' : page.id === 'twice' ? ' twice' : ''
  return `<iframe class="strip${height}" sandbox="" tabindex="-1" title="${escape(`A sentence on the page: ${page.title}`)}" srcdoc="${escape(document)}"></iframe>`
}

const CODE: Record<string, (page: RudePage) => string> = {
  'hidden-empties': (page) => page.css!,
  'strict-csp': (page) => `content-security-policy: ${page.headers!['content-security-policy']!
    .replaceAll('{nonce}', '…').replaceAll(' {allow}', '')
    .replace('{embed}', 'https://your-script.example.test').replace('{api}', 'https://your-api.example.test')}`,
  'old-prototype': () => 'Object.extend(Array.prototype, Enumerable);\nArray.from = $A;',
  'shortcuts': (page) => page.script!.trim(),
  'moving-body': (page) => page.css!,
  'swapped-body': () => 'document.documentElement.replaceChild(newBody, document.body)',
  'head': () => '<head>\n  <script src="widget.js"></script>\n</head>',
  'old-charset': () => 'content-type: text/html; charset=windows-1250',
}

/** A ring round a box of the window, on a picture of the crop at any size. Empty when the box is outside. */
function ring(box: Box | undefined, crop: Box): string {
  if (!box || !overlaps(box, crop)) return ''
  // 8 px of air, so that the ring covers nothing of the part, however small the picture is.
  const side = (inside: number, of: number) => `max(0px,${Math.max(0, 100 * inside / of).toFixed(2)}% - 8px)`
  const [x, y] = [box.x - crop.x, box.y - crop.y]
  return `<span class="ring" aria-hidden="true" style="left:${side(x, crop.width)};top:${side(y, crop.height)};` +
    `right:${side(crop.width - x - box.width, crop.width)};bottom:${side(crop.height - y - box.height, crop.height)}"></span>`
}

/** Wider pictures than this share the width of the page. */
const WIDE = 600

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

const gone = (problem: Problem) =>
  problem.kind === 'missing' || problem.kind === 'extra' || problem.message.endsWith('is off the screen')
const moved = (problem: Problem) => /\b(x|y|width|height) -?\d|moved \d/.test(problem.message)

/** The problem to ring: something that is gone, else something that moved, else anything with a place. */
function pointed(problems: Problem[]): Problem | undefined {
  const placed = problems.filter((problem) => problem.polite || problem.rude)
  return placed.find(gone) ?? placed.find(moved) ?? placed[0]
}

/** The moment to show: the start if something is gone there, else the moment with the most to tell. */
function telling(problems: Problem[]): string | undefined {
  if (problems.some((problem) => problem.moment === 'start' && gone(problem))) return 'start'
  const count = new Map<string, number>()
  for (const { kind, moment } of problems) {
    if (kind !== 'refused' && kind !== 'error') count.set(moment, (count.get(moment) ?? 0) + 1)
  }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0]
}

function pictures(name: string, { page, problems, shots }: PageResult): string {
  const moment = telling(problems)
  const shot: Shot | undefined = shots.find((s) => s.moment === moment) ?? shots.at(-1)
  if (!shot) return '<p>No picture: the page did not get that far.</p>'

  const move = (box: Box, from: Box, to: Box): Box => ({ ...box, x: box.x - from.x + to.x, y: box.y - from.y + to.y })
  const here = pointed(problems.filter((problem) => problem.moment === shot.moment))
  // The same place on both, unless the part is somewhere else in the second picture.
  const onPolite = here?.polite ?? (here?.rude && move(here.rude, shot.rudeCrop, shot.crop))
  const onRude = here?.rude && overlaps(here.rude, shot.rudeCrop)
    ? here.rude
    : onPolite && move(onPolite, shot.crop, shot.rudeCrop)

  const figure = (caption: string, image: string, alt: string, mark: string) =>
    `<figure${shot.crop.width > WIDE ? ' class="wide"' : ` style="width:${Math.round(shot.crop.width)}px"`}><figcaption>${caption}</figcaption>` +
    `<div class="shot"><img src="${escape(image)}" width="${Math.round(shot.crop.width)}" height="${Math.round(shot.crop.height)}" alt="${escape(alt)}">${mark}</div></figure>`
  const when = shot.moment === 'start' ? '' : `, at "${shot.moment}"`
  return figure('On a normal page', shot.polite, `${name} on a normal page${when}`, ring(onPolite, shot.crop)) +
    figure('On this page', shot.rude, `${name} on the page "${page.title}"${when}: ${line(problems[0]!)}`, ring(onRude, shot.rudeCrop))
}

/** Which characters of `expected` are still in `actual`, by longest common subsequence. */
function kept(expected: string, actual: string): boolean[] {
  const a = [...expected.slice(0, 2000)]
  const b = [...actual.slice(0, 2000)]
  const length = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      length[i]![j] = a[i] === b[j] ? length[i + 1]![j + 1]! + 1 : Math.max(length[i + 1]![j]!, length[i]![j + 1]!)
    }
  }
  const result = a.map(() => false)
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] === b[j]) {
      result[i] = true
      i++
      j++
    } else if (length[i + 1]![j]! >= length[i]![j + 1]!) i++
    else j++
  }
  return result
}

/** A text with the characters that the other one does not have set in `tag`. */
function marked(value: string, other: string, tag: 'del' | 'ins'): string {
  const still = kept(value, other)
  let out = ''
  let odd = ''
  const flush = () => {
    if (odd) out += `<${tag}>${escape(odd)}</${tag}>`
    odd = ''
  }
  ;[...value].forEach((character, i) => {
    if (still[i] === false) odd += character
    else {
      flush()
      out += escape(character)
    }
  })
  flush()
  return out
}

function told(problem: Problem): string {
  const { expected, actual } = problem
  if (expected === undefined || actual === undefined) return `<li>${escape(line(problem))}</li>`
  const moment = problem.moment === 'start' ? '' : `${escape(problem.moment)} `
  return `<li>${moment}check, expected:<span class="diff">${marked(expected, actual, 'del')}</span>` +
    `got:<span class="diff">${marked(actual, expected, 'ins')}</span></li>`
}

function band(name: string, result: PageResult): string {
  const { page, problems } = result
  const open = chosen(problems)
  const more = problems.filter((problem) => !open.includes(problem))
  const seen = page.links.map((link) => `<a href="${escape(link.url)}">${escape(link.text)}</a>`)
  return `<section aria-labelledby="${page.id}">
<h2 id="${page.id}">${escape(page.title)}</h2>
${strip(page)}
<div class="evidence">
${pictures(name, result)}
<div class="told"><ul>${open.map(told).join('')}</ul>${
    more.length ? `<details><summary>and ${more.length} more</summary><ul>${more.map(told).join('')}</ul></details>` : ''}</div>
</div>
<p class="about">This page ${prose(sentence(page.does))} To survive it: ${prose(page.survive)}${
    seen.length ? ` Seen in ${joined(seen)}.` : ''}</p>
</section>`
}

/** The whole report as one file that needs nothing else. */
export function html(report: Report): string {
  const title = headline(report)
  const fine = report.results.filter((result) => result.ok).map((result) => result.page.title)
  const bands = report.results.filter((result) => !result.ok).map((result) => band(report.embed, result))
  const manners = report.manners.length
    ? `<div><p>It also changes the page around it:</p><ul>${report.manners.map((m) => `<li>${escape(m)}</li>`).join('')}</ul></div>\n`
    : ''
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<style>${CSS}</style>
</head>
<body>
<header><h1>${escape(title)}</h1><p class="small">${escape(report.embed)}, ${escape(report.browser)}, ${escape(report.date)}</p></header>
${manners}${report.unsteady.length ? `<div><p>${escape(unsteady(report))}</p></div>\n` : ''}<main>
${bands.join('\n')}
</main>
${fine.length ? `<p>Fine on: ${escape(fine.join(', '))}.</p>\n` : ''}</body>
</html>
`
}
