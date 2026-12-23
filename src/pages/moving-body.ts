import type { RudePage } from '../types.ts'

const page: RudePage = {
  id: 'moving-body',
  title: 'Transformed body',
  does: 'Has a transform on the body, so fixed elements scroll away with it.',
  survive: '`position: fixed` sticks to a transformed ancestor. Attach the embed to `<html>`, or show it with the popover API.',
  links: [
    { text: 'MDN on fixed positioning', url: 'https://developer.mozilla.org/en-US/docs/Web/CSS/position#fixed' },
  ],
  css: 'body{transform:translate3d(0,0,0)}',
}

export default page
