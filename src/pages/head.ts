import type { RudePage } from '../types.ts'

const page: RudePage = {
  id: 'head',
  title: 'Tag in the head',
  does: 'Runs your script before the body exists.',
  survive: '`document.body` is still null. Wait for DOMContentLoaded when it is.',
  links: [
    { text: 'Google\'s guide for its own tag', url: 'https://developers.google.com/tag-platform/gtagjs/install' },
  ],
  tag: 'head',
}

export default page
