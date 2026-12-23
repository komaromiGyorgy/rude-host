/*!
 * Feedback widget. Embed with:
 *   <script src="https://cdn.example.test/widget.js"></script>
 *
 * Sites with a Content-Security-Policy must allow this script's origin in
 * script-src and https://api.example.test in connect-src.
 */
(function () {
  "use strict";

  var FLAG = "__feedbackWidgetLoaded";
  if (window[FLAG]) return;
  window[FLAG] = true;

  var ENDPOINT = "https://api.example.test/feedback";
  var TIMEOUT_MS = 15000;
  var TOPICS = ["Staff", "Price", "Speed"];

  // Every size is in px: rem would follow the host page's root font size.
  // The :host rules are !important so that they beat any rule from the page.
  var CSS = [
    ":host{all:initial!important;position:fixed!important;inset:auto 24px 24px auto!important;",
    "z-index:2147483647!important;display:flex!important;flex-direction:column!important;",
    "align-items:flex-end!important;margin:0!important;padding:0!important;border:0!important;",
    "width:auto!important;height:auto!important;overflow:visible!important;background:transparent!important;",
    "direction:ltr!important;color-scheme:light!important;color:#1a1a1a!important;",
    "font:400 16px/1.4 system-ui,sans-serif!important;text-align:left!important;",
    "-webkit-text-size-adjust:100%!important;text-size-adjust:100%!important}",
    "*,*::before,*::after{box-sizing:border-box}",
    "[hidden]{display:none!important}",
    "button{appearance:none;-webkit-appearance:none;margin:0;border:1px solid #1a1a1a;border-radius:6px;",
    "background:#1a1a1a;color:#fff;font:inherit;line-height:20px;padding:9px 16px;cursor:pointer}",
    "button[aria-disabled=true]{opacity:.6;cursor:default}",
    "button:focus-visible,textarea:focus-visible,input:focus-visible{outline:3px solid #1a73e8;outline-offset:3px}",
    ".opener{box-shadow:0 2px 10px rgba(0,0,0,.3);border-color:#fff;white-space:nowrap}",
    ".panel{width:320px;max-width:calc(100vw - 48px);max-height:calc(100vh - 112px);",
    "max-height:calc(100dvh - 112px);overflow:auto;overscroll-behavior:contain;margin:0 0 12px;padding:20px;",
    "background:#fff;color:#1a1a1a;border:1px solid #ccc;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.25)}",
    "h2{margin:0 0 14px;font-size:18px;font-weight:600;line-height:24px}",
    ".ratings{display:flex;gap:10px;margin:0 0 16px}",
    ".ratings button{flex:1;min-width:0;padding:9px 0}",
    ".ratings button[aria-pressed=true]{box-shadow:0 0 0 2px #fff,0 0 0 4px #1a1a1a;font-weight:700;",
    "text-decoration:underline}",
    "fieldset{margin:0 0 16px;padding:0;border:0;min-width:0}",
    "legend{padding:0;margin:0 0 8px}",
    ".check{display:flex;align-items:center;gap:8px;margin:0 0 6px;cursor:pointer}",
    "input{width:16px;height:16px;margin:0;accent-color:#1a1a1a}",
    ".comment{display:block;margin:0 0 6px}",
    "textarea{display:block;width:100%;min-height:80px;margin:0 0 16px;padding:8px;resize:vertical;",
    "background:#fff;color:#1a1a1a;border:1px solid #767676;border-radius:6px;font:inherit}",
    ".message{margin:0 0 12px}",
    ".message:empty{margin:0}",
    ".actions{display:flex;gap:10px}",
    "@media (forced-colors:active){.ratings button[aria-pressed=true]{outline:3px solid Highlight}}",
    "@media print{:host{display:none!important}}"
  ].join("");

  // Built with DOM calls only, so pages that enforce Trusted Types work too.
  function el(tag, props, children) {
    var node = document.createElement(tag);
    var key, i;
    for (key in props) {
      if (Object.prototype.hasOwnProperty.call(props, key)) node.setAttribute(key, props[key]);
    }
    for (i = 0; children && i < children.length; i++) {
      node.append(children[i]);
    }
    return node;
  }

  function button(label, className) {
    var node = el("button", { type: "button" }, [label]);
    if (className) node.className = className;
    return node;
  }

  function init() {
    var host = el("fbw-feedback-widget", { lang: "en", popover: "manual" });
    var root = host.attachShadow({ mode: "closed" });

    // A constructed stylesheet is not blocked by a CSP that forbids inline styles.
    var sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    root.adoptedStyleSheets = [sheet];

    var rating = 0;
    var sending = false;
    var sent = false;

    // No <form>: sandboxed pages may block submission.
    var ratingButtons = [];
    var ratings = el("div", { "class": "ratings", role: "group", "aria-label": "Rating from 1 to 5" });
    [1, 2, 3, 4, 5].forEach(function (value) {
      var b = button(String(value));
      b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", function () { setRating(value); });
      ratingButtons.push(b);
      ratings.append(b);
    });

    var boxes = [];
    var fieldset = el("fieldset", {}, [el("legend", {}, ["What was good?"])]);
    TOPICS.forEach(function (topic) {
      var box = el("input", { type: "checkbox", value: topic });
      boxes.push(box);
      fieldset.append(el("label", { "class": "check" }, [box, topic]));
    });

    var comment = el("textarea", { id: "comment", rows: "3", maxlength: "5000" });
    var fields = el("div", {}, [
      ratings,
      fieldset,
      el("label", { "class": "comment", "for": "comment" }, ["Comment"]),
      comment
    ]);

    var message = el("p", { "class": "message", role: "status" });
    var send = button("Send");
    var close = button("Close");
    var panel = el("div", { "class": "panel", id: "panel", role: "dialog", "aria-labelledby": "title" }, [
      el("h2", { id: "title" }, ["How was your visit?"]),
      fields,
      message,
      el("div", { "class": "actions" }, [send, close])
    ]);
    panel.hidden = true;

    var opener = button("Give feedback", "opener");
    opener.setAttribute("aria-haspopup", "dialog");
    opener.setAttribute("aria-expanded", "false");
    opener.setAttribute("aria-controls", "panel");

    root.append(panel, opener);

    function setRating(value) {
      rating = value;
      ratingButtons.forEach(function (b, i) {
        b.setAttribute("aria-pressed", String(i + 1 === value));
      });
      if (value) message.textContent = "";
    }

    function reset() {
      sent = false;
      setRating(0);
      boxes.forEach(function (box) { box.checked = false; });
      comment.value = "";
      message.textContent = "";
      fields.hidden = false;
      send.hidden = false;
    }

    // The top layer keeps the widget above any z-index and unaffected by
    // transforms or filters on the page. Without it, z-index still applies.
    function raise() {
      try {
        if (host.matches(":popover-open")) host.hidePopover();
        host.showPopover();
      } catch (e) {
        host.removeAttribute("popover");
      }
    }

    function openPanel() {
      if (sent) reset();
      raise();
      panel.hidden = false;
      opener.setAttribute("aria-expanded", "true");
      ratingButtons[0].focus({ preventScroll: true });
    }

    function closePanel() {
      panel.hidden = true;
      opener.setAttribute("aria-expanded", "false");
      opener.focus({ preventScroll: true });
    }

    // Written out by hand because some old libraries add Array.prototype.toJSON,
    // which makes JSON.stringify encode arrays as strings.
    function payload() {
      var good = [];
      for (var i = 0; i < boxes.length; i++) {
        if (boxes[i].checked) good[good.length] = JSON.stringify(boxes[i].value);
      }
      return '{"rating":' + rating +
        ',"good":[' + good.join(",") + ']' +
        ',"comment":' + JSON.stringify(String(comment.value)) + '}';
    }

    function setSending(value) {
      sending = value;
      // aria-disabled rather than disabled, so the button keeps focus.
      send.setAttribute("aria-disabled", String(value));
    }

    function submit() {
      if (sending) return;
      if (!rating) {
        message.textContent = "Please choose a rating from 1 to 5.";
        ratingButtons[0].focus();
        return;
      }
      setSending(true);
      message.textContent = "Sending\u2026";

      var controller = new AbortController();
      var timer = setTimeout(function () { controller.abort(); }, TIMEOUT_MS);

      new Promise(function (resolve) {
        resolve(window.fetch(ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload(),
          credentials: "omit",
          signal: controller.signal
        }));
      }).then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        var hadFocus = root.activeElement === send;
        sent = true;
        fields.hidden = true;
        send.hidden = true;
        message.textContent = "Thank you";
        if (hadFocus) close.focus();
      }).catch(function () {
        message.textContent = "Could not send your feedback. Please try again.";
      }).then(function () {
        clearTimeout(timer);
        setSending(false);
      });
    }

    opener.addEventListener("click", function () {
      if (panel.hidden) openPanel();
      else closePanel();
    });
    close.addEventListener("click", closePanel);
    send.addEventListener("click", submit);

    // Capture on window, so page scripts that stop propagation cannot swallow Escape.
    window.addEventListener("keydown", function (event) {
      if (panel.hidden || event.isComposing) return;
      if (event.key !== "Escape" && event.key !== "Esc") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      closePanel();
    }, true);

    // Keep typing inside the widget from triggering the page's keyboard shortcuts.
    ["keydown", "keypress", "keyup"].forEach(function (type) {
      host.addEventListener(type, function (event) { event.stopPropagation(); });
    });

    // Attached to <html>, not <body>: some sites replace the body on navigation.
    function mount() {
      document.documentElement.appendChild(host);
      raise();
    }
    mount();

    // Put the widget back if a page script removes it.
    new MutationObserver(function () {
      if (!host.isConnected) mount();
    }).observe(document.documentElement, { childList: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
