/*!
 * Feedback widget. Embed with:
 *   <script src="https://cdn.example.test/widget.js"></script>
 *
 * Isolation and compatibility notes:
 * - Shadow DOM keeps page CSS out and widget CSS in.
 * - Styles use a constructed stylesheet and the DOM is built node by node, so
 *   a strict style-src or Trusted Types policy does not break the widget.
 * - The top layer (popover) keeps it above page content, whatever the z-index
 *   values or transforms on the page.
 * - A site with a Content Security Policy must still allow this script
 *   (script-src) and https://api.example.test (connect-src).
 */
(function () {
  'use strict';

  var FLAG = '__feedbackWidgetLoaded';
  if (window[FLAG]) return;
  window[FLAG] = true;

  var ENDPOINT = 'https://api.example.test/feedback';
  var TIMEOUT_MS = 15000;
  var TOPICS = ['Staff', 'Price', 'Speed'];

  // Inside a shadow tree, !important :host rules beat any rule from the page.
  var CSS = [
    ':host{all:initial!important;display:block!important;position:fixed!important;',
    'inset:auto 24px 24px auto!important;margin:0!important;padding:0!important;border:0!important;',
    'width:auto!important;height:auto!important;overflow:visible!important;background:transparent!important;',
    'z-index:2147483647!important;pointer-events:none!important;direction:ltr!important;',
    'color-scheme:light!important;}',
    ':host::backdrop{display:none!important;}',

    '*,*::before,*::after{box-sizing:border-box;}',
    '[hidden]{display:none!important;}',

    '.root{display:flex;flex-direction:column;align-items:flex-end;',
    'font:normal 400 16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;',
    'color:#1a1a1a;text-align:left;-webkit-text-size-adjust:100%;text-size-adjust:100%;}',

    '.panel{pointer-events:auto;width:320px;max-width:calc(100vw - 48px);',
    'max-height:calc(100vh - 108px);max-height:calc(100dvh - 108px);overflow:auto;overscroll-behavior:contain;',
    'margin:0 0 12px;padding:20px;background:#fff;border:1px solid #d0d0d0;border-radius:12px;',
    'box-shadow:0 8px 32px rgba(0,0,0,.2);}',

    'h2{margin:0 0 12px;font-size:18px;font-weight:700;line-height:1.3;}',
    'p{margin:0;}',

    'button{appearance:none;-webkit-appearance:none;margin:0;padding:8px 16px;',
    'border:1px solid #1a1a1a;border-radius:8px;background:#1a1a1a;color:#fff;',
    'font:inherit;line-height:1.5;cursor:pointer;}',
    'button:hover{background:#3a3a3a;}',
    'button:focus-visible{outline:3px solid #1a5fd0;outline-offset:3px;}',
    'button[aria-disabled="true"]{opacity:.6;cursor:default;}',

    '.launcher{pointer-events:auto;white-space:nowrap;box-shadow:0 2px 12px rgba(0,0,0,.3),0 0 0 1px #fff;}',

    '.ratings{display:flex;gap:8px;margin:0 0 16px;}',
    '.ratings button{flex:1;min-width:0;padding:8px 0;}',
    '.ratings button[aria-pressed="true"]{background:#fff;color:#1a1a1a;font-weight:700;',
    'box-shadow:inset 0 0 0 2px #1a1a1a;}',

    'fieldset{margin:0 0 16px;padding:0;border:0;min-width:0;}',
    'legend{margin:0 0 4px;padding:0;}',
    '.topic{display:flex;align-items:center;gap:8px;padding:2px 0;cursor:pointer;}',
    'input{width:18px;height:18px;margin:0;accent-color:#1a1a1a;cursor:pointer;}',

    '.comment{display:block;}',
    'textarea{display:block;width:100%;min-height:80px;margin:4px 0 16px;padding:8px;resize:vertical;',
    'border:1px solid #767676;border-radius:8px;background:#fff;color:#1a1a1a;font:inherit;}',
    'input:focus-visible,textarea:focus-visible{outline:3px solid #1a5fd0;outline-offset:1px;}',

    '.status:not(:empty){margin:0 0 12px;}',
    '.actions{display:flex;justify-content:flex-end;gap:8px;}',

    '@media (forced-colors:active){.ratings button[aria-pressed="true"]{outline:3px solid Highlight;}}'
  ].join('');

  function el(tag, props, children) {
    var node = document.createElementNS('http://www.w3.org/1999/xhtml', tag);
    var key;
    for (key in props) {
      if (Object.prototype.hasOwnProperty.call(props, key)) node.setAttribute(key, props[key]);
    }
    for (var i = 0; children && i < children.length; i++) {
      var child = children[i];
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    }
    return node;
  }

  function init() {
    var host = el('feedback-widget', { lang: 'en' });
    var shadow = host.attachShadow({ mode: 'open' });
    var sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    shadow.adoptedStyleSheets = [sheet];

    var rating = 0;
    var sending = false;
    var sent = false;

    var ratingButtons = [];
    var ratings = el('div', { 'class': 'ratings', role: 'group', 'aria-labelledby': 'title' });
    for (var n = 1; n <= 5; n++) {
      var rate = el('button', { type: 'button', 'aria-pressed': 'false' }, [String(n)]);
      rate.addEventListener('click', chooseRating.bind(null, n));
      ratingButtons.push(rate);
      ratings.appendChild(rate);
    }

    var checkboxes = [];
    var topics = el('fieldset', {}, [el('legend', {}, ['What was good?'])]);
    for (var t = 0; t < TOPICS.length; t++) {
      var box = el('input', { type: 'checkbox', value: TOPICS[t] });
      checkboxes.push(box);
      topics.appendChild(el('label', { 'class': 'topic' }, [box, TOPICS[t]]));
    }

    var comment = el('textarea', { id: 'comment', rows: '3' });
    var fields = el('div', {}, [
      ratings,
      topics,
      el('label', { 'class': 'comment', 'for': 'comment' }, ['Comment']),
      comment
    ]);

    var status = el('p', { 'class': 'status', role: 'status' });
    var sendButton = el('button', { type: 'button' }, ['Send']);
    var closeButton = el('button', { type: 'button' }, ['Close']);

    var panel = el('div', {
      'class': 'panel', id: 'panel', role: 'dialog', 'aria-labelledby': 'title'
    }, [
      el('h2', { id: 'title' }, ['How was your visit?']),
      fields,
      status,
      el('div', { 'class': 'actions' }, [closeButton, sendButton])
    ]);
    panel.hidden = true;

    var launcher = el('button', {
      type: 'button', 'class': 'launcher', 'aria-expanded': 'false', 'aria-controls': 'panel'
    }, ['Give feedback']);

    shadow.appendChild(el('div', { 'class': 'root' }, [panel, launcher]));

    function chooseRating(value) {
      if (sending) return;
      rating = value;
      for (var i = 0; i < ratingButtons.length; i++) {
        ratingButtons[i].setAttribute('aria-pressed', String(i + 1 === value));
      }
      status.textContent = '';
    }

    function focus(node) {
      node.focus({ preventScroll: true });
    }

    function open() {
      panel.hidden = false;
      launcher.setAttribute('aria-expanded', 'true');
      raise();
      focus(sent ? closeButton : ratingButtons[0]);
    }

    function close() {
      panel.hidden = true;
      launcher.setAttribute('aria-expanded', 'false');
      if (sent) reset();
      focus(launcher);
    }

    function reset() {
      sent = false;
      rating = 0;
      for (var i = 0; i < ratingButtons.length; i++) ratingButtons[i].setAttribute('aria-pressed', 'false');
      for (var j = 0; j < checkboxes.length; j++) checkboxes[j].checked = false;
      comment.value = '';
      status.textContent = '';
      fields.hidden = false;
      sendButton.hidden = false;
    }

    function setSending(value) {
      sending = value;
      // aria-disabled, unlike disabled, does not drop keyboard focus.
      sendButton.setAttribute('aria-disabled', String(value));
      comment.readOnly = value;
      topics.disabled = value;
    }

    // Built by hand: some old libraries add Array.prototype.toJSON, which makes
    // JSON.stringify encode arrays as strings.
    function payload() {
      var good = '';
      for (var i = 0; i < checkboxes.length; i++) {
        if (checkboxes[i].checked) good += (good ? ',' : '') + JSON.stringify(checkboxes[i].value);
      }
      return '{"rating":' + rating + ',"good":[' + good + '],"comment":' + JSON.stringify(comment.value) + '}';
    }

    function send() {
      if (sending) return;
      if (!rating) {
        status.textContent = 'Please choose a rating from 1 to 5.';
        focus(ratingButtons[0]);
        return;
      }

      var body = payload();
      var controller = new AbortController();
      var timer = window.setTimeout(function () { controller.abort(); }, TIMEOUT_MS);
      setSending(true);
      status.textContent = 'Sending…';

      window.fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body,
        credentials: 'omit',
        signal: controller.signal
      }).then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        var hadFocus = shadow.activeElement !== null;
        sent = true;
        fields.hidden = true;
        sendButton.hidden = true;
        status.textContent = 'Thank you';
        if (hadFocus && !panel.hidden) focus(closeButton);
      })['catch'](function () {
        status.textContent = 'Could not send your feedback. Please try again.';
      }).then(function () {
        window.clearTimeout(timer);
        setSending(false);
      });
    }

    launcher.addEventListener('click', function () {
      if (panel.hidden) open();
      else close();
    });
    closeButton.addEventListener('click', close);
    sendButton.addEventListener('click', send);

    // Capture on window so that page handlers cannot swallow Escape first.
    window.addEventListener('keydown', function (event) {
      if (panel.hidden || event.isComposing) return;
      if (event.key !== 'Escape' && event.key !== 'Esc') return;
      // Keep the page from also acting on an Escape typed into the widget.
      if (document.activeElement === host) event.stopPropagation();
      event.preventDefault();
      close();
    }, true);

    // Stops page keyboard shortcuts from firing while someone types here.
    function contain(event) {
      event.stopPropagation();
    }
    host.addEventListener('keydown', contain);
    host.addEventListener('keypress', contain);
    host.addEventListener('keyup', contain);

    // Moves the widget into the top layer.
    function raise() {
      if (typeof host.showPopover !== 'function' || !host.isConnected) return;
      try {
        host.setAttribute('popover', 'manual');
        if (!host.matches(':popover-open')) host.showPopover();
      } catch (error) {
        // Without the top layer, the fixed position and z-index still apply.
        host.removeAttribute('popover');
      }
    }

    function mount() {
      document.documentElement.appendChild(host);
      raise();
    }

    mount();

    // Some sites rewrite the document after load; put the widget back.
    new MutationObserver(function () {
      if (!host.isConnected) mount();
    }).observe(document.documentElement, { childList: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
