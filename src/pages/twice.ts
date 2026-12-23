import type { RudePage } from '../types.ts'

const page: RudePage = {
  id: 'twice',
  title: 'Pasted twice',
  does: 'Has your tag on it two times.',
  survive: 'Leave a mark on `window` when you start, and stop if it is already there.',
  links: [
    { text: 'the Google Maps guide, whose loader protects pages from it', url: 'https://developers.google.com/maps/documentation/javascript/load-maps-js-api' },
  ],
  tag: 'twice',
}

export default page
