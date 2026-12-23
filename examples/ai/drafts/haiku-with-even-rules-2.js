/*
 * Feedback widget embed.
 * One self-contained file: no dependencies, no build step.
 * Plain ASCII only, so it renders the same on pages in any character encoding.
 */
(function () {
  'use strict';

  // Run once per page, even if the script tag appears more than once.
  if (window.__feedbackWidgetEmbedded) {
    return;
  }
  window.__feedbackWidgetEmbedded = true;

  var ENDPOINT = 'https://api.example.test/feedback';
  // Custom element name: page rules such as "div:empty" or "section:empty" do not match it.
  var HOST_TAG = 'feedback-widget-host';
  var FONT = 'Arial, Helvetica, sans-serif';
  var RATINGS = [1, 2, 3, 4, 5];
  var GOOD_OPTIONS = ['Staff', 'Price', 'Speed'];

  var CSS = [
    '[hidden] { display: none !important; }',
    // Reset everything inherited, on every element inside the shadow tree.
    '.fb, .fb * { box-sizing: border-box; direction: ltr; text-align: left; text-indent: 0;' +
      ' text-transform: none; letter-spacing: normal; word-spacing: normal; text-shadow: none;' +
      ' font: inherit; color: inherit; margin: 0; padding: 0; }',
    '.fb { font: 16px/1.4 ' + FONT + '; color: #1a1a1a; }',
    '.fb-button { display: inline-block; background: #1a1a1a; color: #ffffff; border: 0;' +
      ' border-radius: 6px; padding: 10px 16px; font: 16px/1.2 ' + FONT + '; text-align: center; cursor: pointer; }',
    '.fb-button:disabled { opacity: 0.6; cursor: default; }',
    '.fb-panel { display: flex; flex-direction: column; gap: 12px; width: 320px; background: #ffffff;' +
      ' color: #1a1a1a; border: 1px solid #1a1a1a; border-radius: 8px; padding: 16px;' +
      ' box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2); }',
    '.fb-title { font-size: 16px; font-weight: 700; }',
    '.fb-form { display: flex; flex-direction: column; gap: 12px; }',
    '.fb-ratings { display: flex; gap: 6px; }',
    '.fb-rate { flex: 1 1 0; background: #1a1a1a; color: #ffffff; border: 0; border-radius: 6px;' +
      ' padding: 8px 0; text-align: center; cursor: pointer; }',
    '.fb-rate[aria-pressed="true"] { box-shadow: 0 0 0 2px #ffffff, 0 0 0 4px #1a1a1a; }',
    '.fb-fieldset { min-width: 0; border: 0; }',
    '.fb-legend { font-weight: 700; margin-bottom: 6px; }',
    '.fb-checks { display: flex; gap: 14px; flex-wrap: wrap; }',
    '.fb-check { display: flex; align-items: center; gap: 6px; cursor: pointer; }',
    '.fb-check input { width: 16px; height: 16px; margin: 0; accent-color: #1a1a1a; }',
    '.fb-field { display: flex; flex-direction: column; gap: 6px; }',
    '.fb-label { font-weight: 700; }',
    '.fb-field textarea { width: 100%; min-height: 80px; resize: vertical; background: #ffffff;' +
      ' color: #1a1a1a; border: 1px solid #1a1a1a; border-radius: 4px; padding: 8px; }',
    '.fb-actions { display: flex; justify-content: flex-end; gap: 8px; }',
    '.fb-status { min-height: 1.4em; }',
    '.fb-thanks { font-weight: 700; }',
    '.fb-button:focus-visible, .fb-rate:focus-visible, .fb-check input:focus-visible,' +
      ' .fb-field textarea:focus-visible { outline: 2px solid #1a1a1a; outline-offset: 2px; }'
  ].join('\n');

  // ---- Host element (light DOM, attached beside <body>) -------------------

  var host = document.createElement(HOST_TAG);
  // Inline !important beats page CSS: fixed position, 24px from the bottom-right corner.
  host.style.cssText = [
    'all: initial !important',
    'display: block !important',
    'position: fixed !important',
    'right: 24px !important',
    'bottom: 24px !important',
    'z-index: 2147483647 !important',
    'width: auto !important',
    'height: auto !important',
    'margin: 0 !important',
    'padding: 0 !important',
    'border: 0 !important',
    'direction: ltr !important',
    'visibility: visible !important',
    'opacity: 1 !important',
    'transform: none !important',
    'float: none !important',
    'overflow: visible !important'
  ].join('; ');

  var shadow = host.attachShadow({ mode: 'open' });

  // First element inside the shadow root: cut off every inherited style.
  // all: initial does not reset direction or unicode-bidi, so those are set explicitly.
  var root = document.createElement('div');
  root.className = 'fb';
  root.setAttribute('style', [
    'all: initial',
    'display: flex',
    'flex-direction: column',
    'align-items: flex-end',
    'direction: ltr',
    'unicode-bidi: isolate',
    'font: 16px/1.4 ' + FONT,
    'color: #1a1a1a',
    'text-align: left',
    'text-transform: none',
    'letter-spacing: normal',
    'word-spacing: normal'
  ].join('; '));
  shadow.appendChild(root);

  var style = document.createElement('style');
  style.textContent = CSS;
  shadow.appendChild(style);

  // ---- Helpers ------------------------------------------------------------

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (text) {
      node.textContent = text;
    }
    return node;
  }

  // ---- Button and panel ---------------------------------------------------

  var toggle = el('button', 'fb-button', 'Give feedback');
  toggle.type = 'button';
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', 'fb-panel');

  var panel = el('div', 'fb-panel');
  panel.id = 'fb-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-labelledby', 'fb-title');
  panel.hidden = true;

  var title = el('h2', 'fb-title', 'How was your visit?');
  title.id = 'fb-title';

  var form = el('div', 'fb-form');

  // Rating: five buttons "1" to "5".
  var ratingRow = el('div', 'fb-ratings');
  ratingRow.setAttribute('role', 'group');
  ratingRow.setAttribute('aria-label', 'Rating');
  var rateButtons = [];
  var rating = null;

  function selectRating(value) {
    rating = value;
    for (var r = 0; r < rateButtons.length; r++) {
      rateButtons[r].setAttribute('aria-pressed', rateButtons[r].value === String(value) ? 'true' : 'false');
    }
  }

  for (var i = 0; i < RATINGS.length; i++) {
    var rateBtn = el('button', 'fb-rate', String(RATINGS[i]));
    rateBtn.type = 'button';
    rateBtn.value = String(RATINGS[i]);
    rateBtn.setAttribute('aria-pressed', 'false');
    rateBtn.addEventListener('click', makeRateHandler(RATINGS[i]));
    ratingRow.appendChild(rateBtn);
    rateButtons.push(rateBtn);
  }

  function makeRateHandler(value) {
    return function () {
      selectRating(value);
    };
  }

  // "What was good?" checkboxes.
  var goodFieldset = document.createElement('fieldset');
  goodFieldset.className = 'fb-fieldset';
  goodFieldset.appendChild(el('legend', 'fb-legend', 'What was good?'));
  var checkRow = el('div', 'fb-checks');
  var checks = [];
  for (var j = 0; j < GOOD_OPTIONS.length; j++) {
    var checkLabel = el('label', 'fb-check');
    var checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = GOOD_OPTIONS[j];
    checkLabel.appendChild(checkbox);
    checkLabel.appendChild(document.createTextNode(GOOD_OPTIONS[j]));
    checkRow.appendChild(checkLabel);
    checks.push(checkbox);
  }
  goodFieldset.appendChild(checkRow);

  // Comment.
  var commentField = el('div', 'fb-field');
  var commentLabel = el('label', 'fb-label', 'Comment');
  commentLabel.htmlFor = 'fb-comment';
  var comment = document.createElement('textarea');
  comment.id = 'fb-comment';
  comment.rows = 4;
  commentField.appendChild(commentLabel);
  commentField.appendChild(comment);

  var status = el('p', 'fb-status');
  status.setAttribute('role', 'status');

  var actions = el('div', 'fb-actions');
  var sendBtn = el('button', 'fb-button', 'Send');
  sendBtn.type = 'button';
  var closeBtn = el('button', 'fb-button', 'Close');
  closeBtn.type = 'button';
  actions.appendChild(sendBtn);
  actions.appendChild(closeBtn);

  form.appendChild(ratingRow);
  form.appendChild(goodFieldset);
  form.appendChild(commentField);
  form.appendChild(status);
  form.appendChild(actions);

  var thanks = el('p', 'fb-thanks', 'Thank you');
  thanks.hidden = true;

  panel.appendChild(title);
  panel.appendChild(form);
  panel.appendChild(thanks);

  // Panel first, button second: the panel sits above the button.
  root.appendChild(panel);
  root.appendChild(toggle);

  // ---- State and behaviour ------------------------------------------------

  var isOpen = false;
  var sending = false;
  var submitted = false;

  function onKeyDown(event) {
    if (!isOpen) {
      return;
    }
    if (event.key === 'Escape' || event.key === 'Esc' || event.keyCode === 27) {
      close();
    }
  }

  function open() {
    isOpen = true;
    panel.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    document.addEventListener('keydown', onKeyDown, true);
    rateButtons[0].focus();
  }

  function close() {
    isOpen = false;
    panel.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    document.removeEventListener('keydown', onKeyDown, true);
    if (submitted) {
      resetForm();
    }
    toggle.focus();
  }

  function resetForm() {
    submitted = false;
    rating = null;
    for (var r = 0; r < rateButtons.length; r++) {
      rateButtons[r].setAttribute('aria-pressed', 'false');
    }
    for (var c = 0; c < checks.length; c++) {
      checks[c].checked = false;
    }
    comment.value = '';
    status.textContent = '';
    form.hidden = false;
    thanks.hidden = true;
    sendBtn.disabled = false;
  }

  function send() {
    if (sending || submitted) {
      return;
    }
    if (rating === null) {
      status.textContent = 'Please choose a rating.';
      return;
    }

    // Build the list with plain loops: no Array.from, entries, reduce or map.
    var good = [];
    for (var k = 0; k < checks.length; k++) {
      if (checks[k].checked) {
        good.push(checks[k].value);
      }
    }
    // Pages may define Array.prototype.toJSON; an own undefined value turns it off for this array.
    good.toJSON = undefined;

    var body = JSON.stringify({
      rating: rating,
      good: good,
      comment: comment.value
    });

    sending = true;
    sendBtn.disabled = true;
    status.textContent = '';

    fetch(ENDPOINT, {
      method: 'POST',
      mode: 'cors',
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json' },
      body: body
    })
      .then(function (response) {
        if (!response.ok) {
          throw new Error('HTTP ' + response.status);
        }
        submitted = true;
        form.hidden = true;
        thanks.hidden = false;
      })
      .catch(function () {
        status.textContent = 'Sorry, your feedback could not be sent. Please try again.';
      })
      .then(function () {
        sending = false;
        sendBtn.disabled = false;
      });
  }

  toggle.addEventListener('click', function () {
    if (isOpen) {
      close();
    } else {
      open();
    }
  });
  closeBtn.addEventListener('click', close);
  sendBtn.addEventListener('click', send);

  // ---- Attachment ---------------------------------------------------------
  // Attach beside <body>, not inside it: pages that replace the body (page transitions)
  // leave the widget alone. If the page removes or replaces the widget, put it back.

  function mount() {
    var target = document.documentElement;
    if (target && host.parentNode !== target) {
      target.appendChild(host);
    }
  }

  var observer = new MutationObserver(function () {
    mount();
    observer.observe(document.documentElement, { childList: true });
  });

  mount();
  observer.observe(document, { childList: true });
  observer.observe(document.documentElement, { childList: true });
})();
