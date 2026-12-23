import type { RudePage } from '../types.ts'

const page: RudePage = {
  id: 'shortcuts',
  title: 'Page shortcuts',
  does: 'Takes the S and / keys unless the event comes from a text field.',
  survive: 'An event that leaves a shadow root seems to come from its host element, so the page cannot see your text field. Stop keydown, keypress and keyup at the root of the embed.',
  links: [
    { text: 'GitHub\'s hotkey library', url: 'https://github.com/github/hotkey/blob/main/src/index.ts' },
  ],
  script: `document.addEventListener('keydown', (event) => {
  if (!['s', 'S', '/'].includes(event.key) || event.ctrlKey || event.metaKey || event.altKey) return
  const target = event.target
  if (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return
  event.preventDefault()
  document.getElementById('search').focus()
})
`,
}

export default page
