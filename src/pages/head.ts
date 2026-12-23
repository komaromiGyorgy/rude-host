import type { RudePage } from '../types.ts'

const page: RudePage = {
  id: 'head',
  title: 'Tag in the head',
  does: 'Runs your script before the body exists.',
  survive: '`document.body` is still null. Wait for DOMContentLoaded when it is.',
  links: [],
  tag: 'head',
}

export default page
