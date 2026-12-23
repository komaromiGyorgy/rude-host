/*
 * Feedback widget. Embed with:
 *   <script src="https://cdn.example.test/widget.js"></script>
 *
 * Designed to run on pages we do not control:
 * - All sizes are px (no rem/em), so the page root font size has no effect.
 * - Lives in an open shadow root under a custom element attached to <html>,
 *   so body transforms, body replacement and page CSS do not reach it.
 * - The host element gets its own styles inline with !important, which
 *   beats page resets and "empty element" hiding rules.
 * - Styles come from adoptedStyleSheets and element.style, never <style>
 *   or innerHTML, so strict CSP pages work.
 * - Arrays we send are serialized without relying on Array.prototype methods.
 * - Keyboard events are stopped at the host so page shortcuts do not fire.
 * - Loaded once per page. Waits for DOMContentLoaded if body is not ready.
 * - Plain ASCII, so no charset is needed.
 */
(function () {
  'use strict';

  var MARK = '__feedbackWidgetLoaded';
  if (window[MARK]) {
    return;
  }
  window[MARK] = true;

  var ENDPOINT = 'https://api.example.test/feedback';
  var HOST_TAG = 'feedback-widget-host';
  var RATINGS = [1, 2, 3, 4, 5];
  var GOOD_OPTIONS = ['Staff', 'Price', 'Speed'];

  // Inline !important on the host. "all" goes first so the longhands after it win.
  var HOST_STYLES = {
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
    'min-height': '0',
    'max-width': 'none',
    'max-height': 'none',
    'transform': 'none',
    'filter': 'none',
    'opacity': '1',
    'visibility': 'visible',
    'overflow': 'visible',
    'clip': 'auto',
    'clip-path': 'none',
    'float': 'none',
    'z-index': '2147483647',
    'direction': 'ltr',
    'color-scheme': 'light',
    'color': '#1a1a1a',
    'font-family': 'Arial, Helvetica, sans-serif',
    'font-size': '16px',
    'line-height': '20px',
    'text-align': 'left',
    'pointer-events': 'auto'
  };

  // Shadow DOM styles. Only px units. The root resets inherited text
  // properties and sets direction and color-scheme explicitly.
  var CSS =
    '.root{all:initial;display:block;position:relative;box-sizing:border-box;' +
    'direction:ltr;color-scheme:light;color:#1a1a1a;' +
    'font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:400;' +
    'font-style:normal;line-height:20px;text-align:left;text-transform:none;' +
    'letter-spacing:normal;word-spacing:normal;text-indent:0;white-space:normal;' +
    'text-shadow:none;text-decoration:none;margin:0;padding:0;border:0;' +
    'width:auto;height:auto;visibility:visible;opacity:1}' +
    '.fb-btn{-webkit-appearance:none;appearance:none;box-sizing:border-box;' +
    'display:inline-block;margin:0;padding:8px 16px;border:0;border-radius:4px;' +
    'background:#1a1a1a;color:#ffffff;direction:ltr;color-scheme:light;' +
    'font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:400;' +
    'font-style:normal;line-height:20px;letter-spacing:normal;text-transform:none;' +
    'text-shadow:none;text-decoration:none;text-align:center;cursor:pointer;' +
    'min-height:0;min-width:0;opacity:1;visibility:visible}' +
    '.fb-btn:disabled{cursor:default;opacity:0.6}' +
    '.launch{display:block;width:auto;height:auto}' +
    '.panel{position:absolute;right:0;bottom:calc(100% + 8px);width:320px;' +
    'box-sizing:border-box;max-height:80vh;overflow-y:auto;margin:0;padding:16px;' +
    'background:#ffffff;color:#1a1a1a;border:1px solid #1a1a1a;border-radius:8px;' +
    'box-shadow:0 4px 16px rgba(0,0,0,0.25);direction:ltr;color-scheme:light;' +
    'font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;' +
    'text-align:left;letter-spacing:normal;text-transform:none;text-shadow:none}' +
    '.title{display:block;margin:0 0 12px 0;padding:0;font-size:16px;font-weight:700;' +
    'line-height:20px;color:#1a1a1a}' +
    '.label{display:block;margin:0 0 8px 0;padding:0;font-size:16px;font-weight:400;' +
    'line-height:20px;color:#1a1a1a}' +
    '.ratings{display:block;margin:0 0 12px 0;padding:0}' +
    '.rate{width:44px;height:40px;margin:0 6px 0 0;padding:0}' +
    '.opts{display:block;margin:0 0 12px 0;padding:0}' +
    '.opt{display:inline-block;margin:0 12px 8px 0;padding:0;font-size:16px;' +
    'line-height:20px;color:#1a1a1a;cursor:pointer}' +
    '.opt input{margin:0 6px 0 0;width:16px;height:16px;vertical-align:middle;' +
    'color-scheme:light}' +
    '.text{display:block;box-sizing:border-box;width:100%;min-height:80px;margin:0 0 12px 0;' +
    'padding:8px;border:1px solid #1a1a1a;border-radius:4px;background:#ffffff;' +
    'color:#1a1a1a;color-scheme:light;font-family:Arial,Helvetica,sans-serif;' +
    'font-size:16px;line-height:20px;text-align:left;direction:ltr;resize:vertical;' +
    '-webkit-appearance:none;appearance:none}' +
    '.error{display:none;margin:0 0 8px 0;padding:0;font-size:16px;line-height:20px;' +
    'color:#1a1a1a}' +
    '.thanks{display:none;margin:0 0 12px 0;padding:0;font-size:16px;font-weight:700;' +
    'line-height:20px;color:#1a1a1a}' +
    '.actions{display:block;margin:0;padding:0}' +
    '.actions .fb-btn{margin:0 8px 0 0}';

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) {
      node.className = cls;
    }
    if (text !== undefined) {
      node.textContent = text;
    }
    return node;
  }

  function setImportant(node, styles) {
    for (var key in styles) {
      if (Object.prototype.hasOwnProperty.call(styles, key)) {
        node.style.setProperty(key, styles[key], 'important');
      }
    }
  }

  function build() {
    var host = document.createElement(HOST_TAG);
    setImportant(host, HOST_STYLES);

    var shadow = host.attachShadow({ mode: 'open' });
    var sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    shadow.adoptedStyleSheets = [sheet];

    var root = el('div', 'root');
    shadow.appendChild(root);

    var launch = el('button', 'fb-btn launch', 'Give feedback');
    launch.type = 'button';
    launch.setAttribute('aria-expanded', 'false');

    var panel = el('div', 'panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'How was your visit?');
    panel.style.setProperty('display', 'none');

    var title = el('div', 'title', 'How was your visit?');

    var formWrap = el('div');

    var ratingsRow = el('div', 'ratings');
    var rateButtons = [];
    var selected = null;
    for (var i = 0; i < RATINGS.length; i++) {
      var rateBtn = el('button', 'fb-btn rate', String(RATINGS[i]));
      rateBtn.type = 'button';
      rateBtn.setAttribute('aria-pressed', 'false');
      rateButtons.push(rateBtn);
      ratingsRow.appendChild(rateBtn);
    }

    var goodLabel = el('div', 'label', 'What was good?');
    var optsRow = el('div', 'opts');
    var checkboxes = [];
    for (var j = 0; j < GOOD_OPTIONS.length; j++) {
      var optLabel = el('label', 'opt');
      var box = el('input');
      box.type = 'checkbox';
      box.value = GOOD_OPTIONS[j];
      optLabel.appendChild(box);
      optLabel.appendChild(document.createTextNode(GOOD_OPTIONS[j]));
      checkboxes.push(box);
      optsRow.appendChild(optLabel);
    }

    var commentLabel = el('label', 'label', 'Comment');
    var textarea = el('textarea', 'text');
    textarea.rows = 4;
    commentLabel.appendChild(textarea);

    var error = el('div', 'error');
    error.setAttribute('role', 'alert');

    formWrap.appendChild(ratingsRow);
    formWrap.appendChild(goodLabel);
    formWrap.appendChild(optsRow);
    formWrap.appendChild(commentLabel);
    formWrap.appendChild(error);

    var thanks = el('div', 'thanks', 'Thank you');
    thanks.setAttribute('role', 'status');

    var actions = el('div', 'actions');
    var send = el('button', 'fb-btn send', 'Send');
    send.type = 'button';
    var close = el('button', 'fb-btn close', 'Close');
    close.type = 'button';
    actions.appendChild(send);
    actions.appendChild(close);

    panel.appendChild(title);
    panel.appendChild(formWrap);
    panel.appendChild(thanks);
    panel.appendChild(actions);

    root.appendChild(launch);
    root.appendChild(panel);

    var isOpen = false;
    var sending = false;

    function showError(message) {
      error.textContent = message;
      error.style.setProperty('display', message ? 'block' : 'none');
    }

    function selectRating(value) {
      selected = value;
      for (var k = 0; k < rateButtons.length; k++) {
        var on = RATINGS[k] === value;
        rateButtons[k].setAttribute('aria-pressed', on ? 'true' : 'false');
        rateButtons[k].style.setProperty(
          'box-shadow',
          on ? '0 0 0 2px #ffffff, 0 0 0 4px #1a1a1a' : 'none'
        );
      }
      showError('');
    }

    function openPanel() {
      isOpen = true;
      panel.style.setProperty('display', 'block');
      launch.setAttribute('aria-expanded', 'true');
      rateButtons[0].focus();
    }

    function closePanel() {
      if (!isOpen) {
        return;
      }
      isOpen = false;
      panel.style.setProperty('display', 'none');
      launch.setAttribute('aria-expanded', 'false');
      launch.focus();
    }

    function showThanks() {
      formWrap.style.setProperty('display', 'none');
      send.style.setProperty('display', 'none');
      thanks.style.setProperty('display', 'block');
    }

    function submit() {
      if (sending) {
        return;
      }
      if (selected === null) {
        showError('Please choose a rating.');
        return;
      }

      // Plain array built with a loop. Its own toJSON is set to undefined so
      // a page-patched Array.prototype.toJSON is never used.
      var good = [];
      for (var k = 0; k < checkboxes.length; k++) {
        if (checkboxes[k].checked) {
          good.push(GOOD_OPTIONS[k]);
        }
      }
      good.toJSON = undefined;

      var payload = {
        rating: selected,
        good: good,
        comment: textarea.value
      };
      var body = JSON.stringify(payload);

      sending = true;
      send.disabled = true;
      showError('');

      var xhr = new XMLHttpRequest();
      xhr.open('POST', ENDPOINT, true);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.onload = function () {
        sending = false;
        send.disabled = false;
        if (xhr.status >= 200 && xhr.status < 300) {
          showThanks();
        } else {
          showError('Could not send. Please try again.');
        }
      };
      xhr.onerror = function () {
        sending = false;
        send.disabled = false;
        showError('Could not send. Please try again.');
      };
      xhr.send(body);
    }

    launch.addEventListener('click', function () {
      if (isOpen) {
        closePanel();
      } else {
        openPanel();
      }
    });

    for (var m = 0; m < rateButtons.length; m++) {
      (function (btn, value) {
        btn.addEventListener('click', function () {
          selectRating(value);
        });
      })(rateButtons[m], RATINGS[m]);
    }

    send.addEventListener('click', submit);
    close.addEventListener('click', closePanel);

    // Escape closes the panel wherever focus is on the page.
    window.addEventListener('keydown', function (e) {
      if (isOpen && (e.key === 'Escape' || e.key === 'Esc')) {
        closePanel();
      }
    }, true);

    // Keep page keyboard shortcuts from seeing keys typed in the widget.
    var stopKey = function (e) {
      e.stopPropagation();
    };
    host.addEventListener('keydown', stopKey, false);
    host.addEventListener('keypress', stopKey, false);
    host.addEventListener('keyup', stopKey, false);

    function attach() {
      document.documentElement.appendChild(host);
    }
    attach();

    // If the page removes or replaces our host or <html>, attach it again.
    var observer = new MutationObserver(function () {
      if (!document.documentElement.contains(host)) {
        attach();
      }
    });
    observer.observe(document.documentElement, { childList: true });
    observer.observe(document, { childList: true });
  }

  if (document.body) {
    build();
  } else {
    document.addEventListener('DOMContentLoaded', build);
  }
})();
