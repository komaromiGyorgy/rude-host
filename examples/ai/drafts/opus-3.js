/*!
 * Feedback widget
 *
 *   <script src="https://cdn.example.test/widget.js"></script>
 *
 * Sites with a Content-Security-Policy need these two entries:
 *   script-src  https://cdn.example.test
 *   connect-src https://api.example.test
 * No style-src, 'unsafe-inline' or Trusted Types exception is needed.
 *
 * Server side:
 *   - The API must answer the CORS preflight (OPTIONS) for POST with a
 *     Content-Type header, from any origin. No cookies are sent.
 *   - The CDN should send "Cross-Origin-Resource-Policy: cross-origin", so the
 *     script also loads on cross-origin isolated sites.
 *
 * Keep this file pure ASCII: browsers may decode it with the charset of the
 * host page, which is not always UTF-8.
 */
(function () {
  'use strict';

  var ENDPOINT = 'https://api.example.test/feedback';
  var TIMEOUT_MS = 15000;
  var MAX_REMOUNTS = 10;
  var GOOD_OPTIONS = ['Staff', 'Price', 'Speed'];

  // Leave the page alone in browsers that are too old.
  if (!Element.prototype.attachShadow || !('adoptedStyleSheets' in Document.prototype)) return;

  // The snippet may be pasted twice, or run again by client-side navigation.
  var LOADED = Symbol.for('example.feedback-widget');
  if (window[LOADED]) return;
  window[LOADED] = true;

  // Inside a shadow root, !important on :host wins over any page rule,
  // including the page's own !important rules. Sizes are in px because rem
  // depends on the page.
  var CSS = [
    ':host {',
    '  all: initial !important;',
    '  display: block !important;',
    '  position: fixed !important;',
    '  right: 0 !important;',
    '  bottom: 0 !important;',
    '  width: 0 !important;',
    '  height: 0 !important;',
    '  z-index: 2147483647 !important;',
    '  direction: ltr !important;',
    '  unicode-bidi: isolate !important;',
    '  color-scheme: only light !important;',
    '  font: 400 16px/1.5 Arial, Helvetica, sans-serif !important;',
    '  color: #1a1a1a !important;',
    '  -webkit-text-size-adjust: 100% !important;',
    '  text-size-adjust: 100% !important;',
    '}',
    ':host::before, :host::after { content: none !important; display: none !important; }',

    '*, *::before, *::after { box-sizing: border-box; }',
    '[hidden] { display: none !important; }',

    // Also resets the browser default styles of [popover].
    '.root {',
    '  position: fixed;',
    '  inset: auto 24px 24px auto;',
    '  display: flex;',
    '  flex-direction: column;',
    '  align-items: flex-end;',
    '  gap: 12px;',
    '  width: auto;',
    '  height: auto;',
    '  max-width: calc(100vw - 48px);',
    '  max-height: calc(100vh - 48px);',
    '  max-height: calc(100dvh - 48px);',
    '  margin: 0;',
    '  padding: 0;',
    '  border: 0;',
    '  overflow: visible;',
    '  background: transparent;',
    '  color: #1a1a1a;',
    '  pointer-events: none;',
    '}',
    '.panel, .launcher { pointer-events: auto; }',

    '.panel {',
    '  flex: 0 1 auto;',
    '  min-height: 0;',
    '  width: 320px;',
    '  max-width: 100%;',
    '  padding: 16px;',
    '  overflow-y: auto;',
    '  overscroll-behavior: contain;',
    '  background: #fff;',
    '  border: 1px solid #ccc;',
    '  border-radius: 8px;',
    '  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.2);',
    '  outline: none;',
    '}',

    'h2, p { margin: 0; font-size: 16px; line-height: 24px; }',
    'h2 { font-weight: 700; }',

    'button {',
    '  -webkit-appearance: none;',
    '  appearance: none;',
    '  margin: 0;',
    '  min-height: 44px;',
    '  padding: 8px 16px;',
    '  border: 1px solid transparent;',
    '  border-radius: 6px;',
    '  background: #1a1a1a;',
    '  color: #fff;',
    '  font: inherit;',
    '  text-align: center;',
    '  cursor: pointer;',
    '  touch-action: manipulation;',
    '}',
    'button:hover { background: #333; }',
    'button[aria-disabled="true"] { opacity: 0.6; cursor: default; }',
    // The white border keeps the button visible on dark pages.
    '.launcher { flex: none; border-color: #fff; white-space: nowrap; }',

    'button:focus-visible, input:focus-visible, textarea:focus-visible, .thanks:focus-visible {',
    '  outline: 3px solid #1a73e8;',
    '  outline-offset: 2px;',
    '}',

    '.ratings {',
    '  display: grid;',
    '  grid-template-columns: repeat(5, minmax(0, 1fr));',
    '  gap: 12px;',
    '  margin: 12px 0 16px;',
    '}',
    '.ratings button { padding: 8px 0; }',
    '.ratings button[aria-pressed="true"] {',
    '  font-weight: 700;',
    '  box-shadow: 0 0 0 2px #fff, 0 0 0 5px #1a1a1a;',
    '}',
    '.ratings button[aria-pressed="true"]:focus-visible { outline-offset: 6px; }',

    '.options { display: flex; flex-wrap: wrap; gap: 0 16px; margin-bottom: 12px; }',
    '.option { display: flex; align-items: center; gap: 8px; min-height: 36px; cursor: pointer; }',
    '.option input {',
    '  flex: none;',
    '  width: 18px;',
    '  height: 18px;',
    '  margin: 0;',
    '  accent-color: #1a1a1a;',
    '  cursor: pointer;',
    '}',

    '.comment-label { display: block; margin-bottom: 4px; }',
    'textarea {',
    '  display: block;',
    '  width: 100%;',
    '  height: 96px;',
    '  min-height: 60px;',
    '  margin: 0;',
    '  padding: 8px;',
    '  border: 1px solid #767676;',
    '  border-radius: 6px;',
    '  background: #fff;',
    '  color: #1a1a1a;',
    '  font: inherit;',
    '  resize: vertical;',
    '}',

    '.error { color: #b00020; }',
    '.error:not(:empty) { margin-top: 12px; }',
    '.actions { display: flex; gap: 8px; margin-top: 16px; }',

    '@media (forced-colors: active) {',
    '  .ratings button[aria-pressed="true"] {',
    '    forced-color-adjust: none;',
    '    background: Highlight;',
    '    color: HighlightText;',
    '  }',
    '}',
    '@media print { .root { display: none; } }'
  ].join('\n');

  // DOM is built node by node: innerHTML fails on sites with Trusted Types.
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (name) {
      node.setAttribute(name, attrs[name]);
    });
    (children || []).forEach(function (child) {
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    });
    return node;
  }

  function button(text, attrs, onClick) {
    var node = el('button', attrs, [text]);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
  }

  function start() {
    var rating = 0;
    var isOpen = false;
    var isSending = false;

    // ---- Elements ----

    var ratingButtons = [1, 2, 3, 4, 5].map(function (value) {
      return button(String(value), { 'aria-pressed': 'false' }, function () {
        setRating(value);
        error.textContent = '';
      });
    });

    var checkboxes = GOOD_OPTIONS.map(function (name) {
      return el('input', { type: 'checkbox', value: name });
    });

    var comment = el('textarea', { id: 'comment' });
    var error = el('p', { 'class': 'error', role: 'alert' });

    var form = el('div', {}, [
      el('h2', { id: 'title' }, ['How was your visit?']),
      el('div', { 'class': 'ratings', role: 'group', 'aria-labelledby': 'title' }, ratingButtons),
      el('p', { id: 'good' }, ['What was good?']),
      el('div', { 'class': 'options', role: 'group', 'aria-labelledby': 'good' },
        checkboxes.map(function (box) {
          return el('label', { 'class': 'option' }, [box, box.value]);
        })),
      el('label', { 'class': 'comment-label', 'for': 'comment' }, ['Comment']),
      comment,
      error
    ]);

    var thanks = el('p', { 'class': 'thanks', tabindex: '-1', hidden: '' }, ['Thank you']);
    var sendButton = button('Send', {}, send);
    var closeButton = button('Close', {}, close);

    var panel = el('div', {
      'class': 'panel',
      id: 'panel',
      role: 'dialog',
      'aria-labelledby': 'title',
      tabindex: '-1',
      hidden: ''
    }, [form, thanks, el('div', { 'class': 'actions' }, [sendButton, closeButton])]);

    var launcher = button('Give feedback', {
      'class': 'launcher',
      'aria-expanded': 'false',
      'aria-controls': 'panel'
    }, function () {
      if (isOpen) close();
      else open();
    });

    var root = el('div', { 'class': 'root', lang: 'en' }, [panel, launcher]);

    // ---- State ----

    function setRating(value) {
      rating = value;
      ratingButtons.forEach(function (node, index) {
        node.setAttribute('aria-pressed', String(index + 1 === value));
      });
    }

    function setSending(value) {
      isSending = value;
      // Not the disabled property: that would drop keyboard focus.
      sendButton.setAttribute('aria-disabled', String(value));
    }

    function showThanks(value) {
      form.hidden = value;
      sendButton.hidden = value;
      thanks.hidden = !value;
    }

    function resetForm() {
      setRating(0);
      checkboxes.forEach(function (box) { box.checked = false; });
      comment.value = '';
      error.textContent = '';
    }

    function open() {
      isOpen = true;
      panel.hidden = false;
      panel.scrollTop = 0;
      launcher.setAttribute('aria-expanded', 'true');
      window.addEventListener('keydown', onKeydown, true);
      panel.focus({ preventScroll: true });
    }

    // An unsent draft is kept, so closing by accident loses nothing.
    function close() {
      isOpen = false;
      window.removeEventListener('keydown', onKeydown, true);
      launcher.setAttribute('aria-expanded', 'false');
      launcher.focus({ preventScroll: true });
      panel.hidden = true;
      showThanks(false);
    }

    // On window in the capture phase, so Escape works wherever focus is and
    // even if the page swallows key events.
    function onKeydown(event) {
      if (event.key !== 'Escape') return;
      // This Escape only cancels an input method (e.g. Japanese) composition.
      if (event.isComposing || event.keyCode === 229) return;
      if (event.target === host) {
        // Do not also close something that belongs to the page.
        event.preventDefault();
        event.stopPropagation();
      }
      close();
    }

    // ---- Sending ----

    // The array is joined by hand: old Prototype.js versions add
    // Array.prototype.toJSON, which makes JSON.stringify turn arrays into strings.
    function buildBody() {
      var good = checkboxes
        .filter(function (box) { return box.checked; })
        .map(function (box) { return JSON.stringify(box.value); });
      return '{"rating":' + rating +
        ',"good":[' + good.join(',') + ']' +
        ',"comment":' + JSON.stringify(comment.value.trim()) + '}';
    }

    function send() {
      if (isSending) return;
      error.textContent = '';

      if (!rating) {
        error.textContent = 'Please choose a rating from 1 to 5.';
        ratingButtons[0].focus();
        return;
      }

      setSending(true);
      var controller = new AbortController();
      var timer = setTimeout(function () { controller.abort(); }, TIMEOUT_MS);

      fetch(ENDPOINT, {
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: buildBody(),
        signal: controller.signal
      }).then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
      }).then(onSent, onFailed);

      function onSent() {
        clearTimeout(timer);
        setSending(false);
        resetForm();
        if (!isOpen) return;
        // Move focus only if the visitor is still in the panel.
        var hadFocus = panel.contains(shadow.activeElement);
        showThanks(true);
        if (hadFocus) thanks.focus({ preventScroll: true });
      }

      function onFailed() {
        clearTimeout(timer);
        setSending(false);
        error.textContent = 'Could not send your feedback. Please try again.';
        if (isOpen) error.scrollIntoView({ block: 'nearest' });
      }
    }

    // ---- Mounting ----

    var host = document.createElement('feedback-widget-host');
    var shadow = host.attachShadow({ mode: 'open' });

    // A constructed stylesheet is not blocked by a strict style-src policy.
    var sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    shadow.adoptedStyleSheets = [sheet];
    shadow.appendChild(root);

    // Keep events from page handlers: single-key shortcuts that fire while
    // typing, "click outside" handlers, and focus traps of page dialogs.
    [
      'keydown', 'keypress', 'keyup', 'beforeinput', 'input',
      'copy', 'cut', 'paste', 'focusin', 'focusout',
      'click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup',
      'touchstart', 'touchmove', 'touchend', 'wheel'
    ].forEach(function (type) {
      shadow.addEventListener(type, function (event) {
        event.stopPropagation();
      }, { passive: true });
    });

    // The top layer puts the widget above every z-index and keeps it fixed to
    // the window even if the page has a transform or filter on <html>.
    // Without popover support, the fixed position and z-index still apply.
    var hasPopover = typeof root.showPopover === 'function';
    if (hasPopover) root.setAttribute('popover', 'manual');

    // On <html>, not <body>: themes often transform, zoom or replace <body>.
    function mount() {
      document.documentElement.appendChild(host);
      if (hasPopover) {
        try {
          root.showPopover();
        } catch (e) {
          // Still visible through position: fixed and z-index.
        }
      }
    }

    mount();

    // Some frameworks remove unknown nodes when they take over the page. Put
    // the widget back, but do not fight a page that keeps removing it.
    var remounts = 0;
    var observer = new MutationObserver(function () {
      if (host.isConnected) return;
      remounts += 1;
      if (remounts > MAX_REMOUNTS) {
        observer.disconnect();
        window.removeEventListener('keydown', onKeydown, true);
        return;
      }
      mount();
    });
    observer.observe(document.documentElement, { childList: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
