// What the browser says about an embed, in plain words.

export const tellError = (error: string) =>
  (error.startsWith('the script did not load') ? error : `the script threw: ${error.split('\n')[0]!.replace(/^Uncaught /, '')}`).slice(0, 200)

const REFUSED: Record<string, string> = {
  'style-src': 'a stylesheet', 'script-src': 'a script', 'connect-src': 'a connection', 'img-src': 'an image',
  'font-src': 'a font', 'frame-src': 'a frame', 'default-src': 'something', 'media-src': 'a media file',
}

/** The browser's console line in plain words. */
export function tellRefused(line: string): string {
  const refused = 'the security policy refused '
  if (/TrustedHTML|TrustedScript/.test(line)) return `${refused}an HTML string (Trusted Types)`
  const directive = /directive:?\s+['"]+([a-z-]+)/.exec(line)?.[1]?.replace(/-(elem|attr)$/, '')
  if (!directive) return line.split('\n')[0]!.slice(0, 200)
  if (/inline style/i.test(line)) return `${refused}an inline style`
  if (/inline (script|event handler)/i.test(line)) return `${refused}an inline script`
  // The address comes before the directive; after it the browser quotes the policy.
  const url = /(?:https?|wss?|data|blob):[^'"\s]*/.exec(line.slice(0, line.indexOf('directive')))?.[0]
  // A frame without a rule of its own is refused by default-src.
  const thing = /^(Framing|Refused to frame)\b/.test(line) ? 'a frame' : REFUSED[directive] ?? `something (${directive})`
  return refused + thing + (url ? ` ${directive === 'connect-src' ? 'to' : 'from'} ${url.slice(0, 80)}` : '')
}

export function counted(lines: string[]): string[] {
  const times = new Map<string, number>()
  for (const line of lines) times.set(line, (times.get(line) ?? 0) + 1)
  return [...times].map(([line, n]) => n === 1 ? line : `${line} (${n} times)`)
}
