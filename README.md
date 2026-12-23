# rude-host

You make a small script that other people paste into their websites, like a chat button, a booking form or a cookie bar. It works on your own page. Then a customer puts it on a site with loud CSS, a library from 2008 or strict security rules, and it breaks.

rude-host tests for that. It puts your script on 14 web pages that misbehave on purpose, compares each one with a normal page, and tells you what broke and how to fix it.

I ran it on six widgets that companies ship, and on two that an AI wrote:

![A table of pictures. Six embeds that companies ship and two written by Claude Haiku 5.5 stand on 12 pages. Sentry's feedback button breaks on 4 of them. Calendly's badge, Algolia's DocSearch, Cloudflare's Turnstile, AddToAny's share buttons and n8n's chat break on 3 each, Haiku's first draft on 2, and Haiku's draft with 14 rules in the prompt on none. Where something broke, the embed is gone, off the screen, there twice, moved, or set in spaced capitals.](docs/shipped.png)

**How to read it:** every column is a widget and every row is a page. Pink means it's gone, moved, there twice or looks different. Faded means nothing changed. Nobody clicked or typed, so this is only what you see once the page has loaded. These are 12 of the 14 pages, and [More details](#more-details) says why.

This doesn't make them bad widgets. The pages are difficult on purpose, and a site owner can often work around the problem.

The last two columns are the same AI model with the same task. The second time it also got [the rules from this repo](#is-an-ai-writing-your-script).

## Test your script

You need Node 22.18 or newer.

1. **Install it** in your project:

   ```sh
   npm install --save-dev --allow-git=all github:komaromiGyorgy/rude-host
   npx playwright-core install --only-shell chromium
   ```

   The second line downloads a Chromium without a window, about 300 MB. If you already have Chrome, you can skip it. The whole installation took less than half a minute here.

   npm 12 needs `--allow-git=all` for packages from GitHub. Older versions ignore it.

2. **Run it:**

   ```sh
   npx rude-host widget.js
   ```

   `widget.js` is your file. You can also give it a URL, or an `.html` file with the snippet exactly as your customers paste it. One run takes about 10 seconds.

3. **Read what broke.** For each page with a problem you see what happened, what that page does, and how to survive it:

   ```
   Page shortcuts (shortcuts)
     panel check: expected "It was so-so / fine", got "It wa o-o  fine"
     This page: takes the S and / keys unless the event comes from a text field.
     To survive it: An event that leaves a shadow root seems to come from its host
       element, so the page cannot see your text field. Stop keydown, keypress and
       keyup at the root of the embed.
   ```

   In this example the visitor typed "It was so-so / fine", and the page took every S and every slash for its own shortcuts.

4. **Look at the pictures.** Add `--html report.html`, open that file, and you see your script on the normal page and on the difficult one, side by side:

   ![The top of the HTML report for half.js: "half.js breaks on 10 of 14 pages". Under it the page Loud body, with the same feedback panel twice. On a normal page it looks as designed. On this page its texts are spaced, centred capitals and the panel is taller.](docs/report.png)

### No script of your own?

Use the one from these examples. [half.js](examples/feedback/half.js) is a feedback button that looks solid. It sits in a closed shadow root, which should keep the CSS of the page out. It uses px units and works on a normal page. It still breaks on 10 of the 14.

```sh
git clone https://github.com/komaromiGyorgy/rude-host
cd rude-host
npm ci
npx playwright-core install --only-shell chromium
node dist/cli.js examples/feedback/half.js --check examples/feedback/feedback.check.js --html report.html
```

## Test clicks and typing too

On its own, rude-host only looks at what your script shows after the page has loaded. If you want it to click and type as well, write a small check file that uses your widget like a visitor would:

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

Then run `npx rude-host widget.js --check widget.check.mjs`.

- **`page`** is a normal [Playwright page](https://playwright.dev/docs/api/class-page) with your widget on it.
- **`same('panel')`** says that it has to look like it does on the normal page at this moment. The name is up to you.
- **`sent('/feedback')`** gives you the requests whose address contains that text, each with `method`, `url`, `body` and `json`.
- **`routes`** answers requests, so they don't reach your real server. Anything you don't list does go out, on every page, so list each address that saves something.

Type key by key with `press`, as in the example, and use a text with an s and a slash in it. `fill` sets the whole text at once, so you'd never notice a page that takes those keys.

<details>
<summary><b>Three more things you can export</b></summary>

<br>

| Export | What it's for |
| --- | --- |
| `ready({ page })` | Waits for something that arrives late, before the first look. |
| `allow` | The addresses your customers are told to allow in their security policy. |
| `timeout` | How long each action may take. It's 2500 ms if you don't set it. |

</details>

## Is an AI writing your script?

Then give it the rules first. This prints one for each of the 14 pages. It takes about 15 seconds, and it works without installing anything.

```sh
npx --allow-git=all github:komaromiGyorgy/rude-host --rules
```

Copy the text into your prompt. For a small model it makes a big difference. Three Claude models wrote [the same feedback widget](examples/ai/PROMPT.md) several times, and then every draft was opened, filled in and sent on all 14 pages:

| Written by | Drafts | How many of the 14 pages broke each draft | Price of a draft |
|---|---|---|---|
| Haiku 5.5 | 6 | 6, 6, 5, 4, 3, - | $0.01 |
| Haiku 5.5 with the rules | 5 | 0, 0, 0, 0, 0 | $0.02 |
| Sonnet 5.6 | 5 | 0, 0, 0, 0, 0 | $0.13 |
| Opus 5.6 | 5 | 0, 0, 0, 0, 0 | $0.41 |

The dash is a draft with its button off the screen, even on a normal page.

Sonnet and Opus did fine without the rules. Haiku needs them, and with them it's still the cheapest.

**The rules only help with what's in them.** Haiku also got just half of them, ten times. Each of those drafts broke on one or two pages, and it was always a page whose rule was missing. So use the rules, and still run the test after every change.

Before you quote these numbers:

- It's one widget and a few drafts, all from 23 December 2026.
- The rules were written for the same pages that then judged the drafts.
- Two of the zeros are too kind. One draft by Sonnet and one by Opus garble the word "Sending…" on the page with the old text encoding, at a moment the check doesn't look at.

[All the drafts are in this repo](examples/ai/), together with a second experiment: Haiku fixing its own code.

## What the 14 pages do

- **Their CSS changes your widget.** 1rem is 10 px, all text is in loud capitals, everything gets reset with `!important`, empty divs are hidden, or form controls turn dark.
- **Their JavaScript gets in the way.** An old library changes what arrays can do, or the page takes the S and / keys.
- **Your tag is in an unusual place.** It's there twice, or in the head before the page has a body.
- **The page moves things.** The body has a transform, or gets replaced after loading.
- **The site has its own rules.** It has a strict security policy, is written from right to left, or uses an old text encoding.

<details>
<summary><b>All 14 pages, and where each one comes from</b></summary>

<br>

| Page | What it does | Seen in |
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

The Prototype.js page uses the real file from Rails 2.3.18. It's in `src/vendor/` with its licence.

</details>

## What it won't catch

- **Other browsers and sizes.** It only runs Chromium, in a window of 1280 by 720.
- **Everything else that real sites do.** If your script passes, these 14 pages didn't break it. A real site can do other things, and several at once.
- **Things that are already wrong on a normal page.** Everything is compared with that page.
- **Small visual changes.** It doesn't compare pixels, so you may not hear about a different border or shadow, a dark button on a dark page, or something that covers your widget. A check that clicks finds some of these.
- **Moments you don't name.** It looks once at the start, and then wherever your check says `same`.

## More details

<details>
<summary><b>Commands and exit codes</b></summary>

<br>

```
rude-host <embed> [--check file] [--only id,id] [--html file] [--json]
rude-host --rules
rude-host --list
```

An embed is your script, the way it gets onto other sites. `<embed>` is one of these:

- a `.js` file
- the URL of a script, which can be on your own machine
- an `.html` file with the snippet your customers paste. A script next to that file is reachable as `https://embed.test/name.js`.

`--only` runs just the pages you name, and `--list` prints their ids.

| Exit code | Meaning |
| --- | --- |
| 0 | fine everywhere |
| 1 | something broke on a rude page |
| 2 | wrong usage, or your script already fails on the normal page |

</details>

<details>
<summary><b>How it decides that something is broken</b></summary>

<br>

First your script goes on the normal page twice. Whatever differs between those two visits is never counted.

Then it goes on each rude page. rude-host looks at the texts and controls you can see there: which ones there are, where they are, how big they are, and their colour, font, size, spacing, alignment, case, direction and opacity.

It ignores what nobody would notice, like a difference of up to 2 px, a label for screen readers, or a layout that's cleanly mirrored on the right-to-left page.

It also reports:

- text in the same colour as its background
- what the security policy refused
- errors your script threw
- what your own check found
- more than one new name on `window`, or changes to the page's own elements

All the pages come from memory, at `https://host.test`. No port is opened.

</details>

<details>
<summary><b>Why the picture has 12 pages and not 14</b></summary>

<br>

- **Strict security policy:** a site has to let a widget in first, and I found no instructions for that for most of these.
- **Important reset:** I found no public example of such a page, so it wouldn't be fair to show it here.

The six widgets are pasted the way their own documentation says. You can see [the snippets and what broke](examples/shipped/), and `npm run shipped` does it all again.

</details>

<details>
<summary><b>Special cases</b></summary>

<br>

- Some widgets take over the page's font and colours on purpose. They get reported on the pages that change those.
- Some scripts show nothing to an automated browser. rude-host then stops and says so.
- Closed shadow roots are opened for the test. A script that relies on being closed can behave differently here.

</details>

## How I made this

I built this with Claude Code. It wrote most of the code and text, and I told it where to go next.

The tests run the example widgets on all 14 pages in a real Chromium. The six widgets in the picture made the tool better: at first it complained about hidden labels, a mirrored layout and things that were still loading.
