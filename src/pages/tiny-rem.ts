import type { RudePage } from '../types.ts'

const page: RudePage = {
  id: 'tiny-rem',
  title: 'Tiny rem',
  does: 'Makes 1rem 10 px instead of 16.',
  survive: 'Use px inside the embed. A shadow root does not protect you from rem.',
  links: [
    { text: 'Shopify\'s Dawn theme', url: 'https://github.com/Shopify/dawn/blob/ff017e5e8e628baecea4dd43fc94b6c1116fee3e/layout/theme.liquid#L255-L259' },
    { text: 'Bootstrap 3', url: 'https://github.com/twbs/bootstrap/blob/v3.4.1/dist/css/bootstrap.css#L1080-L1083' },
    { text: 'YouTube', url: 'https://www.youtube.com' },
  ],
  css: 'html{font-size:62.5%}body{font-size:1.6rem}',
}

export default page
