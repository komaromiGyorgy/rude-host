import type { RudePage } from '../types.ts'

const page: RudePage = {
  id: 'old-charset',
  title: 'Old text encoding',
  does: 'Is not UTF-8, and your script says nothing about its own encoding.',
  survive: 'Send a charset with your script, or keep the file in plain ASCII.',
  links: [
    { text: 'kakaku.com (Shift_JIS)', url: 'https://kakaku.com' },
  ],
  charset: 'windows-1250',
}

export default page
