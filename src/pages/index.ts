import type { RudePage } from '../types.ts'
import tinyRem from './tiny-rem.ts'
import loudBody from './loud-body.ts'
import importantReset from './important-reset.ts'
import hiddenEmpties from './hidden-empties.ts'
import strictCsp from './strict-csp.ts'
import oldPrototype from './old-prototype.ts'
import shortcuts from './shortcuts.ts'
import twice from './twice.ts'
import movingBody from './moving-body.ts'
import swappedBody from './swapped-body.ts'
import head from './head.ts'
import rtl from './rtl.ts'
import dark from './dark.ts'
import oldCharset from './old-charset.ts'

export const pages: RudePage[] = [
  tinyRem, loudBody, importantReset, hiddenEmpties, strictCsp, oldPrototype, shortcuts, twice, movingBody, swappedBody, head, rtl, dark, oldCharset,
]

/** The normal page that every rude page is compared with. */
export const polite: RudePage = {
  id: 'polite',
  title: 'Normal page',
  does: 'Nothing unusual.',
  survive: '',
  links: [],
}
