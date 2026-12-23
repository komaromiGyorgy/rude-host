# rude-host

rude-host puts your embed on 14 pages that misbehave, compares each with a normal page, and shows what broke. It is for scripts that other people paste into their sites: a chat button, a booking form, a cookie bar.

![A table of pictures. Six embeds that companies ship and two written by Claude Haiku 5.5 stand on 12 pages. Sentry's feedback button breaks on 4 of them. Calendly's badge, Algolia's DocSearch, Cloudflare's Turnstile, AddToAny's share buttons and n8n's chat break on 3 each, Haiku's first draft on 2, and Haiku's draft with 14 rules in the prompt on none. Where something broke, the embed is gone, off the screen, there twice, moved, or set in spaced capitals.](docs/shipped.png)

The first six are pasted the way their own documentation says, and nobody clicked on them. This is no verdict on them: the pages are picked to be difficult, and a site owner can often work around such a clash. [The snippets](examples/shipped/) name the pages they come from, [results.json](examples/shipped/results.json) says what broke first in each case, and `npm run shipped` does it all again.

Two of the 14 pages are left out here. A site with a strict security policy has to let an embed in first, and for most of these no instructions were found. For the `!important` reset, no public example was found.

## Before an AI writes your embed

The last two columns are the same model with the same task. The second one also got what this prints, one line for each page with how to survive it:

```sh
npx --allow-git=all github:komaromiGyorgy/rude-host --rules
```

This works without installing anything.

Three models wrote [the same feedback widget](examples/ai/PROMPT.md) on 23 December 2026. Here every draft was also opened, filled in and sent, on all 14 pages:

| written by | drafts | pages it breaks on, of 14 | a draft costs |
|---|---|---|---|
| Haiku 5.5 | 6 | 6, 6, 5, 4, 3, and one that is off the screen on a normal page too | $0.01 |
| Haiku 5.5 with the rules | 5 | 0, 0, 0, 0, 0 | $0.02 |
| Sonnet 5.6 | 5 | 0, 0, 0, 0, 0 | $0.13 |
| Opus 5.6 | 5 | 0, 0, 0, 0, 0 | $0.41 |

With a list in the prompt, the cheapest of the three did as well here as the other two. But the rules teach only what they name. Ten more drafts by Haiku got half of them: each broke on one or two pages, and always on pages whose rule was missing. So the rules go into the prompt, and the test still runs after every change.

This is one widget and a few drafts, and the rules were written for the same pages that judge them. Two of the zeros, one by Sonnet and one by Opus, are too kind: they garble the word "Sending…" on the page with the old text encoding, at a moment that the check does not look at. The prices are what Claude Code reported, on average. [All drafts, and an experiment with repairs](examples/ai/), are in this repository.

## Install

It needs Node 22.18 or newer. In your own project:

```sh
npm install --save-dev --allow-git=all github:komaromiGyorgy/rude-host
npx playwright-core install chromium
npx rude-host widget.js
```

`--allow-git=all` is for npm 12, which refuses packages that come from git without it. Older versions ignore it. If Playwright's Chromium is missing, an installed Chrome is used.

Or from a clone, with the examples:

```sh
git clone https://github.com/komaromiGyorgy/rude-host
cd rude-host
npm ci
npx playwright-core install chromium
node dist/cli.js examples/feedback/half.js --check examples/feedback/feedback.check.js --html report.html
```

`half.js` uses a closed shadow root and px units, works on a normal page, and breaks on 10 of the 14. This is what the terminal says about one of them:

```
Page shortcuts (shortcuts)
  panel check: expected "It was so-so / fine", got "It wa o-o  fine"
  This page: takes the S and / keys unless the event comes from a text field.
  To survive it: An event that leaves a shadow root seems to come from its host element, so the page cannot see your text field. Stop keydown, keypress and keyup at the root of the embed.
```

`--html` writes the same with pictures of both pages:

![The top of the HTML report for half.js: "half.js breaks on 10 of 14 pages". Under it the page Loud body, with the same feedback panel twice. On a normal page it looks as designed. On this page its texts are spaced, centred capitals and the panel is taller.](docs/report.png)

## Use

```
rude-host <embed> [--check file] [--only id,id] [--html file] [--json]
rude-host --rules
rude-host --list
```

`<embed>` is one of three things:

- a `.js` file,
- the URL of a script, also on a development server on your own machine,
- a `.html` file that holds the snippet exactly as your customers paste it. A script that sits next to that file is reachable as `https://embed.test/name.js`.

The exit code is 0 when the embed is fine everywhere, 1 when something broke on a rude page, and 2 for wrong usage or an embed that already fails on the normal page.

## The check file

Without `--check`, rude-host only looks at what your embed shows after loading. A check file uses the embed the way a visitor would:

```js
// widget.check.mjs
import assert from 'node:assert/strict'

export const routes = {
  'https://api.example.test/feedback': { json: { ok: true } },
}

export default async function check({ page, same, sent }) {
  await page.getByRole('button', { name: 'Give feedback' }).click()
  await same('panel')

  const comment = page.getByRole('textbox', { name: 'Comment' })
  for (const key of 'So-so / fine') await comment.press(key)
  assert.equal(await comment.inputValue(), 'So-so / fine')

  await page.getByRole('button', { name: 'Send' }).click()
  const [request] = await sent('/feedback')
  assert.ok(request, 'nothing was sent')
  assert.equal(request.json.comment, 'So-so / fine')
  await page.getByText('Thank you').waitFor()
}
```

- `page` is a [Playwright page](https://playwright.dev/docs/api/class-page) with your embed on it.
- `same(name)` says: what the embed shows now must look as it does on the normal page at the same moment.
- `sent(part)` gives the requests whose URL contains `part`, each with `method`, `url`, `body` and `json`.
- `routes` answers requests from memory. A key is a URL or the start of one. Everything else goes to the network, on every page, so list each address that writes something.

Three more exports are optional. `ready({ page })` waits for something that arrives late, before the first look. `allow` lists the addresses that your customers are told to allow in their security policy. `timeout` is the time for each action, 2500 ms if you say nothing.

Type key by key with `press`, and let the text have an s and a slash in it. `fill` sets the value in one go, and then a page that takes these keys goes unnoticed.

## The 14 pages

| page | what it does | seen in |
|---|---|---|
| Tiny rem | Makes 1rem 10 px instead of 16. | [Shopify's Dawn theme](https://github.com/Shopify/dawn/blob/ff017e5e8e628baecea4dd43fc94b6c1116fee3e/layout/theme.liquid#L255-L259), [Bootstrap 3](https://github.com/twbs/bootstrap/blob/v3.4.1/dist/css/bootstrap.css#L1080-L1083), [YouTube](https://www.youtube.com) |
| Loud body | Sets big, spaced, centred capitals on the body, and everything inherits them. | [Shopify's Dawn theme (letter spacing)](https://github.com/Shopify/dawn/blob/ff017e5e8e628baecea4dd43fc94b6c1116fee3e/layout/theme.liquid#L261-L272) |
| Important reset | Resets every element with !important. | no public example found |
| Empty things hidden | Hides every empty div, section and paragraph. | [Dawn](https://github.com/Shopify/dawn/blob/ff017e5e8e628baecea4dd43fc94b6c1116fee3e/assets/base.css#L483-L497) |
| Strict security policy | Allows your script, but no inline styles and no HTML strings. | [lobste.rs](https://lobste.rs), [YouTube](https://www.youtube.com) |
| Prototype.js from 2008 | Changes what arrays can do. | [Rails 2.3](https://github.com/rails/rails/blob/v2.3.18/railties/html/javascripts/prototype.js) |
| Page shortcuts | Takes the S and / keys unless the event comes from a text field. | [GitHub's hotkey library](https://github.com/github/hotkey/blob/main/src/index.ts) |
| Pasted twice | Has your tag on it two times. | [the Google Maps guide, whose loader protects pages from it](https://developers.google.com/maps/documentation/javascript/load-maps-js-api) |
| Transformed body | Has a transform on the body, so fixed elements scroll away with it. | [MDN on fixed positioning](https://developer.mozilla.org/en-US/docs/Web/CSS/position#fixed) |
| Body swapped | Replaces its whole body after loading, as page-transition libraries do. | [Hotwired Turbo](https://turbo.hotwired.dev/handbook/drive) |
| Tag in the head | Runs your script before the body exists. | [Google's guide for its own tag](https://developers.google.com/tag-platform/gtagjs/install) |
| Right to left | Is written from right to left. | [Arabic Wikipedia](https://ar.wikipedia.org) |
| Dark page | Asks the browser for dark form controls. | [GitHub's dark themes](https://github.com) |
| Old text encoding | Is not UTF-8, and your script says nothing about its own encoding. | [kakaku.com (Shift_JIS)](https://kakaku.com) |

The Prototype.js page uses the real file from Rails 2.3.18. It is in `src/vendor/` with its licence.

## How it decides

The embed goes on the normal page twice. What differs between these two visits is never held against it. On each rude page, the visible texts and controls are compared with that: which are there, where, how big, and in what colour, font, size, spacing, alignment, case, direction and opacity.

What nobody would notice is left out: a difference of up to 2 px, a style that shows nowhere, a label for screen readers, an embed that the page moves as a whole, and a layout that is cleanly mirrored on the page from right to left. Text in the colour of its background is reported, and so is what the security policy refused, an error your script threw, and what your check found.

It also says if the embed leaves more than one new name on `window`, or changes the page's own elements.

All pages are answered from memory at `https://host.test`, and no port is opened.

## What it cannot do

- It runs Chromium only, in a 1280 by 720 window.
- Passing means these 14 pages did not break it. Real sites do other things, and several at once.
- What already looks wrong on the normal page is not reported, because everything is compared with it.
- It does not compare pixels. A changed border, shadow or checkbox, a dark button on a dark page, or something that covers a part of your embed can go unnoticed. A check that clicks will catch some of these.
- It looks at the start and at the moments your check names, nowhere else.
- An embed that is meant to take over the font and the colours of the page is reported on the pages that change them.
- Some scripts show nothing to an automated browser. rude-host then stops and says so.
- Closed shadow roots are opened, so an embed that relies on being closed can behave differently here.

## How this was made

Planned, written and reviewed with Claude Code. The tests run the example widgets on all 14 pages in a real Chromium. The shipped embeds changed the tool: at first it blamed them for hidden labels, for a mirrored layout and for content that was still loading, and each of these is now a test.
