// The pictures: which part of the window to show, and what can be seen in it.
import type { Page } from 'playwright-core'
import { pair } from './look.ts'
import type { Box, Look, Part, Problem } from './types.ts'

const MARGIN = 40
export const WINDOW: Box = { x: 0, y: 0, width: 1280, height: 720 }

export interface Baseline {
  look: Look; crop: Box
  sometimes: Look // parts that were there on only one of two visits
  full: boolean // the embed is longer than the window: `image` is the crop, not the window
  image: string
  took: number // ms the normal page needed to show this
}

/** The crop: where the embed is, plus a margin. */
export function cropOf(parts: Look, window: Box): { crop: Box; full: boolean } {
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
export function views(baseline: Baseline, now: Look): { crop: Box; rudeCrop: Box; full: boolean } {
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
export const cut = (desk: Page, image: string, box: Box): Promise<string> =>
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
export async function unseen(desk: Page, before: Baseline, now: Look, image: string, moment: string): Promise<Problem[]> {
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

export async function picture(page: Page, crop: Box, full: boolean): Promise<string> {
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
