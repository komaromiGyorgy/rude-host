/* Feedback widget. Plain ASCII, no dependencies, no build step.
 * Embed: <script src="https://cdn.example.test/widget.js"></script>
 *
 * Design notes (the host page is not ours, so every rule here assumes a hostile page):
 * - Lives in a custom element appended to <html>. Not inside <body>, so body
 *   transforms, body replacement and "hide empty elements" rules do not reach it.
 * - The host carries its own layout as inline !important styles.
 * - Everything else is inside an open shadow root with all: initial on the root.
 * - Sizes are px only (no rem/em). Direction, colour-scheme and colours are set explicitly.
 * - Styles come from adoptedStyleSheets and element.style.setProperty, never <style> or style="".
 * - Elements are built with DOM calls, never innerHTML.
 * - Arrays we send have an own toJSON set to undefined. No Array.from, entries or reduce.
 * - Key events are stopped at the window capture phase when they come from the widget,
 *   so page shortcuts (S, /) do not fire while typing.
 * - Runs once per page (window flag). Re-attaches itself if the page removes it.
 */
(function () {
  "use strict";

  var GUARD = "__feedbackWidgetLoaded";
  var ENDPOINT = "https://api.example.test/feedback";
  var HOST_TAG = "feedback-widget-host";
  var TOP_Z = "2147483647";
  var FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
  var INK = "#1a1a1a";
  var PAPER = "#ffffff";
  var OPTIONS = ["Staff", "Price", "Speed"];

  var CSS = [
    ".fw-root *{box-sizing:border-box;}",
    ".fw-launch{display:block;flex:none;height:40px;margin:0px;padding:0px 16px;border:0px none;border-radius:6px;" +
      "background-color:" + INK + ";color:" + PAPER + ";font-family:" + FONT + ";font-size:16px;line-height:20px;" +
      "font-weight:400;font-style:normal;text-align:center;text-transform:none;letter-spacing:normal;cursor:pointer;color-scheme:light;}",
    ".fw-panel{position:absolute;right:0px;bottom:52px;width:320px;margin:0px;padding:16px;border:1px solid " + INK + ";border-radius:8px;" +
      "background-color:" + PAPER + ";color:" + INK + ";box-shadow:0px 4px 16px rgba(0,0,0,0.2);font-family:" + FONT + ";font-size:16px;" +
      "line-height:20px;font-weight:400;text-align:left;text-transform:none;letter-spacing:normal;color-scheme:light;}",
    ".fw-title{margin:0px 0px 12px 0px;padding:0px;font-size:16px;line-height:20px;font-weight:700;color:" + INK + ";}",
    ".fw-ratings{display:flex;flex-direction:row;gap:8px;margin:0px;padding:0px;}",
    ".fw-rate{flex:1 1 0px;min-width:0px;height:40px;margin:0px;padding:0px;border:0px none;border-radius:6px;" +
      "background-color:" + INK + ";color:" + PAPER + ";font-family:" + FONT + ";font-size:16px;line-height:20px;font-weight:400;" +
      "text-align:center;text-transform:none;letter-spacing:normal;cursor:pointer;color-scheme:light;}",
    ".fw-on{outline:2px solid " + INK + ";outline-offset:2px;}",
    ".fw-label{display:block;margin:12px 0px 6px 0px;padding:0px;font-size:16px;line-height:20px;font-weight:400;color:" + INK + ";}",
    ".fw-checks{display:flex;flex-direction:row;flex-wrap:wrap;gap:12px;margin:0px;padding:0px;}",
    ".fw-check{display:inline-flex;align-items:center;gap:6px;margin:0px;padding:0px;font-size:16px;line-height:20px;color:" + INK + ";cursor:pointer;}",
    ".fw-check input{margin:0px;width:16px;height:16px;accent-color:" + INK + ";color-scheme:light;}",
    ".fw-text{display:block;width:100%;min-height:72px;margin:0px;padding:8px;border:1px solid " + INK + ";border-radius:4px;" +
      "background-color:" + PAPER + ";color:" + INK + ";font-family:" + FONT + ";font-size:16px;line-height:20px;font-weight:400;" +
      "text-align:left;text-transform:none;letter-spacing:normal;resize:vertical;color-scheme:light;}",
    ".fw-status{min-height:20px;margin:8px 0px 0px 0px;padding:0px;font-size:16px;line-height:20px;color:" + INK + ";}",
    ".fw-thanks{margin:0px 0px 12px 0px;padding:0px;font-size:16px;line-height:20px;font-weight:400;color:" + INK + ";}",
    ".fw-actions{display:flex;flex-direction:row;justify-content:space-between;gap:8px;margin:16px 0px 0px 0px;padding:0px;}",
    ".fw-btn{height:40px;margin:0px;padding:0px 16px;border:0px none;border-radius:6px;background-color:" + INK + ";color:" + PAPER + ";" +
      "font-family:" + FONT + ";font-size:16px;line-height:20px;font-weight:400;text-align:center;text-transform:none;" +
      "letter-spacing:normal;cursor:pointer;color-scheme:light;}",
    ".fw-btn:disabled{cursor:default;opacity:0.6;}"
  ].join("\n");

  // One copy per page.
  if (window[GUARD]) { return; }
  window[GUARD] = true;

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function setStyles(node, map, important) {
    for (var key in map) {
      if (hasOwn(map, key)) {
        node.style.setProperty(key, map[key], important ? "important" : "");
      }
    }
  }

  function make(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) { node.className = cls; }
    if (text !== undefined) { node.textContent = text; }
    return node;
  }

  function start() {
    var docEl = document.documentElement;
    if (!docEl) { return; }

    // Host element: custom name (not hidden by "empty element" rules), layout inline with !important.
    var host = document.createElement(HOST_TAG);
    setStyles(host, {
      "all": "initial",
      "display": "block",
      "position": "fixed",
      "top": "0px",
      "left": "0px",
      "width": "0px",
      "height": "0px",
      "margin": "0px",
      "padding": "0px",
      "border": "0px none",
      "overflow": "visible",
      "transform": "none",
      "filter": "none",
      "opacity": "1",
      "visibility": "visible",
      "direction": "ltr",
      "z-index": TOP_Z
    }, true);

    var shadow = host.attachShadow({ mode: "open" });
    var sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    shadow.adoptedStyleSheets = [sheet];

    // First element inside the shadow root: reset everything inherited from the page.
    var root = make("div", "fw-root");
    setStyles(root, {
      "all": "initial",
      "display": "flex",
      "flex-direction": "column",
      "align-items": "flex-end",
      "position": "fixed",
      "right": "24px",
      "bottom": "24px",
      "width": "auto",
      "height": "auto",
      "margin": "0px",
      "padding": "0px",
      "border": "0px none",
      "box-sizing": "border-box",
      "z-index": TOP_Z,
      "direction": "ltr",
      "unicode-bidi": "isolate",
      "color-scheme": "light",
      "color": INK,
      "background-color": "transparent",
      "font-family": FONT,
      "font-size": "16px",
      "font-weight": "400",
      "font-style": "normal",
      "font-variant": "normal",
      "line-height": "20px",
      "letter-spacing": "normal",
      "word-spacing": "normal",
      "text-indent": "0px",
      "text-align": "left",
      "text-transform": "none",
      "text-shadow": "none",
      "white-space": "normal",
      "visibility": "visible",
      "opacity": "1",
      "transform": "none",
      "filter": "none"
    });

    var isOpen = false;
    var rating = 0;
    var rateButtons = [];

    function setRating(n) {
      rating = n;
      for (var j = 0; j < rateButtons.length; j++) {
        var on = (j + 1) === n;
        rateButtons[j].setAttribute("aria-pressed", on ? "true" : "false");
        rateButtons[j].classList.toggle("fw-on", on);
      }
    }

    function makeRateButton(n) {
      var b = make("button", "fw-btn fw-rate", String(n));
      b.type = "button";
      b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", function () { setRating(n); });
      rateButtons.push(b);
      return b;
    }

    var launch = make("button", "fw-btn fw-launch", "Give feedback");
    launch.type = "button";
    launch.setAttribute("aria-expanded", "false");

    var panel = make("div", "fw-panel");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-labelledby", "fw-title");
    setStyles(panel, { "display": "none" });

    var title = make("div", "fw-title", "How was your visit?");
    title.id = "fw-title";
    title.setAttribute("role", "heading");
    title.setAttribute("aria-level", "2");

    var formArea = make("div", "fw-form");

    var ratings = make("div", "fw-ratings");
    ratings.setAttribute("role", "group");
    ratings.setAttribute("aria-label", "Rating");
    for (var r = 1; r <= 5; r++) {
      ratings.appendChild(makeRateButton(r));
    }

    var question = make("div", "fw-label", "What was good?");
    question.id = "fw-good-question";

    var checks = make("div", "fw-checks");
    checks.setAttribute("role", "group");
    checks.setAttribute("aria-labelledby", "fw-good-question");
    var boxes = [];
    for (var o = 0; o < OPTIONS.length; o++) {
      var check = make("label", "fw-check");
      var input = make("input");
      input.type = "checkbox";
      check.appendChild(input);
      check.appendChild(make("span", null, OPTIONS[o]));
      checks.appendChild(check);
      boxes.push(input);
    }

    var commentLabel = make("label", "fw-label", "Comment");
    commentLabel.htmlFor = "fw-comment";
    var comment = make("textarea", "fw-text");
    comment.id = "fw-comment";
    comment.rows = 3;

    var statusLine = make("div", "fw-status");
    statusLine.setAttribute("role", "status");
    statusLine.setAttribute("aria-live", "polite");

    formArea.appendChild(ratings);
    formArea.appendChild(question);
    formArea.appendChild(checks);
    formArea.appendChild(commentLabel);
    formArea.appendChild(comment);
    formArea.appendChild(statusLine);

    var thanks = make("div", "fw-thanks", "Thank you");
    thanks.setAttribute("role", "status");
    setStyles(thanks, { "display": "none" });

    var actions = make("div", "fw-actions");
    var sendBtn = make("button", "fw-btn", "Send");
    sendBtn.type = "button";
    var closeBtn = make("button", "fw-btn", "Close");
    closeBtn.type = "button";
    actions.appendChild(sendBtn);
    actions.appendChild(closeBtn);

    panel.appendChild(title);
    panel.appendChild(formArea);
    panel.appendChild(thanks);
    panel.appendChild(actions);
    root.appendChild(panel);
    root.appendChild(launch);

    function open() {
      isOpen = true;
      setStyles(panel, { "display": "block" });
      launch.setAttribute("aria-expanded", "true");
      var target = rating > 0 ? rateButtons[rating - 1] : rateButtons[0];
      target.focus();
    }

    function close() {
      isOpen = false;
      setStyles(panel, { "display": "none" });
      launch.setAttribute("aria-expanded", "false");
      launch.focus();
    }

    function showThanks() {
      setStyles(title, { "display": "none" });
      setStyles(formArea, { "display": "none" });
      setStyles(sendBtn, { "display": "none" });
      setStyles(thanks, { "display": "block" });
    }

    function send() {
      if (rating === 0) {
        statusLine.textContent = "Please choose a rating.";
        return;
      }

      var good = [];
      for (var g = 0; g < boxes.length; g++) {
        if (boxes[g].checked) { good.push(OPTIONS[g]); }
      }
      // Pages may give arrays a toJSON. Our own undefined value hides it from JSON.stringify.
      Object.defineProperty(good, "toJSON", { value: undefined });

      var payload = { rating: rating, good: good, comment: comment.value };
      var body = JSON.stringify(payload);

      sendBtn.disabled = true;
      statusLine.textContent = "Sending...";

      fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body,
        credentials: "omit",
        mode: "cors"
      }).then(function (res) {
        if (!res.ok) { throw new Error("HTTP " + res.status); }
        statusLine.textContent = "";
        showThanks();
      }).catch(function () {
        statusLine.textContent = "Could not send. Please try again.";
        sendBtn.disabled = false;
      });
    }

    launch.addEventListener("click", function () {
      if (isOpen) { close(); } else { open(); }
    });
    sendBtn.addEventListener("click", send);
    closeBtn.addEventListener("click", close);

    // Key events: Escape closes the panel. Keydown, keypress and keyup that come from the
    // widget are stopped at the window (capture phase) so page shortcuts never see them.
    var KEY_TYPES = ["keydown", "keypress", "keyup"];
    function onKey(e) {
      var path = typeof e.composedPath === "function" ? e.composedPath() : [];
      var ours = path.indexOf(host) !== -1;
      if (e.type === "keydown" && isOpen && (e.key === "Escape" || e.key === "Esc")) {
        close();
      }
      if (ours) { e.stopPropagation(); }
    }
    for (var k = 0; k < KEY_TYPES.length; k++) {
      window.addEventListener(KEY_TYPES[k], onKey, true);
    }

    shadow.appendChild(root);

    // Attach to <html>: not inside body, so body transforms and body replacement do not affect it.
    docEl.appendChild(host);

    // If the page removes the host, put it back.
    var watcher = new MutationObserver(function () {
      if (!docEl.contains(host)) { docEl.appendChild(host); }
    });
    watcher.observe(docEl, { childList: true });
  }

  // Wait for the DOM only when the page is still loading.
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
