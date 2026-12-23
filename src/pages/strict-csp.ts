import type { RudePage } from '../types.ts'

const page: RudePage = {
  id: 'strict-csp',
  title: 'Strict security policy',
  does: 'Allows your script, but no inline styles and no HTML strings.',
  survive: 'Use `adoptedStyleSheets` instead of `<style>`, set styles through `element.style.setProperty`, and build elements with DOM calls instead of `innerHTML`.',
  links: [
    { text: 'lobste.rs', url: 'https://lobste.rs' },
    { text: 'YouTube', url: 'https://www.youtube.com' },
  ],
  // {embed} and {api} are replaced with the origins of the embed and of the mocked routes.
  headers: {
    'content-security-policy':
      "default-src 'self'; script-src 'self' {embed}; style-src 'self'; img-src 'self' data:; connect-src 'self' {api}; require-trusted-types-for 'script'",
  },
}

export default page
