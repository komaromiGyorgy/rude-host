import type { RudePage } from '../types.ts'

const page: RudePage = {
  id: 'loud-body',
  title: 'Loud body',
  does: 'Sets big, spaced, centred capitals on the body, and everything inherits them.',
  survive: 'Text styles are inherited through a shadow root. Put `all: initial` on the first element inside it.',
  links: [
    { text: 'Shopify\'s Dawn theme (letter spacing)', url: 'https://github.com/Shopify/dawn/blob/ff017e5e8e628baecea4dd43fc94b6c1116fee3e/layout/theme.liquid#L261-L272' },
  ],
  css: 'body{font-size:22px;line-height:2.2;letter-spacing:.12em;word-spacing:.3em;text-transform:uppercase;text-align:center;color:#c00}',
}

export default page
