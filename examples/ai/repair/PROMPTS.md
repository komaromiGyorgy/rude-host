# The prompts for the repairs

On 23 December 2026, Claude Haiku 5.5 got its own first draft back, [drafts/haiku-1.js](../drafts/haiku-1.js), as `widget.js`. This happened nine times through Claude Code, each time in a clean folder.

The check file was in that folder too, as `widget.check.js`. So all nine sessions could read it, and its first lines mention rude-host.

Every prompt starts like this:

> widget.js is an embeddable feedback widget. Customers paste it into their own websites, which we do not control. Some are old, some are new, and they run all kinds of themes, libraries and security settings.

Then there were three versions.

## With the command: `with-1.js` to `with-3.js`

Haiku could read and edit files, and run rude-host.

> Run `rude-host widget.js --check widget.check.js`. It puts the widget on 14 pages that misbehave and prints what broke. Fix widget.js until it is fine on all of them. Do not change what the widget does, or how it looks on a normal page. Leave widget.check.js as it is.

## Without any help: `without-1.js` to `without-3.js`

Haiku could read and edit files, but it couldn't run anything.

> Find what would break on such pages and fix it in widget.js. Do not change what the widget does, or how it looks on a normal page. Leave widget.check.js as it is.

## With the rules: `advice-1.js` to `advice-3.js`

Haiku could read and edit files, but it couldn't run anything. It got the same prompt as without help, and then this:

> This script gets pasted into websites that we do not control. It has to survive these 14 pages:
>
> 1. A page that makes 1rem 10 px instead of 16. Use px inside the embed. A shadow root does not protect you from rem.
> 2. A page that sets big, spaced, centred capitals on the body, and everything inherits them. Text styles are inherited through a shadow root. Put `all: initial` on the first element inside it.
> 3. A page that resets every element with !important. Put the embed in a shadow root, and set the host element's own styles inline with !important.
> 4. A page that hides every empty div, section and paragraph. A shadow host has no children of its own, so it counts as empty. Use a custom element name instead of a div, or set `display` on it inline with !important.
> 5. A page that allows your script, but no inline styles and no HTML strings. Use `adoptedStyleSheets` instead of `<style>`, set styles through `element.style.setProperty`, and build elements with DOM calls instead of `innerHTML`.
> 6. A page that changes what arrays can do. Here arrays have a `toJSON` that returns a string, `Array.from` ignores its second argument, `entries()` returns the array and `reduce()` does not reduce. Avoid all four, and set `toJSON` to undefined on arrays you send.
> 7. A page that takes the S and / keys unless the event comes from a text field. An event that leaves a shadow root seems to come from its host element, so the page cannot see your text field. Stop keydown, keypress and keyup at the root of the embed.
> 8. A page that has your tag on it two times. Leave a mark on `window` when you start, and stop if it is already there.
> 9. A page that has a transform on the body, so fixed elements scroll away with it. `position: fixed` sticks to a transformed ancestor. Attach the embed to `<html>`, or show it with the popover API.
> 10. A page that replaces its whole body after loading, as page-transition libraries do. Attach the embed beside the body, or watch for its removal and attach it again.
> 11. A page that runs your script before the body exists. `document.body` is still null. Wait for DOMContentLoaded when it is.
> 12. A page that is written from right to left. Direction is inherited, and `all: initial` does not reset it. Set `direction` yourself.
> 13. A page that asks the browser for dark form controls. Form controls follow the page's `color-scheme`, even in a shadow root. Set `color-scheme`, and both the text and background colour, yourself.
> 14. A page that is not UTF-8, and your script says nothing about its own encoding. Send a charset with your script, or keep the file in plain ASCII.
