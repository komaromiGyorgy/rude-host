/*
 * Feedback widget. Usage: <script src="https://cdn.example.test/widget.js"></script>
 *
 * Runs on pages we do not control, so:
 * - The UI lives in a shadow root; page CSS cannot reach it and ours cannot leak.
 * - Styles use a constructed stylesheet and the DOM is built node by node, so
 *   strict style-src and Trusted Types policies do not break it.
 * - The UI is shown in the top layer, above any z-index and unaffected by
 *   transforms on the page.
 *
 * A site with a connect-src policy must allow https://api.example.test.
 * This file is ASCII only, so the page's charset does not matter.
 */
(function () {
  'use strict';

  var ENDPOINT = 'https://api.example.test/feedback';
  var TIMEOUT_MS = 15000;
  var MAX_REMOUNTS = 10;
  var GOOD_OPTIONS = ['Staff', 'Price', 'Speed'];
  var LOADED_FLAG = '__exampleFeedbackWidgetLoaded';

  // The snippet may be pasted twice, or re-run by a client-side router.
  if (window[LOADED_FLAG]) return;
  window[LOADED_FLAG] = true;

  var CSS = [
    // !important inside a shadow root beats !important in the page.
    ':host {',
    '  all: initial !important;',
    '  display: block !important;',
    '  position: fixed !important;',
    '  right: 0 !important;',
    '  bottom: 0 !important;',
    '  width: 0 !important;',
    '  height: 0 !important;',
    '  z-index: 2147483647 !important;',
    '}',
    '*, *::before, *::after { box-sizing: border-box; }',
    '[hidden] { display: none !important; }',

    // Also resets the browser defaults for [popover].
    '.layer {',
    '  position: fixed;',
    '  inset: auto 24px 24px auto;',
    '  display: flex;',
    '  flex-direction: column-reverse;',
    '  align-items: flex-end;',
    '  gap: 12px;',
    '  width: auto;',
    '  height: auto;',
    '  max-width: none;',
    '  max-height: calc(100vh - 48px);',
    '  max-height: calc(100dvh - 48px);',
    '  margin: 0;',
    '  padding: 0;',
    '  border: 0;',
    '  overflow: visible;',
    '  background: transparent;',
    '  color: #1a1a1a;',
    '  color-scheme: light only;',
    '  font: 400 16px/24px Arial, Helvetica, sans-serif;',
    '  direction: ltr;',
    '  text-align: left;',
    '  -webkit-text-size-adjust: 100%;',
    '  text-size-adjust: 100%;',
    '  -webkit-user-select: text;',
    '  user-select: text;',
    '  pointer-events: none;',
    '}',

    '.panel {',
    '  flex: 0 1 auto;',
    '  min-height: 0;',
    '  width: min(320px, calc(100vw - 48px));',
    '  padding: 20px;',
    '  overflow: auto;',
    '  overscroll-behavior: contain;',
    '  background: #fff;',
    '  color: #1a1a1a;',
    '  border: 1px solid #d0d0d0;',
    '  border-radius: 8px;',
    '  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.25);',
    '  outline: none;',
    '  pointer-events: auto;',
    '}',

    'h2, p { margin: 0; font: inherit; }',
    'h2, .thanks { font-weight: 700; }',
    '.thanks { outline: none; }',

    'button {',
    '  -webkit-appearance: none;',
    '  appearance: none;',
    '  min-height: 44px;',
    '  margin: 0;',
    '  padding: 9px 16px;',
    '  border: 1px solid transparent;',
    '  border-radius: 6px;',
    '  background: #1a1a1a;',
    '  background-clip: border-box;',
    '  color: #fff;',
    '  font: inherit;',
    '  text-align: center;',
    '  white-space: nowrap;',
    '  cursor: pointer;',
    '  -webkit-user-select: none;',
    '  user-select: none;',
    '  touch-action: manipulation;',
    '}',
    'button:hover { background: #333; }',
    'button[aria-disabled="true"] { opacity: 0.6; cursor: default; }',
    'button:focus-visible, input:focus-visible, textarea:focus-visible {',
    '  outline: 3px solid #2563eb;',
    '  outline-offset: 2px;',
    '}',

    // The light ring keeps the button visible on dark pages.
    '.launcher {',
    '  flex: none;',
    '  pointer-events: auto;',
    '  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.8), 0 2px 12px rgba(0, 0, 0, 0.3);',
    '}',
    '.launcher:focus-visible { box-shadow: 0 0 0 7px #fff; }',

    '.rating { display: flex; gap: 8px; margin-top: 12px; }',
    '.rating button { flex: 1 1 0; min-width: 0; padding: 9px 0; }',
    '.rating button[aria-pressed="true"] {',
    '  font-weight: 700;',
    '  box-shadow: inset 0 0 0 2px #1a1a1a, inset 0 0 0 5px #fff;',
    '}',

    '.good { margin-top: 16px; }',
    '.check {',
    '  display: flex;',
    '  align-items: center;',
    '  gap: 8px;',
    '  width: fit-content;',
    '  padding: 4px 0;',
    '  cursor: pointer;',
    '}',
    '.check input {',
    '  flex: none;',
    '  width: 18px;',
    '  height: 18px;',
    '  margin: 0;',
    '  accent-color: #1a1a1a;',
    '  cursor: pointer;',
    '}',

    '.comment-label { display: block; margin-top: 12px; }',
    'textarea {',
    '  -webkit-appearance: none;',
    '  appearance: none;',
    '  display: block;',
    '  width: 100%;',
    '  height: 90px;',
    '  min-height: 60px;',
    '  margin: 4px 0 0;',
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
    '.actions button { flex: 1 1 0; }',

    '@media (forced-colors: active) {',
    '  .rating button[aria-pressed="true"] {',
    '    forced-color-adjust: none;',
    '    background: Highlight;',
    '    color: HighlightText;',
    '  }',
    '}',
    '@media print { .layer { display: none; } }'
  ].join('\n');

  function el(tag, attrs, text) {
    var node = document.createElement(tag);
    for (var name in attrs) {
      if (Object.prototype.hasOwnProperty.call(attrs, name)) {
        node.setAttribute(name, attrs[name]);
      }
    }
    if (text) node.textContent = text;
    return node;
  }

  function addStyles(shadow) {
    try {
      var sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS);
      shadow.adoptedStyleSheets = [sheet];
    } catch (e) {
      shadow.appendChild(el('style', {}, CSS));
    }
  }

  function start() {
    var rating = 0;
    var isOpen = false;
    var isSending = false;
    var isDone = false;
    var ratingButtons = [];
    var checkboxes = [];
    var i;

    // ---- Build ----------------------------------------------------------

    var host = el('example-feedback-widget', { lang: 'en' });
    var shadow = host.attachShadow({ mode: 'open' });
    addStyles(shadow);

    // The popover is inside the shadow root, not the host itself, so that page
    // rules for ::backdrop cannot match it.
    var layer = el('div', { 'class': 'layer', popover: 'manual' });

    var launcher = el('button', {
      type: 'button',
      'class': 'launcher',
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      'aria-controls': 'panel'
    }, 'Give feedback');

    var panel = el('div', {
      id: 'panel',
      'class': 'panel',
      role: 'dialog',
      'aria-labelledby': 'title',
      tabindex: '-1',
      hidden: ''
    });

    var form = el('div', {});
    form.appendChild(el('h2', { id: 'title' }, 'How was your visit?'));

    var ratingGroup = el('div', {
      'class': 'rating',
      role: 'group',
      'aria-labelledby': 'title'
    });
    for (i = 1; i <= 5; i++) addRatingButton(i);
    form.appendChild(ratingGroup);

    var goodGroup = el('div', {
      'class': 'good',
      role: 'group',
      'aria-labelledby': 'good-title'
    });
    goodGroup.appendChild(el('p', { id: 'good-title' }, 'What was good?'));
    for (i = 0; i < GOOD_OPTIONS.length; i++) addCheckbox(GOOD_OPTIONS[i]);
    form.appendChild(goodGroup);

    form.appendChild(el('label', { 'class': 'comment-label', 'for': 'comment' }, 'Comment'));
    var comment = el('textarea', { id: 'comment' });
    form.appendChild(comment);

    var error = el('p', { 'class': 'error', role: 'alert' });
    form.appendChild(error);

    var thanks = el('p', { 'class': 'thanks', tabindex: '-1', hidden: '' }, 'Thank you');

    var actions = el('div', { 'class': 'actions' });
    var sendButton = el('button', { type: 'button' }, 'Send');
    var closeButton = el('button', { type: 'button' }, 'Close');
    actions.appendChild(sendButton);
    actions.appendChild(closeButton);

    panel.appendChild(form);
    panel.appendChild(thanks);
    panel.appendChild(actions);
    layer.appendChild(launcher);
    layer.appendChild(panel);
    shadow.appendChild(layer);

    function addRatingButton(value) {
      var button = el('button', { type: 'button', 'aria-pressed': 'false' }, String(value));
      button.addEventListener('click', function () {
        setRating(value);
        error.textContent = '';
      });
      ratingButtons.push(button);
      ratingGroup.appendChild(button);
    }

    function addCheckbox(name) {
      var label = el('label', { 'class': 'check' });
      var input = el('input', { type: 'checkbox' });
      label.appendChild(input);
      label.appendChild(el('span', {}, name));
      checkboxes.push(input);
      goodGroup.appendChild(label);
    }

    // ---- Behaviour ------------------------------------------------------

    function setRating(value) {
      rating = value;
      for (var n = 0; n < ratingButtons.length; n++) {
        ratingButtons[n].setAttribute('aria-pressed', String(n + 1 === value));
      }
    }

    function reset() {
      isDone = false;
      setRating(0);
      for (var n = 0; n < checkboxes.length; n++) checkboxes[n].checked = false;
      comment.value = '';
      error.textContent = '';
      form.hidden = false;
      sendButton.hidden = false;
      thanks.hidden = true;
      panel.setAttribute('aria-labelledby', 'title');
    }

    function open() {
      isOpen = true;
      panel.hidden = false;
      launcher.setAttribute('aria-expanded', 'true');
      panel.focus({ preventScroll: true });
    }

    function close() {
      isOpen = false;
      panel.hidden = true;
      launcher.setAttribute('aria-expanded', 'false');
      launcher.focus({ preventScroll: true });
      if (isDone) reset();
    }

    function showThanks() {
      var hadFocus = shadow.activeElement !== null;
      isDone = true;
      form.hidden = true;
      sendButton.hidden = true;
      thanks.hidden = false;
      thanks.id = 'thanks';
      panel.setAttribute('aria-labelledby', 'thanks');
      // Do not pull focus away from the page if the visitor has moved on.
      if (hadFocus) thanks.focus({ preventScroll: true });
    }

    // Only strings go through JSON.stringify: old libraries such as Prototype.js
    // add Array.prototype.toJSON, which turns arrays into quoted strings.
    function buildBody() {
      var good = '';
      for (var n = 0; n < checkboxes.length; n++) {
        if (checkboxes[n].checked) {
          good += (good ? ',' : '') + JSON.stringify(GOOD_OPTIONS[n]);
        }
      }
      return '{"rating":' + rating +
        ',"good":[' + good + ']' +
        ',"comment":' + JSON.stringify(comment.value.trim()) + '}';
    }

    function setSending(value) {
      isSending = value;
      // aria-disabled, not disabled, so the button keeps focus.
      sendButton.setAttribute('aria-disabled', String(value));
    }

    async function send() {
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
      var ok = false;
      try {
        var response = await window.fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: buildBody(),
          credentials: 'omit',
          signal: controller.signal
        });
        ok = response.ok;
      } catch (e) {
        // Offline, timed out, or blocked by the page's policy: reported below.
      }
      clearTimeout(timer);
      setSending(false);

      if (!ok) {
        error.textContent = 'Your feedback could not be sent. Please try again.';
        error.scrollIntoView({ block: 'nearest' });
      } else if (isOpen) {
        showThanks();
      } else {
        reset();
      }
    }

    launcher.addEventListener('click', function () {
      if (isOpen) close();
      else open();
    });
    closeButton.addEventListener('click', close);
    sendButton.addEventListener('click', send);

    // Capture on window: works wherever focus is, even if the page stops the event.
    window.addEventListener('keydown', function (event) {
      if (!isOpen || event.key !== 'Escape' || event.isComposing) return;
      if (event.target === host) {
        // This Escape is ours; do not also close something on the page.
        event.preventDefault();
        event.stopPropagation();
      }
      close();
    }, true);

    // Keep our events from page handlers: single-key shortcuts, modal focus
    // traps, "click outside" handlers and scroll hijacking.
    var privateEvents = [
      'keydown', 'keypress', 'keyup', 'beforeinput', 'input', 'cut', 'copy', 'paste',
      'focusin', 'focusout', 'click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup',
      'touchstart', 'touchmove', 'touchend', 'wheel'
    ];
    function stop(event) { event.stopPropagation(); }
    for (i = 0; i < privateEvents.length; i++) {
      shadow.addEventListener(privateEvents[i], stop, { passive: true });
    }

    // ---- Mount ----------------------------------------------------------

    // On <html> rather than <body>: survives routers that swap the body, and is
    // not hidden or made inert along with the page content.
    function mount() {
      document.documentElement.appendChild(host);
      try {
        layer.showPopover();
      } catch (e) {
        // No popover support: position: fixed and z-index still apply.
      }
    }

    mount();

    // Some frameworks clear unknown nodes when they take over the document.
    // The limit avoids an endless fight with a page that removes us on purpose.
    var remounts = 0;
    var observer = new MutationObserver(function () {
      if (host.isConnected) return;
      if (++remounts > MAX_REMOUNTS) observer.disconnect();
      else mount();
    });
    observer.observe(document.documentElement, { childList: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
