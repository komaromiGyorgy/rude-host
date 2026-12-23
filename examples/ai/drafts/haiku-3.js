/*
 * Feedback widget. Embed with:
 *   <script src="https://cdn.example.test/widget.js"></script>
 *
 * Design notes:
 * - Everything lives in an open Shadow DOM, so host-page CSS cannot restyle
 *   the widget and the widget cannot leak styles into the page.
 * - Every element gets its full set of text and box properties explicitly,
 *   so inherited values from the host page (font, color, line-height,
 *   text-align, direction, etc.) have no effect.
 * - Styles are applied through element.style (CSSOM), not <style> tags or
 *   style attributes in markup, so strict Content Security Policies that
 *   forbid inline styles do not block the widget.
 * - No innerHTML is used. All text is set with textContent.
 * - The script is safe to load twice; the second load does nothing.
 */
(function () {
  'use strict';

  var HOST_ID = 'feedback-widget-host';
  var ENDPOINT = 'https://api.example.test/feedback';
  var OPTIONS = ['Staff', 'Price', 'Speed'];
  var INK = '#1a1a1a';
  var FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

  if (document.getElementById(HOST_ID)) {
    return;
  }

  function merge() {
    var out = {};
    for (var i = 0; i < arguments.length; i++) {
      var src = arguments[i];
      for (var k in src) {
        if (Object.prototype.hasOwnProperty.call(src, k)) {
          out[k] = src[k];
        }
      }
    }
    return out;
  }

  function apply(node, styles) {
    for (var k in styles) {
      if (Object.prototype.hasOwnProperty.call(styles, k)) {
        node.style[k] = styles[k];
      }
    }
    return node;
  }

  function make(tag, styles, text) {
    var node = document.createElement(tag);
    apply(node, styles);
    if (text !== undefined) {
      node.textContent = text;
    }
    return node;
  }

  var BASE = {
    boxSizing: 'border-box',
    margin: '0',
    padding: '0',
    border: '0',
    fontFamily: FONT,
    fontSize: '16px',
    fontWeight: '400',
    fontStyle: 'normal',
    lineHeight: '1.4',
    letterSpacing: 'normal',
    wordSpacing: 'normal',
    textAlign: 'left',
    textTransform: 'none',
    textIndent: '0',
    textShadow: 'none',
    direction: 'ltr',
    cssFloat: 'none',
    color: INK,
    visibility: 'visible',
    opacity: '1'
  };

  var BUTTON = merge(BASE, {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '40px',
    padding: '0 16px',
    borderRadius: '6px',
    background: INK,
    color: '#ffffff',
    cursor: 'pointer',
    appearance: 'none',
    boxShadow: 'none',
    minWidth: '0',
    whiteSpace: 'nowrap',
    textDecoration: 'none'
  });

  // Host: a zero-size fixed box in the viewport corner. Children are
  // positioned absolutely relative to it.
  var host = document.createElement('div');
  host.style.all = 'initial';
  apply(host, {
    position: 'fixed',
    top: '0',
    left: '0',
    width: '0',
    height: '0',
    margin: '0',
    padding: '0',
    border: '0',
    overflow: 'visible',
    zIndex: '2147483000'
  });
  host.id = HOST_ID;

  var root = host.attachShadow({ mode: 'open' });

  var launcher = make('button', merge(BUTTON, {
    position: 'absolute',
    right: '24px',
    bottom: '24px'
  }), 'Give feedback');
  launcher.type = 'button';
  launcher.setAttribute('aria-haspopup', 'dialog');
  launcher.setAttribute('aria-expanded', 'false');

  var panel = make('div', merge(BASE, {
    position: 'absolute',
    right: '24px',
    bottom: '80px',
    width: '320px',
    maxWidth: 'calc(100vw - 48px)',
    maxHeight: 'calc(100vh - 120px)',
    overflowY: 'auto',
    padding: '20px',
    background: '#ffffff',
    color: INK,
    borderRadius: '8px',
    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.2)',
    display: 'none'
  }));
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-labelledby', 'fw-title');

  var title = make('h2', merge(BASE, {
    fontWeight: '700',
    marginBottom: '12px'
  }), 'How was your visit?');
  title.id = 'fw-title';

  var body = make('div', BASE);

  // Rating 1 to 5
  var ratingGroup = make('div', merge(BASE, {
    display: 'flex',
    gap: '8px',
    marginBottom: '16px'
  }));
  ratingGroup.setAttribute('role', 'group');
  ratingGroup.setAttribute('aria-label', 'Rating');

  var rating = null;
  var ratingButtons = [];

  function setRating(value) {
    rating = value;
    ratingButtons.forEach(function (btn, i) {
      var on = i + 1 === value;
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.style.boxShadow = on ? '0 0 0 2px #ffffff, 0 0 0 4px ' + INK : 'none';
    });
  }

  function makeRatingButton(value) {
    var btn = make('button', merge(BUTTON, {
      flex: '1 1 0',
      padding: '0',
      minWidth: '0'
    }), String(value));
    btn.type = 'button';
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', function () {
      setRating(value);
    });
    return btn;
  }

  for (var n = 1; n <= 5; n++) {
    var rb = makeRatingButton(n);
    ratingButtons.push(rb);
    ratingGroup.appendChild(rb);
  }

  // "What was good?" checkboxes
  var goodGroup = make('fieldset', merge(BASE, {
    marginBottom: '16px',
    minWidth: '0'
  }));
  goodGroup.appendChild(make('legend', merge(BASE, {
    padding: '0',
    marginBottom: '8px',
    fontWeight: '700'
  }), 'What was good?'));

  var goodRow = make('div', merge(BASE, {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '8px 16px'
  }));

  var boxes = OPTIONS.map(function (name) {
    var cb = make('input', {
      margin: '0',
      width: '16px',
      height: '16px',
      accentColor: INK,
      cursor: 'pointer'
    });
    cb.type = 'checkbox';
    cb.value = name;

    var label = make('label', merge(BASE, {
      display: 'inline-flex',
      alignItems: 'center',
      gap: '6px',
      cursor: 'pointer'
    }));
    label.appendChild(cb);
    label.appendChild(document.createTextNode(name));
    goodRow.appendChild(label);
    return cb;
  });
  goodGroup.appendChild(goodRow);

  // Comment
  var commentId = 'fw-comment';
  var commentLabel = make('label', merge(BASE, {
    display: 'block',
    marginBottom: '6px',
    fontWeight: '700'
  }), 'Comment');
  commentLabel.htmlFor = commentId;

  var textarea = make('textarea', merge(BASE, {
    display: 'block',
    width: '100%',
    height: '84px',
    padding: '8px',
    border: '1px solid ' + INK,
    borderRadius: '4px',
    background: '#ffffff',
    resize: 'vertical',
    marginBottom: '16px'
  }));
  textarea.id = commentId;
  textarea.name = 'comment';

  var status = make('div', merge(BASE, {
    minHeight: '20px',
    marginBottom: '12px'
  }));
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');

  function setStatus(text) {
    status.textContent = text;
  }

  var sendBtn = make('button', merge(BUTTON, { width: '100%' }), 'Send');
  sendBtn.type = 'button';

  body.appendChild(ratingGroup);
  body.appendChild(goodGroup);
  body.appendChild(commentLabel);
  body.appendChild(textarea);
  body.appendChild(status);
  body.appendChild(sendBtn);

  var thanks = make('div', merge(BASE, {
    display: 'none',
    padding: '24px 0',
    textAlign: 'center',
    fontWeight: '700'
  }), 'Thank you');
  thanks.setAttribute('role', 'status');

  var footer = make('div', merge(BASE, {
    display: 'flex',
    justifyContent: 'flex-end',
    marginTop: '12px'
  }));
  var closeBtn = make('button', BUTTON, 'Close');
  closeBtn.type = 'button';
  footer.appendChild(closeBtn);

  panel.appendChild(title);
  panel.appendChild(body);
  panel.appendChild(thanks);
  panel.appendChild(footer);

  root.appendChild(launcher);
  root.appendChild(panel);

  // Attach to <html> rather than <body>, so page body transforms, filters
  // or overflow rules cannot break fixed positioning. Works even if the
  // script runs in <head>.
  document.documentElement.appendChild(host);

  // Open / close state
  var isOpen = false;
  var sent = false;

  function onKeyDown(e) {
    if (e.key === 'Escape' || e.key === 'Esc') {
      close();
    }
  }

  function open() {
    if (isOpen) {
      return;
    }
    isOpen = true;
    panel.style.display = 'block';
    launcher.setAttribute('aria-expanded', 'true');
    document.addEventListener('keydown', onKeyDown, true);
    if (sent) {
      closeBtn.focus();
    } else {
      ratingButtons[rating ? rating - 1 : 0].focus();
    }
  }

  function reset() {
    sent = false;
    setRating(null);
    rating = null;
    boxes.forEach(function (cb) { cb.checked = false; });
    textarea.value = '';
    setStatus('');
    sendBtn.disabled = false;
    body.style.display = 'block';
    thanks.style.display = 'none';
  }

  function close() {
    if (!isOpen) {
      return;
    }
    isOpen = false;
    panel.style.display = 'none';
    launcher.setAttribute('aria-expanded', 'false');
    document.removeEventListener('keydown', onKeyDown, true);
    if (sent) {
      reset();
    }
    launcher.focus();
  }

  function showThanks() {
    sent = true;
    setStatus('');
    body.style.display = 'none';
    thanks.style.display = 'block';
    closeBtn.focus();
  }

  function send() {
    if (!rating) {
      setStatus('Choose a rating from 1 to 5.');
      ratingButtons[0].focus();
      return;
    }

    var payload = {
      rating: rating,
      good: OPTIONS.filter(function (_, i) { return boxes[i].checked; }),
      comment: textarea.value
    };

    sendBtn.disabled = true;
    setStatus('Sending...');

    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      mode: 'cors',
      credentials: 'omit',
      cache: 'no-store'
    })
      .then(function (res) {
        if (!res.ok) {
          throw new Error('HTTP ' + res.status);
        }
        showThanks();
      })
      .catch(function () {
        sendBtn.disabled = false;
        setStatus('Could not send. Please try again.');
      });
  }

  launcher.addEventListener('click', function () {
    if (isOpen) {
      close();
    } else {
      open();
    }
  });
  closeBtn.addEventListener('click', close);
  sendBtn.addEventListener('click', send);
})();
