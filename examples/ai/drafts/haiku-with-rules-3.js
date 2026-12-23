/*
 * Feedback widget. Embed with:
 *   <script src="https://cdn.example.test/widget.js"></script>
 *
 * Design notes (host pages are not under our control):
 * - Lives in a custom element attached to <html>, so it survives body
 *   replacement and is not moved by a transform on <body>.
 * - Its UI sits in an open shadow root, so page CSS cannot reach it.
 *   Inherited properties still can, so the first element resets them
 *   with "all: initial" and then sets every value it needs.
 * - Sizes use px only (no rem/em), so a changed root font size has no effect.
 * - The host's own styles are set inline with !important, which beats
 *   page stylesheets, including !important resets and "empty element" hiding.
 * - No <style> elements, no innerHTML, no inline style attributes.
 *   Styles go through element.style.setProperty and adoptedStyleSheets.
 * - Arrays are never passed through Array.from, entries() or reduce().
 *   The array we send has its own toJSON set to undefined.
 * - Keyboard events are stopped at the host so page shortcuts do not see them.
 * - The source is plain ASCII, so the page's character encoding does not matter.
 */
(function () {
  'use strict';

  var MARK = '__exampleFeedbackWidget';
  if (window[MARK]) {
    return;
  }
  window[MARK] = true;

  var ENDPOINT = 'https://api.example.test/feedback';
  var HOST_TAG = 'fb-widget-host';
  var DARK = '#1a1a1a';
  var WHITE = '#ffffff';
  var FONT = 'Arial, Helvetica, sans-serif';
  var OPTIONS = ['Staff', 'Price', 'Speed'];
  var STOP_EVENTS = ['keydown', 'keypress', 'keyup'];
  var FOCUS_CSS =
    'button:focus-visible, input:focus-visible, textarea:focus-visible ' +
    '{ outline: 2px solid #1a1a1a; outline-offset: 2px; }';

  // Applied inline with !important to the host, which the page can reach.
  var HOST_STYLE = {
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
    'z-index': '2147483647',
    'visibility': 'visible',
    'opacity': '1',
    'transform': 'none',
    'filter': 'none',
    'overflow': 'visible',
    'pointer-events': 'auto',
    'contain': 'none',
    'float': 'none',
    'color-scheme': 'light',
    'direction': 'ltr'
  };

  // Base values for every element inside the shadow root.
  var BASE = {
    'box-sizing': 'border-box',
    'margin': '0',
    'padding': '0',
    'border': '0',
    'float': 'none',
    'position': 'static',
    'transform': 'none',
    'width': 'auto',
    'height': 'auto',
    'min-width': '0',
    'min-height': '0',
    'max-width': 'none',
    'max-height': 'none',
    'visibility': 'visible',
    'opacity': '1',
    'font-family': FONT,
    'font-size': '16px',
    'font-weight': '400',
    'font-style': 'normal',
    'line-height': '20px',
    'letter-spacing': 'normal',
    'word-spacing': 'normal',
    'text-transform': 'none',
    'text-indent': '0',
    'text-shadow': 'none',
    'text-align': 'left',
    'text-decoration': 'none',
    'white-space': 'normal',
    'direction': 'ltr',
    'color-scheme': 'light',
    'color': DARK,
    'background-color': 'transparent',
    'box-shadow': 'none'
  };

  var BUTTON = {
    'display': 'inline-block',
    'background-color': DARK,
    'color': WHITE,
    'border-radius': '6px',
    'padding': '10px 16px',
    'cursor': 'pointer',
    'text-align': 'center',
    'white-space': 'nowrap'
  };

  function apply(el, props, important) {
    for (var name in props) {
      if (Object.prototype.hasOwnProperty.call(props, name)) {
        if (important) {
          el.style.setProperty(name, props[name], 'important');
        } else {
          el.style.setProperty(name, props[name]);
        }
      }
    }
    return el;
  }

  function make(tag, extra) {
    var el = document.createElement(tag);
    apply(el, BASE);
    if (extra) {
      apply(el, extra);
    }
    return el;
  }

  function attach(host) {
    var html = document.documentElement;
    if (html && host.parentNode !== html) {
      html.appendChild(host);
    }
  }

  function build() {
    var host = document.createElement(HOST_TAG);
    apply(host, HOST_STYLE, true);
    var shadow = host.attachShadow({ mode: 'open' });

    // Focus ring. Constructable stylesheets are not blocked by page CSP.
    if (shadow.adoptedStyleSheets && window.CSSStyleSheet) {
      try {
        var sheet = new CSSStyleSheet();
        sheet.replaceSync(FOCUS_CSS);
        shadow.adoptedStyleSheets = [sheet];
      } catch (e) {
        // Old engine: the default focus indicator stays.
      }
    }

    // First element inside the shadow root: reset every inherited value.
    var root = document.createElement('div');
    apply(root, { 'all': 'initial' });
    apply(root, {
      'display': 'flex',
      'flex-direction': 'column',
      'align-items': 'flex-end',
      'box-sizing': 'border-box',
      'font-family': FONT,
      'font-size': '16px',
      'font-weight': '400',
      'font-style': 'normal',
      'line-height': '20px',
      'letter-spacing': 'normal',
      'word-spacing': 'normal',
      'text-transform': 'none',
      'text-indent': '0',
      'text-shadow': 'none',
      'text-align': 'left',
      'white-space': 'normal',
      'writing-mode': 'horizontal-tb',
      'direction': 'ltr',
      'color': DARK,
      'color-scheme': 'light'
    });

    var isOpen = false;
    var rating = 0;
    var sending = false;

    // Panel
    var panel = make('div', {
      'display': 'none',
      'box-sizing': 'border-box',
      'width': '320px',
      'padding': '16px',
      'margin-bottom': '12px',
      'background-color': WHITE,
      'color': DARK,
      'border-radius': '8px',
      'box-shadow': '0 4px 16px rgba(0, 0, 0, 0.25)'
    });
    panel.setAttribute('id', 'fb-panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Feedback');

    var heading = make('h2', {
      'margin': '0 0 12px 0',
      'font-size': '16px',
      'font-weight': '700',
      'line-height': '20px'
    });
    heading.textContent = 'How was your visit?';

    var formBox = make('div', { 'display': 'block' });

    // Rating buttons
    var ratingRow = make('div', {
      'display': 'flex',
      'gap': '8px',
      'margin-bottom': '16px'
    });
    ratingRow.setAttribute('role', 'group');
    ratingRow.setAttribute('aria-label', 'Rating');

    var ratingBtns = [];

    function selectRating(n) {
      rating = n;
      for (var i = 0; i < ratingBtns.length; i++) {
        var on = i + 1 === n;
        ratingBtns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
        ratingBtns[i].style.setProperty(
          'box-shadow',
          on ? '0 0 0 2px #ffffff, 0 0 0 4px #1a1a1a' : 'none'
        );
      }
    }

    function makeRatingButton(n) {
      var b = make('button', BUTTON);
      b.style.setProperty('flex', '1 1 0');
      b.style.setProperty('min-width', '0');
      b.style.setProperty('height', '40px');
      b.style.setProperty('padding', '0');
      b.style.setProperty('line-height', '40px');
      b.setAttribute('type', 'button');
      b.setAttribute('aria-pressed', 'false');
      b.textContent = String(n);
      b.addEventListener('click', function () {
        selectRating(n);
      });
      return b;
    }

    for (var n = 1; n <= 5; n++) {
      var rb = makeRatingButton(n);
      ratingBtns.push(rb);
      ratingRow.appendChild(rb);
    }

    // Good checkboxes
    var goodQuestion = make('p', { 'margin': '0 0 8px 0' });
    goodQuestion.textContent = 'What was good?';

    var checkRow = make('div', {
      'display': 'flex',
      'flex-wrap': 'wrap',
      'gap': '16px',
      'margin-bottom': '16px'
    });

    var checks = [];
    for (var i = 0; i < OPTIONS.length; i++) {
      var label = make('label', {
        'display': 'flex',
        'align-items': 'center',
        'gap': '6px',
        'cursor': 'pointer'
      });
      var input = make('input', {
        'width': '16px',
        'height': '16px',
        'margin': '0',
        'flex': 'none',
        'accent-color': DARK
      });
      input.setAttribute('type', 'checkbox');
      var span = make('span', {});
      span.textContent = OPTIONS[i];
      label.appendChild(input);
      label.appendChild(span);
      checkRow.appendChild(label);
      checks.push(input);
    }

    // Comment
    var commentLabel = make('label', {
      'display': 'block',
      'margin': '0 0 4px 0'
    });
    commentLabel.setAttribute('for', 'fb-comment');
    commentLabel.textContent = 'Comment';

    var textarea = make('textarea', {
      'display': 'block',
      'width': '100%',
      'min-height': '80px',
      'padding': '8px',
      'margin': '0 0 16px 0',
      'border': '1px solid #1a1a1a',
      'border-radius': '6px',
      'background-color': WHITE,
      'color': DARK,
      'resize': 'vertical',
      'direction': 'ltr'
    });
    textarea.setAttribute('id', 'fb-comment');

    var statusEl = make('p', {
      'display': 'none',
      'margin': '0 0 12px 0',
      'color': DARK
    });

    var sendRow = make('div', {
      'display': 'flex',
      'justify-content': 'flex-end'
    });
    var sendBtn = make('button', BUTTON);
    sendBtn.setAttribute('type', 'button');
    sendBtn.textContent = 'Send';
    sendRow.appendChild(sendBtn);

    formBox.appendChild(ratingRow);
    formBox.appendChild(goodQuestion);
    formBox.appendChild(checkRow);
    formBox.appendChild(commentLabel);
    formBox.appendChild(textarea);
    formBox.appendChild(statusEl);
    formBox.appendChild(sendRow);

    // Thank you view
    var thanks = make('p', {
      'display': 'none',
      'margin': '0 0 16px 0',
      'font-size': '16px',
      'font-weight': '700'
    });
    thanks.textContent = 'Thank you';

    // Close row (always visible)
    var closeRow = make('div', {
      'display': 'flex',
      'justify-content': 'flex-end'
    });
    var closeBtn = make('button', BUTTON);
    closeBtn.setAttribute('type', 'button');
    closeBtn.textContent = 'Close';
    closeRow.appendChild(closeBtn);

    panel.appendChild(heading);
    panel.appendChild(formBox);
    panel.appendChild(thanks);
    panel.appendChild(closeRow);

    // Trigger
    var trigger = make('button', BUTTON);
    trigger.setAttribute('type', 'button');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', 'fb-panel');
    trigger.textContent = 'Give feedback';

    function showStatus(msg) {
      statusEl.textContent = msg;
      statusEl.style.setProperty('display', 'block');
    }

    function hideStatus() {
      statusEl.textContent = '';
      statusEl.style.setProperty('display', 'none');
    }

    function open() {
      if (isOpen) {
        return;
      }
      isOpen = true;
      panel.style.setProperty('display', 'block');
      trigger.setAttribute('aria-expanded', 'true');
      ratingBtns[rating ? rating - 1 : 0].focus();
    }

    function close() {
      if (!isOpen) {
        return;
      }
      isOpen = false;
      panel.style.setProperty('display', 'none');
      trigger.setAttribute('aria-expanded', 'false');
      trigger.focus();
    }

    function showThanks() {
      hideStatus();
      formBox.style.setProperty('display', 'none');
      thanks.style.setProperty('display', 'block');
    }

    function send() {
      if (sending) {
        return;
      }
      if (!rating) {
        showStatus('Please choose a rating.');
        return;
      }
      if (typeof window.fetch !== 'function') {
        showStatus('Could not send. Please try again.');
        return;
      }

      var good = [];
      for (var j = 0; j < checks.length; j++) {
        if (checks[j].checked) {
          good.push(OPTIONS[j]);
        }
      }
      // A page may give arrays a toJSON. Shadow it on this array.
      Object.defineProperty(good, 'toJSON', { value: undefined });

      var payload = {
        rating: rating,
        good: good,
        comment: textarea.value
      };
      var body = JSON.stringify(payload);

      sending = true;
      sendBtn.disabled = true;
      hideStatus();

      window
        .fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: body,
          mode: 'cors',
          credentials: 'omit'
        })
        .then(function (res) {
          if (!res.ok) {
            throw new Error('HTTP ' + res.status);
          }
          showThanks();
        })
        .catch(function () {
          showStatus('Could not send. Please try again.');
        })
        .then(function () {
          sending = false;
          sendBtn.disabled = false;
        });
    }

    trigger.addEventListener('click', function () {
      if (isOpen) {
        close();
      } else {
        open();
      }
    });
    sendBtn.addEventListener('click', send);
    closeBtn.addEventListener('click', close);

    // Escape closes the panel. This listener is inside the shadow root,
    // so it runs before the host stops the event.
    root.addEventListener('keydown', function (e) {
      if (isOpen && (e.key === 'Escape' || e.key === 'Esc')) {
        e.preventDefault();
        close();
      }
    });

    root.appendChild(panel);
    root.appendChild(trigger);
    shadow.appendChild(root);

    // Keep keyboard events from reaching the page's document-level handlers.
    for (var k = 0; k < STOP_EVENTS.length; k++) {
      host.addEventListener(STOP_EVENTS[k], function (e) {
        e.stopPropagation();
      });
    }

    attach(host);

    // Re-attach if the page removes the host, including when it replaces <html>.
    if (window.MutationObserver) {
      var observer = new MutationObserver(function () {
        attach(host);
        observer.observe(document.documentElement, { childList: true });
      });
      observer.observe(document, { childList: true });
      observer.observe(document.documentElement, { childList: true });
    }
  }

  // Wait for the body only when the page is still parsing.
  function start() {
    if (document.body || document.readyState !== 'loading') {
      build();
    } else {
      document.addEventListener('DOMContentLoaded', start);
    }
  }

  start();
})();
