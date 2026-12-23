import type { RudePage } from '../types.ts'

const page: RudePage = {
  id: 'rtl',
  title: 'Right to left',
  does: 'Is written from right to left.',
  survive: 'Direction is inherited, and `all: initial` does not reset it. Set `direction` yourself.',
  links: [
    { text: 'Arabic Wikipedia', url: 'https://ar.wikipedia.org' },
  ],
  // No Arabic `lang`: an embed that follows the language of the page would rightly change its words.
  html: { dir: 'rtl' },
}

export default page
