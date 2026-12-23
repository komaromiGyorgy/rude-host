import type { RudePage } from '../types.ts'

const page: RudePage = {
  id: 'hidden-empties',
  title: 'Empty things hidden',
  does: 'Hides every empty div, section and paragraph.',
  survive: 'A shadow host has no children of its own, so it counts as empty. Use a custom element name instead of a div, or set `display` on it inline with !important.',
  links: [
    { text: 'Dawn', url: 'https://github.com/Shopify/dawn/blob/ff017e5e8e628baecea4dd43fc94b6c1116fee3e/assets/base.css#L483-L497' },
  ],
  css: 'a:empty,ul:empty,dl:empty,div:empty,section:empty,article:empty,p:empty,h1:empty,h2:empty,h3:empty,h4:empty,h5:empty,h6:empty{display:none}',
}

export default page
