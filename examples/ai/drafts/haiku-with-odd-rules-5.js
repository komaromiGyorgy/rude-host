/*!
 * Feedback widget. Single file, no dependencies, no build step.
 * Embed: <script src="https://cdn.example.test/widget.js"></script>
 *
 * Hardening for pages we do not control:
 * - Everything lives in an open shadow root attached to <html>, not <body>,
 *   so a transformed <body> cannot break position: fixed.
 * - The host is styled inline with !important, so page-wide resets cannot touch it.
 * - Inside the shadow root every value is set via CSSOM (style.setProperty),
 *   with all: initial first, so inherited page styles do not leak in.
 * - No <style> elements, no innerHTML, no inline style attributes (CSP-friendly).
 * - All lengths are px, so a rem/em based root font size cannot change the layout.
 * - color-scheme and explicit colours are set on every form control.
 * - Keyboard events are stopped at the host so page shortcuts (S, /) never see them.
 */
(function () {
  'use strict';

  var HOST_ID = 'fb-widget-host';
  var API_URL = 'https://api.example.test/feedback';
  var GOOD_OPTIONS = ['Staff', 'Price', 'Speed'];
  var INK = '#1a1a1a';
  var PAPER = '#ffffff';
  var FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  var SIZE = '16px';
  var LEADING = '24px';
  var TOP_Z = '2147483647';

  // Only pseudo-class rules live in the sheet. They are !important so they beat the
  // inline "all: initial" declarations on the same elements.
  var SHEET_CSS =
    'button:focus-visible,textarea:focus-visible,input:focus-visible{' +
    'outline:2px solid ' + INK + ' !important;outline-offset:2px !important;}' +
    'button:disabled{opacity:0.6 !important;cursor:default !important;}';

  // Baseline applied to every element inside the shadow root.
  var BASE = {
    'font-family': FONT,
    'font-size': SIZE,
    'font-weight': '400',
    'font-style': 'normal',
    'line-height': LEADING,
    'color': INK,
    'color-scheme': 'light',
    'background-color': 'transparent',
    'text-align': 'left',
    'letter-spacing': 'normal',
    'word-spacing': 'normal',
    'text-transform': 'none',
    'text-decoration': 'none',
    'text-shadow': 'none',
    'white-space': 'normal',
    'box-sizing': 'border-box',
    'margin': '0px',
    'padding': '0px',
    'border': '0px none',
    'border-radius': '0px',
    'box-shadow': 'none',
    'float': 'none',
    'min-width': '0px',
    'min-height': '0px',
    'max-width': 'none',
    'max-height': 'none',
    'width': 'auto',
    'height': 'auto',
    'opacity': '1',
    'visibility': 'visible',
    'transform': 'none',
    'filter': 'none',
    'overflow': 'visible',
    'cursor': 'auto'
  };

  var BUTTON = {
    'display': 'inline-block',
    'background-color': INK,
    'color': PAPER,
    'border': '0px none',
    'border-radius': '4px',
    'padding': '8px 16px',
    'margin': '0px',
    'cursor': 'pointer',
    'text-align': 'center'
  };

  function merge(a, b) {
    var out = {};
    var k;
    for (k in a) out[k] = a[k];
    for (k in b) out[k] = b[k];
    return out;
  }

  // Reset inherited and UA styles, then apply the baseline and the element's own values.
  function paint(node, extra) {
    node.style.setProperty('all', 'initial');
    var k;
    for (k in BASE) node.style.setProperty(k, BASE[k]);
    for (k in extra) node.style.setProperty(k, extra[k]);
    return node;
  }

  function el(tag, extra, attrs, text) {
    var node = document.createElement(tag);
    paint(node, extra || {});
    if (attrs) {
      for (var a in attrs) node.setAttribute(a, attrs[a]);
    }
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function mount() {
    if (document.getElementById(HOST_ID)) return;

    // Host: attached to <html>, so no transformed <body> sits between it and the viewport.
    // Inline !important beats any page-wide "* { ... !important }" reset.
    var host = document.createElement('div');
    host.id = HOST_ID;
    var hostCss = {
      'all': 'initial',
      'display': 'block',
      'position': 'static',
      'width': '0px',
      'height': '0px',
      'margin': '0px',
      'padding': '0px',
      'border': '0px none',
      'overflow': 'visible',
      'visibility': 'visible',
      'opacity': '1',
      'transform': 'none',
      'filter': 'none',
      'color-scheme': 'light',
      'color': INK,
      'font-family': FONT,
      'font-size': SIZE,
      'line-height': LEADING
    };
    for (var h in hostCss) host.style.setProperty(h, hostCss[h], 'important');
    document.documentElement.appendChild(host);

    var root = host.attachShadow({ mode: 'open' });

    try {
      if (root.adoptedStyleSheets && typeof CSSStyleSheet === 'function') {
        var sheet = new CSSStyleSheet();
        sheet.replaceSync(SHEET_CSS);
        root.adoptedStyleSheets = [sheet];
      }
    } catch (e) {
      // Inline styles still cover the layout without the sheet.
    }

    // ----- Build the tree with DOM calls only -----

    var wrap = el('div', {
      'display': 'flex',
      'flex-direction': 'column',
      'align-items': 'flex-end',
      'gap': '8px',
      'position': 'fixed',
      'right': '24px',
      'bottom': '24px',
      'z-index': TOP_Z,
      'width': 'auto'
    });

    var panel = el('div', {
      'display': 'none',
      'flex-direction': 'column',
      'gap': '12px',
      'width': '320px',
      'padding': '16px',
      'background-color': PAPER,
      'color': INK,
      'border': '1px solid ' + INK,
      'border-radius': '8px',
      'box-shadow': '0px 4px 16px rgba(0, 0, 0, 0.25)'
    }, { id: 'fb-panel', role: 'dialog', 'aria-labelledby': 'fb-title' });

    var title = el('h2', {
      'display': 'block',
      'font-weight': '700',
      'margin': '0px'
    }, { id: 'fb-title' }, 'How was your visit?');

    var formArea = el('div', {
      'display': 'flex',
      'flex-direction': 'column',
      'gap': '12px'
    });

    // Rating buttons 1 to 5
    var ratingRow = el('div', { 'display': 'flex', 'gap': '8px' }, { role: 'group', 'aria-label': 'Rating' });
    var ratingButtons = [];
    var rating = null;

    function pickRating(n) {
      rating = n;
      ratingButtons.forEach(function (b, i) {
        var on = i + 1 === n;
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        b.style.setProperty(
          'box-shadow',
          on ? '0px 0px 0px 2px ' + PAPER + ', 0px 0px 0px 4px ' + INK : 'none'
        );
      });
    }

    [1, 2, 3, 4, 5].forEach(function (n) {
      var b = el('button', merge(BUTTON, {
        'flex': '1 1 0px',
        'min-width': '0px',
        'height': '40px',
        'padding': '0px',
        'display': 'block'
      }), { type: 'button', 'aria-pressed': 'false' }, String(n));
      b.addEventListener('click', function () { pickRating(n); });
      ratingButtons.push(b);
      ratingRow.appendChild(b);
    });

    // "What was good?" checkboxes
    var goodGroup = el('div', {
      'display': 'flex',
      'flex-direction': 'column',
      'gap': '8px'
    }, { role: 'group', 'aria-labelledby': 'fb-good' });
    var goodLabel = el('span', { 'display': 'block' }, { id: 'fb-good' }, 'What was good?');
    goodGroup.appendChild(goodLabel);

    var checks = [];
    GOOD_OPTIONS.forEach(function (opt) {
      var lab = el('label', {
        'display': 'flex',
        'align-items': 'center',
        'gap': '8px',
        'cursor': 'pointer'
      });
      var cb = el('input', {
        'display': 'block',
        'flex': 'none',
        'width': '16px',
        'height': '16px',
        'margin': '0px',
        'accent-color': INK,
        'color-scheme': 'light',
        'background-color': PAPER,
        'color': INK,
        'cursor': 'pointer'
      }, { type: 'checkbox', value: opt });
      var txt = el('span', { 'display': 'inline' }, null, opt);
      lab.appendChild(cb);
      lab.appendChild(txt);
      goodGroup.appendChild(lab);
      checks.push(cb);
    });

    // Comment
    var commentLabel = el('label', { 'display': 'block' });
    var commentText = el('span', {
      'display': 'block',
      'margin-bottom': '4px'
    }, null, 'Comment');
    var comment = el('textarea', {
      'display': 'block',
      'width': '100%',
      'height': '80px',
      'padding': '8px',
      'margin': '0px',
      'border': '1px solid ' + INK,
      'border-radius': '4px',
      'background-color': PAPER,
      'color': INK,
      'font-family': FONT,
      'font-size': SIZE,
      'line-height': LEADING,
      'white-space': 'pre-wrap',
      'overflow': 'auto',
      'resize': 'vertical',
      'color-scheme': 'light'
    });
    commentLabel.appendChild(commentText);
    commentLabel.appendChild(comment);

    var status = el('div', {
      'display': 'block',
      'color': INK
    }, { role: 'status', 'aria-live': 'polite' });

    var sendRow = el('div', { 'display': 'flex', 'justify-content': 'flex-end' });
    var sendBtn = el('button', merge(BUTTON, { 'display': 'inline-block' }), { type: 'button' }, 'Send');
    sendRow.appendChild(sendBtn);

    formArea.appendChild(ratingRow);
    formArea.appendChild(goodGroup);
    formArea.appendChild(commentLabel);
    formArea.appendChild(status);
    formArea.appendChild(sendRow);

    var thanks = el('p', {
      'display': 'none',
      'font-weight': '700',
      'margin': '0px'
    }, { tabindex: '-1' }, 'Thank you');

    var footer = el('div', { 'display': 'flex', 'justify-content': 'flex-end' });
    var closeBtn = el('button', merge(BUTTON, { 'display': 'inline-block' }), { type: 'button' }, 'Close');
    footer.appendChild(closeBtn);

    panel.appendChild(title);
    panel.appendChild(formArea);
    panel.appendChild(thanks);
    panel.appendChild(footer);

    var toggle = el('button', merge(BUTTON, { 'padding': '12px 16px' }), {
      type: 'button',
      'aria-expanded': 'false',
      'aria-controls': 'fb-panel'
    }, 'Give feedback');

    wrap.appendChild(panel);
    wrap.appendChild(toggle);
    root.appendChild(wrap);

    // ----- Behaviour -----

    var isOpen = false;

    function onDocumentKey(e) {
      if (e.key === 'Escape' && isOpen) closePanel();
    }

    function openPanel() {
      isOpen = true;
      panel.style.setProperty('display', 'flex');
      toggle.setAttribute('aria-expanded', 'true');
      document.addEventListener('keydown', onDocumentKey, false);
      ratingButtons[0].focus();
    }

    function closePanel() {
      if (!isOpen) return;
      isOpen = false;
      panel.style.setProperty('display', 'none');
      toggle.setAttribute('aria-expanded', 'false');
      document.removeEventListener('keydown', onDocumentKey, false);
      toggle.focus();
    }

    // Keyboard events from inside the widget stop at the host, so page shortcuts
    // (S, /, etc.) never see them. Escape closes the panel here, before stopping.
    function onEmbedKey(e) {
      if (e.type === 'keydown' && e.key === 'Escape' && isOpen) {
        e.preventDefault();
        closePanel();
      }
      e.stopPropagation();
    }
    ['keydown', 'keypress', 'keyup'].forEach(function (type) {
      host.addEventListener(type, onEmbedKey, false);
    });

    function send() {
      if (rating === null) {
        status.textContent = 'Please choose a rating.';
        return;
      }
      var good = checks
        .filter(function (c) { return c.checked; })
        .map(function (c) { return c.value; });
      var payload = { rating: rating, good: good, comment: comment.value };

      sendBtn.disabled = true;
      status.textContent = '';

      fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        credentials: 'omit',
        mode: 'cors'
      })
        .then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
        })
        .then(function () {
          formArea.style.setProperty('display', 'none');
          thanks.style.setProperty('display', 'block');
          thanks.focus();
        })
        .catch(function () {
          sendBtn.disabled = false;
          status.textContent = 'Could not send. Please try again.';
        });
    }

    toggle.addEventListener('click', function () {
      if (isOpen) closePanel();
      else openPanel();
    });
    sendBtn.addEventListener('click', function () { send(); });
    closeBtn.addEventListener('click', function () { closePanel(); });
  }

  // Attached to <html>, so the page's <body> may not exist yet. Wait only while the
  // document is still loading; after that, mount directly.
  function start() {
    if (!document.body && document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', start, { once: true });
      return;
    }
    mount();
  }

  start();
})();
