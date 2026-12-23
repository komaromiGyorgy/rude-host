/*! Feedback widget. Embed with: <script src="https://cdn.example.test/widget.js"></script> */
(function () {
  'use strict';

  var ENDPOINT = 'https://api.example.test/feedback';
  var TAG = 'x-feedback-widget';
  var TIMEOUT_MS = 15000;
  var FLAG = '__feedbackWidgetLoaded';

  // The snippet may be pasted twice (theme plus tag manager).
  if (window[FLAG]) return;
  window[FLAG] = true;

  // Styles use constructable stylesheets and CSSOM, which work under a
  // Content-Security-Policy without 'unsafe-inline'. No innerHTML is used,
  // so Trusted Types policies do not apply.
  var CSS = [
    '*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }',
    '[hidden] { display: none !important; }',
    '.root {',
    '  display: flex; flex-direction: column; align-items: flex-end; gap: 12px;',
    '  font: normal 400 16px/1.5 Arial, Helvetica, sans-serif;',
    '  color: #1a1a1a; text-align: left; -webkit-text-size-adjust: 100%; text-size-adjust: 100%;',
    '}',
    '.panel {',
    '  width: 320px; max-width: calc(100vw - 48px);',
    '  max-height: calc(100vh - 108px); max-height: calc(100dvh - 108px);',
    '  overflow: auto; overscroll-behavior: contain; padding: 20px;',
    '  background: #fff; border: 1px solid #d0d0d0; border-radius: 8px;',
    '  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.2);',
    '}',
    '.form { display: flex; flex-direction: column; gap: 14px; }',
    'h2 { font-size: 18px; font-weight: 700; line-height: 1.3; margin-bottom: 14px; }',
    'button, textarea, input { font: inherit; letter-spacing: normal; }',
    'button {',
    '  -webkit-appearance: none; appearance: none; cursor: pointer;',
    '  min-height: 40px; padding: 7px 16px; border-radius: 6px;',
    '  border: 2px solid #1a1a1a; background: #1a1a1a; color: #fff;',
    '}',
    'button:hover { background: #3a3a3a; }',
    'button:focus-visible, textarea:focus-visible, input:focus-visible {',
    '  outline: 3px solid #1a6fd6; outline-offset: 2px;',
    '}',
    '.ratings { display: flex; gap: 8px; }',
    '.ratings button { flex: 1; min-width: 0; padding: 7px 0; }',
    // The chosen rating is inverted so it stands out from the other dark buttons.
    '.ratings button[aria-pressed="true"] { background: #fff; color: #1a1a1a; font-weight: 700; box-shadow: inset 0 0 0 2px #1a1a1a; }',
    '.checks { display: flex; flex-wrap: wrap; gap: 4px 16px; }',
    '.caption { width: 100%; }',
    '.check { display: flex; align-items: center; gap: 6px; min-height: 28px; cursor: pointer; }',
    'input { width: 18px; height: 18px; accent-color: #1a1a1a; cursor: pointer; }',
    '.comment { display: flex; flex-direction: column; gap: 4px; }',
    'textarea {',
    '  display: block; width: 100%; min-height: 80px; resize: vertical; padding: 8px;',
    '  color: #1a1a1a; background: #fff; border: 1px solid #767676; border-radius: 6px;',
    '}',
    '.status:not(:empty) { margin-bottom: 14px; }',
    '.actions { display: flex; gap: 8px; }',
    '.actions button { flex: 1; }',
    'button[aria-disabled="true"] { opacity: 0.6; cursor: default; }',
    '@media (forced-colors: active) {',
    '  .ratings button[aria-pressed="true"] { background: Highlight; color: HighlightText; }',
    '}',
    '@media print { .root { display: none; } }'
  ].join('\n');

  // Page-level rules for the host's pseudo-elements, which site-wide
  // selectors such as *::before or ::backdrop could otherwise paint.
  var PAGE_CSS =
    TAG + '::before, ' + TAG + '::after { content: none !important; }\n' +
    TAG + '::backdrop { display: none !important; }';

  var host, openButton, panel, form, status, comment, sendButton, closeButton;
  var ratingButtons = [];
  var checkboxes = [];
  var rating = 0;
  var sending = false;
  var sent = false;

  function el(tag, props, children) {
    var node = document.createElement(tag);
    var key, i;
    for (key in props) {
      if (!Object.prototype.hasOwnProperty.call(props, key)) continue;
      if (key === 'text') node.textContent = props[key];
      else node.setAttribute(key, props[key]);
    }
    if (children) {
      for (i = 0; i < children.length; i++) node.appendChild(children[i]);
    }
    return node;
  }

  function sheet(css) {
    var s = new CSSStyleSheet();
    s.replaceSync(css);
    return s;
  }

  function addRatingButton(group, value) {
    var button = el('button', { type: 'button', 'aria-pressed': 'false', text: String(value) });
    button.addEventListener('click', function () {
      rating = value;
      for (var i = 0; i < ratingButtons.length; i++) {
        ratingButtons[i].setAttribute('aria-pressed', String(i === value - 1));
      }
      status.textContent = '';
    });
    ratingButtons.push(button);
    group.appendChild(button);
  }

  function addCheckbox(group, name) {
    var input = el('input', { type: 'checkbox', value: name });
    checkboxes.push(input);
    group.appendChild(el('label', { 'class': 'check' }, [input, el('span', { text: name })]));
  }

  function build() {
    var i;
    var ratings = el('div', { 'class': 'ratings', role: 'group', 'aria-label': 'Rating, 1 to 5' });
    for (i = 1; i <= 5; i++) addRatingButton(ratings, i);

    var checks = el('div', { 'class': 'checks', role: 'group', 'aria-labelledby': 'good' },
      [el('div', { 'class': 'caption', id: 'good', text: 'What was good?' })]);
    var names = ['Staff', 'Price', 'Speed'];
    for (i = 0; i < names.length; i++) addCheckbox(checks, names[i]);

    comment = el('textarea', { rows: '3', maxlength: '5000' });

    form = el('div', { 'class': 'form' }, [
      ratings,
      checks,
      el('label', { 'class': 'comment' }, [el('span', { text: 'Comment' }), comment])
    ]);
    form.style.marginBottom = '14px';

    status = el('div', { 'class': 'status', role: 'status' });
    sendButton = el('button', { type: 'button', text: 'Send' });
    closeButton = el('button', { type: 'button', text: 'Close' });

    panel = el('div', { 'class': 'panel', role: 'dialog', 'aria-labelledby': 'title', id: 'panel' }, [
      el('h2', { id: 'title', text: 'How was your visit?' }),
      form,
      status,
      el('div', { 'class': 'actions' }, [sendButton, closeButton])
    ]);
    panel.hidden = true;

    openButton = el('button', {
      type: 'button',
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      'aria-controls': 'panel',
      text: 'Give feedback'
    });

    openButton.addEventListener('click', function () {
      if (panel.hidden) open();
      else close();
    });
    closeButton.addEventListener('click', close);
    sendButton.addEventListener('click', send);

    return el('div', { 'class': 'root', lang: 'en' }, [panel, openButton]);
  }

  function open() {
    if (sent) {
      sent = false;
      status.textContent = '';
      form.hidden = false;
      sendButton.hidden = false;
    }
    panel.hidden = false;
    openButton.setAttribute('aria-expanded', 'true');
    ratingButtons[rating ? rating - 1 : 0].focus({ preventScroll: true });
  }

  function close() {
    panel.hidden = true;
    openButton.setAttribute('aria-expanded', 'false');
    openButton.focus({ preventScroll: true });
  }

  // Built by hand because some old libraries (e.g. Prototype.js) add
  // Array.prototype.toJSON, which makes JSON.stringify encode arrays as strings.
  function payload() {
    var good = '';
    for (var i = 0; i < checkboxes.length; i++) {
      if (checkboxes[i].checked) good += (good ? ',' : '') + JSON.stringify(checkboxes[i].value);
    }
    return '{"rating":' + rating + ',"good":[' + good + '],"comment":' + JSON.stringify(comment.value) + '}';
  }

  function reset() {
    var i;
    rating = 0;
    for (i = 0; i < ratingButtons.length; i++) ratingButtons[i].setAttribute('aria-pressed', 'false');
    for (i = 0; i < checkboxes.length; i++) checkboxes[i].checked = false;
    comment.value = '';
  }

  function setSending(value) {
    sending = value;
    // aria-disabled rather than disabled, so the button keeps keyboard focus.
    sendButton.setAttribute('aria-disabled', String(value));
    form.inert = value;
  }

  function send() {
    if (sending) return;
    if (!rating) {
      status.textContent = 'Please choose a rating from 1 to 5.';
      ratingButtons[0].focus();
      return;
    }

    setSending(true);
    status.textContent = 'Sending\u2026';

    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, TIMEOUT_MS);

    function fail() {
      clearTimeout(timer);
      setSending(false);
      status.textContent = 'Could not send. Please try again.';
    }

    try {
      fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload(),
        credentials: 'omit',
        signal: controller.signal
      }).then(function (response) {
        if (!response.ok) return fail();
        clearTimeout(timer);
        var hadFocus = host.shadowRoot ? host.shadowRoot.activeElement === sendButton : false;
        setSending(false);
        reset();
        sent = true;
        form.hidden = true;
        sendButton.hidden = true;
        status.textContent = 'Thank you';
        if (hadFocus) closeButton.focus({ preventScroll: true });
      }, fail);
    } catch (e) {
      fail();
    }
  }

  // The top layer keeps the widget above any z-index and unaffected by
  // transforms or filters on the page.
  function raise() {
    try {
      if (host.showPopover && !host.matches(':popover-open')) host.showPopover();
    } catch (e) { /* The fixed position and z-index below still apply. */ }
  }

  function mount() {
    host = document.createElement(TAG);

    // Inline !important wins over the site's own !important rules.
    var styles = {
      all: 'initial',
      display: 'block',
      position: 'fixed',
      top: 'auto',
      left: 'auto',
      right: '24px',
      bottom: '24px',
      'z-index': '2147483647',
      overflow: 'visible',
      direction: 'ltr'
    };
    for (var name in styles) {
      if (Object.prototype.hasOwnProperty.call(styles, name)) {
        host.style.setProperty(name, styles[name], 'important');
      }
    }
    host.setAttribute('popover', 'manual');

    // The private reference to the root is also used for focus checks.
    var root = host.attachShadow({ mode: 'open' });
    root.adoptedStyleSheets = [sheet(CSS)];
    root.appendChild(build());
    document.adoptedStyleSheets = [].concat.call([], Array.prototype.slice.call(document.adoptedStyleSheets), [sheet(PAGE_CSS)]);

    // Keep typing in the widget from triggering the site's keyboard shortcuts.
    function contain(event) { event.stopPropagation(); }
    host.addEventListener('keydown', contain);
    host.addEventListener('keyup', contain);
    host.addEventListener('keypress', contain);

    // Capture phase, so site scripts cannot swallow Escape first.
    window.addEventListener('keydown', function (event) {
      if ((event.key !== 'Escape' && event.key !== 'Esc') || event.isComposing || panel.hidden) return;
      // With focus in the widget, Escape belongs to the widget alone.
      if (event.target === host) {
        event.preventDefault();
        event.stopPropagation();
      }
      close();
    }, true);

    // Appended to <html>, not <body>: body transforms and body swaps by
    // single-page navigation then do not affect the widget.
    document.documentElement.appendChild(host);
    raise();

    // Put the widget back if a page script removes it.
    new MutationObserver(function () {
      if (host.parentNode !== document.documentElement) {
        document.documentElement.appendChild(host);
        raise();
      }
    }).observe(document.documentElement, { childList: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();
