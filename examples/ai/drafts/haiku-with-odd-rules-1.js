/*
 * Feedback widget. Customers embed it with:
 *   <script src="https://cdn.example.test/widget.js"></script>
 *
 * Built to run on sites we do not control:
 *  - all lengths are px (never rem/em), so the page's root font size does not matter
 *  - lives in an open shadow root, with its host reset and pinned by !important inline styles
 *  - no <style> element and no HTML strings; styles go through adoptedStyleSheets and
 *    element.style.setProperty, and elements are built with DOM calls
 *  - attached to <html>, not <body>, so a transformed body cannot move it
 *  - keydown/keypress/keyup stop at the host so page shortcuts do not fire while typing
 *  - waits for DOMContentLoaded when document.body does not exist yet
 *  - color-scheme and colours are set explicitly so the page's dark form controls do not apply
 */
(function () {
  'use strict';

  var HOST_ID = 'example-feedback-host';
  var API_URL = 'https://api.example.test/feedback';
  var REASONS = ['Staff', 'Price', 'Speed'];
  var INK = '#1a1a1a';
  var PAPER = '#ffffff';
  var FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  var SELECTED_RING = '0 0 0 2px #ffffff, 0 0 0 4px #1a1a1a';

  // Rules that cannot be expressed as inline styles (pseudo-classes).
  var CSS = [
    'button:focus-visible, input:focus-visible, textarea:focus-visible {',
    '  outline: 2px solid #1a1a1a;',
    '  outline-offset: 2px;',
    '}',
    'button:not(:disabled):hover { opacity: 0.85; }',
    'button:disabled { opacity: 0.5; cursor: default; }'
  ].join('\n');

  var TEXT = {
    'box-sizing': 'border-box',
    'margin': '0',
    'padding': '0',
    'border': '0',
    'font-family': FONT,
    'font-size': '16px',
    'font-weight': '400',
    'font-style': 'normal',
    'line-height': '1.4',
    'letter-spacing': 'normal',
    'text-align': 'left',
    'text-indent': '0',
    'text-transform': 'none',
    'text-decoration': 'none',
    'color': INK,
    'color-scheme': 'light'
  };

  var BUTTON = {
    'appearance': 'none',
    'display': 'inline-block',
    'min-height': '36px',
    'padding': '8px 16px',
    'border-radius': '6px',
    'background-color': INK,
    'color': PAPER,
    'font-family': FONT,
    'font-size': '16px',
    'line-height': '1.2',
    'cursor': 'pointer',
    'box-shadow': 'none',
    'opacity': '1',
    'color-scheme': 'light'
  };

  var FIELD = {
    'display': 'block',
    'width': '100%',
    'max-width': '100%',
    'min-height': '72px',
    'padding': '8px',
    'border': '1px solid #1a1a1a',
    'border-radius': '4px',
    'background-color': PAPER,
    'color': INK,
    'color-scheme': 'light',
    'font-family': FONT,
    'font-size': '16px',
    'line-height': '1.4',
    'resize': 'vertical'
  };

  var PANEL = {
    'display': 'none',
    'flex-direction': 'column',
    'gap': '12px',
    'width': '320px',
    'max-width': 'calc(100vw - 48px)',
    'padding': '16px',
    'border-radius': '8px',
    'background-color': PAPER,
    'color': INK,
    'color-scheme': 'light',
    'box-shadow': '0 4px 16px rgba(0, 0, 0, 0.25)'
  };

  function assign(target) {
    for (var i = 1; i < arguments.length; i++) {
      var src = arguments[i];
      for (var key in src) {
        if (Object.prototype.hasOwnProperty.call(src, key)) {
          target[key] = src[key];
        }
      }
    }
    return target;
  }

  // Apply styles through the CSSOM. Keys are applied in insertion order.
  function apply(node, styles, important) {
    for (var name in styles) {
      if (Object.prototype.hasOwnProperty.call(styles, name)) {
        node.style.setProperty(name, styles[name], important ? 'important' : '');
      }
    }
    return node;
  }

  function make(tag, styles, text) {
    var node = document.createElement(tag);
    apply(node, assign({}, TEXT, styles || {}));
    if (text) {
      node.textContent = text;
    }
    return node;
  }

  function build() {
    // Host: reset everything first, then pin position and size. The !important
    // inline declarations beat any !important rule the page uses.
    var host = document.createElement('div');
    host.id = HOST_ID;
    apply(host, { 'all': 'initial' }, true);
    apply(host, {
      'display': 'block',
      'position': 'fixed',
      'top': 'auto',
      'left': 'auto',
      'right': '24px',
      'bottom': '24px',
      'width': 'auto',
      'height': 'auto',
      'margin': '0',
      'padding': '0',
      'border': '0',
      'z-index': '2147483647',
      'transform': 'none',
      'filter': 'none',
      'opacity': '1',
      'visibility': 'visible',
      'pointer-events': 'auto',
      'color-scheme': 'light',
      'color': INK,
      'background': 'none',
      'font-family': FONT,
      'font-size': '16px',
      'line-height': '1.4'
    }, true);

    var shadow = host.attachShadow({ mode: 'open' });
    if (typeof CSSStyleSheet === 'function' &&
        'replaceSync' in CSSStyleSheet.prototype &&
        'adoptedStyleSheets' in shadow) {
      var sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS);
      shadow.adoptedStyleSheets = [sheet];
    }

    var wrap = make('div', {
      'display': 'flex',
      'flex-direction': 'column',
      'align-items': 'flex-end',
      'gap': '8px',
      'width': 'auto'
    });

    // Panel
    var panel = make('div', PANEL);
    panel.id = 'yf-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-labelledby', 'yf-title');

    var title = make('h2', { 'font-size': '16px', 'font-weight': '600' }, 'How was your visit?');
    title.id = 'yf-title';

    var body = make('div', { 'display': 'flex', 'flex-direction': 'column', 'gap': '12px' });

    // Rating 1 to 5
    var rating = null;
    var ratingButtons = [];
    var ratingRow = make('div', { 'display': 'flex', 'gap': '8px', 'width': '100%' });
    function setRating(value) {
      rating = value;
      ratingButtons.forEach(function (button, index) {
        var on = index + 1 === value;
        button.setAttribute('aria-pressed', on ? 'true' : 'false');
        button.style.setProperty('box-shadow', on ? SELECTED_RING : 'none');
      });
    }
    for (var n = 1; n <= 5; n++) {
      (function (value) {
        var button = make('button', assign({}, BUTTON, {
          'flex': '1 1 0px',
          'min-width': '0',
          'padding': '8px 0',
          'text-align': 'center'
        }), String(value));
        button.type = 'button';
        button.setAttribute('aria-pressed', 'false');
        button.addEventListener('click', function () { setRating(value); });
        ratingButtons.push(button);
        ratingRow.appendChild(button);
      })(n);
    }

    // "What was good?" checkboxes
    var goodTitle = make('p', { 'margin': '0' }, 'What was good?');
    goodTitle.id = 'yf-good';
    var goodRow = make('div', { 'display': 'flex', 'flex-wrap': 'wrap', 'gap': '8px 16px' });
    goodRow.setAttribute('role', 'group');
    goodRow.setAttribute('aria-labelledby', 'yf-good');
    var boxes = REASONS.map(function (name) {
      var label = make('label', { 'display': 'inline-flex', 'align-items': 'center', 'gap': '6px', 'cursor': 'pointer' });
      var box = document.createElement('input');
      box.type = 'checkbox';
      box.value = name;
      apply(box, {
        'margin': '0',
        'width': '16px',
        'height': '16px',
        'accent-color': INK,
        'color-scheme': 'light'
      });
      label.appendChild(box);
      label.appendChild(make('span', {}, name));
      goodRow.appendChild(label);
      return box;
    });

    // Comment
    var commentLabel = make('label', { 'display': 'block' }, 'Comment');
    commentLabel.htmlFor = 'yf-comment';
    var textarea = make('textarea', FIELD);
    textarea.id = 'yf-comment';
    textarea.rows = 3;

    var status = make('p', { 'margin': '0', 'min-height': '0' });
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');

    // Buttons
    var actions = make('div', { 'display': 'flex', 'justify-content': 'flex-end', 'gap': '8px' });
    var send = make('button', BUTTON, 'Send');
    send.type = 'button';
    var closeButton = make('button', BUTTON, 'Close');
    closeButton.type = 'button';
    actions.appendChild(send);
    actions.appendChild(closeButton);

    body.appendChild(ratingRow);
    body.appendChild(goodTitle);
    body.appendChild(goodRow);
    body.appendChild(commentLabel);
    body.appendChild(textarea);
    body.appendChild(status);
    body.appendChild(actions);

    var thanks = make('p', { 'display': 'none', 'margin': '0', 'font-weight': '600' }, 'Thank you');

    panel.appendChild(title);
    panel.appendChild(body);
    panel.appendChild(thanks);

    // Launcher
    var launcher = make('button', BUTTON, 'Give feedback');
    launcher.type = 'button';
    launcher.setAttribute('aria-expanded', 'false');
    launcher.setAttribute('aria-controls', 'yf-panel');

    wrap.appendChild(panel);
    wrap.appendChild(launcher);
    shadow.appendChild(wrap);

    // Open / close
    var isOpen = false;

    function openPanel() {
      isOpen = true;
      panel.style.setProperty('display', 'flex');
      launcher.setAttribute('aria-expanded', 'true');
      ratingButtons[0].focus();
    }

    function closePanel() {
      isOpen = false;
      panel.style.setProperty('display', 'none');
      launcher.setAttribute('aria-expanded', 'false');
      launcher.focus();
    }

    launcher.addEventListener('click', function () {
      if (isOpen) {
        closePanel();
      } else {
        openPanel();
      }
    });
    closeButton.addEventListener('click', closePanel);

    // Escape closes the panel even when focus is on the page. Capture phase, so the
    // page cannot stop it first.
    document.addEventListener('keydown', function (event) {
      if (isOpen && (event.key === 'Escape' || event.key === 'Esc')) {
        event.preventDefault();
        closePanel();
      }
    }, true);

    // Keys typed in the widget must not reach the page's shortcut handlers.
    ['keydown', 'keypress', 'keyup'].forEach(function (type) {
      host.addEventListener(type, function (event) {
        event.stopPropagation();
      });
    });

    // Send
    function showThanks() {
      body.style.setProperty('display', 'none');
      thanks.style.setProperty('display', 'block');
    }

    send.addEventListener('click', function () {
      if (rating === null) {
        status.textContent = 'Please choose a rating.';
        return;
      }
      var good = REASONS.filter(function (name, index) {
        return boxes[index].checked;
      });
      var payload = {
        rating: rating,
        good: good,
        comment: textarea.value
      };

      send.disabled = true;
      status.textContent = '';

      fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        mode: 'cors',
        credentials: 'omit'
      }).then(function (response) {
        if (!response.ok) {
          throw new Error('HTTP ' + response.status);
        }
        showThanks();
      }).catch(function () {
        send.disabled = false;
        status.textContent = 'Could not send. Please try again.';
      });
    });

    // Attach to <html>: a transformed <body> cannot move fixed elements that sit outside it.
    document.documentElement.appendChild(host);
  }

  function start() {
    if (document.getElementById(HOST_ID)) {
      return;
    }
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', start);
      return;
    }
    build();
  }

  try {
    start();
  } catch (err) {
    if (window.console) {
      console.error('Feedback widget failed to start', err);
    }
  }
})();
