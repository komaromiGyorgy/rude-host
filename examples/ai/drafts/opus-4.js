/*
 * Feedback widget. Usage: <script src="https://cdn.example.test/widget.js"></script>
 *
 * Runs on pages we do not control, so:
 * - The UI lives in a shadow root; the host element is reset with inline
 *   !important styles, which no page stylesheet can override.
 * - Styles use a constructed stylesheet and markup uses DOM calls only, so a
 *   strict style-src or Trusted Types policy does not break it.
 * - The UI is a manual popover, so it sits above any z-index and stays fixed
 *   to the window even when the page has transforms on its ancestors.
 * - This file is ASCII only, because the page decides the character set.
 *
 * A page with a connect-src policy must allow https://api.example.test, and the
 * API must answer CORS preflight requests. Otherwise the user sees an error.
 */
(function () {
  'use strict';

  var ENDPOINT = 'https://api.example.test/feedback';
  var TIMEOUT_MS = 20000;
  var MAX_REMOUNTS = 20;

  // Run once per page, even if the script tag is pasted twice.
  var LOADED = Symbol.for('example.test/feedback-widget');
  if (window[LOADED]) return;
  Object.defineProperty(window, LOADED, { value: true });

  var CSS = [
    '*, *::before, *::after { box-sizing: border-box; }',
    '[hidden] { display: none !important; }',

    '.root {',
    '  position: fixed; inset: auto 24px 24px auto; z-index: 2147483647;',
    '  display: flex; flex-direction: column-reverse; align-items: flex-end; gap: 12px;',
    '  width: auto; height: auto; max-width: none; max-height: calc(100vh - 48px);',
    '  max-height: calc(100dvh - 48px);',
    '  margin: 0; padding: 0; border: 0; overflow: visible; background: transparent;',
    '  color: #1a1a1a; color-scheme: only light; pointer-events: none;',
    '  font: 400 16px/1.5 Arial, Helvetica, sans-serif; text-align: left;',
    '  -webkit-text-size-adjust: 100%; text-size-adjust: 100%;',
    '}',

    'button {',
    '  -webkit-appearance: none; appearance: none; position: relative;',
    '  margin: 0; padding: 10px 16px; min-height: 44px;',
    '  border: 0; border-radius: 6px; background: #1a1a1a; color: #fff;',
    '  font: inherit; text-align: center; cursor: pointer; touch-action: manipulation;',
    '}',
    'button:hover { background: #333; }',
    'button[aria-disabled="true"] { opacity: 0.6; cursor: default; }',
    'button:focus-visible, input:focus-visible, textarea:focus-visible {',
    '  outline: 3px solid #1a73e8; outline-offset: 2px;',
    '}',

    '.launcher {',
    '  flex: none; pointer-events: auto; white-space: nowrap;',
    '  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.6), 0 2px 8px rgba(0, 0, 0, 0.3);',
    '}',
    '.launcher:focus-visible { box-shadow: 0 0 0 2px #fff; }',

    '.panel {',
    '  width: 320px; max-width: calc(100vw - 48px); min-height: 0; padding: 16px;',
    '  overflow: auto; overscroll-behavior: contain; pointer-events: auto;',
    '  background: #fff; color: #1a1a1a; border-radius: 8px;',
    '  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.15), 0 4px 24px rgba(0, 0, 0, 0.25);',
    '}',
    '.panel:focus { outline: none; }',
    '@media (forced-colors: active) {',
    '  .panel, button { border: 1px solid; }',
    '}',

    'h2, p { margin: 0; padding: 0; font: inherit; }',
    'h2 { font-weight: 700; }',

    '.ratings { display: flex; gap: 8px; margin: 12px 0 16px; }',
    '.ratings button { flex: 1 1 0; min-width: 0; padding: 10px 0; }',
    '.ratings button[aria-pressed="true"] { font-weight: 700; }',
    '.ratings button[aria-pressed="true"]::after {',
    '  content: ""; position: absolute; inset: 4px;',
    '  border: 2px solid #fff; border-radius: 4px;',
    '}',

    '.good { margin: 0 0 12px; }',
    '.check { display: flex; align-items: center; gap: 8px; min-height: 32px; cursor: pointer; }',
    'input {',
    '  flex: none; width: 18px; height: 18px; margin: 0;',
    '  accent-color: #1a1a1a; cursor: pointer;',
    '}',

    '.comment-label { display: block; margin: 0 0 4px; }',
    'textarea {',
    '  -webkit-appearance: none; appearance: none; display: block;',
    '  width: 100%; height: 88px; min-height: 60px; margin: 0; padding: 8px;',
    '  border: 1px solid #767676; border-radius: 6px; background: #fff; color: #1a1a1a;',
    '  font: inherit; resize: vertical;',
    '}',

    '.status:not(:empty) { margin-top: 12px; }',
    '.actions { display: flex; gap: 8px; margin-top: 16px; }',
    '.actions button { flex: 1 1 0; }',

    '@media print { .root { display: none !important; } }'
  ].join('\n');

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (name) {
      node.setAttribute(name, attrs[name]);
    });
    (children || []).forEach(function (child) {
      node.appendChild(
        typeof child === 'string' ? document.createTextNode(child) : child
      );
    });
    return node;
  }

  function start() {
    var rating = 0;
    var sending = false;
    var sent = false;

    // ---- Markup ----

    var launcher = el('button', {
      type: 'button',
      'class': 'launcher',
      'aria-expanded': 'false',
      'aria-controls': 'panel'
    }, ['Give feedback']);

    var ratingButtons = [1, 2, 3, 4, 5].map(function (value) {
      var button = el('button', { type: 'button', 'aria-pressed': 'false' }, [String(value)]);
      button.addEventListener('click', function () {
        setRating(value);
        status.textContent = '';
      });
      return button;
    });

    var checkboxes = ['Staff', 'Price', 'Speed'].map(function (name) {
      return el('input', { type: 'checkbox', value: name });
    });

    var comment = el('textarea', { id: 'comment', rows: '3' });

    var form = el('div', {}, [
      el('h2', { id: 'title' }, ['How was your visit?']),
      el('div', { 'class': 'ratings', role: 'group', 'aria-labelledby': 'title' }, ratingButtons),
      el('div', { 'class': 'good', role: 'group', 'aria-labelledby': 'good-title' }, [
        el('p', { id: 'good-title' }, ['What was good?'])
      ].concat(checkboxes.map(function (box) {
        return el('label', { 'class': 'check' }, [box, box.value]);
      }))),
      el('label', { 'class': 'comment-label', 'for': 'comment' }, ['Comment']),
      comment
    ]);

    var thanks = el('h2', { id: 'thanks', tabindex: '-1', hidden: '' }, ['Thank you']);
    thanks.style.outline = 'none';

    var status = el('p', { 'class': 'status', role: 'status' });
    var sendButton = el('button', { type: 'button' }, ['Send']);
    var closeButton = el('button', { type: 'button' }, ['Close']);

    var panel = el('div', {
      id: 'panel',
      'class': 'panel',
      role: 'dialog',
      'aria-labelledby': 'title',
      tabindex: '-1',
      hidden: ''
    }, [
      form,
      thanks,
      status,
      el('div', { 'class': 'actions' }, [sendButton, closeButton])
    ]);

    var root = el('div', { 'class': 'root', popover: 'manual' }, [launcher, panel]);

    var host = el('div', { lang: 'en', dir: 'ltr' });
    // "all" must come first. It does not cover direction and unicode-bidi.
    // The zero size and overflow hide any ::before/::after the page adds to the
    // host; the fixed UI inside is not clipped by them.
    [
      ['all', 'initial'],
      ['direction', 'ltr'],
      ['unicode-bidi', 'isolate'],
      ['display', 'block'],
      ['position', 'fixed'],
      ['right', '0'],
      ['bottom', '0'],
      ['width', '0'],
      ['height', '0'],
      ['overflow', 'hidden'],
      ['z-index', '2147483647']
    ].forEach(function (rule) {
      host.style.setProperty(rule[0], rule[1], 'important');
    });

    var shadow = host.attachShadow({ mode: 'open' });
    var sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    shadow.adoptedStyleSheets = [sheet];
    shadow.appendChild(root);

    // ---- Behaviour ----

    function setRating(value) {
      rating = value;
      ratingButtons.forEach(function (button, index) {
        button.setAttribute('aria-pressed', String(index + 1 === value));
      });
    }

    function showThanks(show) {
      sent = show;
      form.hidden = show;
      sendButton.hidden = show;
      thanks.hidden = !show;
      panel.setAttribute('aria-labelledby', show ? 'thanks' : 'title');
    }

    function resetForm() {
      setRating(0);
      checkboxes.forEach(function (box) { box.checked = false; });
      comment.value = '';
      status.textContent = '';
    }

    function openPanel() {
      panel.hidden = false;
      launcher.setAttribute('aria-expanded', 'true');
      window.addEventListener('keydown', onKeydown, true);
      panel.focus({ preventScroll: true });
    }

    // An unsent draft survives closing; after "Thank you" the form starts fresh.
    function closePanel() {
      panel.hidden = true;
      launcher.setAttribute('aria-expanded', 'false');
      window.removeEventListener('keydown', onKeydown, true);
      if (sent) showThanks(false);
      launcher.focus({ preventScroll: true });
    }

    // Listens on window in the capture phase so page handlers cannot swallow it.
    function onKeydown(event) {
      // Escape during text composition cancels the composition, not the panel.
      if (event.key !== 'Escape' || event.isComposing || event.keyCode === 229) return;
      if (event.target === host) {
        // Do not also close something of the page's own.
        event.preventDefault();
        event.stopPropagation();
      }
      closePanel();
    }

    // Built by hand: old libraries such as Prototype.js add Array.prototype.toJSON,
    // which makes JSON.stringify turn arrays into strings.
    function buildBody() {
      var good = checkboxes
        .filter(function (box) { return box.checked; })
        .map(function (box) { return JSON.stringify(box.value); })
        .join(',');
      return '{"rating":' + rating +
        ',"good":[' + good + ']' +
        ',"comment":' + JSON.stringify(comment.value.trim()) + '}';
    }

    function setSending(value) {
      sending = value;
      // Not the disabled attribute: that would drop keyboard focus.
      sendButton.setAttribute('aria-disabled', String(value));
    }

    function send() {
      if (sending) return;
      if (!rating) {
        status.textContent = 'Please choose a rating from 1 to 5.';
        ratingButtons[0].focus();
        return;
      }

      setSending(true);
      status.textContent = 'Sending...';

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
        var hadFocus = !panel.hidden && panel.contains(shadow.activeElement);
        resetForm();
        showThanks(true);
        if (hadFocus) thanks.focus({ preventScroll: true });
        else if (!panel.hidden) status.textContent = '';
      }).catch(function () {
        status.textContent = 'Could not send your feedback. Please try again.';
      }).then(function () {
        clearTimeout(timer);
        setSending(false);
      });
    }

    launcher.addEventListener('click', function () {
      if (panel.hidden) openPanel();
      else closePanel();
    });
    closeButton.addEventListener('click', closePanel);
    sendButton.addEventListener('click', send);

    // Keep these from page-level handlers: keyboard shortcuts that fire while
    // typing, focus traps, scroll hijacking, and "no select / no paste" scripts.
    // Clicks still bubble, so the page's own menus close as usual.
    [
      'keydown', 'keypress', 'keyup', 'beforeinput', 'input', 'change',
      'focusin', 'focusout', 'mousedown', 'selectstart', 'contextmenu',
      'copy', 'cut', 'paste', 'wheel', 'touchstart', 'touchmove'
    ].forEach(function (type) {
      shadow.addEventListener(type, function (event) {
        event.stopPropagation();
      }, { passive: true });
    });

    // ---- Mounting ----

    // Attached to <html>, not <body>: it survives frameworks that replace the
    // body, and modals that make the body's children inert.
    function mount() {
      document.documentElement.appendChild(host);
      try {
        root.showPopover();
      } catch (error) {
        // No popover support: position: fixed and z-index still apply.
      }
    }

    // Put the widget back if the page removes it (for example when a framework
    // re-renders the whole document). Limited, so we never loop against a page
    // that removes it on purpose.
    var remounts = 0;
    var observer = new MutationObserver(function () {
      if (host.isConnected || !document.documentElement) return;
      if (remounts++ >= MAX_REMOUNTS) {
        observer.disconnect();
        return;
      }
      mount();
      observe();
    });

    function observe() {
      observer.observe(document, { childList: true });
      observer.observe(document.documentElement, { childList: true });
    }

    mount();
    observe();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
