/*
 * Feedback widget. One file, no dependencies.
 * <script src="https://cdn.example.test/widget.js"></script>
 *
 * This file runs on pages we do not control, so it:
 *  - renders in a shadow root and resets the host element, so page CSS stays out;
 *  - styles through CSSOM and builds DOM nodes one by one, so it works under a
 *    strict style-src CSP and under Trusted Types;
 *  - avoids array helpers and array serialisation that old libraries patch;
 *  - stays ASCII, so the page's charset cannot garble it.
 */
(function () {
  'use strict';

  var FLAG = '__feedbackWidgetLoaded';
  var TAG = 'x-feedback-widget';
  var ENDPOINT = 'https://api.example.test/feedback';
  var TIMEOUT_MS = 15000;
  var TOPICS = ['Staff', 'Price', 'Speed'];

  if (window[FLAG]) return;
  window[FLAG] = true;

  var CSS = [
    '*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }',
    '[hidden] { display: none !important; }',
    '.wrap { display: flex; flex-direction: column; align-items: flex-end; gap: 12px;',
    '  font: 400 16px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;',
    '  color: #1a1a1a; text-align: left; -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }',
    '.panel { pointer-events: auto; width: 320px; max-width: calc(100vw - 48px);',
    '  max-height: calc(100vh - 116px); max-height: calc(100dvh - 116px);',
    '  overflow: auto; overscroll-behavior: contain; padding: 20px; background: #fff;',
    '  border: 1px solid #d0d0d0; border-radius: 10px; box-shadow: 0 8px 30px rgba(0,0,0,.2); }',
    'h2 { font-size: 18px; font-weight: 700; line-height: 1.3; margin-bottom: 14px; }',
    'button { appearance: none; -webkit-appearance: none; pointer-events: auto; cursor: pointer;',
    '  font: inherit; color: #fff; background: #1a1a1a; border: 1px solid #1a1a1a;',
    '  border-radius: 6px; padding: 9px 16px; }',
    'button:hover { background: #333; }',
    'button:disabled { cursor: default; opacity: .6; }',
    'button:focus-visible, input:focus-visible, textarea:focus-visible {',
    '  outline: 3px solid #1a5fd0; outline-offset: 3px; }',
    '.ratings { display: flex; gap: 8px; margin-bottom: 16px; }',
    '.ratings button { flex: 1; min-width: 0; padding: 9px 0; }',
    '.ratings button[aria-pressed="true"] { box-shadow: 0 0 0 2px #fff, 0 0 0 4px #1a1a1a;',
    '  font-weight: 700; text-decoration: underline; }',
    '.legend { margin-bottom: 6px; }',
    '.checks { display: flex; flex-wrap: wrap; gap: 8px 18px; margin-bottom: 16px; }',
    '.checks label { display: flex; align-items: center; gap: 6px; cursor: pointer; }',
    'input { width: 18px; height: 18px; accent-color: #1a1a1a; cursor: pointer; }',
    '.comment { display: block; margin-bottom: 6px; }',
    'textarea { display: block; width: 100%; min-height: 80px; resize: vertical; padding: 8px;',
    '  font: inherit; color: #1a1a1a; background: #fff; border: 1px solid #767676;',
    '  border-radius: 6px; margin-bottom: 16px; }',
    '.status:not(:empty) { margin-bottom: 14px; }',
    '.actions { display: flex; gap: 10px; }'
  ].join('\n');

  function el(tag, props, parent) {
    var node = document.createElement(tag);
    for (var key in props) {
      if (Object.prototype.hasOwnProperty.call(props, key)) {
        node.setAttribute(key, props[key]);
      }
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function text(node, value) {
    node.textContent = value;
    return node;
  }

  function addStyles(root) {
    try {
      var sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS);
      root.adoptedStyleSheets = [sheet];
    } catch (e) {
      text(el('style', {}, root), CSS);
    }
    // A page rule for ::backdrop would otherwise dim the whole page behind us.
    try {
      var outer = new CSSStyleSheet();
      outer.replaceSync(TAG + '::backdrop { display: none !important; }');
      document.adoptedStyleSheets = [].concat.call([], document.adoptedStyleSheets, outer);
    } catch (e) { /* cosmetic only */ }
  }

  function init() {
    var host = el(TAG, { lang: 'en', dir: 'ltr', popover: 'manual' });
    var rules = [
      ['all', 'initial'],
      ['display', 'block'],
      ['position', 'fixed'],
      ['right', '24px'],
      ['bottom', '24px'],
      ['z-index', '2147483647'],
      ['direction', 'ltr'],
      ['color-scheme', 'light'],
      ['pointer-events', 'none']
    ];
    for (var i = 0; i < rules.length; i++) {
      host.style.setProperty(rules[i][0], rules[i][1], 'important');
    }

    var root = host.attachShadow({ mode: 'open' });
    addStyles(root);

    var wrap = el('div', { 'class': 'wrap' }, root);
    var panel = el('div', { 'class': 'panel', role: 'dialog', 'aria-labelledby': 'title', tabindex: '-1' }, wrap);
    panel.hidden = true;
    var toggle = text(el('button', { type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' }, wrap), 'Give feedback');

    text(el('h2', { id: 'title' }, panel), 'How was your visit?');
    var form = el('div', {}, panel);

    var rating = 0;
    var ratingButtons = [];
    var ratings = el('div', { 'class': 'ratings', role: 'group', 'aria-label': 'Rating, 1 to 5' }, form);

    function setRating(value) {
      rating = value;
      for (var i = 0; i < ratingButtons.length; i++) {
        ratingButtons[i].setAttribute('aria-pressed', String(i + 1 === value));
      }
    }

    function addRating(value) {
      var button = text(el('button', { type: 'button', 'aria-pressed': 'false' }, ratings), String(value));
      button.addEventListener('click', function () {
        setRating(value);
        text(status, '');
      });
      ratingButtons.push(button);
    }
    for (var n = 1; n <= 5; n++) addRating(n);

    var group = el('div', { role: 'group', 'aria-labelledby': 'good' }, form);
    text(el('div', { 'class': 'legend', id: 'good' }, group), 'What was good?');
    var checks = el('div', { 'class': 'checks' }, group);
    var boxes = [];
    for (var t = 0; t < TOPICS.length; t++) {
      var label = el('label', {}, checks);
      boxes.push(el('input', { type: 'checkbox', value: TOPICS[t] }, label));
      text(el('span', {}, label), TOPICS[t]);
    }

    text(el('label', { 'class': 'comment', 'for': 'comment' }, form), 'Comment');
    var comment = el('textarea', { id: 'comment', rows: '3' }, form);

    var status = el('div', { 'class': 'status', role: 'status' }, panel);
    var actions = el('div', { 'class': 'actions' }, panel);
    var send = text(el('button', { type: 'button' }, actions), 'Send');
    var close = text(el('button', { type: 'button' }, actions), 'Close');

    var sending = false;
    var sent = false;

    function reset() {
      sent = false;
      setRating(0);
      for (var i = 0; i < boxes.length; i++) boxes[i].checked = false;
      comment.value = '';
      text(status, '');
      form.hidden = false;
      send.hidden = false;
    }

    function openPanel() {
      if (sent) reset();
      panel.hidden = false;
      toggle.setAttribute('aria-expanded', 'true');
      panel.focus({ preventScroll: true });
    }

    function closePanel() {
      panel.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
      toggle.focus({ preventScroll: true });
    }

    function setSending(value) {
      sending = value;
      send.disabled = value;
    }

    // Built by hand: some old libraries add Array.prototype.toJSON, which
    // makes JSON.stringify send arrays as strings.
    function payload() {
      var good = '';
      for (var i = 0; i < boxes.length; i++) {
        if (boxes[i].checked) good += (good ? ',' : '') + JSON.stringify(boxes[i].value);
      }
      return '{"rating":' + rating + ',"good":[' + good + '],"comment":' + JSON.stringify(String(comment.value)) + '}';
    }

    function submit() {
      if (sending) return;
      if (!rating) {
        text(status, 'Please choose a rating from 1 to 5.');
        ratingButtons[0].focus();
        return;
      }
      setSending(true);
      text(status, 'Sending...');

      var controller = new AbortController();
      var timer = setTimeout(function () { controller.abort(); }, TIMEOUT_MS);

      function fail() {
        clearTimeout(timer);
        setSending(false);
        text(status, 'Could not send. Please try again.');
      }

      try {
        window.fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload(),
          credentials: 'omit',
          signal: controller.signal
        }).then(function (response) {
          if (!response.ok) return fail();
          clearTimeout(timer);
          setSending(false);
          sent = true;
          var hadFocus = root.activeElement !== null;
          form.hidden = true;
          send.hidden = true;
          text(status, 'Thank you');
          if (hadFocus && !panel.hidden) close.focus({ preventScroll: true });
        }, fail);
      } catch (e) {
        fail();
      }
    }

    toggle.addEventListener('click', function () {
      if (panel.hidden) openPanel();
      else closePanel();
    });
    close.addEventListener('click', closePanel);
    send.addEventListener('click', submit);

    // Capture on window, so page scripts that stop propagation cannot block Escape.
    window.addEventListener('keydown', function (event) {
      if (panel.hidden || event.isComposing) return;
      if (event.key !== 'Escape' && event.key !== 'Esc') return;
      if (event.target === host) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
      closePanel();
    }, true);

    // Keep typing in the widget from triggering the page's keyboard shortcuts.
    function contain(event) { event.stopPropagation(); }
    host.addEventListener('keydown', contain);
    host.addEventListener('keypress', contain);
    host.addEventListener('keyup', contain);

    // The top layer keeps the widget in the window corner even when the page
    // puts a transform or filter on an ancestor, or uses huge z-index values.
    function mount() {
      document.documentElement.appendChild(host);
      try {
        host.showPopover();
      } catch (e) {
        host.removeAttribute('popover');
      }
    }
    mount();

    // Some single-page apps wipe the document when they re-render.
    var remounts = 0;
    new MutationObserver(function () {
      if (!host.isConnected && remounts < 50) {
        remounts++;
        mount();
      }
    }).observe(document.documentElement, { childList: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
