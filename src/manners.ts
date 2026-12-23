// Whether the embed leaves the page around it alone.
import type { Browser } from 'playwright-core'
import { visit } from './check.ts'
import type { Check } from './check.ts'
import { look } from './look.ts'
import type { Embed } from './open.ts'
import { polite } from './pages/index.ts'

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

export async function mannersOf(browser: Browser, embed: Embed, check: Check): Promise<string[]> {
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
