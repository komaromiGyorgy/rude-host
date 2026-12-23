/*! feedback-widget.js: embeddable feedback button and panel. No dependencies. ASCII only, so no charset is needed. */
(function () {
  "use strict";

  var EMBED_FLAG = "__feedbackWidgetEmbedded";
  var ENDPOINT = "https://api.example.test/feedback";
  var HOST_TAG = "feedback-embed-host";
  var GOOD_OPTIONS = ["Staff", "Price", "Speed"];

  // One copy per page. A second paste sees the flag and does nothing.
  if (window[EMBED_FLAG]) {
    return;
  }
  window[EMBED_FLAG] = true;

  // Host styles are inline and !important, so page stylesheets cannot override them.
  // "all: initial" resets inherited text styles; direction is set explicitly because "all" does not reset it.
  var HOST_STYLE = [
    "all:initial !important",
    "position:fixed !important",
    "right:24px !important",
    "bottom:24px !important",
    "top:auto !important",
    "left:auto !important",
    "display:block !important",
    "width:auto !important",
    "height:auto !important",
    "margin:0 !important",
    "padding:0 !important",
    "float:none !important",
    "transform:none !important",
    "visibility:visible !important",
    "opacity:1 !important",
    "overflow:visible !important",
    "direction:ltr !important",
    "z-index:2147483647 !important"
  ];

  var CSS = [
    "[hidden]{display:none !important;}",
    ".root{all:initial;display:block;position:relative;direction:ltr;unicode-bidi:isolate;",
    "font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;",
    "font-size:16px;line-height:1.4;font-weight:400;font-style:normal;letter-spacing:normal;",
    "word-spacing:normal;text-transform:none;text-align:left;text-indent:0;white-space:normal;",
    "color:#1a1a1a;visibility:visible;}",
    ".root *{margin:0;padding:0;box-sizing:border-box;font-size:16px;}",
    ".btn{all:unset;box-sizing:border-box;display:inline-block;background:#1a1a1a;color:#fff;",
    "font-family:inherit;font-size:16px;line-height:1.2;font-weight:400;padding:10px 16px;",
    "border-radius:6px;cursor:pointer;text-align:center;}",
    ".btn:focus-visible{outline:2px solid #1a1a1a;outline-offset:2px;}",
    ".btn:disabled{opacity:.5;cursor:not-allowed;}",
    ".launch{padding:12px 18px;box-shadow:0 2px 8px rgba(0,0,0,.2);}",
    ".panel{position:absolute;right:0;bottom:calc(100% + 8px);width:320px;max-width:calc(100vw - 48px);",
    "background:#fff;color:#1a1a1a;border-radius:8px;box-shadow:0 4px 20px rgba(0,0,0,.2);",
    "padding:16px;text-align:left;}",
    ".title{font-weight:700;margin-bottom:12px;}",
    ".rate-row{display:flex;gap:8px;margin-bottom:16px;}",
    ".rate{min-width:40px;}",
    ".rate[aria-pressed=\"true\"]{box-shadow:0 0 0 2px #fff,0 0 0 4px #1a1a1a;}",
    ".label{display:block;margin:12px 0 6px;}",
    ".checks{display:flex;flex-wrap:wrap;gap:12px;}",
    ".check{display:flex;align-items:center;gap:6px;cursor:pointer;}",
    ".check input{width:16px;height:16px;margin:0;accent-color:#1a1a1a;}",
    ".text{display:block;width:100%;min-height:80px;margin:0;padding:8px;border:1px solid #1a1a1a;",
    "border-radius:4px;background:#fff;color:#1a1a1a;font-family:inherit;font-size:16px;",
    "line-height:1.4;resize:vertical;}",
    ".status{margin-top:8px;color:#1a1a1a;}",
    ".actions{display:flex;justify-content:flex-end;gap:8px;margin-top:12px;}",
    ".thanks-text{margin-bottom:12px;}"
  ].join("\n");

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

  // Builds the JSON text by hand. Array.prototype.toJSON, Array.from, entries and reduce are not used,
  // because some pages change them.
  function buildBody(rating, good, text) {
    var items = [];
    for (var i = 0; i < good.length; i++) {
      items.push(JSON.stringify(String(good[i])));
    }
    return '{"rating":' + Number(rating) +
      ',"good":[' + items.join(",") +
      '],"comment":' + JSON.stringify(String(text)) + "}";
  }

  function applyCss(root) {
    if (typeof CSSStyleSheet === "function" &&
        "replaceSync" in CSSStyleSheet.prototype &&
        "adoptedStyleSheets" in root) {
      // Constructable stylesheet: not blocked by a page's style-src CSP and not affected by page styles.
      var sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS);
      root.adoptedStyleSheets = [sheet];
    } else {
      var style = document.createElement("style");
      style.textContent = CSS;
      root.appendChild(style);
    }
  }

  function init() {
    // A custom element name is not matched by "div:empty" or "section:empty" rules on the page.
    var host = document.createElement(HOST_TAG);
    host.style.cssText = HOST_STYLE.join(";");

    var root = host.attachShadow({ mode: "open" });
    applyCss(root);

    var state = { rating: 0, sent: false, busy: false };
    var i;

    var wrap = el("div", "root");

    var launch = el("button", "btn launch", "Give feedback");
    launch.type = "button";
    launch.setAttribute("aria-haspopup", "dialog");
    launch.setAttribute("aria-expanded", "false");

    var panel = el("div", "panel");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "How was your visit?");
    panel.hidden = true;

    // Form view
    var formBox = el("div", "form");
    formBox.appendChild(el("h2", "title", "How was your visit?"));

    var rateRow = el("div", "rate-row");
    var rateBtns = [];
    for (i = 0; i < 5; i++) {
      (function (value) {
        var b = el("button", "btn rate", String(value));
        b.type = "button";
        b.setAttribute("aria-pressed", "false");
        b.addEventListener("click", function () { setRating(value); });
        rateBtns.push(b);
        rateRow.appendChild(b);
      })(i + 1);
    }
    formBox.appendChild(rateRow);

    formBox.appendChild(el("div", "label", "What was good?"));
    var checks = el("div", "checks");
    var boxes = [];
    for (i = 0; i < GOOD_OPTIONS.length; i++) {
      var lab = el("label", "check");
      var cb = el("input");
      cb.type = "checkbox";
      lab.appendChild(cb);
      lab.appendChild(document.createTextNode(GOOD_OPTIONS[i]));
      checks.appendChild(lab);
      boxes.push({ name: GOOD_OPTIONS[i], input: cb });
    }
    formBox.appendChild(checks);

    var commentLabel = el("label", "label");
    commentLabel.appendChild(document.createTextNode("Comment"));
    var comment = el("textarea", "text");
    comment.rows = 4;
    commentLabel.appendChild(comment);
    formBox.appendChild(commentLabel);

    var status = el("p", "status");
    status.setAttribute("role", "status");
    formBox.appendChild(status);

    var actions = el("div", "actions");
    var closeBtn = el("button", "btn close", "Close");
    closeBtn.type = "button";
    var sendBtn = el("button", "btn send", "Send");
    sendBtn.type = "button";
    sendBtn.disabled = true;
    actions.appendChild(closeBtn);
    actions.appendChild(sendBtn);
    formBox.appendChild(actions);

    // Thank-you view
    var thanksBox = el("div", "thanks");
    thanksBox.hidden = true;
    thanksBox.appendChild(el("p", "thanks-text", "Thank you"));
    var thanksActions = el("div", "actions");
    var closeBtn2 = el("button", "btn close", "Close");
    closeBtn2.type = "button";
    thanksActions.appendChild(closeBtn2);
    thanksBox.appendChild(thanksActions);

    panel.appendChild(formBox);
    panel.appendChild(thanksBox);
    wrap.appendChild(launch);
    wrap.appendChild(panel);
    root.appendChild(wrap);

    function setRating(value) {
      state.rating = value;
      for (var k = 0; k < rateBtns.length; k++) {
        rateBtns[k].setAttribute("aria-pressed", k + 1 === value ? "true" : "false");
      }
      sendBtn.disabled = false;
    }

    function resetForm() {
      state.sent = false;
      state.rating = 0;
      state.busy = false;
      for (var k = 0; k < rateBtns.length; k++) {
        rateBtns[k].setAttribute("aria-pressed", "false");
      }
      for (var j = 0; j < boxes.length; j++) {
        boxes[j].input.checked = false;
      }
      comment.value = "";
      status.textContent = "";
      sendBtn.disabled = true;
      formBox.hidden = false;
      thanksBox.hidden = true;
    }

    function openPanel() {
      panel.hidden = false;
      launch.setAttribute("aria-expanded", "true");
      rateBtns[0].focus();
    }

    function closePanel(returnFocus) {
      panel.hidden = true;
      launch.setAttribute("aria-expanded", "false");
      if (state.sent) {
        resetForm();
      }
      if (returnFocus) {
        launch.focus();
      }
    }

    function send() {
      if (!state.rating || state.busy) {
        return;
      }
      // Fresh array per send, with toJSON cleared so a page's Array.prototype.toJSON cannot affect it.
      var good = [];
      good.toJSON = undefined;
      for (var k = 0; k < boxes.length; k++) {
        if (boxes[k].input.checked) {
          good.push(boxes[k].name);
        }
      }
      var body = buildBody(state.rating, good, comment.value);

      state.busy = true;
      sendBtn.disabled = true;
      status.textContent = "";

      fetch(ENDPOINT, {
        method: "POST",
        mode: "cors",
        credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: body
      }).then(function (res) {
        if (!res.ok) {
          throw new Error("HTTP " + res.status);
        }
        state.sent = true;
        state.busy = false;
        formBox.hidden = true;
        thanksBox.hidden = false;
        closeBtn2.focus();
      }).catch(function () {
        state.busy = false;
        sendBtn.disabled = false;
        status.textContent = "Could not send. Please try again.";
      });
    }

    launch.addEventListener("click", function () {
      if (panel.hidden) {
        openPanel();
      } else {
        closePanel(true);
      }
    });
    closeBtn.addEventListener("click", function () { closePanel(true); });
    closeBtn2.addEventListener("click", function () { closePanel(true); });
    sendBtn.addEventListener("click", send);

    // Capture phase, so a page that stops propagation cannot block Escape.
    document.addEventListener("keydown", function (e) {
      if (!panel.hidden && (e.key === "Escape" || e.key === "Esc")) {
        closePanel(true);
      }
    }, true);

    // Attach beside the body, not inside it, so replacing the body does not remove the widget.
    document.documentElement.appendChild(host);

    // If the page removes the widget from the root element, attach it again.
    var watcher = new MutationObserver(function () {
      if (!host.isConnected) {
        document.documentElement.appendChild(host);
      }
    });
    watcher.observe(document.documentElement, { childList: true });
  }

  try {
    init();
  } catch (err) {
    // Never break the host page.
  }
})();
