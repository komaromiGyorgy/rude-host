/*
 * Feedback widget. Embed with:
 *   <script src="https://cdn.example.test/widget.js"></script>
 *
 * No dependencies, no build step. Written to survive hostile host pages:
 *  - px only, no rem/em (host root font-size and zoom cannot change it)
 *  - host element styled inline with !important (beats `* { all: unset !important }`)
 *  - everything else inside a shadow root, styled via adoptedStyleSheets
 *    (no <style> elements, no style attributes, no innerHTML, so strict CSP works)
 *  - attached to <html>, not <body>, so a transformed body cannot break position: fixed
 *  - waits for DOMContentLoaded when document.body does not exist yet
 *  - keydown/keypress/keyup stopped at the embed root so page shortcuts do not fire
 *  - color-scheme forced to light and colours set explicitly on every form control
 */
(function () {
  'use strict';

  var MOUNTED_FLAG = '__feedbackWidgetMounted';
  if (window[MOUNTED_FLAG]) {
    return;
  }
  window[MOUNTED_FLAG] = true;

  var ENDPOINT = 'https://api.example.test/feedback';
  var INK = '#1a1a1a';
  var PAPER = '#ffffff';
  var FONT = 'Arial, Helvetica, sans-serif';
  var TOP_Z = '2147483647';
  var GOOD_OPTIONS = ['Staff', 'Price', 'Speed'];

  // Applied inline with !important on the host, so no page rule can hide,
  // move, scale or restyle the launcher. `all: initial` goes first so the
  // explicit properties after it are not reset.
  var HOST_STYLES = [
    ['all', 'initial'],
    ['display', 'block'],
    ['position', 'fixed'],
    ['top', 'auto'],
    ['left', 'auto'],
    ['right', '24px'],
    ['bottom', '24px'],
    ['width', 'auto'],
    ['height', 'auto'],
    ['min-width', '0'],
    ['min-height', '0'],
    ['max-width', 'none'],
    ['max-height', 'none'],
    ['margin', '0'],
    ['padding', '0'],
    ['border', '0'],
    ['box-sizing', 'border-box'],
    ['overflow', 'visible'],
    ['z-index', TOP_Z],
    ['transform', 'none'],
    ['filter', 'none'],
    ['opacity', '1'],
    ['visibility', 'visible'],
    ['clip-path', 'none'],
    ['contain', 'none'],
    ['zoom', '1'],
    ['pointer-events', 'auto'],
    ['float', 'none'],
    ['clear', 'none'],
    ['direction', 'ltr'],
    ['writing-mode', 'horizontal-tb'],
    ['color-scheme', 'light'],
    ['font-family', FONT],
    ['font-size', '16px'],
    ['line-height', '20px'],
    ['letter-spacing', 'normal'],
    ['word-spacing', 'normal'],
    ['text-align', 'left'],
    ['text-transform', 'none'],
    ['text-indent', '0'],
    ['white-space', 'normal'],
    ['color', INK],
    ['background-color', 'transparent']
  ];

  var F = 'font-family:' + FONT + ';font-size:16px;line-height:20px;';
  var BOX = 'box-sizing:border-box;margin:0;padding:0;border:0;';
  var RESET = 'all:initial;color-scheme:light;opacity:1;transform:none;filter:none;';

  var SHEET = [
    '.fb-root{' + RESET + 'display:flex;flex-direction:column;align-items:flex-end;position:relative;' +
      BOX + 'width:auto;height:auto;' + F + 'color:' + INK + ';text-align:left;direction:ltr;}',

    '.fb-launcher{' + RESET + 'display:block;' + BOX + 'height:40px;padding:0 16px;border-radius:4px;' +
      'background-color:' + INK + ';color:' + PAPER + ';' + F + 'font-weight:400;letter-spacing:normal;' +
      'text-align:center;text-transform:none;text-decoration:none;text-shadow:none;white-space:nowrap;' +
      'box-shadow:none;cursor:pointer;-webkit-appearance:none;appearance:none;}',

    '.fb-panel{' + RESET + 'display:block;position:absolute;right:0;bottom:48px;' + BOX + 'width:320px;' +
      'padding:16px;border:1px solid ' + INK + ';border-radius:8px;background-color:' + PAPER + ';color:' + INK + ';' +
      F + 'text-align:left;box-shadow:0 2px 8px rgba(0,0,0,0.25);}',

    '.fb-heading{' + RESET + 'display:block;' + BOX + 'margin:0 0 12px 0;' + F + 'font-weight:700;color:' + INK + ';}',

    '.fb-form{' + RESET + 'display:block;' + BOX + '}',

    '.fb-ratings{' + RESET + 'display:flex;flex-direction:row;gap:8px;' + BOX + 'margin:0 0 16px 0;}',

    '.fb-rate{' + RESET + 'display:block;' + BOX + 'width:48px;height:40px;border-radius:4px;' +
      'background-color:' + INK + ';color:' + PAPER + ';' + F + 'font-weight:400;text-align:center;cursor:pointer;' +
      '-webkit-appearance:none;appearance:none;}',

    '.fb-rate[aria-pressed="true"]{outline:2px solid ' + INK + ';outline-offset:2px;}',

    '.fb-label{' + RESET + 'display:block;' + BOX + 'margin:0 0 8px 0;' + F + 'font-weight:400;color:' + INK + ';}',

    '.fb-checks{' + RESET + 'display:flex;flex-direction:row;gap:16px;' + BOX + 'margin:0 0 16px 0;}',

    '.fb-check{' + RESET + 'display:flex;flex-direction:row;align-items:center;gap:4px;cursor:pointer;' +
      F + 'color:' + INK + ';}',

    '.fb-check-text{' + RESET + 'display:block;' + F + 'color:' + INK + ';}',

    '.fb-box{' + RESET + 'display:inline-block;' + BOX + 'width:16px;height:16px;cursor:pointer;' +
      'background-color:' + PAPER + ';color:' + INK + ';accent-color:' + INK + ';}',

    '.fb-comment-label{' + RESET + 'display:block;' + BOX + 'margin:0 0 8px 0;' + F + 'color:' + INK + ';}',

    '.fb-text{' + RESET + 'display:block;' + BOX + 'width:100%;height:80px;margin:0 0 16px 0;padding:8px;' +
      'border:1px solid ' + INK + ';border-radius:4px;background-color:' + PAPER + ';color:' + INK + ';' +
      F + 'white-space:pre-wrap;overflow:auto;resize:vertical;}',

    '.fb-error{' + RESET + 'display:block;' + BOX + 'margin:0 0 12px 0;' + F + 'color:' + INK + ';}',

    '.fb-thanks{' + RESET + 'display:block;' + BOX + 'margin:0 0 12px 0;' + F + 'color:' + INK + ';}',

    '.fb-footer{' + RESET + 'display:flex;flex-direction:row;justify-content:flex-end;gap:8px;' + BOX + '}',

    '.fb-btn{' + RESET + 'display:block;' + BOX + 'height:40px;padding:0 16px;border-radius:4px;' +
      'background-color:' + INK + ';color:' + PAPER + ';' + F + 'font-weight:400;text-align:center;' +
      'white-space:nowrap;cursor:pointer;-webkit-appearance:none;appearance:none;}',

    '.fb-btn:disabled{opacity:0.5;cursor:default;}',

    '.fb-launcher:focus-visible{outline:2px solid ' + INK + ';outline-offset:2px;box-shadow:0 0 0 4px ' + PAPER + ';}',
    '.fb-rate:focus-visible,.fb-btn:focus-visible,.fb-box:focus-visible,.fb-text:focus-visible{' +
      'outline:2px solid ' + INK + ';outline-offset:2px;}'
  ].join('\n');

  function setStyles(node, list) {
    for (var i = 0; i < list.length; i++) {
      node.style.setProperty(list[i][0], list[i][1], 'important');
    }
  }

  function show(node, on, display) {
    node.style.setProperty('display', on ? (display || 'block') : 'none', 'important');
  }

  function make(tag, className, attrs) {
    var node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (attrs) {
      for (var key in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, key)) {
          node.setAttribute(key, attrs[key]);
        }
      }
    }
    return node;
  }

  function withText(node, value) {
    node.appendChild(document.createTextNode(value));
    return node;
  }

  function mount() {
    var host = make('div', null, { id: 'feedback-widget-host' });
    setStyles(host, HOST_STYLES);

    var shadow = host.attachShadow({ mode: 'open' });
    var sheet = new CSSStyleSheet();
    sheet.replaceSync(SHEET);
    shadow.adoptedStyleSheets = [sheet];

    var root = make('div', 'fb-root');

    var launcher = withText(make('button', 'fb-launcher', {
      type: 'button',
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false'
    }), 'Give feedback');

    var panel = make('div', 'fb-panel', {
      role: 'dialog',
      'aria-modal': 'false',
      'aria-labelledby': 'fb-title'
    });

    var title = withText(make('h2', 'fb-heading', { id: 'fb-title' }), 'How was your visit?');

    var form = make('div', 'fb-form');

    var rateRow = make('div', 'fb-ratings', { role: 'group', 'aria-label': 'Rating' });
    var rateButtons = [];
    var rating = null;

    function choose(value) {
      rating = value;
      for (var i = 0; i < rateButtons.length; i++) {
        rateButtons[i].setAttribute('aria-pressed', String(i + 1 === value));
      }
      setError('');
    }

    for (var n = 1; n <= 5; n++) {
      (function (value) {
        var button = withText(make('button', 'fb-rate', {
          type: 'button',
          'aria-pressed': 'false'
        }), String(value));
        button.addEventListener('click', function () { choose(value); });
        rateButtons.push(button);
        rateRow.appendChild(button);
      })(n);
    }

    var goodLabel = withText(make('span', 'fb-label', { id: 'fb-good' }), 'What was good?');
    var checksRow = make('div', 'fb-checks', { role: 'group', 'aria-labelledby': 'fb-good' });
    var boxes = [];
    for (var g = 0; g < GOOD_OPTIONS.length; g++) {
      var box = make('input', 'fb-box', { type: 'checkbox', value: GOOD_OPTIONS[g] });
      var check = make('label', 'fb-check');
      check.appendChild(box);
      check.appendChild(withText(make('span', 'fb-check-text'), GOOD_OPTIONS[g]));
      checksRow.appendChild(check);
      boxes.push(box);
    }

    var commentLabel = withText(make('label', 'fb-comment-label', { 'for': 'fb-comment' }), 'Comment');
    var comment = make('textarea', 'fb-text', { id: 'fb-comment', rows: '3' });

    var error = make('p', 'fb-error', { role: 'alert' });
    show(error, false);

    var thanks = withText(make('p', 'fb-thanks', { role: 'status' }), 'Thank you');
    show(thanks, false);

    var footer = make('div', 'fb-footer');
    var sendButton = withText(make('button', 'fb-btn', { type: 'button' }), 'Send');
    var closeButton = withText(make('button', 'fb-btn', { type: 'button' }), 'Close');

    function setError(message) {
      error.textContent = message;
      show(error, Boolean(message));
    }

    form.appendChild(rateRow);
    form.appendChild(goodLabel);
    form.appendChild(checksRow);
    form.appendChild(commentLabel);
    form.appendChild(comment);
    form.appendChild(error);

    footer.appendChild(sendButton);
    footer.appendChild(closeButton);

    panel.appendChild(title);
    panel.appendChild(form);
    panel.appendChild(thanks);
    panel.appendChild(footer);

    root.appendChild(launcher);
    root.appendChild(panel);
    shadow.appendChild(root);

    var isOpen = false;

    function openPanel() {
      isOpen = true;
      show(panel, true);
      launcher.setAttribute('aria-expanded', 'true');
      rateButtons[0].focus();
    }

    function closePanel() {
      if (!isOpen) {
        return;
      }
      isOpen = false;
      show(panel, false);
      launcher.setAttribute('aria-expanded', 'false');
      launcher.focus();
    }

    function send() {
      if (rating === null) {
        setError('Please choose a rating.');
        rateButtons[0].focus();
        return;
      }

      var good = [];
      for (var i = 0; i < boxes.length; i++) {
        if (boxes[i].checked) {
          good.push(GOOD_OPTIONS[i]);
        }
      }

      var payload = {
        rating: rating,
        good: good,
        comment: comment.value
      };

      sendButton.disabled = true;
      setError('');

      fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        mode: 'cors',
        credentials: 'omit'
      }).then(function (res) {
        if (!res.ok) {
          throw new Error('HTTP ' + res.status);
        }
        show(form, false);
        show(sendButton, false);
        show(thanks, true);
      }).catch(function () {
        sendButton.disabled = false;
        setError('Could not send. Please try again.');
      });
    }

    launcher.addEventListener('click', function () {
      if (isOpen) {
        closePanel();
      } else {
        openPanel();
      }
    });
    sendButton.addEventListener('click', send);
    closeButton.addEventListener('click', closePanel);

    // Stop keyboard events at the embed root, so page-level shortcuts
    // (for example "S" or "/") never see keys typed in this widget. The
    // default action still runs, so typing works. Escape closes the panel.
    function onKey(event) {
      if (event.type === 'keydown' && isOpen && (event.key === 'Escape' || event.key === 'Esc')) {
        event.preventDefault();
        closePanel();
      }
      event.stopPropagation();
    }
    host.addEventListener('keydown', onKey, true);
    host.addEventListener('keypress', onKey, true);
    host.addEventListener('keyup', onKey, true);

    // Attach to <html>, not <body>: a transform on body would otherwise
    // become the containing block for position: fixed.
    document.documentElement.appendChild(host);
  }

  if (document.body || document.readyState === 'complete') {
    mount();
  } else {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  }
})();
