/*
 * Feedback widget: embeddable with
 *   <script src="https://cdn.example.test/widget.js"></script>
 *
 * - Renders inside a closed-off Shadow DOM so host page CSS cannot restyle it
 *   and the widget cannot leak styles into the host page.
 * - Styles are applied through element.style (CSSOM), not <style> tags or
 *   style="" attributes, so strict Content-Security-Policy (no 'unsafe-inline')
 *   does not block them.
 * - Only one instance is created per page, even if the script is included twice.
 * - Declares no globals beyond a single guard flag.
 */
(function () {
  'use strict';

  if (window.__feedbackWidgetLoaded) {
    return;
  }
  window.__feedbackWidgetLoaded = true;

  var API_URL = 'https://api.example.test/feedback';
  var INK = '#1a1a1a';
  var WHITE = '#ffffff';
  var FONT = 'Arial, Helvetica, sans-serif';
  var GAP = 12;
  var EDGE = 24;
  var GOOD_OPTIONS = ['Staff', 'Price', 'Speed'];

  // Apply CSS properties via CSSOM. "all: initial" resets anything the host
  // page might inherit or cascade onto the element; the explicit properties
  // that follow then define the look.
  function css(el, props) {
    el.style.setProperty('all', 'initial', 'important');
    el.style.setProperty('box-sizing', 'border-box', 'important');
    el.style.setProperty('font-family', FONT, 'important');
    el.style.setProperty('font-size', '16px', 'important');
    el.style.setProperty('line-height', '1.4', 'important');
    el.style.setProperty('color', INK, 'important');
    el.style.setProperty('background', 'transparent', 'important');
    if (props) {
      for (var k in props) {
        if (Object.prototype.hasOwnProperty.call(props, k)) {
          el.style.setProperty(k, props[k], 'important');
        }
      }
    }
    return el;
  }

  function make(tag, props, attrs, text) {
    var el = document.createElement(tag);
    css(el, props);
    if (attrs) {
      for (var a in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, a)) {
          el.setAttribute(a, attrs[a]);
        }
      }
    }
    if (text !== undefined) {
      el.textContent = text;
    }
    return el;
  }

  function buttonStyle(extra) {
    var base = {
      display: 'inline-block',
      background: INK,
      color: WHITE,
      border: '0',
      'border-radius': '6px',
      padding: '8px 16px',
      margin: '0',
      cursor: 'pointer',
      'font-family': FONT,
      'font-size': '16px',
      'line-height': '1.4',
      'text-align': 'center'
    };
    for (var k in extra) {
      if (Object.prototype.hasOwnProperty.call(extra, k)) {
        base[k] = extra[k];
      }
    }
    return base;
  }

  function init() {
    var host = document.createElement('div');
    host.setAttribute('id', 'feedback-widget-host');
    css(host, {
      position: 'fixed',
      left: '0',
      bottom: '0',
      width: '0',
      height: '0',
      overflow: 'visible',
      'z-index': '2147483647'
    });

    var root = host.attachShadow({ mode: 'closed' });

    // ----- Trigger button -----
    var toggle = make('button', buttonStyle({
      position: 'fixed',
      right: EDGE + 'px',
      bottom: EDGE + 'px',
      'box-shadow': '0 2px 8px rgba(0,0,0,0.25)'
    }), { type: 'button', 'aria-expanded': 'false', 'aria-controls': 'feedback-widget-panel' }, 'Give feedback');

    // ----- Panel -----
    var panel = make('div', {
      display: 'none',
      position: 'fixed',
      right: EDGE + 'px',
      bottom: EDGE + 'px',
      width: '320px',
      'max-width': 'calc(100vw - ' + (EDGE * 2) + 'px)',
      'max-height': 'calc(100vh - 120px)',
      'overflow-y': 'auto',
      background: WHITE,
      color: INK,
      'border-radius': '8px',
      'box-shadow': '0 4px 20px rgba(0,0,0,0.25)',
      padding: '16px',
      'box-sizing': 'border-box'
    }, {
      id: 'feedback-widget-panel',
      role: 'dialog',
      'aria-modal': 'false',
      'aria-labelledby': 'feedback-widget-heading'
    });

    var heading = make('div', {
      'font-weight': 'bold',
      'margin': '0 0 ' + GAP + 'px 0',
      'padding': '0'
    }, { id: 'feedback-widget-heading', role: 'heading', 'aria-level': '2' }, 'How was your visit?');

    var content = make('div', { display: 'block' });

    var ratingLabel = make('div', { margin: '0 0 ' + GAP + 'px 0' });
    var ratingGroup = make('div', { display: 'flex', gap: '6px' }, { role: 'group', 'aria-label': 'Rating' });
    var ratingButtons = [];
    var rating = null;

    function updateRatingStyles() {
      for (var i = 0; i < ratingButtons.length; i++) {
        var pressed = ratingButtons[i].__value === rating;
        ratingButtons[i].setAttribute('aria-pressed', pressed ? 'true' : 'false');
        ratingButtons[i].style.setProperty(
          'outline', pressed ? '3px solid ' + INK : 'none', 'important');
        ratingButtons[i].style.setProperty('outline-offset', '2px', 'important');
      }
    }

    for (var n = 1; n <= 5; n++) {
      (function (value) {
        var b = make('button', buttonStyle({ flex: '1 1 0', padding: '8px 0' }),
          { type: 'button' }, String(value));
        b.__value = value;
        b.addEventListener('click', function () {
          rating = value;
          errorMsg.style.setProperty('display', 'none', 'important');
          updateRatingStyles();
        });
        ratingButtons.push(b);
        ratingGroup.appendChild(b);
      })(n);
    }
    ratingLabel.appendChild(ratingGroup);

    var goodTitle = make('div', { margin: '0 0 6px 0' }, null, 'What was good?');
    var goodGroup = make('div', { margin: '0 0 ' + GAP + 'px 0' });
    var goodBoxes = [];
    GOOD_OPTIONS.forEach(function (name) {
      var lbl = make('label', {
        display: 'inline-flex',
        'align-items': 'center',
        'margin-right': '14px',
        cursor: 'pointer',
        color: INK
      });
      var cb = make('input', {
        margin: '0 6px 0 0',
        width: '16px',
        height: '16px',
        'accent-color': INK,
        cursor: 'pointer'
      }, { type: 'checkbox', value: name });
      lbl.appendChild(cb);
      lbl.appendChild(document.createTextNode(name));
      goodBoxes.push(cb);
      goodGroup.appendChild(lbl);
    });

    var commentLabel = make('label', {
      display: 'block',
      margin: '0 0 ' + GAP + 'px 0',
      color: INK
    });
    var commentText = make('div', { margin: '0 0 6px 0' }, null, 'Comment');
    var comment = make('textarea', {
      display: 'block',
      width: '100%',
      'min-height': '72px',
      padding: '6px 8px',
      margin: '0',
      border: '1px solid #8a8a8a',
      'border-radius': '4px',
      background: WHITE,
      color: INK,
      'font-family': FONT,
      'font-size': '16px',
      'line-height': '1.4',
      resize: 'vertical'
    }, { rows: '3' });
    commentLabel.appendChild(commentText);
    commentLabel.appendChild(comment);

    var errorMsg = make('div', {
      display: 'none',
      margin: '0 0 ' + GAP + 'px 0',
      color: INK,
      'font-weight': 'bold'
    }, { role: 'alert' });

    var sendBtn = make('button', buttonStyle({}), { type: 'button' }, 'Send');

    content.appendChild(ratingLabel);
    content.appendChild(goodTitle);
    content.appendChild(goodGroup);
    content.appendChild(commentLabel);
    content.appendChild(errorMsg);
    content.appendChild(sendBtn);

    var closeBtn = make('button', buttonStyle({ 'margin-top': '8px' }), { type: 'button' }, 'Close');

    panel.appendChild(heading);
    panel.appendChild(content);
    panel.appendChild(closeBtn);

    root.appendChild(toggle);
    root.appendChild(panel);

    // ----- Behaviour -----
    var isOpen = false;
    var sending = false;

    function setOpen(value) {
      isOpen = value;
      if (value) {
        // Place the panel just above the trigger button, whatever its height.
        panel.style.setProperty(
          'bottom', (EDGE + toggle.offsetHeight + GAP) + 'px', 'important');
        panel.style.setProperty('display', 'block', 'important');
        toggle.setAttribute('aria-expanded', 'true');
        var first = ratingButtons[0];
        if (first) {
          first.focus();
        } else {
          panel.focus();
        }
      } else {
        panel.style.setProperty('display', 'none', 'important');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.focus();
      }
    }

    function showError(text) {
      errorMsg.textContent = text;
      errorMsg.style.setProperty('display', 'block', 'important');
    }

    function showThanks() {
      while (content.firstChild) {
        content.removeChild(content.firstChild);
      }
      var thanks = make('div', { 'font-size': '16px', 'font-weight': 'bold', padding: '8px 0' },
        { role: 'status' }, 'Thank you');
      content.appendChild(thanks);
      heading.style.setProperty('display', 'none', 'important');
      closeBtn.focus();
    }

    function send() {
      if (sending) {
        return;
      }
      if (rating === null) {
        showError('Please choose a rating.');
        ratingButtons[0].focus();
        return;
      }
      var good = [];
      for (var i = 0; i < goodBoxes.length; i++) {
        if (goodBoxes[i].checked) {
          good.push(GOOD_OPTIONS[i]);
        }
      }
      var payload = {
        rating: rating,
        good: good,
        comment: comment.value
      };

      sending = true;
      sendBtn.disabled = true;
      sendBtn.style.setProperty('opacity', '0.6', 'important');
      errorMsg.style.setProperty('display', 'none', 'important');

      var done = function () {
        sending = false;
        sendBtn.disabled = false;
        sendBtn.style.setProperty('opacity', '1', 'important');
      };

      fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        mode: 'cors',
        credentials: 'omit'
      }).then(function (res) {
        if (!res.ok) {
          throw new Error('HTTP ' + res.status);
        }
        done();
        showThanks();
      }).catch(function () {
        done();
        showError('Sorry, your feedback could not be sent. Please try again.');
      });
    }

    toggle.addEventListener('click', function () {
      setOpen(!isOpen);
    });
    sendBtn.addEventListener('click', send);
    closeBtn.addEventListener('click', function () {
      setOpen(false);
    });

    // Escape closes the panel from anywhere on the page while it is open.
    document.addEventListener('keydown', function (e) {
      if (isOpen && (e.key === 'Escape' || e.key === 'Esc' || e.keyCode === 27)) {
        e.preventDefault();
        setOpen(false);
      }
    }, true);

    // Attach to <html> rather than <body>: fewer host page transforms or
    // overflow rules reach a fixed-position element here.
    (document.documentElement || document.body).appendChild(host);
  }

  if (document.documentElement) {
    init();
  } else {
    document.addEventListener('DOMContentLoaded', init);
  }
})();
