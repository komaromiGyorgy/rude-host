/*
 * Feedback widget.
 * Usage: <script src="https://cdn.example.test/widget.js"></script>
 *
 * It runs on pages we do not control, so:
 * - All UI lives in a shadow root: page CSS cannot reach it, and ours cannot leak.
 * - Styles use a constructed stylesheet and CSSOM, which a strict style-src allows.
 * - No innerHTML, so pages that enforce Trusted Types work.
 * - The UI sits in the top layer (popover), above any z-index and unaffected by
 *   transforms, filters or overflow on the page.
 * - Sizes are in px, because the page controls the size of 1rem.
 *
 * A page with a connect-src policy must allow https://api.example.test.
 * The API must answer CORS preflight requests, since the body is JSON.
 */
(function () {
  'use strict';

  var ENDPOINT = 'https://api.example.test/feedback';
  var TIMEOUT_MS = 15000;
  var MAX_REMOUNTS = 20;

  // The snippet may be pasted twice, or run again by a client-side router.
  var LOADED = Symbol.for('example.feedback-widget');
  if (window[LOADED]) return;
  window[LOADED] = true;

  var CSS = `
    *, *::before, *::after { box-sizing: border-box; }
    [hidden] { display: none !important; }

    .root {
      position: fixed;
      inset: auto 24px 24px auto;
      z-index: 2147483647;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 12px;
      width: auto;
      height: auto;
      max-width: none;
      max-height: none;
      margin: 0;
      padding: 0;
      border: 0;
      overflow: visible;
      background: transparent;
      color: #1a1a1a;
      color-scheme: only light;
      font: 400 16px/24px Arial, Helvetica, sans-serif;
      text-align: left;
      -webkit-text-size-adjust: 100%;
      text-size-adjust: 100%;
      pointer-events: none;
    }
    .root > * { pointer-events: auto; }

    button {
      appearance: none;
      -webkit-appearance: none;
      min-width: 0;
      height: 44px;
      margin: 0;
      padding: 0 16px;
      border: 2px solid #1a1a1a;
      border-radius: 8px;
      background: #1a1a1a;
      color: #fff;
      font: inherit;
      text-align: center;
      white-space: nowrap;
      cursor: pointer;
      touch-action: manipulation;
    }
    button:hover { background: #333; }

    /* White gap plus dark outline: visible on light and dark pages. */
    button:focus-visible,
    input:focus-visible,
    textarea:focus-visible,
    .message:focus-visible {
      outline: 2px solid #1a1a1a;
      outline-offset: 2px;
      box-shadow: 0 0 0 2px #fff;
    }

    .launcher { flex: none; }
    .launcher:not(:focus-visible) {
      box-shadow: 0 0 0 1px rgba(255, 255, 255, .4), 0 2px 8px rgba(0, 0, 0, .3);
    }

    .panel {
      width: 320px;
      max-width: calc(100vw - 48px);
      /* Window minus both margins, the launcher and the gap. */
      max-height: calc(100vh - 104px);
      max-height: calc(100dvh - 104px);
      padding: 20px;
      overflow: auto;
      overscroll-behavior: contain;
      border: 1px solid #ccc;
      border-radius: 12px;
      background: #fff;
      box-shadow: 0 8px 32px rgba(0, 0, 0, .25);
    }
    .panel:focus { outline: none; }

    h2 { margin: 0 0 12px; font: inherit; font-weight: 700; }

    .ratings { display: flex; gap: 8px; margin: 0 0 16px; }
    .ratings button { flex: 1 1 0; padding: 0; }
    .ratings button[aria-pressed="true"] {
      background: #fff;
      color: #1a1a1a;
      font-weight: 700;
    }

    .good { margin: 0 0 16px; }
    .good-title { margin: 0 0 4px; }
    .check {
      display: flex;
      align-items: center;
      gap: 8px;
      width: fit-content;
      padding: 4px 0;
      cursor: pointer;
    }
    .check input {
      flex: none;
      width: 20px;
      height: 20px;
      margin: 0;
      accent-color: #1a1a1a;
      cursor: pointer;
    }

    .comment-label { display: block; margin: 0 0 4px; }
    textarea {
      appearance: none;
      -webkit-appearance: none;
      display: block;
      width: 100%;
      height: 88px;
      min-height: 48px;
      margin: 0 0 16px;
      padding: 8px;
      border: 1px solid #767676;
      border-radius: 8px;
      background: #fff;
      color: #1a1a1a;
      font: inherit;
      resize: vertical;
    }

    .message { margin: 0; }
    .message:not(:empty) { margin: 0 0 16px; }

    .actions { display: flex; gap: 8px; }
    .actions button { flex: 1 1 0; }
    .actions button[aria-disabled="true"] { cursor: default; }

    @media (forced-colors: active) {
      .ratings button[aria-pressed="true"] {
        forced-color-adjust: none;
        border-color: Highlight;
        background: Highlight;
        color: HighlightText;
      }
    }
    @media print { .root { display: none !important; } }
  `;

  function el(tag, attrs, parent, text) {
    var node = document.createElement(tag);
    for (var name in attrs) node.setAttribute(name, attrs[name]);
    if (text) node.textContent = text;
    if (parent) parent.appendChild(node);
    return node;
  }

  function init() {
    // ---- Host and shadow root ----

    var host = el('div', { lang: 'en' });
    // Inline !important beats every page rule. "all" also resets inherited
    // properties, but does not cover direction and unicode-bidi.
    host.style.setProperty('all', 'initial', 'important');
    host.style.setProperty('display', 'contents', 'important');
    host.style.setProperty('direction', 'ltr', 'important');
    host.style.setProperty('unicode-bidi', 'normal', 'important');

    var shadow = host.attachShadow({ mode: 'open' });
    var sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    shadow.adoptedStyleSheets = [sheet];

    // ---- Elements ----

    var root = el('div', { 'class': 'root', popover: 'manual' }, shadow);
    var panel = el('div', {
      'class': 'panel', id: 'panel', role: 'dialog',
      'aria-labelledby': 'title', tabindex: '-1'
    }, root);
    panel.hidden = true;

    var fields = el('div', {}, panel);
    el('h2', { id: 'title' }, fields, 'How was your visit?');

    var rating = 0;
    var ratingButtons = [];
    var ratings = el('div', {
      'class': 'ratings', role: 'group', 'aria-labelledby': 'title'
    }, fields);
    [1, 2, 3, 4, 5].forEach(function (value) {
      var button = el('button', {
        type: 'button', 'aria-pressed': 'false'
      }, ratings, String(value));
      button.addEventListener('click', function () {
        setRating(value);
        if (!sending) message.textContent = '';
      });
      ratingButtons.push(button);
    });

    var good = el('div', {
      'class': 'good', role: 'group', 'aria-labelledby': 'good-title'
    }, fields);
    el('p', { 'class': 'good-title', id: 'good-title' }, good, 'What was good?');
    var checkboxes = ['Staff', 'Price', 'Speed'].map(function (name) {
      var label = el('label', { 'class': 'check' }, good);
      var input = el('input', { type: 'checkbox', value: name }, label);
      el('span', {}, label, name);
      return input;
    });

    el('label', { 'class': 'comment-label', 'for': 'comment' }, fields, 'Comment');
    var comment = el('textarea', { id: 'comment' }, fields);

    // Always rendered, so screen readers announce changes to it.
    var message = el('p', {
      'class': 'message', role: 'status', tabindex: '-1'
    }, panel);

    var actions = el('div', { 'class': 'actions' }, panel);
    var sendButton = el('button', { type: 'button' }, actions, 'Send');
    var closeButton = el('button', { type: 'button' }, actions, 'Close');

    var launcher = el('button', {
      type: 'button', 'class': 'launcher',
      'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-controls': 'panel'
    }, root, 'Give feedback');

    // ---- Behaviour ----

    var sending = false;
    var sent = false;

    function setRating(value) {
      rating = value;
      ratingButtons.forEach(function (button, index) {
        button.setAttribute('aria-pressed', String(index + 1 === value));
      });
    }

    function reset() {
      sent = false;
      setRating(0);
      checkboxes.forEach(function (box) { box.checked = false; });
      comment.value = '';
      message.textContent = '';
      fields.hidden = false;
      sendButton.hidden = false;
    }

    function open() {
      panel.hidden = false;
      launcher.setAttribute('aria-expanded', 'true');
      panel.scrollTop = 0;
      panel.focus({ preventScroll: true });
    }

    function close() {
      launcher.focus({ preventScroll: true });
      panel.hidden = true;
      launcher.setAttribute('aria-expanded', 'false');
      // Unsent input is kept; after "Thank you" the next open starts fresh.
      if (sent) reset();
    }

    function buildBody() {
      // Only primitives go through JSON.stringify: old versions of Prototype.js
      // add Array.prototype.toJSON, which would turn "good" into a string.
      var names = '';
      checkboxes.forEach(function (box) {
        if (box.checked) names += (names ? ',' : '') + JSON.stringify(box.value);
      });
      return '{"rating":' + rating +
        ',"good":[' + names + ']' +
        ',"comment":' + JSON.stringify(comment.value.trim()) + '}';
    }

    async function send() {
      if (sending || sent) return;
      if (!rating) {
        message.textContent = 'Please choose a rating from 1 to 5.';
        ratingButtons[0].focus();
        return;
      }

      sending = true;
      // aria-disabled instead of disabled, which would drop keyboard focus.
      sendButton.setAttribute('aria-disabled', 'true');
      message.textContent = 'Sending…';

      var controller = new AbortController();
      var timer = setTimeout(function () { controller.abort(); }, TIMEOUT_MS);
      var ok = false;
      try {
        var response = await fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: buildBody(),
          credentials: 'omit',
          signal: controller.signal
        });
        ok = response.ok;
      } catch (error) {
        // Offline, timed out, or blocked by the page's connect-src policy.
      }
      clearTimeout(timer);

      sending = false;
      sendButton.removeAttribute('aria-disabled');

      if (!ok) {
        message.textContent = 'Could not send. Please try again.';
        message.scrollIntoView({ block: 'nearest' });
        return;
      }

      sent = true;
      // Move focus only if the visitor is still in the panel.
      var focusInPanel = panel.contains(shadow.activeElement);
      message.textContent = 'Thank you';
      if (focusInPanel) message.focus({ preventScroll: true });
      fields.hidden = true;
      sendButton.hidden = true;
    }

    launcher.addEventListener('click', function () {
      if (panel.hidden) open(); else close();
    });
    closeButton.addEventListener('click', close);
    sendButton.addEventListener('click', send);

    // Capture on window, so page code that stops key events cannot block it.
    window.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape' || panel.hidden) return;
      // Escape that only cancels an IME composition.
      if (event.isComposing || event.keyCode === 229) return;
      if (event.target === host) {
        // Do not also close something that belongs to the page.
        event.preventDefault();
        event.stopPropagation();
      }
      close();
    }, true);

    // Keep our events from page handlers: single-key shortcuts, focus traps,
    // copy/paste blockers, smooth-scroll libraries and so on.
    [
      'keydown', 'keypress', 'keyup', 'beforeinput', 'input',
      'click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup',
      'touchstart', 'touchmove', 'touchend', 'wheel',
      'focusin', 'focusout', 'copy', 'cut', 'paste', 'contextmenu', 'selectstart'
    ].forEach(function (type) {
      host.addEventListener(type, function (event) {
        event.stopPropagation();
      }, { passive: true });
    });

    // ---- Mounting ----

    function mount() {
      // On <html>, not <body>: frameworks often replace or hide body content.
      document.documentElement.appendChild(host);
      try {
        root.showPopover();
      } catch (error) {
        // Without the top layer, position: fixed and z-index still apply.
        root.removeAttribute('popover');
      }
    }

    mount();

    // Put the widget back if the page removes it, but never fight forever.
    var remounts = 0;
    var observer = new MutationObserver(function () {
      if (host.isConnected || !document.documentElement) return;
      if (++remounts > MAX_REMOUNTS) {
        observer.disconnect();
        return;
      }
      mount();
      observer.observe(document.documentElement, { childList: true });
    });
    observer.observe(document, { childList: true });
    observer.observe(document.documentElement, { childList: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
