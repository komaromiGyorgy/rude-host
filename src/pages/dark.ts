import type { RudePage } from '../types.ts'

const page: RudePage = {
  id: 'dark',
  title: 'Dark page',
  does: 'Asks the browser for dark form controls.',
  survive: 'Form controls follow the page\'s `color-scheme`, even in a shadow root. Set `color-scheme`, and both the text and background colour, yourself.',
  links: [
    { text: 'GitHub\'s dark themes', url: 'https://github.com' },
  ],
  css: ':root{color-scheme:dark}body{background:#111;color:#eee}',
}

export default page
