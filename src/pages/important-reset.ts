import type { RudePage } from '../types.ts'

const page: RudePage = {
  id: 'important-reset',
  title: 'Important reset',
  does: 'Resets every element with !important.',
  survive: 'Put the embed in a shadow root, and set the host element\'s own styles inline with !important.',
  links: [],
  css: '*{margin:0!important;padding:0!important;box-sizing:content-box!important;font-family:"Courier New",monospace!important;max-width:100%!important}button{text-transform:uppercase!important;border-radius:0!important}',
}

export default page
