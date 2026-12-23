import { readFileSync } from 'node:fs'
import type { RudePage } from '../types.ts'

const page: RudePage = {
  id: 'old-prototype',
  title: 'Prototype.js from 2008',
  does: 'Changes what arrays can do.',
  survive: 'Here arrays have a `toJSON` that returns a string, `Array.from` ignores its second argument, `entries()` returns the array and `reduce()` does not reduce. Avoid all four, and set `toJSON` to undefined on arrays you send.',
  links: [
    { text: 'Rails 2.3', url: 'https://github.com/rails/rails/blob/v2.3.18/railties/html/javascripts/prototype.js' },
  ],
  // The real file from Rails v2.3.18, unchanged.
  script: readFileSync(new URL('../vendor/prototype-1.6.0.3.js', import.meta.url), 'utf8'),
}

export default page
