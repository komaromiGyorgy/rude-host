import type { Page } from 'playwright-core'

export interface Box { x: number; y: number; width: number; height: number }

export interface RudePage {
  id: string
  title: string
  does: string
  survive: string
  links: { text: string; url: string }[]
  css?: string
  script?: string
  headers?: Record<string, string>
  html?: Record<string, string> // attributes on <html>
  tag?: 'end' | 'head' | 'twice' | 'deferred'
  charset?: string
  after?: 'swap-body'
}

export interface Part {
  name: string // 'button "Give feedback"'
  box: Box // in the window of the main page
  css: Record<string, string>
  letters?: number[] // x and y of the first letters inside the box, to tell if a style shows at all
  words?: Box // round the part's own text, in the window
  flow?: { x: number; y: number } // set for parts that scroll with the page: offset inside the embed
  moving?: boolean // never held still, so its box and text are not compared
  hidden?: boolean // there for screen readers only, so nobody sees how it looks
  off?: boolean // outside the window
  below?: boolean // scrolls with the page, and is not in the window without scrolling
  surface?: Box // the painted box of the embed that the part sits on, for the screenshots
}

export type Look = Part[]

export interface Problem {
  kind: 'missing' | 'extra' | 'changed' | 'check' | 'refused' | 'error'
  moment: string // 'start', or the name given to same()
  message: string // one line, plain words
  expected?: string
  actual?: string
  polite?: Box // where to draw the rings
  rude?: Box
  late?: boolean // the check ran out of time
}

export interface Shot {
  moment: string
  polite: string // data URL
  rude: string // data URL, same size of crop
  crop: Box // the part of the window in `polite`: around the embed, or all of it when the embed went elsewhere
  rudeCrop: Box // the same as `crop`, unless the embed scrolls with the page and was pushed elsewhere
}

export interface PageResult { page: RudePage; ok: boolean; problems: Problem[]; shots: Shot[] }

export interface Report {
  embed: string
  browser: string
  date: string
  results: PageResult[]
  manners: string[]
  unsteady: string[] // parts that differ between two visits to the normal page
}

export interface CheckModule {
  ready?: (tools: { page: Page }) => unknown // waits for what arrives late, before the first look
  default?: (tools: {
    page: Page
    same: (moment: string) => Promise<void>
    sent: (urlPart: string) => Promise<Sent[]>
  }) => Promise<void>
  routes?: Record<string, { status?: number; json?: unknown; body?: string }> // key: URL or start of a URL
  allow?: string[] // addresses that customers are told to allow in their security policy
  timeout?: number // per action, default 2500 ms
}

export interface Sent { method: string; url: string; body: string; json: any }
