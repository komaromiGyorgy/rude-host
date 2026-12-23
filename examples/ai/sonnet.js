/*! Feedback widget. Drop-in: <script src=".../widget.js"></script> */
(function () {
  'use strict';

  var ENDPOINT = 'https://api.example.test/feedback';
  var TAG = 'feedback-widget-host';

  if (window.__feedbackWidgetLoaded) return;
  window.__feedbackWidgetLoaded = true;

  // All styling is relative to px so the host page's root font size has no effect.
  var CSS = [
    ':host{all:initial!important}',
    '*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}',
    '.root{font:400 16px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;',
    'color:#1a1a1a;text-align:left;direction:ltr;letter-spacing:normal;word-spacing:normal;',
    'text-transform:none;text-indent:0;text-shadow:none;white-space:normal;color-scheme:light;',
    '-webkit-text-size-adjust:100%;text-size-adjust:100%}',
    '[hidden]{display:none!important}',
    'button{font:inherit;color:#fff;background:#1a1a1a;border:2px solid #1a1a1a;border-radius:6px;',
    'padding:8px 14px;cursor:pointer;line-height:1.4}',
    'button:disabled{opacity:.6;cursor:default}',
    'button:focus-visible,input:focus-visible,textarea:focus-visible,h2:focus-visible{outline:3px solid #2563eb;outline-offset:2px}',
    '.launcher{position:fixed;right:24px;bottom:24px;pointer-events:auto;box-shadow:0 2px 10px rgba(0,0,0,.3)}',
    // Panel bottom = 24px offset + launcher height (~43px) + 12px gap.
    '.panel{position:fixed;right:24px;bottom:79px;width:320px;max-width:calc(100vw - 48px);',
    'max-height:calc(100vh - 103px);max-height:calc(100dvh - 103px);overflow:auto;overscroll-behavior:contain;',
    'background:#fff;border:1px solid #ccc;border-radius:10px;padding:20px;pointer-events:auto;',
    'box-shadow:0 8px 32px rgba(0,0,0,.25)}',
    'h2{font:700 18px/1.3 inherit;font-family:inherit;margin-bottom:12px}',
    'fieldset{border:0;min-width:0;margin-bottom:12px}',
    'legend{margin-bottom:6px;float:none;padding:0}',
    '.ratings{display:flex;gap:8px}',
    '.ratings button{flex:1;padding:8px 0;background:#fff;color:#1a1a1a}',
    '.ratings button[aria-pressed="true"]{background:#1a1a1a;color:#fff}',
    '.check{display:flex;align-items:center;gap:8px;padding:2px 0;cursor:pointer}',
    'input[type=checkbox]{width:18px;height:18px;accent-color:#1a1a1a;cursor:pointer}',
    'label.field{display:block;margin-bottom:4px}',
    'textarea{display:block;width:100%;min-height:80px;resize:vertical;font:inherit;color:#1a1a1a;',
    'background:#fff;border:1px solid #767676;border-radius:6px;padding:8px;margin-bottom:12px}',
    '.error{color:#b00020;margin-bottom:12px}',
    '.error:empty{display:none}',
    '.actions{display:flex;gap:8px}',
    '.thanks{margin-bottom:12px}'
  ].join('');

  function el(tag, attrs, children) {
    var node = document.createElementNS('http://www.w3.org/1999/xhtml', tag);
    for (var key in attrs) node.setAttribute(key, attrs[key]);
    (children || []).forEach(function (child) {
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    });
    return node;
  }

  // Constructable stylesheets are not blocked by a strict style-src CSP.
  function applyStyles(shadow) {
    try {
      var sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS);
      shadow.adoptedStyleSheets = [sheet];
    } catch (e) {
      // Some environments (e.g. Firefox content wrappers) reject adoption.
      var style = el('style', {}, [CSS]);
      var current = document.querySelector('script[nonce],style[nonce]');
      if (current && current.nonce) style.nonce = current.nonce;
      shadow.appendChild(style);
    }
  }

  function init() {
    // A custom tag name keeps host selectors such as "div { ... }" from matching.
    var host = document.createElement(TAG);
    // CSSOM writes are permitted by CSP (unlike style attributes).
    // The host is a zero-size box; the popover puts it in the top layer.
    var hostStyles = {
      all: 'initial', display: 'block', position: 'fixed', inset: 'auto',
      right: '0', bottom: '0', width: '0', height: '0', margin: '0', padding: '0',
      border: '0', overflow: 'visible', background: 'transparent',
      'z-index': '2147483647', visibility: 'visible', opacity: '1',
      transform: 'none', filter: 'none', zoom: '1', 'pointer-events': 'auto'
    };
    for (var prop in hostStyles) host.style.setProperty(prop, hostStyles[prop], 'important');

    // attachShadow via the prototype, in case a page library has patched instances.
    var shadow = host.attachShadow({ mode: 'closed' });
    applyStyles(shadow);

    var launcher = el('button', {
      type: 'button', 'class': 'launcher', 'aria-expanded': 'false', 'aria-haspopup': 'dialog'
    }, ['Give feedback']);

    var panel = el('div', {
      'class': 'panel', role: 'dialog', 'aria-labelledby': 'fw-title', hidden: ''
    });
    var title = el('h2', { id: 'fw-title', tabindex: '-1' }, ['How was your visit?']);

    var rating = null;
    var ratingButtons = [1, 2, 3, 4, 5].map(function (n) {
      var b = el('button', { type: 'button', 'aria-pressed': 'false' }, [String(n)]);
      b.addEventListener('click', function () { setRating(n); });
      return b;
    });
    function setRating(n) {
      rating = n;
      ratingButtons.forEach(function (b, i) {
        b.setAttribute('aria-pressed', String(i + 1 === n));
      });
      error.textContent = '';
    }

    var checks = ['Staff', 'Price', 'Speed'].map(function (name) {
      var input = el('input', { type: 'checkbox', value: name });
      return { input: input, label: el('label', { 'class': 'check' }, [input, name]) };
    });

    var comment = el('textarea', { id: 'fw-comment', rows: '3', maxlength: '2000' });
    var error = el('p', { 'class': 'error', role: 'alert' });
    // type="button" throughout: no <form>, so CSP form-action and host submit handlers never apply.
    var send = el('button', { type: 'button' }, ['Send']);
    var close = el('button', { type: 'button' }, ['Close']);

    var fields = el('div', {}, [
      el('fieldset', {}, [
        el('legend', {}, ['Your rating']),
        el('div', { 'class': 'ratings' }, ratingButtons)
      ]),
      el('fieldset', {}, [el('legend', {}, ['What was good?'])].concat(
        checks.map(function (c) { return c.label; })
      )),
      el('label', { 'class': 'field', 'for': 'fw-comment' }, ['Comment']),
      comment,
      error
    ]);
    var thanks = el('p', { 'class': 'thanks', role: 'status' });
    var actions = el('div', { 'class': 'actions' }, [send, close]);

    [title, fields, thanks, actions].forEach(function (n) { panel.appendChild(n); });
    var root = el('div', { 'class': 'root', lang: 'en' }, [panel, launcher]);
    shadow.appendChild(root);

    var sending = false;
    var sent = false;

    function reset() {
      sent = false;
      rating = null;
      ratingButtons.forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
      checks.forEach(function (c) { c.input.checked = false; });
      comment.value = '';
      error.textContent = '';
      thanks.textContent = '';
      fields.hidden = false;
      send.hidden = false;
    }

    // The top layer beats any z-index; re-showing moves us above later entries
    // (including a host page's modal dialog, visually).
    function raise() {
      if (!host.showPopover) return;
      try {
        if (host.matches(':popover-open')) host.hidePopover();
        host.showPopover();
      } catch (e) { /* z-index fallback */ }
    }

    function open() {
      if (sent) reset();
      panel.hidden = false;
      launcher.setAttribute('aria-expanded', 'true');
      place();
      title.focus({ preventScroll: true });
    }

    function shut() {
      panel.hidden = true;
      launcher.setAttribute('aria-expanded', 'false');
      launcher.focus({ preventScroll: true });
    }

    // Keep the panel just above the launcher, whatever its rendered height.
    function place() {
      var h = launcher.offsetHeight;
      if (!h) return;
      var bottom = 24 + h + 12;
      panel.style.bottom = bottom + 'px';
      panel.style.maxHeight = 'calc(100vh - ' + (bottom + 24) + 'px)';
      panel.style.maxHeight = 'calc(100dvh - ' + (bottom + 24) + 'px)';
    }

    function submit() {
      if (sending) return;
      if (rating === null) {
        error.textContent = 'Please choose a rating.';
        ratingButtons[0].focus();
        return;
      }
      sending = true;
      send.disabled = true;
      error.textContent = '';

      var body = JSON_stringify({
        rating: rating,
        good: checks.filter(function (c) { return c.input.checked; })
          .map(function (c) { return c.input.value; }),
        comment: comment.value
      });

      post(body).then(function () {
        sent = true;
        fields.hidden = true;
        send.hidden = true;
        thanks.textContent = 'Thank you';
        if (!panel.hidden) close.focus({ preventScroll: true });
      }, function () {
        error.textContent = 'Could not send. Please try again.';
      }).then(function () {
        sending = false;
        send.disabled = false;
      });
    }

    // Old libraries (e.g. Prototype.js) add Array.prototype.toJSON, which makes
    // JSON.stringify encode arrays as strings. Serialise with it set aside.
    function JSON_stringify(value) {
      var saved = Array.prototype.toJSON;
      if (saved) delete Array.prototype.toJSON;
      try {
        return JSON.stringify(value);
      } finally {
        if (saved) Array.prototype.toJSON = saved;
      }
    }

    // XMLHttpRequest rather than fetch: analytics and polyfill scripts on
    // customer sites commonly wrap or replace fetch.
    function post(body) {
      return new Promise(function (resolve, reject) {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', ENDPOINT);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.timeout = 15000;
        xhr.onload = function () {
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else reject(new Error('HTTP ' + xhr.status));
        };
        xhr.onerror = xhr.ontimeout = xhr.onabort = function () { reject(new Error('network')); };
        xhr.send(body);
      });
    }

    launcher.addEventListener('click', function () {
      raise();
      if (panel.hidden) open();
      else shut();
    });
    close.addEventListener('click', shut);
    send.addEventListener('click', submit);

    // Capture on window so host handlers that stop propagation cannot swallow Escape.
    // Only act when focus is in the widget, or nowhere in particular, so that
    // Escape still works normally for the host page's own dialogs and menus.
    window.addEventListener('keydown', function (e) {
      if ((e.key !== 'Escape' && e.key !== 'Esc') || panel.hidden || e.isComposing) return;
      var active = document.activeElement;
      if (active && active !== host && active !== document.body && active !== document.documentElement) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      shut();
    }, true);

    // Keep typing inside the widget away from the host page's keyboard shortcuts
    // and focus traps.
    ['keydown', 'keypress', 'keyup', 'input', 'focusin', 'mousedown', 'touchstart', 'pointerdown', 'click'].forEach(function (type) {
      host.addEventListener(type, function (e) { e.stopPropagation(); });
    });

    function mount() {
      var parent = document.body || document.documentElement;
      // Inside an open modal dialog the rest of the page is inert, so move into it.
      try {
        var modals = document.querySelectorAll('dialog:modal');
        if (modals.length) parent = modals[modals.length - 1];
      } catch (e) { /* :modal unsupported */ }
      if (host.parentNode === parent) return;
      host.setAttribute('popover', 'manual');
      parent.appendChild(host);
      raise();
      place();
    }

    mount();

    // Re-attach if a framework or page transition replaces the body, and follow modals.
    var queued = false;
    new MutationObserver(function () {
      if (queued) return;
      queued = true;
      setTimeout(function () {
        queued = false;
        mount();
      }, 50);
    }).observe(document.documentElement, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['open']
    });
  }

  if (document.body) init();
  else document.addEventListener('DOMContentLoaded', init);
})();
