/*
 * Feedback widget - embed with:
 *   <script src="https://cdn.example.test/widget.js"></script>
 *
 * Plain ASCII on purpose, so no charset is needed on the script tag.
 * No dependencies, no build step. Works without page CSS, page JS helpers
 * or page-level key handlers getting in the way.
 */
(function () {
  'use strict';

  // Guard: only one copy of the widget per page.
  var MARK = '__feedbackWidgetLoaded';
  if (window[MARK]) {
    return;
  }
  window[MARK] = true;

  var API_URL = 'https://api.example.test/feedback';
  var HOST_TAG = 'feedback-widget-host';
  var FONT = 'Arial, Helvetica, sans-serif';
  var INK = '#1a1a1a';
  var PAPER = '#ffffff';
  var GOOD_NAMES = ['Staff', 'Price', 'Speed'];
  var OWN = Object.prototype.hasOwnProperty;

  // Every element in the shadow tree starts from BASE.
  // all:initial stops inherited page styles (fonts, capitals, spacing, text-align).
  // "all" does not reset direction or color-scheme, so they are set here too.
  // Sizes are px only: a page's root font size (rem) or em sizing must not matter.
  var BASE = {
    'all': 'initial',
    'direction': 'ltr',
    'color-scheme': 'light',
    'box-sizing': 'border-box',
    'margin': '0px',
    'padding': '0px',
    'border': '0px none',
    'font-family': FONT,
    'font-size': '16px',
    'font-weight': '400',
    'font-style': 'normal',
    'line-height': '20px',
    'color': INK,
    'background': 'transparent',
    'text-align': 'left',
    'text-transform': 'none',
    'text-indent': '0px',
    'letter-spacing': 'normal',
    'word-spacing': 'normal',
    'white-space': 'normal',
    'text-shadow': 'none',
    'float': 'none',
    'visibility': 'visible',
    'opacity': '1'
  };

  var BUTTON = {
    'display': 'block',
    'appearance': 'none',
    '-webkit-appearance': 'none',
    'height': '40px',
    'line-height': '40px',
    'padding': '0px 16px',
    'min-width': '80px',
    'background': INK,
    'color': PAPER,
    'border': '0px none',
    'border-radius': '4px',
    'cursor': 'pointer',
    'text-align': 'center'
  };

  function apply(node, styles, priority) {
    for (var prop in styles) {
      if (OWN.call(styles, prop)) {
        node.style.setProperty(prop, styles[prop], priority || '');
      }
    }
  }

  function merge(base, extra) {
    var out = {};
    var k;
    for (k in base) {
      if (OWN.call(base, k)) {
        out[k] = base[k];
      }
    }
    for (k in extra) {
      if (OWN.call(extra, k)) {
        out[k] = extra[k];
      }
    }
    return out;
  }

  // DOM calls only: no innerHTML, no <style> element.
  function make(tag, styles, text) {
    var node = document.createElement(tag);
    apply(node, BASE);
    apply(node, styles || {});
    if (text !== undefined) {
      node.textContent = text;
    }
    return node;
  }

  function start() {
    // Host: a custom element name (not a div), so "hide empty divs" rules miss it.
    // Every style is inline with !important, so page rules cannot override it.
    var host = document.createElement(HOST_TAG);
    apply(host, {
      'all': 'initial',
      'display': 'block',
      'position': 'fixed',
      'top': 'auto',
      'left': 'auto',
      'right': '24px',
      'bottom': '24px',
      'width': 'auto',
      'height': 'auto',
      'margin': '0px',
      'padding': '0px',
      'border': '0px none',
      'z-index': '2147483647',
      'transform': 'none',
      'filter': 'none',
      'opacity': '1',
      'visibility': 'visible',
      'direction': 'ltr',
      'color-scheme': 'light',
      'pointer-events': 'auto'
    }, 'important');

    var shadow = host.attachShadow({ mode: 'open' });

    // Focus ring from an adopted stylesheet (no <style> element).
    try {
      var sheet = new CSSStyleSheet();
      sheet.replaceSync(
        'button:focus-visible,input:focus-visible,textarea:focus-visible' +
        '{outline:2px solid #1a1a1a !important;outline-offset:2px !important}'
      );
      shadow.adoptedStyleSheets = [sheet];
    } catch (err) {
      // Older browser: the default focus ring is used.
    }

    // First element inside the shadow root: all:initial via make().
    var root = make('div', {
      'display': 'block',
      'position': 'relative',
      'width': 'auto',
      'height': 'auto'
    });
    shadow.appendChild(root);

    var openBtn = make('button', merge(BUTTON, {
      'width': 'auto',
      'margin': '0px'
    }), 'Give feedback');
    openBtn.type = 'button';
    openBtn.setAttribute('aria-expanded', 'false');
    openBtn.setAttribute('aria-controls', 'panel');
    root.appendChild(openBtn);

    // Panel opens above the button: bottom = button height (40) + gap (8).
    var panel = make('div', {
      'display': 'none',
      'position': 'absolute',
      'top': 'auto',
      'left': 'auto',
      'right': '0px',
      'bottom': '48px',
      'width': '320px',
      'max-width': 'none',
      'padding': '16px',
      'background': PAPER,
      'color': INK,
      'border-radius': '8px',
      'box-shadow': '0px 2px 12px rgba(0, 0, 0, 0.25)'
    });
    panel.id = 'panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'How was your visit?');
    root.appendChild(panel);

    panel.appendChild(make('div', {
      'font-weight': '700',
      'margin': '0px 0px 12px 0px'
    }, 'How was your visit?'));

    var form = make('div', { 'display': 'block' });
    panel.appendChild(form);

    // Rating 1 to 5.
    var rating = null;
    var ratingButtons = [];

    function selectRating(value) {
      rating = value;
      for (var k = 0; k < ratingButtons.length; k++) {
        var on = (k + 1) === value;
        ratingButtons[k].setAttribute('aria-pressed', on ? 'true' : 'false');
        ratingButtons[k].style.setProperty(
          'box-shadow',
          on ? '0px 0px 0px 2px #ffffff, 0px 0px 0px 4px #1a1a1a' : 'none'
        );
      }
    }

    function makeRatingButton(value, gapBefore) {
      var b = make('button', merge(BUTTON, {
        'flex': '1 1 0px',
        'width': 'auto',
        'min-width': '0px',
        'padding': '0px',
        'margin': gapBefore ? '0px 0px 0px 4px' : '0px'
      }), String(value));
      b.type = 'button';
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () {
        selectRating(value);
      });
      return b;
    }

    var ratingRow = make('div', {
      'display': 'flex',
      'margin': '0px 0px 12px 0px'
    });
    form.appendChild(ratingRow);
    for (var i = 1; i <= 5; i++) {
      var rb = makeRatingButton(i, i > 1);
      ratingButtons.push(rb);
      ratingRow.appendChild(rb);
    }

    // What was good?
    form.appendChild(make('div', {
      'margin': '0px 0px 8px 0px'
    }, 'What was good?'));

    var goodBoxes = [];
    for (var j = 0; j < GOOD_NAMES.length; j++) {
      var item = make('label', {
        'display': 'flex',
        'align-items': 'center',
        'margin': '0px 0px 8px 0px',
        'cursor': 'pointer'
      });
      var box = make('input', {
        'display': 'inline-block',
        'width': '16px',
        'height': '16px',
        'margin': '0px 8px 0px 0px',
        'padding': '0px',
        'flex': 'none',
        'accent-color': INK
      });
      box.type = 'checkbox';
      item.appendChild(box);
      item.appendChild(make('span', { 'display': 'inline' }, GOOD_NAMES[j]));
      goodBoxes.push(box);
      form.appendChild(item);
    }

    // Comment.
    var commentLabel = make('label', {
      'display': 'block',
      'margin': '0px 0px 12px 0px'
    });
    commentLabel.appendChild(make('span', {
      'display': 'block',
      'margin': '0px 0px 6px 0px'
    }, 'Comment'));
    var comment = make('textarea', {
      'display': 'block',
      'width': '100%',
      'height': '72px',
      'padding': '8px',
      'margin': '0px',
      'border': '1px solid #1a1a1a',
      'border-radius': '4px',
      'background': PAPER,
      'color': INK,
      'font-size': '16px',
      'line-height': '20px',
      'resize': 'none',
      'white-space': 'pre-wrap',
      'appearance': 'none',
      '-webkit-appearance': 'none'
    });
    commentLabel.appendChild(comment);
    form.appendChild(commentLabel);

    var status = make('div', {
      'display': 'none',
      'margin': '0px 0px 12px 0px'
    });
    status.setAttribute('role', 'status');
    form.appendChild(status);

    var thanks = make('div', {
      'display': 'none',
      'font-weight': '700',
      'margin': '0px 0px 12px 0px'
    }, 'Thank you');
    panel.appendChild(thanks);

    // Buttons.
    var actions = make('div', {
      'display': 'flex',
      'justify-content': 'flex-end',
      'margin': '0px'
    });
    var sendBtn = make('button', merge(BUTTON, {
      'width': 'auto',
      'margin': '0px'
    }), 'Send');
    sendBtn.type = 'button';
    var closeBtn = make('button', merge(BUTTON, {
      'width': 'auto',
      'margin': '0px 0px 0px 8px'
    }), 'Close');
    closeBtn.type = 'button';
    actions.appendChild(sendBtn);
    actions.appendChild(closeBtn);
    panel.appendChild(actions);

    // State and behaviour.
    var isOpen = false;
    var sending = false;

    function setStatus(text) {
      status.textContent = text;
      status.style.setProperty('display', text ? 'block' : 'none');
    }

    function openPanel() {
      isOpen = true;
      panel.style.setProperty('display', 'block');
      openBtn.setAttribute('aria-expanded', 'true');
      (sending ? closeBtn : ratingButtons[0]).focus();
    }

    function closePanel() {
      isOpen = false;
      panel.style.setProperty('display', 'none');
      openBtn.setAttribute('aria-expanded', 'false');
      openBtn.focus();
    }

    function showThanks() {
      form.style.setProperty('display', 'none');
      thanks.style.setProperty('display', 'block');
      sendBtn.style.setProperty('display', 'none');
    }

    function send() {
      if (sending) {
        return;
      }
      if (rating === null) {
        setStatus('Please choose a rating from 1 to 5.');
        return;
      }
      var good = [];
      for (var k = 0; k < goodBoxes.length; k++) {
        if (goodBoxes[k].checked) {
          good.push(GOOD_NAMES[k]);
        }
      }
      // A page may have set Array.prototype.toJSON to return a string.
      // An own toJSON of undefined makes JSON.stringify serialise the array.
      good.toJSON = undefined;

      var body = JSON.stringify({
        rating: rating,
        good: good,
        comment: comment.value
      });

      sending = true;
      setStatus('');
      fetch(API_URL, {
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: body
      }).then(function (res) {
        if (!res.ok) {
          throw new Error('HTTP ' + res.status);
        }
        showThanks();
      }).catch(function () {
        sending = false;
        setStatus('Could not send. Please try again.');
      });
    }

    openBtn.addEventListener('click', function () {
      if (isOpen) {
        closePanel();
      } else {
        openPanel();
      }
    });
    closeBtn.addEventListener('click', function () {
      closePanel();
    });
    sendBtn.addEventListener('click', function () {
      send();
    });

    // Keys: Escape closes the panel. Keydown, keypress and keyup are stopped
    // at the host, so the page's own shortcuts (S, /, etc.) never see them.
    function onKey(e) {
      if (e.type === 'keydown' && isOpen && (e.key === 'Escape' || e.key === 'Esc')) {
        closePanel();
      }
      e.stopPropagation();
    }
    var keyTypes = ['keydown', 'keypress', 'keyup'];
    for (var m = 0; m < keyTypes.length; m++) {
      host.addEventListener(keyTypes[m], onKey);
    }

    // Attach to <html>, not <body>: body transforms do not move fixed children
    // of html, and body replacement does not remove them.
    function attach() {
      var docEl = document.documentElement;
      if (docEl && !host.isConnected) {
        docEl.appendChild(host);
      }
    }
    attach();
    if (window.MutationObserver) {
      var observer = new MutationObserver(attach);
      observer.observe(document.documentElement, { childList: true });
    }
  }

  // Before the body exists (script in head), wait for DOMContentLoaded.
  if (document.readyState === 'loading' && !document.body) {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
