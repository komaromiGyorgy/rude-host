import type { RudePage } from '../types.ts'

const page: RudePage = {
  id: 'swapped-body',
  title: 'Body swapped',
  does: 'Replaces its whole body after loading, as page-transition libraries do.',
  survive: 'Attach the embed beside the body, or watch for its removal and attach it again.',
  links: [
    { text: 'Hotwired Turbo', url: 'https://turbo.hotwired.dev/handbook/drive' },
  ],
  tag: 'deferred',
  after: 'swap-body',
}

export default page
