import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after } from 'node:test'

export const root = fileURLToPath(new URL('..', import.meta.url))

/** Writes the files into a fresh folder under .tmp/ and returns that folder. It is removed after the tests. */
export function folder(files: Record<string, string>): string {
  const base = join(root, '.tmp')
  mkdirSync(base, { recursive: true })
  const dir = mkdtempSync(join(base, 'test-'))
  for (const name in files) writeFileSync(join(dir, name), files[name]!)
  after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

/** A widget file that puts one fixed button into the body, the plain way. */
export const button = `
addEventListener('DOMContentLoaded', () => {
  const b = document.createElement('button')
  b.textContent = 'Give feedback'
  b.setAttribute('style', 'position:fixed;right:24px;bottom:24px')
  document.body.append(b)
})
`
