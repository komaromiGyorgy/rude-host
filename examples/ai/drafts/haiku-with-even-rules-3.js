/* Feedback widget. Plain ASCII on purpose, so no charset is needed to load it.
 * Embed: <script src="https://cdn.example.test/widget.js"></script>
 */
(function () {
  "use strict";

  // Guard: a second copy on the same page does nothing.
  var GUARD = "__exampleFeedbackWidget";
  if (window[GUARD]) {
    return;
  }
  window[GUARD] = true;

  var ENDPOINT = "https://api.example.test/feedback";
  // Custom element name (not a div): pages that hide empty divs do not hide it.
  var TAG = "x-feedback-widget";
  var INK = "#1a1a1a";
  var PAPER = "#ffffff";
  var FONT = "Arial, Helvetica, sans-serif";
  var OPTIONS = ["Staff", "Price", "Speed"];
  var nativeFetch = typeof window.fetch === "function" ? window.fetch : null;

  var state = { open: false, rating: null, sending: false, sent: false };

  function merge(a, b) {
    var out = {};
    var k;
    for (k in a) {
      if (Object.prototype.hasOwnProperty.call(a, k)) { out[k] = a[k]; }
    }
    for (k in b) {
      if (Object.prototype.hasOwnProperty.call(b, k)) { out[k] = b[k]; }
    }
    return out;
  }

  // Styles are set through CSSOM, not <style> or style attributes, so a strict CSP does not block them.
  function put(node, props) {
    for (var k in props) {
      if (Object.prototype.hasOwnProperty.call(props, k)) {
        node.style.setProperty(k, props[k], "");
      }
    }
    return node;
  }

  function make(tag, props, parent) {
    var node = document.createElement(tag);
    if (props) { put(node, props); }
    if (parent) { parent.appendChild(node); }
    return node;
  }

  // Resets that stop the page's inherited text styles from leaking in.
  var TEXT = {
    "display": "block",
    "box-sizing": "border-box",
    "margin": "0",
    "padding": "0",
    "font-family": FONT,
    "font-size": "16px",
    "font-weight": "normal",
    "font-style": "normal",
    "line-height": "1.4",
    "color": INK,
    "text-align": "left",
    "text-transform": "none",
    "letter-spacing": "normal",
    "word-spacing": "normal",
    "text-indent": "0",
    "text-shadow": "none",
    "direction": "ltr",
    "white-space": "normal",
    "background": "transparent"
  };

  var BTN = {
    "display": "inline-block",
    "box-sizing": "border-box",
    "margin": "0",
    "padding": "8px 14px",
    "border": "0",
    "border-radius": "4px",
    "background-color": INK,
    "color": PAPER,
    "font-family": FONT,
    "font-size": "16px",
    "font-weight": "normal",
    "font-style": "normal",
    "line-height": "1.2",
    "text-align": "center",
    "text-transform": "none",
    "letter-spacing": "normal",
    "word-spacing": "normal",
    "text-indent": "0",
    "text-shadow": "none",
    "text-decoration": "none",
    "cursor": "pointer",
    "width": "auto",
    "height": "auto",
    "min-width": "0",
    "min-height": "0",
    "float": "none",
    "opacity": "1",
    "box-shadow": "none",
    "vertical-align": "middle",
    "direction": "ltr",
    "appearance": "none",
    "-webkit-appearance": "none"
  };

  // Host sits in the page's <html>, beside <body>, so body replacement does not remove it.
  // Every position and visibility rule is !important inline, so page CSS cannot hide or move it.
  var host = document.createElement(TAG);
  host.style.cssText =
    "all:initial !important;" +
    "display:block !important;" +
    "position:fixed !important;" +
    "top:auto !important;" +
    "left:auto !important;" +
    "right:24px !important;" +
    "bottom:24px !important;" +
    "width:auto !important;" +
    "height:auto !important;" +
    "margin:0 !important;" +
    "padding:0 !important;" +
    "transform:none !important;" +
    "z-index:2147483647 !important;" +
    "direction:ltr !important;" +
    "unicode-bidi:isolate !important;" +
    "visibility:visible !important;" +
    "opacity:1 !important;" +
    "overflow:visible !important;" +
    "float:none !important;" +
    "clip:auto !important;";

  var root = host.attachShadow({ mode: "open" });

  // First element inside the shadow root: reset everything inherited, then set what we need.
  var wrap = document.createElement("div");
  wrap.style.cssText =
    "all:initial;" +
    "display:block;" +
    "position:relative;" +
    "direction:ltr;" +
    "text-align:left;" +
    "font-family:" + FONT + ";" +
    "font-size:16px;" +
    "line-height:1.4;" +
    "color:" + INK + ";";
  root.appendChild(wrap);

  var launcher = make("button", merge(BTN, {
    "display": "inline-block",
    "position": "relative",
    "padding": "10px 16px",
    "font-weight": "bold"
  }), wrap);
  launcher.type = "button";
  launcher.textContent = "Give feedback";
  launcher.setAttribute("aria-expanded", "false");

  var panel = make("div", merge(TEXT, {
    "display": "none",
    "position": "absolute",
    "right": "0",
    "bottom": "calc(100% + 8px)",
    "width": "320px",
    "padding": "16px",
    "background-color": PAPER,
    "border": "1px solid " + INK,
    "border-radius": "8px",
    "box-shadow": "0 4px 16px rgba(0, 0, 0, 0.25)"
  }), wrap);
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "How was your visit?");

  var fields = make("div", TEXT, panel);

  var heading = make("div", merge(TEXT, { "font-weight": "bold", "margin-bottom": "12px" }), fields);
  heading.textContent = "How was your visit?";

  var ratingRow = make("div", merge(TEXT, { "display": "flex", "gap": "6px" }), fields);
  var ratingBtns = [];
  var setRating = function (value) {
    state.rating = value;
    for (var i = 0; i < ratingBtns.length; i++) {
      var on = i + 1 === value;
      ratingBtns[i].setAttribute("aria-pressed", on ? "true" : "false");
      ratingBtns[i].style.setProperty("outline", on ? "2px solid " + INK : "none", "");
      ratingBtns[i].style.setProperty("outline-offset", on ? "2px" : "0", "");
    }
    setStatus("");
  };
  for (var r = 1; r <= 5; r++) {
    (function (value) {
      var b = make("button", merge(BTN, { "width": "48px", "padding": "8px 0" }), ratingRow);
      b.type = "button";
      b.textContent = String(value);
      b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", function () { setRating(value); });
      ratingBtns.push(b);
    })(r);
  }

  var goodLabel = make("div", merge(TEXT, { "margin-top": "12px", "margin-bottom": "6px" }), fields);
  goodLabel.textContent = "What was good?";

  var goodRow = make("div", merge(TEXT, { "display": "flex", "flex-wrap": "wrap", "gap": "12px" }), fields);
  var goodBoxes = [];
  for (var g = 0; g < OPTIONS.length; g++) {
    (function (i) {
      var lab = make("label", merge(TEXT, {
        "display": "inline-flex",
        "align-items": "center",
        "gap": "6px",
        "cursor": "pointer"
      }), goodRow);
      var box = make("input", { "margin": "0", "width": "16px", "height": "16px", "accent-color": INK }, lab);
      box.type = "checkbox";
      var txt = make("span", TEXT, lab);
      txt.textContent = OPTIONS[i];
      goodBoxes.push(box);
    })(g);
  }

  var commentLabel = make("label", merge(TEXT, { "display": "block", "margin-top": "12px" }), fields);
  var commentText = make("span", merge(TEXT, { "display": "block", "margin-bottom": "4px" }), commentLabel);
  commentText.textContent = "Comment";
  var textarea = make("textarea", merge(TEXT, {
    "display": "block",
    "width": "100%",
    "height": "80px",
    "padding": "6px",
    "border": "1px solid " + INK,
    "border-radius": "4px",
    "background-color": PAPER,
    "resize": "vertical"
  }), commentLabel);
  textarea.rows = 3;

  var thanks = make("div", merge(TEXT, {
    "display": "none",
    "font-weight": "bold",
    "padding": "12px 0"
  }), panel);
  thanks.textContent = "Thank you";

  var status = make("div", merge(TEXT, { "min-height": "20px", "margin-top": "8px" }), panel);
  status.setAttribute("role", "status");

  var actions = make("div", merge(TEXT, {
    "display": "flex",
    "justify-content": "flex-end",
    "gap": "8px",
    "margin-top": "8px"
  }), panel);
  var sendBtn = make("button", BTN, actions);
  sendBtn.type = "button";
  sendBtn.textContent = "Send";
  var closeBtn = make("button", BTN, actions);
  closeBtn.type = "button";
  closeBtn.textContent = "Close";

  function setStatus(message) {
    status.textContent = message;
  }

  function openPanel() {
    state.open = true;
    panel.style.display = "block";
    launcher.setAttribute("aria-expanded", "true");
    (state.sent ? closeBtn : ratingBtns[0]).focus();
  }

  function closePanel() {
    if (!state.open) { return; }
    state.open = false;
    panel.style.display = "none";
    launcher.setAttribute("aria-expanded", "false");
    launcher.focus();
  }

  function showThanks() {
    state.sent = true;
    state.sending = false;
    fields.style.display = "none";
    thanks.style.display = "block";
    sendBtn.style.display = "none";
    setStatus("");
    closeBtn.focus();
  }

  function send() {
    if (state.sending || state.sent) { return; }
    if (state.rating === null) {
      setStatus("Please choose a rating.");
      return;
    }
    if (!nativeFetch) {
      setStatus("Could not send. Please try again.");
      return;
    }

    // Build the array with an index loop, and drop any page-defined toJSON on it.
    var good = [];
    var n = 0;
    for (var i = 0; i < OPTIONS.length; i++) {
      if (goodBoxes[i].checked) {
        good[n] = OPTIONS[i];
        n++;
      }
    }
    good.toJSON = undefined;

    var body = JSON.stringify({
      rating: state.rating,
      good: good,
      comment: textarea.value
    });

    state.sending = true;
    sendBtn.disabled = true;
    setStatus("Sending...");

    nativeFetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body,
      mode: "cors",
      credentials: "omit"
    }).then(function (res) {
      if (!res.ok) { throw new Error("HTTP " + res.status); }
      showThanks();
    }).catch(function () {
      state.sending = false;
      sendBtn.disabled = false;
      setStatus("Could not send. Please try again.");
    });
  }

  launcher.addEventListener("click", function () {
    if (state.open) { closePanel(); } else { openPanel(); }
  });
  closeBtn.addEventListener("click", closePanel);
  sendBtn.addEventListener("click", send);

  // Capture phase on window, so Escape closes the panel even if the page stops propagation.
  window.addEventListener("keydown", function (e) {
    if (state.open && (e.key === "Escape" || e.key === "Esc" || e.keyCode === 27)) {
      closePanel();
    }
  }, true);

  // Attach beside <body>. If the page removes the host (for example while swapping its body), put it back.
  var observer = null;
  function watch() {
    if (!window.MutationObserver) { return; }
    if (!observer) {
      observer = new MutationObserver(mount);
    }
    observer.disconnect();
    observer.observe(document, { childList: true });
    observer.observe(document.documentElement, { childList: true });
  }

  function mount() {
    var rootEl = document.documentElement;
    if (rootEl && !host.isConnected) {
      rootEl.appendChild(host);
    }
    watch();
  }

  mount();
})();
