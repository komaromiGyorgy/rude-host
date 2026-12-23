# rude-host

rude-host puts your embed on 14 pages that misbehave, compares each with a normal page, and shows what broke. It is for scripts that other people paste into their sites: a chat button, a booking form, a cookie bar.

It also catches what an AI gets wrong. A feedback widget that Claude Haiku 5.5 wrote broke on 6 of the 14 pages. Told how to survive the pages, Haiku repaired all six, with or without a way to run this tool. Left to find the problems alone, it did not. [How this was measured, and what it does not show](#give-it-to-your-coding-agent).

The widget in [examples/feedback/half.js](examples/feedback/half.js) uses a closed shadow root and px units, and works on a normal page. This is the top of the report that `--html` writes about it, with a picture of both pages for each one that broke it:

![The top of the HTML report for half.js: "half.js breaks on 10 of 14 pages". Under it the page Loud body, with the same feedback panel twice. On a normal page it looks as designed. On this page its texts are spaced, centred capitals and the panel is taller.](docs/report.png)

In the terminal the same run looks like this. Eight of the ten broken pages are left out here:

```
$ rude-host examples/feedback/half.js --check examples/feedback/feedback.check.js
half.js breaks on 10 of 14 pages.

...

Strict security policy (strict-csp)
  the security policy refused an HTML string (Trusted Types)
  button "Give feedback" is not there
  check: could not use: getByRole('button', { name: 'Give feedback' })
  This page: allows your script, but no inline styles and no HTML strings.
  To survive it: Use `adoptedStyleSheets` instead of `<style>`, set styles through `element.style.setProperty`, and build elements with DOM calls instead of `innerHTML`.

...

Page shortcuts (shortcuts)
  panel check: expected "It was so-so / fine", got "It wa o-o  fine"
  This page: takes the S and / keys unless the event comes from a text field.
  To survive it: An event that leaves a shadow root seems to come from its host element, so the page cannot see your text field. Stop keydown, keypress and keyup at the root of the embed.

...

Fine on: Tiny rem, Important reset, Pasted twice, Tag in the head.
```

## Install and use

It needs Node 22.18 or newer. In your own project:

```sh
npm install --save-dev --allow-git=all github:komaromiGyorgy/rude-host
npx playwright-core install chromium
npx rude-host widget.js
```

`--allow-git=all` is for npm 12, which refuses packages that come from git without it. Older versions ignore it.

Or from a clone, with the examples:

```sh
git clone https://github.com/komaromiGyorgy/rude-host
cd rude-host
npm ci
npx playwright-core install chromium
node dist/cli.js examples/feedback/half.js --check examples/feedback/feedback.check.js --html report.html
```

If Playwright's Chromium is missing, an installed Chrome is used.

```
rude-host <embed> [--check file] [--only id,id] [--html file] [--json] [--list]
```

`<embed>` is one of three things:

- a `.js` file,
- the URL of a script, also on a development server on your own machine,
- a `.html` file that holds the snippet exactly as your customers paste it. A script that sits next to that file is reachable as `https://embed.test/name.js`.

`--only` takes the ids that `--list` prints. The exit code is 0 when the embed is fine everywhere, 1 when something broke on a rude page, and 2 for wrong usage or an embed that already fails on the normal page.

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
- `same(name)` says: what the embed shows now must look as it does on the normal page at the same moment. It waits until the embed holds still. If something arrives later, such as a list from your API, wait for it first.
- `sent(part)` gives the requests whose URL contains `part`, each with `method`, `url`, `body` and `json`.
- `routes` answers requests from memory. A key is a URL or the start of one. A request that no route covers goes to the network, on every page, so mock anything that writes.
- `timeout` is the time for each action, 2500 ms if you do not export one.

Type into fields key by key with `press`, and let the text have an s and a slash in it: these are the keys that the page with shortcuts takes. `fill` sets the value in one go, and a page that takes single keys goes unnoticed.

## How it works

Every page is answered from memory at `https://host.test`, and your local files at `https://embed.test`, so no port is opened. Local scripts are sent as `text/javascript` without a charset.

The embed first goes on a normal page. On each rude page, rude-host compares the visible texts and controls with that: which are there, where, how big, and in what colour, font, size, spacing, alignment, case, direction and opacity. Differences up to 2 px are ignored, and so is a direction, an alignment or a line height that shows nowhere. A text that can be read on the normal page, but has the same colour as what is behind it on the rude page, is reported too. Parts that scroll with the page are placed relative to the embed, so a page that only pushes your embed down is not a problem. It also reports what the browser's security policy refused, errors your script threw, and what your check found. A refused style is left out when all pictures are the same as on the normal page, because then the embed had another way. When a check runs out of time although nothing was missing, the page is tried once more.

It also opens the normal page once with and once without the embed, and says if the embed leaves more than one new name on `window` or changes the page's own elements.

The Prototype.js page uses the real file from Rails 2.3.18. It is in `src/vendor/` with its licence.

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

## What three AI models wrote

Claude Haiku 5.5, Sonnet 5.6 and Opus 5.6 each got [the same prompt](examples/ai/PROMPT.md) for a feedback widget. It said that the sites run all kinds of themes, libraries and security settings. The files are in [examples/ai/](examples/ai/), unchanged, and `npm run ai` runs them with the feedback check. The results are in [results.json](examples/ai/results.json).

| model | pages it breaks on, of 14 | which |
|---|---|---|
| Haiku 5.5 | 6 | Strict security policy, Prototype.js from 2008, Page shortcuts, Transformed body, Body swapped, Right to left |
| Sonnet 5.6 | 0 | none |
| Opus 5.6 | 0 | none |

One try each on 23 December 2026, so this is an example and not a ranking. The three files are plain ASCII, so the old text encoding page had nothing in them to garble.

## Give it to your coding agent

Run this after every change to the embed, and fix what it lists: each broken page says what the page does and how to survive it. Stop when the exit code is 0.

```sh
npx rude-host widget.js --check widget.check.mjs
```

On 23 December 2026 Haiku got its own widget back nine times: three times with this command, three times with nothing to run but the 14 pieces of advice in the prompt, and three times with only the files and the request to find what would break. The [prompts](examples/ai/repair/PROMPTS.md) and the files are in [examples/ai/repair/](examples/ai/repair/).

| widget | pages it breaks on, of 14 |
|---|---|
| as first written | 6 |
| no command and no advice, three sessions | 3, 5 and 4 |
| the advice, but no command, three sessions | 0, 0 and 0 |
| with the command, three sessions | 0, 0 and 0 |

So the advice does the repairing. What the command adds is knowing where it is needed, and that it worked.

The three files made with the command look the same as the original on a normal page, pixel for pixel. They still send, close with Escape and give the focus back. `without-3.js`, the one with 4, has lost all its styles, on the normal page too. rude-host does not notice that, because it compares with the normal page.

What this does not show:

- Without the command the model could read and edit the files, but run nothing.
- It is one widget, one small model and three sessions each.

## What it cannot do

- It runs Chromium only, in a 1280 by 720 window. Firefox, Safari and phone sizes are not tried.
- Passing means these 14 pages did not break it. Real sites do other things, and several at once.
- It does not compare pixels. A changed border or shadow, a changed checkbox, a changed background on a box without text, a dark button on a dark page, or something that covers only a part of your embed can go unnoticed. A check that clicks will catch some of these.
- It compares with the normal page. What already looks wrong there is not reported.
- An embed that is meant to take over the font and the colours of the page is reported on the pages that change them.
- The strict page allows the address of your script and the addresses in `routes`, nothing else. An embed that loads an iframe, a stylesheet or a second script from another address is reported there, also when you tell your customers to allow it.
- It looks at the start and at the moments your check names, nowhere else.
- An embed that shows nothing until the visitor scrolls, or later than about 3 seconds after loading, is reported as showing nothing.
- Closed shadow roots are opened, so an embed that relies on being closed can behave differently here.
- Text that differs between two visits, other than digits, is reported as a change. Something that never stops moving is checked for being there, not for where it is.
- An embed that changes the page only after a click is not caught by the check on the page's own elements.

## How this was made

Planned, written and reviewed with Claude Code. The tests run the example widgets on all 14 pages in a real Chromium, and the command and the HTML report were tried by hand on those examples. For the nine files written by AI models, the verdict for every page was checked against separate screenshots of the whole window.
