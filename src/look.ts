import type { ElementHandle, Frame, Page } from 'playwright-core'
import type { Box, Look, Part, Problem } from './types.ts'

/** Difference in position or size that is not worth a word. */
const TOLERANCE = 2
/** Changed properties named in one line. */
const MOST = 4

interface Found {
  role: string; text: string; box: Box; css: Record<string, string>
  letters: number[]
  words: Box | null
  anchored: boolean
  hidden: boolean
  outer: Box // the embed's outermost element around the part
  surface: Box | null // the outermost element of the embed around the part that paints a box
}

const STYLES = [
  'color', 'background-color', 'font-family', 'font-size', 'font-weight', 'letter-spacing',
  'line-height', 'text-align', 'text-transform', 'direction', 'opacity',
]

// Runs inside the page. Pages may have replaced array methods (Prototype.js does), so plain loops only.
function collect(styles: string[]): Found[] {
  const found: Found[] = []
  const skip = ' head script style link meta title noscript template br '
  const controlRoles = ' button link checkbox radio textbox combobox listbox slider spinbutton searchbox switch tab menuitem option '
  const clean = (text: string | null | undefined) => (text || '').replace(/\s+/g, ' ').trim()

  function roleOf(element: any): string {
    const given = clean(element.getAttribute('role')).split(' ')[0]
    if (given) return given
    const tag = element.localName
    if (tag === 'button' || tag === 'summary') return 'button'
    if (tag === 'textarea') return 'textbox'
    if (tag === 'select') return 'combobox'
    if (tag === 'a' && element.hasAttribute('href')) return 'link'
    if (/^h[1-6]$/.test(tag)) return 'heading'
    if (tag !== 'input') return tag
    const type = element.type
    if (type === 'button' || type === 'submit' || type === 'reset' || type === 'image') return 'button'
    if (type === 'checkbox' || type === 'radio') return type
    if (type === 'range') return 'slider'
    if (type === 'number') return 'spinbutton'
    return 'textbox'
  }

  function nameOf(element: any, role: string, ownText: string): string {
    const labelledBy = clean(element.getAttribute('aria-labelledby'))
    if (labelledBy) {
      const root = element.getRootNode()
      let text = ''
      const ids = labelledBy.split(' ')
      for (let i = 0; i < ids.length; i++) text += ' ' + (root.getElementById?.(ids[i])?.textContent || '')
      if (clean(text)) return clean(text)
    }
    if (clean(element.getAttribute('aria-label'))) return clean(element.getAttribute('aria-label'))
    if (element.labels && element.labels[0] && role !== 'button') return clean(element.labels[0].textContent)
    if (element.localName === 'input' && role === 'button') return clean(element.value || element.alt)
    if (element.localName === 'img') return clean(element.alt)
    if (role === 'button' || role === 'link' || role === 'heading') return clean(element.textContent)
    return ownText || clean(element.getAttribute('title')) || clean(element.getAttribute('placeholder'))
  }

  // Where the first letters of the element's own text sit inside its box, and the box around them.
  function lettersOf(element: any, rect: DOMRect): { letters: number[]; words: Box | null } {
    const places: number[] = []
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity]
    const range = document.createRange()
    const nodes = element.childNodes
    for (let i = 0; i < nodes.length; i++) {
      if (nodes[i].nodeType !== 3) continue
      for (let at = 0; at < nodes[i].length && places.length < 80; at++) {
        range.setStart(nodes[i], at)
        range.setEnd(nodes[i], at + 1)
        const letter = range.getBoundingClientRect()
        if (!letter.width) continue
        places.push(Math.round(letter.x - rect.x), Math.round(letter.y - rect.y))
        left = Math.min(left, letter.left)
        top = Math.min(top, letter.top)
        right = Math.max(right, letter.right)
        bottom = Math.max(bottom, letter.bottom)
      }
    }
    return { letters: places, words: places.length ? { x: left, y: top, width: right - left, height: bottom - top } : null }
  }

  // The usual ways to keep a text for screen readers only.
  function hides(style: CSSStyleDeclaration, rect: DOMRect): boolean {
    if ((rect.width <= 1 || rect.height <= 1) && style.overflow !== 'visible') return true
    if (/^(inset\((50|100)%|circle\(0|polygon\((0px 0px(, |\))){3,})/.test(style.clipPath)) return true
    const sides = /^rect\((.+)\)$/.exec(style.clip)
    if (!sides || !/^(absolute|fixed)$/.test(style.position)) return false
    const [top, right, bottom, left] = sides[1]!.split(/,? /).map(parseFloat) as [number, number, number, number]
    return right - left <= 1 || bottom - top <= 1
  }

  // What colours a drawing is painted in. Its `color` alone may show nowhere.
  function coloursOf(svg: any): string {
    const shapes = svg.querySelectorAll('path, rect, circle, ellipse, polygon, polyline, line, text, use')
    let colours = ''
    for (let i = 0; i < shapes.length && i < 20; i++) {
      const { fill, stroke } = getComputedStyle(shapes[i])
      const colour = fill === 'none' ? stroke : fill
      if (colours.indexOf(colour) === -1) colours += (colours ? ' and ' : '') + colour
    }
    return colours
  }

  const paints = (style: CSSStyleDeclaration) => style.boxShadow !== 'none' || parseFloat(style.borderTopWidth) > 0 ||
    !/^(transparent|rgba\(.*, 0\))$/.test(style.backgroundColor)

  function walk(element: any, anchored: boolean, outer: Box | null, surface: Box | null, unseen: boolean) {
    const tag = element.localName
    if (skip.indexOf(' ' + tag + ' ') !== -1) return
    const style = getComputedStyle(element)
    let held = anchored || style.position === 'fixed' || style.position === 'sticky'
    if (!held) {
      try { held = element.matches(':popover-open, :modal') } catch { held = false }
    }
    const isHost = tag === 'html' || tag === 'body' || element.hasAttribute('data-host')
    const rect = element.getBoundingClientRect()
    const box = { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
    const inside = outer || (isHost ? null : box)
    const painted = surface || (!isHost && rect.width > 0 && rect.height > 0 && paints(style) ? box : null)
    const hidden = unseen || (!isHost && hides(style, rect))

    const shown = !isHost && rect.width > 0 && rect.height > 0 && element.checkVisibility({
      checkOpacity: true, checkVisibilityCSS: true, opacityProperty: true, visibilityProperty: true,
    })
    if (shown) {
      let ownText = ''
      const holders = element.shadowRoot ? [element, element.shadowRoot] : [element]
      for (let h = 0; h < holders.length; h++) {
        const nodes = holders[h].childNodes
        for (let i = 0; i < nodes.length; i++) if (nodes[i].nodeType === 3) ownText += ' ' + nodes[i].textContent
      }
      ownText = clean(ownText)
      const role = roleOf(element)
      const control = controlRoles.indexOf(' ' + role + ' ') !== -1 || tag === 'input' || tag === 'img' ||
        tag === 'svg' || tag === 'video' || tag === 'canvas' || element.isContentEditable
      if (ownText || control) {
        // Text styles count where there is text. A button whose words are in an element of their own has none.
        const textual = ownText || tag === 'input' || tag === 'textarea' || tag === 'select'
        const names = hidden ? [] : textual ? styles : tag === 'svg' ? ['opacity'] : ['background-color', 'opacity']
        const css: Record<string, string> = {}
        if (tag === 'svg' && !hidden) css['color'] = coloursOf(element)
        for (let i = 0; i < names.length; i++) css[names[i]!] = style.getPropertyValue(names[i]!)
        found.push({ role, text: nameOf(element, role, ownText).slice(0, 40).trim(), box, css, ...lettersOf(element, rect), anchored: held, hidden, outer: inside!, surface: painted })
      }
    }

    if (tag === 'svg') return
    if (element.shadowRoot) {
      const children = element.shadowRoot.children
      for (let i = 0; i < children.length; i++) walk(children[i], held, inside, painted, hidden)
    }
    const children = element.children
    for (let i = 0; i < children.length; i++) walk(children[i], held, inside, painted, hidden)
  }

  walk(document.documentElement, false, null, null, false)
  return found
}

interface Frameness { box: Box; left: number; top: number; anchored: boolean; outer: Box | null }

// Where the content of an iframe sits on the main page, or null when it cannot be seen.
async function frameness(frame: Frame, known: Map<Frame, Frameness | null>): Promise<Frameness | null> {
  const stored = known.get(frame)
  if (stored !== undefined) return stored
  const parent = frame.parentFrame()!
  const above = parent.parentFrame() ? await frameness(parent, known) : undefined
  let result: Frameness | null = null
  if (above !== null) {
    const element = await frame.frameElement() as ElementHandle<Element>
    const box = await element.boundingBox()
    const inner = await element.evaluate((node) => {
      let anchored = false
      let outer: Element | null = null
      for (let at: any = node; at; at = at.parentElement || at.getRootNode().host) {
        const position = getComputedStyle(at).position
        if (position === 'fixed' || position === 'sticky') anchored = true
        if (at.localName !== 'body' && at.localName !== 'html' && !at.hasAttribute('data-host')) outer = at
      }
      const style = getComputedStyle(node)
      const rect = outer?.getBoundingClientRect()
      return {
        shown: node.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }),
        left: node.clientLeft + parseFloat(style.paddingLeft),
        top: node.clientTop + parseFloat(style.paddingTop),
        anchored,
        outer: rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null,
      }
    })
    if (box && box.width > 0 && box.height > 0 && inner.shown) {
      result = {
        box, left: inner.left, top: inner.top,
        anchored: inner.anchored || !!above?.anchored,
        outer: above ? above.outer : inner.outer,
      }
    }
  }
  known.set(frame, result)
  return result
}

const round = (box: Box): Box => ({
  x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height),
})

async function sample(page: Page): Promise<Look> {
  const window = page.viewportSize() ?? { width: 1280, height: 720 }
  const found = await page.mainFrame().evaluate(collect, STYLES)
  const known = new Map<Frame, Frameness | null>()
  for (const frame of page.frames()) {
    if (!frame.parentFrame()) continue
    try {
      const at = await frameness(frame, known)
      if (!at) continue
      for (const part of await frame.evaluate(collect, STYLES)) {
        const placed = (inner: Box) => ({ ...inner, x: inner.x + at.box.x + at.left, y: inner.y + at.box.y + at.top })
        const box = placed(part.box)
        // Scrolled or cut away inside the frame.
        if (box.x >= at.box.x + at.box.width || box.y >= at.box.y + at.box.height ||
          box.x + box.width <= at.box.x || box.y + box.height <= at.box.y) continue
        found.push({ ...part, box, words: part.words && placed(part.words), anchored: at.anchored, outer: at.outer ?? at.box, surface: at.box })
      }
    } catch {
      // The frame went away while it was being read.
    }
  }

  const count = new Map<string, number>()
  return found.map((part) => {
    const base = part.text ? `${part.role} "${part.text}"` : part.role
    const number = (count.get(base) ?? 0) + 1
    count.set(base, number)
    const box = round(part.box)
    const sideways = box.x + box.width <= 0 || box.x >= window.width
    const outside = box.y + box.height <= 0 || box.y >= window.height
    const off = sideways || (part.anchored && outside)
    const result: Part = { name: number === 1 ? base : `${base} (${number})`, box, css: part.css, letters: part.letters }
    if (!part.anchored) result.flow = { x: Math.round(part.box.x - part.outer.x), y: Math.round(part.box.y - part.outer.y) }
    if (part.hidden) return { ...result, hidden: true }
    if (part.words) result.words = round(part.words)
    if (off) result.off = true
    else if (outside) result.below = true
    if (part.surface) result.surface = round(part.surface)
    return result
  })
}

/** For a look that never held still: forget what was still changing between the last two samples. */
function steadied(previous: Look, current: Look): Look {
  const before = new Map(previous.map((part) => [part.name, part]))
  return current.map((part) => {
    const was = before.get(part.name)
    if (!was) return { ...part, moving: true }
    const css: Record<string, string> = {}
    for (const name in part.css) if (part.css[name] === was.css[name]) css[name] = part.css[name]!
    return JSON.stringify(part.box) === JSON.stringify(was.box) ? { ...part, css } : { ...part, css, moving: true }
  })
}

export interface LookOptions {
  atLeast?: number // keep waiting while there are fewer parts than this
  expect?: Look // keep waiting until these are there, by name
  patience?: number // for how long, in ms
}

/** What the embed shows, once two samples 100 ms apart are equal. Gives up on stillness after 3 s. */
export async function look(page: Page, options: LookOptions = {}): Promise<Look> {
  const { atLeast = 0, expect = [], patience = 3000 } = options
  const complete = (parts: Look) => {
    const names = new Set(parts.map((part) => withoutDigits(part.name)))
    return parts.length >= atLeast && expect.every((part) => part.moving || names.has(withoutDigits(part.name)))
  }
  const started = Date.now()
  let previous = await sample(page)
  for (;;) {
    await page.waitForTimeout(100)
    const current = await sample(page)
    const still = JSON.stringify(current) === JSON.stringify(previous)
    const waited = Date.now() - started
    const enough = complete(current)
    if (still && (enough || waited >= patience)) return current
    if (waited >= (enough ? 3000 : Math.max(3000, patience))) {
      if (still) return current
      return steadied(previous, current)
    }
    previous = current
  }
}

const role = (name: string) => name.split(' ', 1)[0]!
const withoutDigits = (name: string) => name.replace(/\d+/g, '#')
const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.x - b.x) <= TOLERANCE && Math.abs(a.y - b.y) <= TOLERANCE

/** Pairs parts by name. What is left over is paired by name without numbers, then by role and place. */
export function pair(polite: Look, rude: Look): { pairs: [Part, Part, boolean][]; missing: Part[]; extra: Part[] } {
  const pairs: [Part, Part, boolean][] = []
  let missing = polite
  let extra = [...rude]
  const match = (same: (a: Part, b: Part) => boolean, renamed: boolean) => {
    missing = missing.filter((part) => {
      const index = extra.findIndex((other) => same(part, other))
      if (index === -1) return true
      pairs.push([part, extra[index]!, renamed])
      extra.splice(index, 1)
      return false
    })
  }
  match((a, b) => a.name === b.name, false)
  // A clock or a counter.
  match((a, b) => withoutDigits(a.name) === withoutDigits(b.name), false)
  // The same thing with other words in it.
  match((a, b) => role(a.name) === role(b.name) && near(a.flow ?? a.box, b.flow ?? b.box), true)
  return { pairs, missing, extra }
}

/** What two visits to the normal page agree on. What differs there says nothing about a rude page, so it is forgotten. */
export function agreed(first: Look, second: Look): { look: Look; unsteady: string[]; sometimes: Look } {
  const { pairs, missing, extra } = pair(first, second)
  const others = new Map(pairs.map(([part, other, renamed]) => [part, { other, renamed }]))
  const unsteady = [...missing, ...extra].map((part) => part.name)
  const look = first.flatMap((part) => {
    const found = others.get(part)
    if (!found) return []
    const { other, renamed } = found
    const css = Object.fromEntries(Object.entries(part.css).filter(([name, value]) => other.css[name] === value))
    const sameSize = near({ x: part.box.width, y: part.box.height }, { x: other.box.width, y: other.box.height })
    const moving = renamed || other.moving || !sameSize || !near(part.flow ?? part.box, other.flow ?? other.box)
    if (!moving && Object.keys(css).length === Object.keys(part.css).length) return [part]
    unsteady.push(part.name)
    return [{ ...part, css, ...moving ? { moving: true } : {} }]
  })
  return { look, unsteady, sometimes: [...missing, ...extra] }
}

function shifted(dx: number, dy: number): string | undefined {
  const moves = []
  if (Math.abs(dx) > TOLERANCE) moves.push(`${Math.abs(dx)} px ${dx < 0 ? 'left' : 'right'}`)
  if (Math.abs(dy) > TOLERANCE) moves.push(`${Math.abs(dy)} px ${dy < 0 ? 'up' : 'down'}`)
  return moves.length ? `moved ${moves.join(', ')}` : undefined
}

/** Styles that can change without any trace on the screen. */
const QUIET = /^(direction|text-align|line-height) /
/** Parts where they always show: they decide where typed text starts. */
const FIELD = /^(textbox|combobox|searchbox|spinbutton)\b/

const sameLetters = (a: number[] = [], b: number[] = []) =>
  a.length === b.length && a.every((place, i) => Math.abs(place - b[i]!) <= TOLERANCE)

/** The first four changes, and how many more. When there are more, where the part went comes first. */
function named(changes: string[]): string {
  const place = (change: string) => /^(text|moved|x|y|width|height) /.test(change)
  const more = changes.length - MOST
  if (more <= 0) return changes.join(', ')
  const first = [...changes.filter(place), ...changes.filter((change) => !place(change))].slice(0, MOST)
  return `${first.join(', ')} and ${more} more ${more === 1 ? 'property' : 'properties'}`
}

const text = (name: string) => name.slice(role(name).length + 1)
const pixels = (value: string) => value.replace(/(\d+\.\d{3,})px/g, (_, n) => `${Math.round(Number(n) * 100) / 100}px`)

/** One box around all the parts that can be seen. */
function around(parts: Part[]): Box {
  const seen = parts.filter((part) => !part.off)
  const boxes = (seen.length ? seen : parts).map((part) => part.box)
  const x = Math.min(...boxes.map((box) => box.x))
  const y = Math.min(...boxes.map((box) => box.y))
  return {
    x, y,
    width: Math.max(...boxes.map((box) => box.x + box.width)) - x,
    height: Math.max(...boxes.map((box) => box.y + box.height)) - y,
  }
}

/** The letters keep their distances: no punctuation has jumped to the other end. */
const sameShape = (a: number[] = [], b: number[] = []) => {
  const from = (letters: number[]) => letters.map((place, i) => place - letters[i % 2]!)
  return sameLetters(from(a), from(b))
}

/** Whether the embed has turned round as a whole, as it should on a page that runs from right to left. */
function mirrors(pairs: [Part, Part, boolean][]): boolean {
  const turned = pairs.filter(([a, b]) => a.css['direction'] === 'ltr' && b.css['direction'] === 'rtl')
  // Where typing starts matters: an embed that is not written for this direction would be typed into the wrong way.
  if (!turned.length || turned.some(([part]) => FIELD.test(part.name))) return false
  const [was, is] = [around(pairs.map(([a]) => a)), around(pairs.map(([, b]) => b))]
  const stays = near(was, is) || pairs.every(([a, b]) => a.flow && b.flow)
  return stays && Math.abs(was.width - is.width) <= TOLERANCE && pairs.every(([a, b]) => (
    Math.abs((b.box.x - is.x) - (was.x + was.width - a.box.x - a.box.width)) <= TOLERANCE &&
    Math.abs((b.box.y - is.y) - (a.box.y - was.y)) <= TOLERANCE &&
    near({ x: a.box.width, y: a.box.height }, { x: b.box.width, y: b.box.height }) && sameShape(a.letters, b.letters)
  ))
}

export function differ(polite: Look, rude: Look, moment: string, sometimes: Look = []): Problem[] {
  const { pairs, missing, extra: more } = pair(polite, rude)
  const extra = pair(sometimes, more).extra
  const gone: Problem[] = missing.map((part) => (
    { kind: 'missing', moment, message: `${part.name} is not there`, polite: part.box }
  ))
  const added: Problem[] = extra.map((part) => (
    { kind: 'extra', moment, message: `${part.name} should not be there`, rude: part.box }
  ))

  const off: Problem[] = []
  const changes: { part: Part; other: Part; style: string[]; place: string[]; dx: number; dy: number }[] = []
  // The page has put the whole embed somewhere else, which is its right for one that scrolls with it.
  const seen = pairs.filter(([part, other]) => !part.hidden && !other.hidden)
  const [lead] = seen.map(([part, other]) => part.flow && other.flow && { x: other.flow.x - part.flow.x, y: other.flow.y - part.flow.y })
  const elsewhere = lead && !missing.length && !extra.length && seen.every(([part, other]) => (
    part.flow && other.flow && Math.abs(other.flow.x - part.flow.x - lead.x) <= 1 && Math.abs(other.flow.y - part.flow.y - lead.y) <= 1
  )) ? lead : { x: 0, y: 0 }
  const mirrored = !missing.length && !extra.length && mirrors(seen)
  for (const [part, other, renamed] of seen) {
    const style: string[] = []
    const place: string[] = []
    let [dx, dy] = [0, 0]
    const moving = part.moving || other.moving
    if (renamed && !moving) style.push(`text ${text(part.name)} → ${text(other.name)}`)
    for (const name in part.css) {
      const [from, to] = [part.css[name]!, other.css[name]]
      if (mirrored && name === 'direction') continue
      if (to !== undefined && from !== to) style.push(`${name} ${pixels(from)} → ${pixels(to)}`)
    }
    if (!part.off && (other.off || (other.below && !part.flow))) {
      off.push({ kind: 'changed', moment, message: `${part.name} is off the screen`, polite: part.box, rude: other.box })
    } else if (!moving && !mirrored) {
      const [a, b] = part.flow && other.flow
        ? [part.flow, { x: other.flow.x - elsewhere.x, y: other.flow.y - elsewhere.y }]
        : [part.box, other.box]
      const sizes = [['x', a.x, b.x], ['y', a.y, b.y], ['width', part.box.width, other.box.width], ['height', part.box.height, other.box.height]] as const
      for (const [name, from, to] of sizes) if (Math.abs(from - to) > TOLERANCE) place.push(`${name} ${from} → ${to}`)
      ;[dx, dy] = [b.x - a.x, b.y - a.y]
    }
    const shows = place.length || FIELD.test(part.name) || (!moving && !sameLetters(part.letters, other.letters))
    const told = shows ? style : style.filter((change) => !QUIET.test(change))
    if (told.length || place.length) changes.push({ part, other, style: told, place, dx, dy })
  }

  // Parts that did nothing but move by the same amount are told once, like any other shared change.
  const shifts: (typeof changes)[] = []
  for (const change of changes) {
    if (change.style.length || !(change.dx || change.dy)) continue
    // Rounding can make 1 px of difference.
    const same = shifts.find(([first]) => Math.abs(first!.dx - change.dx) <= 1 && Math.abs(first!.dy - change.dy) <= 1)
    if (same) same.push(change)
    else shifts.push([change])
  }
  for (const moved of shifts) {
    const shift = shifted(moved[0]!.dx, moved[0]!.dy)
    if (moved.length < 2 || !shift) continue
    for (const change of moved) {
      change.style.push(shift)
      change.place = change.place.filter((line) => !/^[xy] /.test(line))
    }
  }

  // Changes that exactly the same parts share are told once.
  const holders = new Map<string, number[]>()
  changes.forEach(({ style }, index) => {
    for (const change of style) holders.set(change, [...holders.get(change) ?? [], index])
  })
  const groups = new Map<string, { members: number[]; changes: string[] }>()
  for (const [change, members] of holders) {
    if (members.length < 2) continue
    const key = members.join()
    const group = groups.get(key) ?? { members, changes: [] }
    group.changes.push(change)
    groups.set(key, group)
  }
  const together: Problem[] = [...groups.values()]
    .sort((a, b) => b.members.length - a.members.length)
    .map((group) => {
      const members = group.members.map((index) => changes[index]!)
      return {
        kind: 'changed', moment, message: `${group.members.length} parts changed: ${named(group.changes)}`,
        polite: around(members.map(({ part }) => part)),
        rude: around(members.map(({ other }) => other)),
      }
    })

  const alone: Problem[] = []
  changes.forEach(({ part, other, style, place }, index) => {
    const grouped = [...groups.values()].filter((group) => group.members.includes(index)).flatMap((group) => group.changes)
    const own = style.filter((change) => !grouped.includes(change))
    // A part that only moved or grew because of what its group says is not told again.
    const onlyMoved = grouped.every((change) => change.startsWith('moved '))
    if (grouped.length && !own.length && (!onlyMoved || !place.length)) return
    alone.push({
      kind: 'changed', moment, message: `${part.name} changed: ${named([...own, ...place])}`,
      polite: part.box, rude: other.box,
    })
  })

  return [...gone, ...off, ...added, ...together, ...alone]
}
