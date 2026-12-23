// Draws docs/shipped.png: the embeds as they looked on each page.
import type { Box, RudePage } from '../src/index.ts'

/** What one page showed of an embed: a picture, or nothing. */
export interface Cell { ok: boolean; image: string; box: Box | undefined; caption: string }

export interface Drawn { name: string; what: string; normal: Cell; rude: Cell[] }

/** The pages in a few words, and who does that. */
const SHORT: Record<string, [does: string, who?: string]> = {
  'tiny-rem': ['1rem is 10 px', 'Shopify\'s Dawn, YouTube'],
  'loud-body': ['Spaced capitals', 'spacing: Shopify\'s Dawn'],
  'hidden-empties': ['Empty divs hidden', 'Shopify\'s Dawn'],
  'twice': ['Tag pasted twice', 'Google Maps\' guide'],
  'moving-body': ['Transformed body', 'MDN on position: fixed'],
  'swapped-body': ['Body replaced', 'Hotwired Turbo'],
  'old-prototype': ['Prototype.js from 2008'],
  'shortcuts': ['shortcuts'],
  'head': ['tag in the head'],
  'rtl': ['right to left'],
  'dark': ['dark page'],
  'old-charset': ['old encoding'],
}

const WIDTH = 880
const LABELS = 164
const GAP = 14
const NARROW = 66 // no column and no empty frame is narrower

/** Every page a row, every embed a column. Pages on which nothing broke share the last row. */
export function sheet(drawn: Drawn[], chosen: RudePage[]): string {
  const widest = drawn.map(({ normal, rude }) => Math.max(...[normal, ...rude].map((cell) => cell.box?.width ?? 0)))
  const room = WIDTH - LABELS - GAP * drawn.length
  const wide = (width: number, scale: number) => Math.max(NARROW, width * scale)
  let scale = 1
  while (widest.reduce((sum, width) => sum + wide(width, scale), 0) > room) scale -= 0.005
  const px = (value: number) => `${Math.round(value * scale * 10) / 10}px`
  const cell = ({ ok, image, box, caption }: Cell, normal: Box) => {
    const size = box ?? normal
    const picture = image ? `<img src="${image}" style="width:${px(size.width)};height:${px(size.height)}">` : ''
    const least = image ? '' : `min-width:${NARROW}px;`
    const frame = `<div class="frame" style="${least}width:${px(size.width)};height:${px(size.height)}">${picture}${image ? '' : `<b>${caption}</b>`}</div>`
    return `<td class="${ok ? 'ok' : 'broke'}">${frame}${image && caption ? `<b>${caption}</b>` : ''}</td>`
  }
  const count = (rude: Cell[]) => rude.filter((one) => !one.ok).length
  const row = (label: string, more: string, of: (one: Drawn) => Cell, kind = '') =>
    `<tr${kind}><th><b>${label}</b><span>${more}</span></th>${drawn.map((one) => cell(of(one), one.normal.box!)).join('')}</tr>`
  const index = chosen.map((_, i) => i)
  const quiet = index.filter((i) => drawn.every(({ rude }) => rude[i]!.ok))
  const words = quiet.map((i) => SHORT[chosen[i]!.id]![0])
  return `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box}
body{margin:0;padding:16px 14px;width:${WIDTH + 28}px;background:#fff;color:#000;font:12px/1.3 system-ui,sans-serif}
table{border-collapse:collapse;width:${WIDTH}px;table-layout:fixed}
th{font-weight:400;text-align:left;vertical-align:top;padding:8px 8px 8px 0}
th b{display:block;font-size:13px}
th span{color:#444;font-size:11px;line-height:1.25;display:block}
thead th{text-align:center;padding:0 0 10px;vertical-align:bottom}
thead th.sum{text-align:left;font-size:13px;line-height:1.25}
thead strong{display:block;font-size:22px;line-height:1.1;margin-top:4px}
td{text-align:center;vertical-align:middle;padding:6px 0;color:#d6006e}
td b{display:block;font-size:10.5px;line-height:1.2;margin-top:3px}
td.rest{text-align:left;color:#444;padding-left:14px}
tbody tr{border-top:1px solid #bbb}
tbody tr.normal{border-top:2px solid #000}
.frame{display:flex;align-items:center;justify-content:center;margin:0 auto}
.ok .frame{opacity:.28}
.normal .frame{opacity:1}
.broke .frame{outline:2px solid #d6006e;outline-offset:1px}
.broke .frame b{margin:0}
img{display:block}
</style>
<table><colgroup><col style="width:${LABELS}px">${widest.map((width) => `<col style="width:${Math.round(wide(width, scale) + GAP)}px">`).join('')}</colgroup>
<thead><tr><th class="sum">Pages that break it,<br>of ${chosen.length}, without a click</th>${drawn.map(({ name, what, rude }) => `<th><b>${name}</b><span>${what}</span><strong>${count(rude)}</strong></th>`).join('')}</tr></thead>
<tbody>
${row('Normal page', '', ({ normal }) => normal, ' class="normal"')}
${index.filter((i) => !quiet.includes(i)).map((i) => row(SHORT[chosen[i]!.id]![0], SHORT[chosen[i]!.id]![1] ?? '', ({ rude }) => rude[i]!)).join('\n')}
${quiet.length ? `<tr><th><b>${quiet.length} more pages</b></th><td class="rest" colspan="${drawn.length}">Nothing broke before the first click: ${words.slice(0, -1).join(', ')} and ${words.at(-1)}.</td></tr>` : ''}
</tbody></table>`
}
