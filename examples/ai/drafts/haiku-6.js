/*
 * Embeddable feedback widget.
 * Usage: <script src="https://cdn.example.test/widget.js"></script>
 *
 * The widget renders inside a closed-off Shadow DOM so that host page CSS
 * cannot restyle it, and it sets its own inline reset on the mount point so
 * inherited page styles (font, line-height, text-transform, etc.) do not leak
 * in. Styles are applied with adoptedStyleSheets where possible, which keeps
 * working under strict Content-Security-Policy (no style-src unsafe-inline).
 * No external dependencies, no globals beyond one init flag.
 */
(function () {
  'use strict';

  var HOST_ID = 'fw-widget-host';
  var ENDPOINT = 'https://api.example.test/feedback';
  var GOOD_OPTIONS = ['Staff', 'Price', 'Speed'];

  if (window.__fwWidgetInit) { return; }
  window.__fwWidgetInit = true;

  var CSS = [
    '.root{font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.4;color:#1a1a1a;text-align:left;letter-spacing:normal;text-transform:none;font-weight:400;}',
    '.root *,.root *::before,.root *::after{box-sizing:border-box;}',
    '[hidden]{display:none !important;}',

    '.launcher{position:fixed;right:24px;bottom:24px;z-index:2147483647;margin:0;}',

    '.panel{position:fixed;right:24px;bottom:84px;z-index:2147483647;width:320px;max-width:calc(100vw - 48px);' +
      'background:#ffffff;color:#1a1a1a;border-radius:8px;box-shadow:0 4px 20px rgba(0,0,0,0.25);padding:16px;display:none;}',
    '.panel.open{display:block;}',

    '.heading{margin:0 0 12px 0;padding:0;font-size:16px;font-weight:700;color:#1a1a1a;}',

    '.btn{display:inline-block;margin:0;padding:10px 16px;border:0;border-radius:6px;background:#1a1a1a;color:#ffffff;' +
      'font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.2;font-weight:400;cursor:pointer;}',
    '.btn:disabled{opacity:0.5;cursor:default;}',
    '.btn:focus{outline:none;}',
    '.btn:focus-visible,.rate:focus-visible,.check input:focus-visible,textarea:focus-visible{outline:2px solid #1a1a1a;outline-offset:2px;}',

    '.ratings{display:flex;gap:8px;margin:0 0 12px 0;padding:0;}',
    '.rate{flex:1 1 0;min-width:0;margin:0;padding:10px 0;border:0;border-radius:6px;background:#1a1a1a;color:#ffffff;' +
      'font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.2;cursor:pointer;}',
    '.rate[aria-pressed="true"]{box-shadow:0 0 0 2px #ffffff,0 0 0 4px #1a1a1a;}',

    '.good{margin:0 0 12px 0;padding:0;border:0;min-width:0;}',
    '.good legend{padding:0;margin:0 0 6px 0;font-size:16px;color:#1a1a1a;}',
    '.check{display:inline-flex;align-items:center;gap:6px;margin:0 12px 0 0;font-size:16px;color:#1a1a1a;cursor:pointer;}',
    '.check input{margin:0;width:16px;height:16px;accent-color:#1a1a1a;cursor:pointer;}',

    '.field{display:block;margin:0 0 12px 0;font-size:16px;color:#1a1a1a;}',
    '.field span{display:block;margin:0 0 6px 0;}',
    '.field textarea{display:block;width:100%;min-height:80px;margin:0;padding:8px;border:1px solid #1a1a1a;border-radius:4px;' +
      'background:#ffffff;color:#1a1a1a;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.4;resize:vertical;}',

    '.actions{display:flex;justify-content:flex-end;gap:8px;margin:12px 0 0 0;}',
    '.status{min-height:1.4em;margin:8px 0 0 0;font-size:16px;color:#1a1a1a;}',
    '.thanks{margin:0;font-size:16px;font-weight:700;color:#1a1a1a;}'
  ].join('');

  function injectStyles(root) {
    if ('adoptedStyleSheets' in root && typeof CSSStyleSheet === 'function') {
      try {
        var sheet = new CSSStyleSheet();
        sheet.replaceSync(CSS);
        root.adoptedStyleSheets = [sheet];
        return;
      } catch (e) {
        // fall through to <style> element
      }
    }
    var style = document.createElement('style');
    style.textContent = CSS;
    root.appendChild(style);
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        if (!Object.prototype.hasOwnProperty.call(attrs, k)) { continue; }
        if (k === 'text') { node.textContent = attrs[k]; }
        else if (k === 'className') { node.className = attrs[k]; }
        else { node.setAttribute(k, attrs[k]); }
      }
    }
    (children || []).forEach(function (c) { node.appendChild(c); });
    return node;
  }

  function mount() {
    if (document.getElementById(HOST_ID)) { return; }
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', mount);
      return;
    }

    // Reset anything the host page would otherwise inherit onto the mount point.
    var host = document.createElement('div');
    host.id = HOST_ID;
    host.setAttribute('style', 'all:initial !important;');
    document.body.appendChild(host);

    var root = host.attachShadow({ mode: 'open' });
    injectStyles(root);

    var wrap = el('div', { className: 'root' });
    root.appendChild(wrap);

    var isOpen = false;
    var rating = null;
    var ratingBtns = [];
    var boxes = [];

    // ---- Launcher -------------------------------------------------------
    var launcher = el('button', {
      type: 'button',
      className: 'btn launcher',
      'aria-expanded': 'false',
      'aria-controls': 'fw-panel',
      text: 'Give feedback'
    });

    // ---- Panel ----------------------------------------------------------
    var panel = el('div', {
      className: 'panel',
      id: 'fw-panel',
      role: 'dialog',
      'aria-modal': 'false',
      'aria-labelledby': 'fw-heading'
    });

    var formView = el('div', {});
    var heading = el('h2', { className: 'heading', id: 'fw-heading', text: 'How was your visit?' });

    var ratingGroup = el('div', { className: 'ratings', role: 'group', 'aria-label': 'Rating' });
    var i;
    for (i = 1; i <= 5; i++) {
      (function (n) {
        var b = el('button', {
          type: 'button',
          className: 'rate',
          'aria-pressed': 'false',
          text: String(n)
        });
        b.addEventListener('click', function () { setRating(n); });
        ratingBtns.push(b);
        ratingGroup.appendChild(b);
      })(i);
    }

    var goodLegend = el('legend', { text: 'What was good?' });
    var goodFieldset = el('fieldset', { className: 'good' }, [goodLegend]);
    GOOD_OPTIONS.forEach(function (name) {
      var input = el('input', { type: 'checkbox', value: name });
      boxes.push(input);
      goodFieldset.appendChild(el('label', { className: 'check' }, [input, document.createTextNode(name)]));
    });

    var comment = el('textarea', { rows: '4', 'aria-label': 'Comment' });
    var commentLabel = el('label', { className: 'field' }, [
      el('span', { text: 'Comment' }),
      comment
    ]);

    var status = el('p', { className: 'status', role: 'status', 'aria-live': 'polite' });

    var sendBtn = el('button', { type: 'button', className: 'btn', text: 'Send' });
    var closeBtnForm = el('button', { type: 'button', className: 'btn', text: 'Close' });
    var actionsForm = el('div', { className: 'actions' }, [closeBtnForm, sendBtn]);

    formView.appendChild(heading);
    formView.appendChild(ratingGroup);
    formView.appendChild(goodFieldset);
    formView.appendChild(commentLabel);
    formView.appendChild(status);
    formView.appendChild(actionsForm);

    var thanksView = el('div', { hidden: 'hidden' });
    var thanksText = el('h2', { className: 'thanks', tabindex: '-1', text: 'Thank you' });
    var closeBtnThanks = el('button', { type: 'button', className: 'btn', text: 'Close' });
    thanksView.appendChild(thanksText);
    thanksView.appendChild(el('div', { className: 'actions' }, [closeBtnThanks]));

    panel.appendChild(formView);
    panel.appendChild(thanksView);

    wrap.appendChild(panel);
    wrap.appendChild(launcher);

    // ---- Behaviour ------------------------------------------------------
    function setRating(n) {
      rating = n;
      ratingBtns.forEach(function (b, idx) {
        b.setAttribute('aria-pressed', idx + 1 === n ? 'true' : 'false');
      });
      status.textContent = '';
    }

    function focusables() {
      var list = Array.prototype.slice.call(
        panel.querySelectorAll('button, input, textarea')
      );
      return list.filter(function (node) {
        return !node.disabled && !node.closest('[hidden]');
      });
    }

    function open() {
      if (isOpen) { return; }
      isOpen = true;
      panel.classList.add('open');
      launcher.setAttribute('aria-expanded', 'true');
      var target = rating ? ratingBtns[rating - 1] : ratingBtns[0];
      if (!thanksView.hidden) { target = closeBtnThanks; }
      target.focus();
    }

    function close() {
      if (!isOpen) { return; }
      isOpen = false;
      panel.classList.remove('open');
      launcher.setAttribute('aria-expanded', 'false');
      launcher.focus();
    }

    function showThanks() {
      formView.hidden = true;
      thanksView.hidden = false;
      thanksText.focus();
    }

    function send() {
      if (!rating) {
        status.textContent = 'Please choose a rating from 1 to 5.';
        ratingBtns[0].focus();
        return;
      }
      var good = [];
      boxes.forEach(function (box, idx) {
        if (box.checked) { good.push(GOOD_OPTIONS[idx]); }
      });
      var payload = JSON.stringify({
        rating: rating,
        good: good,
        comment: comment.value
      });

      sendBtn.disabled = true;
      status.textContent = '';

      fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload
      })
        .then(function (res) {
          if (!res.ok) { throw new Error('HTTP ' + res.status); }
          showThanks();
        })
        .catch(function () {
          sendBtn.disabled = false;
          status.textContent = 'Could not send. Please try again.';
        });
    }

    launcher.addEventListener('click', function () {
      if (isOpen) { close(); } else { open(); }
    });
    closeBtnForm.addEventListener('click', close);
    closeBtnThanks.addEventListener('click', close);
    sendBtn.addEventListener('click', send);

    // Capture phase, so host-page handlers that stop propagation cannot block us.
    document.addEventListener('keydown', function (e) {
      if (!isOpen) { return; }
      if (e.key === 'Escape' || e.key === 'Esc') {
        e.preventDefault();
        close();
        return;
      }
      if (e.key === 'Tab') {
        var f = focusables();
        if (!f.length) { return; }
        var first = f[0];
        var last = f[f.length - 1];
        var active = root.activeElement;
        if (e.shiftKey && (active === first || !panel.contains(active))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (active === last || !panel.contains(active))) {
          e.preventDefault();
          first.focus();
        }
      }
    }, true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();
