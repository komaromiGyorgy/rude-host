/*!
 * Feedback widget. A site adds it with one line:
 *
 *   <script src="https://cdn.example.test/widget.js"></script>
 *
 * What has to be in place outside this file:
 *
 * - Sites with a Content-Security-Policy must allow https://cdn.example.test in script-src and
 *   https://api.example.test in connect-src. The widget needs no style, font or image source and
 *   no 'unsafe-inline', and it works with Trusted Types.
 * - The API must allow cross-origin requests (CORS) from any site, with a Content-Type header.
 * - The CDN must send "Cross-Origin-Resource-Policy: cross-origin". Without it, sites that use
 *   Cross-Origin-Embedder-Policy cannot load this file.
 *
 * Keep this file plain ASCII. Old pages can make the browser read it in their own encoding.
 */
(() => {
  'use strict';

  // The line may be on a page twice, and some sites run it again on every navigation.
  const LOADED = Symbol.for('example.test/feedback-widget');
  if (window[LOADED]) return;
  window[LOADED] = true;

  const ENDPOINT = 'https://api.example.test/feedback';
  const SEND_TIMEOUT_MS = 20000;
  const QUESTION = 'How was your visit?';

  // Page styles do not reach into the shadow root, but some things still get in: styles on the
  // host element, inherited values, the color scheme of the page, and web fonts that the page
  // named after a common font. So: reset the host, use generic font families, and never use rem.
  const STYLES = `
    /* !important in here wins over everything the page sets on the host, even !important. */
    :host {
      all: initial !important;
      display: contents !important;
    }

    /* "all" also clears the browser's own popover box. It does not cover direction. */
    .widget {
      all: initial;
      direction: ltr;
      color-scheme: only light;
      position: fixed;
      right: 24px;
      bottom: 24px;
      display: flex;
      flex-direction: column-reverse;
      align-items: flex-end;
      gap: 12px;
      max-width: calc(100% - 48px);
      max-height: calc(100% - 48px);
      color: #1a1a1a;
      font: 16px/24px system-ui, sans-serif;
      -webkit-text-size-adjust: 100%;
      text-size-adjust: 100%;
      -webkit-user-select: text;
      user-select: text;
      pointer-events: none; /* The empty space beside the button belongs to the page. */
    }
    .widget > * {
      pointer-events: auto;
    }
    .widget * {
      box-sizing: border-box;
    }
    [hidden] {
      display: none !important;
    }

    button,
    textarea {
      appearance: none;
      margin: 0;
      border-radius: 6px;
      font: inherit;
    }
    button {
      min-height: 44px;
      padding: 8px 20px;
      border: 2px solid transparent; /* Becomes visible in high contrast mode. */
      background: #1a1a1a;
      color: #fff;
      cursor: pointer;
    }
    button[aria-disabled="true"] {
      opacity: 0.6;
      cursor: progress;
    }
    button[aria-pressed="true"] {
      box-shadow: inset 0 0 0 3px #fff;
    }

    :focus-visible {
      outline: 3px solid #1a1a1a;
      outline-offset: 2px;
    }
    [tabindex="-1"]:focus {
      outline: none;
    }

    /* The white rim keeps the button and its focus ring visible on dark pages. */
    .launcher {
      flex: none;
      box-shadow: 0 0 0 1px #fff, 0 2px 10px rgb(0 0 0 / 0.35);
    }
    .launcher:focus-visible {
      outline-offset: 3px;
      box-shadow: 0 0 0 3px #fff;
    }

    .panel {
      width: 320px;
      max-width: 100%;
      overflow: auto;
      overscroll-behavior: contain;
      padding: 20px;
      border: 1px solid #c4c4c4;
      border-radius: 8px;
      background: #fff;
      box-shadow: 0 8px 28px rgb(0 0 0 / 0.25);
    }
    h2 {
      margin: 0;
      font: inherit;
      font-weight: 700;
    }
    .ratings {
      display: flex;
      gap: 8px;
      margin: 12px 0 16px;
    }
    .ratings button {
      flex: 1;
      min-width: 0;
      padding: 8px 0;
    }
    fieldset {
      min-width: 0;
      margin: 0 0 12px;
      padding: 0;
      border: 0;
    }
    legend {
      padding: 0;
    }
    .options {
      display: flex;
      flex-wrap: wrap;
      gap: 0 20px;
    }
    .options label {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 36px;
      cursor: pointer;
    }
    input {
      flex: none;
      width: 20px;
      height: 20px;
      margin: 0;
      accent-color: #1a1a1a;
    }
    .comment {
      display: block;
      margin-bottom: 4px;
    }
    textarea {
      display: block;
      width: 100%;
      min-height: 60px;
      padding: 8px 10px;
      border: 1px solid #767676;
      background: #fff;
      color: inherit;
      resize: vertical;
    }
    .error {
      margin: 16px 0 0;
      padding-left: 12px;
      border-left: 4px solid #b3261e;
    }
    .error:empty {
      display: none;
    }
    .actions {
      display: flex;
      gap: 8px;
      margin-top: 16px;
    }
    .actions button {
      flex: 1;
    }

    /* High contrast mode removes shadows, so the chosen rating needs another mark. */
    @media (forced-colors: active) {
      button[aria-pressed="true"] {
        forced-color-adjust: none;
        border-color: Highlight;
        background: Highlight;
        color: HighlightText;
      }
    }
    @media print {
      .widget {
        display: none;
      }
    }
  `;

  // ---- Elements ----

  // What each button does. onClick below looks it up.
  const presses = new Map();

  // Node by node, because Trusted Types blocks innerHTML on some sites.
  function element(tag, attributes, ...children) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    node.append(...children);
    return node;
  }

  function button(label, onPress, attributes) {
    const node = element('button', { type: 'button', ...attributes }, label);
    presses.set(node, onPress);
    return node;
  }

  const ratingButtons = [1, 2, 3, 4, 5].map((value) =>
    button(String(value), () => rate(value), { 'aria-pressed': 'false' }),
  );
  const checkboxes = ['Staff', 'Price', 'Speed'].map((value) =>
    element('input', { type: 'checkbox', value }),
  );
  // People write in any language, so the text box does not take over "en" from the widget.
  const comment = element('textarea', { id: 'comment', rows: '3', dir: 'auto', lang: '' });
  const error = element('p', { class: 'error', role: 'alert' });
  const heading = element('h2', { id: 'title', tabindex: '-1' }, QUESTION);
  const form = element(
    'div',
    {},
    element(
      'div',
      { class: 'ratings', role: 'group', 'aria-labelledby': 'title' },
      ...ratingButtons,
    ),
    element(
      'fieldset',
      {},
      element('legend', {}, 'What was good?'),
      element(
        'div',
        { class: 'options' },
        ...checkboxes.map((box) => element('label', {}, box, box.value)),
      ),
    ),
    element('label', { class: 'comment', for: 'comment' }, 'Comment'),
    comment,
    error,
  );
  const send = button('Send', submit);
  const panel = element(
    'div',
    { class: 'panel', role: 'dialog', 'aria-labelledby': 'title', tabindex: '-1', hidden: '' },
    heading,
    form,
    element('div', { class: 'actions' }, send, button('Close', closePanel)),
  );
  const launcher = button('Give feedback', toggle, {
    class: 'launcher',
    'aria-haspopup': 'dialog',
    'aria-expanded': 'false',
  });
  const widget = element(
    'section',
    { class: 'widget', popover: 'manual', 'aria-label': 'Feedback', lang: 'en' },
    launcher,
    panel,
  );

  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'open' });
  // Not a <style> element, because a strict style-src blocks those.
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(STYLES);
  root.adoptedStyleSheets = [sheet];
  root.append(widget);

  // ---- Behavior ----

  let rating = 0; // 0 means not chosen yet.
  let sending = false;
  let sent = false;

  function toggle(event) {
    if (panel.hidden) openPanel();
    // The second half of a double-click must not close the panel again.
    else if (event.detail < 2) closePanel();
  }

  function openPanel() {
    if (sent) reset();
    panel.hidden = false;
    launcher.setAttribute('aria-expanded', 'true');
    panel.focus({ preventScroll: true });
  }

  function closePanel() {
    // Escape also closes the panel while someone types in the page. They keep their focus.
    const active = document.activeElement;
    const pageHasFocus = active && active !== host && active !== document.body;
    panel.hidden = true;
    launcher.setAttribute('aria-expanded', 'false');
    if (!pageHasFocus) launcher.focus({ preventScroll: true });
  }

  function rate(value) {
    rating = value;
    ratingButtons.forEach((node, index) => {
      node.setAttribute('aria-pressed', String(index + 1 === value));
    });
    error.textContent = '';
  }

  function reset() {
    sent = false;
    rate(0);
    for (const box of checkboxes) box.checked = false;
    comment.value = '';
    heading.textContent = QUESTION;
    form.hidden = false;
    send.hidden = false;
  }

  function showThanks() {
    sent = true;
    heading.textContent = 'Thank you';
    form.hidden = true;
    send.hidden = true;
    // The Send button had the focus and is gone. On the message, screen readers read it out.
    // If the visitor has gone back to the page by now, leave the focus there.
    if (root.activeElement) heading.focus({ preventScroll: true });
  }

  async function submit() {
    if (sending) return;
    if (!rating) {
      error.textContent = 'Please choose a rating from 1 to 5.';
      ratingButtons[0].focus();
      return;
    }

    const good = checkboxes.filter((box) => box.checked).map((box) => box.value);
    // Old versions of Prototype.js give every array a toJSON that returns a string.
    good.toJSON = undefined;
    const body = JSON.stringify({ rating, good, comment: comment.value });

    sending = true;
    error.textContent = '';
    send.setAttribute('aria-disabled', 'true'); // "disabled" would drop the focus.

    let delivered = false;
    try {
      const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        credentials: 'omit',
        // Lets the request finish if the visitor leaves the page. Browsers cap these at 64 KB.
        keepalive: body.length < 15000,
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });
      delivered = response.ok;
    } catch {
      // Offline, too slow, or not allowed by the Content-Security-Policy of the site.
    }

    sending = false;
    send.removeAttribute('aria-disabled');
    if (delivered) showThanks();
    else error.textContent = 'We could not send your feedback. Please try again.';
  }

  // ---- Events ----

  // Page scripts would otherwise get in the way: shortcut libraries swallow letters, modal
  // libraries pull the focus back, old copy protection blocks the mouse. They listen on document
  // or below, so an event that is stopped at window, in the capture phase, never gets to them.
  // What the browser does by itself (typing, ticking, scrolling) still happens.
  //
  // Not in the list: mouseup, pointerup, dragover and drop. The page may be waiting for them to
  // finish a drag that started outside the widget.
  const CONTAINED_EVENTS = [
    'keypress', 'keyup', 'beforeinput', 'input', 'copy', 'cut', 'paste',
    'focus', 'focusin', 'selectstart', 'contextmenu', 'pointerdown', 'mousedown',
    'touchstart', 'touchmove', 'touchend', 'wheel',
  ];

  function isOurs(event) {
    if (event.target !== host) return false;
    // After closing, the focus is on "Give feedback". From there we only need the keys that press
    // the button. Any other key may be a shortcut of the page.
    return !event.key || !panel.hidden || event.key === 'Enter' || event.key === ' ';
  }

  function contain(event) {
    if (isOurs(event)) event.stopImmediatePropagation();
  }

  function onClick(event) {
    if (!isOurs(event)) return;
    event.stopImmediatePropagation();
    const press = presses.get(event.composedPath()[0]);
    if (press) press(event);
  }

  function onKeydown(event) {
    const ours = isOurs(event);
    if (ours) event.stopImmediatePropagation();
    // While someone composes a word (Japanese, Chinese, Korean), Escape cancels that word.
    if (event.key !== 'Escape' || event.isComposing || panel.hidden) return;
    if (ours) event.preventDefault(); // Do not also close a dialog of the page.
    closePanel();
  }

  // ---- Start ----

  // Some frameworks rebuild the whole document and drop the widget. The pause before putting it
  // back makes sure that a script that keeps removing it cannot freeze the page.
  const observer = new MutationObserver(() => {
    if (!widget.matches(':popover-open')) setTimeout(mount, 200);
  });

  // Safe to call again: it does nothing while the widget is in place.
  function mount() {
    if (!document.body || widget.matches(':popover-open')) return;

    // Beside <body>, not in it, because pages replace, hide and zoom their body.
    document.documentElement.append(host);
    // Zoom on <html> is the one style that a reset cannot undo.
    const pageZoom = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
    widget.style.zoom = 1 / pageZoom;
    // The top layer is above every z-index, and transforms on the page do not move it.
    widget.showPopover();

    for (const type of CONTAINED_EVENTS) {
      window.addEventListener(type, contain, { capture: true, passive: true });
    }
    window.addEventListener('click', onClick, true);
    window.addEventListener('keydown', onKeydown, true);

    observer.observe(document, { childList: true });
    observer.observe(document.documentElement, { childList: true });
  }

  // Frameworks that take over server-rendered HTML expect the document as the server sent it, so
  // wait until the page has loaded. A slow image or ad must not hold the button back for long.
  if (document.readyState === 'complete') {
    mount();
  } else {
    window.addEventListener('load', mount);
    setTimeout(mount, 4000);
  }
})();
