/*
 * Feedback widget. Embed with:
 *   <script src="https://cdn.example.test/widget.js"></script>
 *
 * Built for pages we do not control:
 *  - Sizes are px only (no rem/em), so a page's root font-size cannot change the layout.
 *  - The host is styled inline with !important and resets every inherited property
 *    (all: initial), so page resets and inherited fonts or colours do not reach it.
 *  - The UI lives in a shadow root. Styles come from adoptedStyleSheets and element.style.setProperty,
 *    with no <style> elements, no style attributes and no innerHTML, so strict CSP pages work.
 *  - Keyboard events are stopped at the shadow root, so page shortcuts (S, /) do not fire while typing.
 *  - The host is a top-layer popover (where supported) and is attached to <html>, so
 *    transforms on <body> cannot move it. Without popover it falls back to position: fixed on <html>.
 *  - Waits for DOMContentLoaded when document.body does not exist yet.
 *  - color-scheme is forced to light, and text and background colours are set on every control.
 */
(function () {
  'use strict';

  var HOST_ID = 'example-feedback-widget';
  var API_URL = 'https://api.example.test/feedback';
  var INK = '#1a1a1a';
  var PAPER = '#ffffff';
  var FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  var RATINGS = [1, 2, 3, 4, 5];
  var GOOD_OPTIONS = ['Staff', 'Price', 'Speed'];

  // Only rules that need selectors or pseudo-classes live in the sheet.
  // Everything else is set per element with element.style.setProperty.
  var SHEET_RULES =
    '*, *::before, *::after { box-sizing: border-box; }' +
    ' button:focus-visible, textarea:focus-visible, input:focus-visible {' +
    '   outline: 2px solid #1a1a1a; outline-offset: 2px; }' +
    ' .fb-rate[aria-pressed="true"] { outline: 2px solid #1a1a1a; outline-offset: 2px; }' +
    ' button:disabled { opacity: 0.5; cursor: default; }';

  function setStyles(node, props, important) {
    var names = Object.keys(props);
    for (var i = 0; i < names.length; i++) {
      node.style.setProperty(names[i], props[names[i]], important ? 'important' : '');
    }
    return node;
  }

  // Common look for elements inside the shadow root.
  function base(node) {
    return setStyles(node, {
      'margin': '0',
      'padding': '0',
      'border': '0',
      'font-family': FONT,
      'font-size': '16px',
      'font-weight': '400',
      'font-style': 'normal',
      'line-height': '20px',
      'letter-spacing': 'normal',
      'text-transform': 'none',
      'text-align': 'left',
      'text-indent': '0',
      'color': INK,
      'color-scheme': 'light',
      'direction': 'ltr',
      'visibility': 'visible',
      'float': 'none',
      'transform': 'none',
      'filter': 'none'
    }, false);
  }

  function styleButton(node) {
    base(node);
    return setStyles(node, {
      'background-color': INK,
      'color': '#ffffff',
      'border': '0',
      'border-radius': '4px',
      'padding': '8px 12px',
      'min-height': '40px',
      'cursor': 'pointer',
      'font-family': FONT,
      'font-size': '16px',
      'line-height': '20px'
    }, false);
  }

  function show(node, visible, displayValue) {
    node.style.setProperty('display', visible ? (displayValue || 'block') : 'none', 'important');
  }

  function make(tag, parent, text) {
    var node = document.createElement(tag);
    if (text !== undefined) {
      node.textContent = text;
    }
    if (parent) {
      parent.appendChild(node);
    }
    return node;
  }

  function attrs(node, map) {
    var names = Object.keys(map);
    for (var i = 0; i < names.length; i++) {
      node.setAttribute(names[i], map[names[i]]);
    }
    return node;
  }

  function init() {
    if (document.getElementById(HOST_ID)) {
      return;
    }

    var host = document.createElement('div');
    host.id = HOST_ID;

    var supportsPopover = typeof host.showPopover === 'function';
    if (supportsPopover) {
      host.setAttribute('popover', 'manual');
    }

    // The host's own styles, all inline and !important. "all: initial" first
    // so nothing inherited from the page gets through.
    setStyles(host, {
      'all': 'initial',
      'display': 'block',
      'position': 'fixed',
      'top': 'auto',
      'left': 'auto',
      'right': '24px',
      'bottom': '24px',
      'margin': '0',
      'padding': '0',
      'border': '0',
      'width': 'auto',
      'height': 'auto',
      'min-width': '0',
      'max-width': 'none',
      'min-height': '0',
      'max-height': 'none',
      'overflow': 'visible',
      'z-index': '2147483647',
      'background': 'transparent',
      'color': INK,
      'color-scheme': 'light',
      'font-family': FONT,
      'font-size': '16px',
      'line-height': '20px',
      'visibility': 'visible',
      'opacity': '1',
      'transform': 'none',
      'filter': 'none',
      'zoom': '1',
      'direction': 'ltr',
      'pointer-events': 'auto'
    }, true);

    var root = host.attachShadow({ mode: 'open' });
    var sheet = new CSSStyleSheet();
    sheet.replaceSync(SHEET_RULES);
    root.adoptedStyleSheets = [sheet];

    // Keyboard events stop at the shadow root, so the page never sees keys typed here.
    ['keydown', 'keypress', 'keyup'].forEach(function (type) {
      root.addEventListener(type, function (event) {
        if (type === 'keydown' && isOpen && (event.key === 'Escape' || event.key === 'Esc')) {
          event.preventDefault();
          closePanel();
        }
        event.stopPropagation();
      });
    });

    // Build the UI.
    var wrap = make('div', root);
    base(wrap);
    setStyles(wrap, {
      'display': 'flex',
      'flex-direction': 'column',
      'align-items': 'flex-end'
    }, false);

    var panel = make('div', wrap);
    attrs(panel, { 'id': 'fb-panel', 'role': 'dialog', 'aria-labelledby': 'fb-title' });
    base(panel);
    setStyles(panel, {
      'display': 'none',
      'width': '320px',
      'padding': '16px',
      'margin-bottom': '12px',
      'background-color': PAPER,
      'color': INK,
      'border': '1px solid #1a1a1a',
      'border-radius': '8px',
      'box-shadow': '0 4px 16px rgba(0, 0, 0, 0.2)'
    }, false);

    var title = make('h2', panel, 'How was your visit?');
    attrs(title, { 'id': 'fb-title' });
    base(title);
    setStyles(title, { 'font-weight': '700', 'margin-bottom': '12px' }, false);

    var body = make('div', panel);
    base(body);

    // Rating 1 to 5.
    var ratingRow = make('div', body);
    attrs(ratingRow, { 'role': 'group', 'aria-label': 'Rating' });
    base(ratingRow);
    setStyles(ratingRow, {
      'display': 'flex',
      'flex-direction': 'row',
      'gap': '8px',
      'margin-bottom': '12px'
    }, false);

    var rateButtons = [];
    var rating = null;

    function selectRating(n) {
      rating = n;
      for (var i = 0; i < rateButtons.length; i++) {
        rateButtons[i].setAttribute('aria-pressed', i + 1 === n ? 'true' : 'false');
      }
    }

    RATINGS.forEach(function (n) {
      var b = make('button', ratingRow, String(n));
      attrs(b, { 'type': 'button', 'class': 'fb-rate', 'aria-pressed': 'false' });
      styleButton(b);
      setStyles(b, { 'width': '40px', 'min-width': '40px', 'padding': '0' }, false);
      b.addEventListener('click', function () {
        selectRating(n);
      });
      rateButtons.push(b);
    });

    // "What was good?" checkboxes.
    var goodLabel = make('div', body, 'What was good?');
    attrs(goodLabel, { 'id': 'fb-good-label' });
    base(goodLabel);
    setStyles(goodLabel, { 'font-weight': '700', 'margin-bottom': '8px' }, false);

    var goodGroup = make('div', body);
    attrs(goodGroup, { 'role': 'group', 'aria-labelledby': 'fb-good-label' });
    base(goodGroup);
    setStyles(goodGroup, {
      'display': 'flex',
      'flex-direction': 'row',
      'flex-wrap': 'wrap',
      'gap': '8px 16px',
      'margin-bottom': '12px'
    }, false);

    var checks = [];
    GOOD_OPTIONS.forEach(function (name) {
      var lab = make('label', goodGroup);
      base(lab);
      setStyles(lab, {
        'display': 'flex',
        'align-items': 'center',
        'gap': '8px',
        'cursor': 'pointer'
      }, false);

      var cb = make('input', lab);
      attrs(cb, { 'type': 'checkbox', 'value': name });
      base(cb);
      setStyles(cb, {
        'width': '16px',
        'height': '16px',
        'margin': '0',
        'flex': 'none',
        'accent-color': INK,
        'color-scheme': 'light'
      }, false);

      lab.appendChild(document.createTextNode(name));
      checks.push(cb);
    });

    // Comment.
    var commentLabel = make('label', body, 'Comment');
    attrs(commentLabel, { 'for': 'fb-comment' });
    base(commentLabel);
    setStyles(commentLabel, {
      'display': 'block',
      'font-weight': '700',
      'margin-bottom': '8px'
    }, false);

    var textarea = make('textarea', body);
    attrs(textarea, { 'id': 'fb-comment', 'rows': '4' });
    base(textarea);
    setStyles(textarea, {
      'display': 'block',
      'width': '100%',
      'min-height': '80px',
      'padding': '8px',
      'margin-bottom': '12px',
      'border': '1px solid #1a1a1a',
      'border-radius': '4px',
      'background-color': PAPER,
      'color': INK,
      'color-scheme': 'light',
      'resize': 'vertical',
      'font-family': FONT,
      'font-size': '16px',
      'line-height': '20px'
    }, false);

    // Status line: errors, and "Thank you" after a successful send.
    var status = make('p', panel);
    attrs(status, { 'aria-live': 'polite' });
    base(status);
    setStyles(status, { 'min-height': '20px', 'margin-bottom': '12px' }, false);

    // Send and Close.
    var actions = make('div', panel);
    base(actions);
    setStyles(actions, {
      'display': 'flex',
      'flex-direction': 'row',
      'justify-content': 'flex-end',
      'gap': '8px'
    }, false);

    var sendBtn = make('button', actions, 'Send');
    attrs(sendBtn, { 'type': 'button' });
    styleButton(sendBtn);

    var closeBtn = make('button', actions, 'Close');
    attrs(closeBtn, { 'type': 'button' });
    styleButton(closeBtn);

    // The "Give feedback" launcher, below the panel.
    var launcher = make('button', wrap, 'Give feedback');
    attrs(launcher, {
      'type': 'button',
      'aria-expanded': 'false',
      'aria-controls': 'fb-panel'
    });
    styleButton(launcher);
    setStyles(launcher, {
      'border-radius': '24px',
      'padding': '12px 20px',
      'min-height': '44px',
      'box-shadow': '0 2px 8px rgba(0, 0, 0, 0.2)'
    }, false);

    var isOpen = false;

    function openPanel() {
      show(panel, true, 'block');
      launcher.setAttribute('aria-expanded', 'true');
      isOpen = true;
      rateButtons[0].focus();
    }

    function closePanel() {
      show(panel, false);
      launcher.setAttribute('aria-expanded', 'false');
      isOpen = false;
      launcher.focus();
    }

    function showThanks() {
      show(body, false);
      show(sendBtn, false);
      status.textContent = 'Thank you';
      closeBtn.focus();
    }

    function send() {
      if (rating === null) {
        status.textContent = 'Please choose a rating.';
        return;
      }

      var good = [];
      for (var i = 0; i < checks.length; i++) {
        if (checks[i].checked) {
          good.push(checks[i].value);
        }
      }

      var payload = {
        rating: rating,
        good: good,
        comment: textarea.value
      };

      sendBtn.disabled = true;
      status.textContent = 'Sending\u2026';

      fetch(API_URL, {
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
        .then(function (res) {
          if (!res.ok) {
            throw new Error('HTTP ' + res.status);
          }
          showThanks();
        })
        .catch(function () {
          sendBtn.disabled = false;
          status.textContent = 'Sorry, your feedback could not be sent. Please try again.';
        });
    }

    launcher.addEventListener('click', function () {
      if (isOpen) {
        closePanel();
      } else {
        openPanel();
      }
    });
    closeBtn.addEventListener('click', closePanel);
    sendBtn.addEventListener('click', send);

    // Attach to <html>, not <body>, so body transforms cannot move the widget.
    document.documentElement.appendChild(host);

    if (supportsPopover) {
      try {
        // Top layer: immune to transforms, stacking contexts and z-index wars.
        host.showPopover();
      } catch (err) {
        // Fixed positioning on <html> still applies.
      }
    }
  }

  if (document.body) {
    init();
  } else {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  }
})();
