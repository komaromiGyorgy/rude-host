/*
 * Feedback widget (embed). Plain ASCII, no dependencies, no build step.
 *
 * Survival notes:
 *  - Runs once per page (window flag), so a second paste is a no-op.
 *  - Lives in a custom element appended to <html>, beside <body>, so body
 *    replacement does not remove it. A MutationObserver re-attaches it if removed.
 *  - Host gets inline !important styles, so page CSS cannot hide or move it.
 *  - UI lives in a closed-style shadow root whose wrapper uses all: initial,
 *    and direction, unicode-bidi, text-align and text-transform are set explicitly.
 *  - Payload is built with plain loops, and toJSON is cleared on the array,
 *    so page overrides of Array.prototype do not affect it.
 *  - Source is ASCII only, so no charset is needed.
 */
(function () {
  "use strict";

  var GUARD = "__feedbackWidgetLoaded";
  if (window[GUARD]) {
    return;
  }
  window[GUARD] = true;

  var API_URL = "https://api.example.test/feedback";
  var HOST_TAG = "feedback-widget-host";
  var GOOD = ["Staff", "Price", "Speed"];

  var doc = document;
  var root = doc.documentElement;
  if (!root || typeof HTMLElement === "undefined") {
    return;
  }

  var CSS =
    ".w *{box-sizing:border-box;font:inherit;color:inherit;letter-spacing:normal;" +
    "word-spacing:normal;text-transform:none;text-align:left;text-indent:0;" +
    "direction:ltr;line-height:inherit;margin:0;padding:0;}" +
    ".w{all:initial;display:block;position:relative;direction:ltr;unicode-bidi:isolate;" +
    "text-align:left;font:16px/1.4 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;" +
    "color:#1a1a1a;letter-spacing:normal;word-spacing:normal;text-transform:none;" +
    "text-indent:0;text-shadow:none;white-space:normal;visibility:visible;}" +
    ".is-hidden{display:none !important;}" +
    ".btn{display:inline-block;padding:8px 12px;border:0;border-radius:6px;" +
    "background:#1a1a1a;color:#fff;cursor:pointer;-webkit-appearance:none;appearance:none;}" +
    ".btn:disabled{opacity:.5;cursor:default;}" +
    ".btn:focus-visible{outline:2px solid #1a1a1a;outline-offset:2px;}" +
    ".fab{box-shadow:0 2px 8px rgba(0,0,0,.25);}" +
    ".panel{position:absolute;right:0;bottom:calc(100% + 12px);width:320px;padding:16px;" +
    "background:#fff;color:#1a1a1a;border-radius:8px;box-shadow:0 4px 20px rgba(0,0,0,.25);}" +
    ".title{font-weight:700;margin:0 0 12px;}" +
    ".label{margin:12px 0 6px;}" +
    ".row{display:flex;gap:8px;}" +
    ".rate{flex:1 1 0;min-width:0;padding:8px 0;text-align:center;}" +
    ".rate.on{outline:2px solid #1a1a1a;outline-offset:2px;}" +
    ".checks{display:flex;flex-direction:column;gap:6px;}" +
    ".check{display:flex;align-items:center;gap:8px;cursor:pointer;}" +
    ".check input{margin:0;width:16px;height:16px;accent-color:#1a1a1a;}" +
    ".field{display:block;margin-top:12px;}" +
    ".cap{display:block;margin-bottom:4px;}" +
    ".ta{display:block;width:100%;min-height:80px;padding:8px;border:1px solid #1a1a1a;" +
    "border-radius:4px;background:#fff;color:#1a1a1a;resize:vertical;}" +
    ".foot{display:flex;justify-content:flex-end;gap:8px;margin-top:16px;}" +
    ".thanks{margin:0;padding:8px 0;font-weight:700;}";

  function el(tag, cls, text) {
    var node = doc.createElement(tag);
    if (cls) {
      node.className = cls;
    }
    if (text !== undefined) {
      node.textContent = text;
    }
    return node;
  }

  // Host: custom element name (not a div), and inline !important so
  // page CSS cannot hide it, reposition it, or inherit styles into it.
  var host = doc.createElement(HOST_TAG);
  host.style.cssText =
    "all: initial !important;" +
    "display: block !important;" +
    "position: fixed !important;" +
    "top: auto !important;" +
    "left: auto !important;" +
    "right: 24px !important;" +
    "bottom: 24px !important;" +
    "width: auto !important;" +
    "height: auto !important;" +
    "margin: 0 !important;" +
    "padding: 0 !important;" +
    "z-index: 2147483647 !important;" +
    "direction: ltr !important;" +
    "visibility: visible !important;" +
    "opacity: 1 !important;" +
    "transform: none !important;" +
    "float: none !important;" +
    "overflow: visible !important;";

  if (!host.attachShadow) {
    return;
  }
  var shadow = host.attachShadow({ mode: "open" });

  var style = el("style");
  style.textContent = CSS;

  var wrap = el("div", "w");

  // Panel
  var panel = el("div", "panel is-hidden");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-labelledby", "fw-title");

  var formBody = el("div", "");
  var title = el("h2", "title", "How was your visit?");
  title.id = "fw-title";

  var rateGroup = el("div", "row");
  rateGroup.setAttribute("role", "group");
  rateGroup.setAttribute("aria-label", "Rating");
  var rateBtns = [];
  for (var i = 1; i <= 5; i++) {
    var rb = el("button", "btn rate", String(i));
    rb.type = "button";
    rb.setAttribute("data-value", String(i));
    rb.setAttribute("aria-pressed", "false");
    rateGroup.appendChild(rb);
    rateBtns.push(rb);
  }

  var goodLabel = el("div", "label", "What was good?");
  var goodWrap = el("div", "checks");
  var boxes = [];
  for (var j = 0; j < GOOD.length; j++) {
    var lab = el("label", "check");
    var cb = el("input");
    cb.type = "checkbox";
    cb.value = GOOD[j];
    lab.appendChild(cb);
    lab.appendChild(el("span", "", GOOD[j]));
    goodWrap.appendChild(lab);
    boxes.push(cb);
  }

  var field = el("label", "field");
  field.appendChild(el("span", "cap", "Comment"));
  var ta = el("textarea", "ta");
  ta.rows = 4;
  field.appendChild(ta);

  formBody.appendChild(title);
  formBody.appendChild(rateGroup);
  formBody.appendChild(goodLabel);
  formBody.appendChild(goodWrap);
  formBody.appendChild(field);

  var thanks = el("p", "thanks is-hidden", "Thank you");

  var foot = el("div", "foot");
  var send = el("button", "btn send", "Send");
  send.type = "button";
  var close = el("button", "btn close", "Close");
  close.type = "button";
  foot.appendChild(send);
  foot.appendChild(close);

  panel.appendChild(formBody);
  panel.appendChild(thanks);
  panel.appendChild(foot);

  // Trigger button
  var fab = el("button", "btn fab", "Give feedback");
  fab.type = "button";
  fab.setAttribute("aria-haspopup", "dialog");
  fab.setAttribute("aria-expanded", "false");

  wrap.appendChild(panel);
  wrap.appendChild(fab);
  shadow.appendChild(style);
  shadow.appendChild(wrap);

  // State
  var open = false;
  var rating = 0;
  var sending = false;
  var sent = false;

  function setRating(v) {
    rating = v;
    for (var k = 0; k < rateBtns.length; k++) {
      var on = k + 1 === v;
      rateBtns[k].className = on ? "btn rate on" : "btn rate";
      rateBtns[k].setAttribute("aria-pressed", on ? "true" : "false");
    }
  }

  function openPanel() {
    open = true;
    panel.className = "panel";
    fab.setAttribute("aria-expanded", "true");
    rateBtns[0].focus();
  }

  function resetForm() {
    sent = false;
    sending = false;
    setRating(0);
    for (var k = 0; k < boxes.length; k++) {
      boxes[k].checked = false;
    }
    ta.value = "";
    formBody.className = "";
    send.className = "btn send";
    send.disabled = false;
    thanks.className = "thanks is-hidden";
  }

  function closePanel() {
    if (!open) {
      return;
    }
    open = false;
    if (sent) {
      resetForm();
    }
    panel.className = "panel is-hidden";
    fab.setAttribute("aria-expanded", "false");
    fab.focus();
  }

  function buildPayload() {
    var good = [];
    for (var k = 0; k < boxes.length; k++) {
      if (boxes[k].checked) {
        good.push(GOOD[k]);
      }
    }
    // A page may define Array.prototype.toJSON. An own undefined value
    // makes JSON.stringify skip it for this array.
    good.toJSON = undefined;
    return JSON.stringify({ rating: rating, good: good, comment: ta.value });
  }

  function showThanks() {
    sent = true;
    sending = false;
    formBody.className = "is-hidden";
    send.className = "btn send is-hidden";
    thanks.className = "thanks";
    close.focus();
  }

  function sendFailed() {
    sending = false;
    send.disabled = false;
  }

  fab.addEventListener("click", function () {
    if (open) {
      closePanel();
    } else {
      openPanel();
    }
  });

  close.addEventListener("click", closePanel);

  rateGroup.addEventListener("click", function (e) {
    var t = e.target;
    var v = t && t.getAttribute ? t.getAttribute("data-value") : null;
    if (v) {
      setRating(parseInt(v, 10));
    }
  });

  send.addEventListener("click", function () {
    // Rating is required; nothing is sent without one.
    if (sending || sent || rating === 0) {
      return;
    }
    sending = true;
    send.disabled = true;
    fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: buildPayload(),
      credentials: "omit",
      mode: "cors"
    }).then(function (res) {
      if (res.ok) {
        showThanks();
      } else {
        sendFailed();
      }
    }, sendFailed);
  });

  // Escape closes the panel. Capture on window so page handlers cannot block it.
  window.addEventListener(
    "keydown",
    function (e) {
      if (!open) {
        return;
      }
      if (e.key === "Escape" || e.key === "Esc" || e.keyCode === 27) {
        e.preventDefault();
        closePanel();
      }
    },
    true
  );

  // Attach beside <body>, not inside it, so body swaps do not remove the widget.
  root.appendChild(host);

  // If anything removes the host, put it back. Re-attaching changes childList
  // again, but then parentNode === root, so the observer does not loop.
  if (window.MutationObserver) {
    var mo = new MutationObserver(function () {
      if (host.parentNode !== root) {
        root.appendChild(host);
      }
    });
    mo.observe(root, { childList: true });
  }
})();
