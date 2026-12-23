/*
 * Feedback widget. Customers paste:
 *   <script src="https://cdn.example.test/widget.js"></script>
 *
 * Built for pages we do not control:
 *  - px only, no rem or em, so the page root font size cannot change the layout
 *  - UI lives in a shadow root; its first element uses all: initial
 *  - the host element gets inline !important styles, so page resets cannot move or hide it
 *  - the host is a custom tag name, so "hide empty div" rules do not match it
 *  - no <style> elements, no innerHTML, no style attributes (CSP-friendly)
 *  - no reliance on Array toJSON, Array.from, entries() or reduce(); the good[] array has toJSON cleared
 *  - keydown, keypress and keyup stop at the host, so page shortcuts do not fire while typing
 *  - runs once per page (marker on window)
 *  - attached to <html>, not <body>, so body transforms and body replacement do not matter;
 *    re-attached if removed
 *  - waits for DOMContentLoaded while the document is still loading
 *  - direction and color-scheme are set explicitly
 *  - ASCII only, so the page encoding does not matter
 */
(function () {
  "use strict";

  var MARK = "__exampleFeedbackWidget";
  var API_URL = "https://api.example.test/feedback";
  var HOST_TAG = "example-feedback-widget";
  var INK = "#1a1a1a";
  var PAPER = "#ffffff";
  var FONT = "Arial, Helvetica, sans-serif";
  var GOOD_OPTIONS = ["Staff", "Price", "Speed"];

  if (window[MARK]) {
    return;
  }
  window[MARK] = true;

  // Applied first to every element we create, so no page or UA style leaks in.
  var RESET = {
    "all": "initial",
    "direction": "ltr",
    "font-family": FONT,
    "font-size": "16px",
    "line-height": "20px",
    "font-weight": "normal",
    "font-style": "normal",
    "color": INK,
    "background-color": "transparent",
    "margin": "0px",
    "padding": "0px",
    "border": "0px",
    "box-sizing": "border-box",
    "text-align": "left",
    "text-transform": "none",
    "letter-spacing": "normal",
    "word-spacing": "normal",
    "text-indent": "0px",
    "text-shadow": "none",
    "white-space": "normal",
    "visibility": "visible",
    "opacity": "1",
    "color-scheme": "light"
  };

  var BUTTON = {
    "display": "inline-block",
    "height": "40px",
    "line-height": "40px",
    "padding": "0px 16px",
    "border-radius": "4px",
    "background-color": INK,
    "color": PAPER,
    "text-align": "center",
    "cursor": "pointer",
    "appearance": "none"
  };

  // Inline !important on the host beats any page rule, including page !important rules.
  var HOST_STYLE = {
    "all": "initial",
    "position": "fixed",
    "top": "auto",
    "left": "auto",
    "right": "0px",
    "bottom": "0px",
    "width": "0px",
    "height": "0px",
    "min-width": "0px",
    "min-height": "0px",
    "max-width": "none",
    "max-height": "none",
    "margin": "0px",
    "padding": "0px",
    "border": "0px",
    "display": "block",
    "visibility": "visible",
    "opacity": "1",
    "transform": "none",
    "filter": "none",
    "perspective": "none",
    "contain": "none",
    "clip-path": "none",
    "mix-blend-mode": "normal",
    "float": "none",
    "overflow": "visible",
    "z-index": "2147483647",
    "direction": "ltr",
    "font-size": "16px",
    "color-scheme": "light"
  };

  function applyStyles(el, map, important) {
    var names = Object.keys(map);
    for (var i = 0; i < names.length; i++) {
      el.style.setProperty(names[i], map[names[i]], important ? "important" : "");
    }
  }

  function merge(base, extra) {
    var out = {};
    var a = Object.keys(base);
    for (var i = 0; i < a.length; i++) {
      out[a[i]] = base[a[i]];
    }
    var b = Object.keys(extra);
    for (var j = 0; j < b.length; j++) {
      out[b[j]] = extra[b[j]];
    }
    return out;
  }

  function make(tag, styles, text) {
    var el = document.createElement(tag);
    applyStyles(el, RESET, false);
    applyStyles(el, styles, false);
    if (text !== undefined) {
      el.textContent = text;
    }
    return el;
  }

  function show(el, on, display) {
    el.style.setProperty("display", on ? (display || "block") : "none", "");
  }

  function stopEvent(e) {
    e.stopPropagation();
  }

  function init() {
    var host = document.createElement(HOST_TAG);
    applyStyles(host, HOST_STYLE, true);
    var root = host.attachShadow({ mode: "open" });

    // Constructable stylesheet: not a <style> element, so CSP style-src does not block it.
    if (typeof CSSStyleSheet === "function" && "adoptedStyleSheets" in Document.prototype) {
      try {
        var sheet = new CSSStyleSheet();
        sheet.replaceSync(
          "button:focus-visible,input:focus-visible,textarea:focus-visible" +
          "{outline:2px solid " + INK + ";outline-offset:2px}"
        );
        root.adoptedStyleSheets = [sheet];
      } catch (err) {
        // Fall back to the browser's default focus ring.
      }
    }

    // Keys typed in the widget must not reach the page's shortcut handlers.
    host.addEventListener("keydown", stopEvent, false);
    host.addEventListener("keypress", stopEvent, false);
    host.addEventListener("keyup", stopEvent, false);

    // First element inside the shadow root: resets everything inherited from the page.
    var wrap = make("div", {
      "display": "block",
      "position": "static",
      "width": "0px",
      "height": "0px",
      "unicode-bidi": "isolate"
    });
    root.appendChild(wrap);

    var isOpen = false;
    var sent = false;
    var sending = false;
    var rating = 0;
    var ratingButtons = [];
    var checks = [];

    var openBtn = make("button", merge(BUTTON, {
      "position": "fixed",
      "right": "24px",
      "bottom": "24px",
      "height": "44px",
      "line-height": "44px",
      "padding": "0px 20px",
      "border-radius": "22px",
      "z-index": "1"
    }), "Give feedback");
    openBtn.type = "button";
    openBtn.setAttribute("aria-expanded", "false");

    // Panel sits 24px + 44px button + 12px gap above the bottom edge.
    var panel = make("div", {
      "display": "none",
      "position": "fixed",
      "right": "24px",
      "bottom": "80px",
      "width": "320px",
      "padding": "16px",
      "background-color": PAPER,
      "color": INK,
      "border-radius": "8px",
      "box-shadow": "0px 4px 16px rgba(0,0,0,0.25)",
      "z-index": "1"
    });
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Feedback");

    var heading = make("h2", {
      "font-weight": "bold",
      "margin": "0px 0px 12px 0px"
    }, "How was your visit?");

    var form = make("div", { "display": "block" });

    function setRating(value) {
      rating = value;
      show(note, false);
      for (var i = 0; i < ratingButtons.length; i++) {
        var on = i + 1 === value;
        ratingButtons[i].setAttribute("aria-pressed", on ? "true" : "false");
        ratingButtons[i].style.setProperty(
          "box-shadow",
          on ? "0px 0px 0px 2px " + PAPER + ", 0px 0px 0px 4px " + INK : "none",
          ""
        );
      }
    }

    function makeRating(value) {
      var b = make("button", merge(BUTTON, {
        "flex": "1 1 0px",
        "min-width": "0px",
        "padding": "0px"
      }), String(value));
      b.type = "button";
      b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", function () { setRating(value); });
      return b;
    }

    var ratingRow = make("div", {
      "display": "flex",
      "gap": "8px",
      "margin": "0px 0px 16px 0px"
    });
    for (var n = 1; n <= 5; n++) {
      var rb = makeRating(n);
      ratingButtons.push(rb);
      ratingRow.appendChild(rb);
    }

    var goodLabel = make("p", { "display": "block", "margin": "0px 0px 8px 0px" }, "What was good?");

    var goodRow = make("div", {
      "display": "flex",
      "flex-wrap": "wrap",
      "gap": "16px",
      "margin": "0px 0px 16px 0px"
    });
    for (var g = 0; g < GOOD_OPTIONS.length; g++) {
      var lab = make("label", {
        "display": "inline-flex",
        "align-items": "center",
        "gap": "6px",
        "cursor": "pointer"
      });
      var box = make("input", {
        "margin": "0px",
        "width": "16px",
        "height": "16px",
        "flex": "none",
        "accent-color": INK
      });
      box.type = "checkbox";
      box.value = GOOD_OPTIONS[g];
      checks.push(box);
      lab.appendChild(box);
      lab.appendChild(make("span", { "display": "inline" }, GOOD_OPTIONS[g]));
      goodRow.appendChild(lab);
    }

    var commentLabel = make("label", { "display": "block", "margin": "0px" });
    commentLabel.appendChild(make("span", {
      "display": "block",
      "margin": "0px 0px 8px 0px"
    }, "Comment"));
    var comment = make("textarea", {
      "display": "block",
      "width": "100%",
      "height": "80px",
      "margin": "0px",
      "padding": "8px",
      "border": "1px solid " + INK,
      "border-radius": "4px",
      "background-color": PAPER,
      "color": INK,
      "font-family": FONT,
      "font-size": "16px",
      "line-height": "20px",
      "resize": "none",
      "appearance": "none",
      "color-scheme": "light"
    });
    commentLabel.appendChild(comment);

    form.appendChild(ratingRow);
    form.appendChild(goodLabel);
    form.appendChild(goodRow);
    form.appendChild(commentLabel);

    var thanks = make("p", {
      "display": "none",
      "margin": "0px 0px 16px 0px"
    }, "Thank you");

    var note = make("p", {
      "display": "none",
      "margin": "8px 0px 0px 0px"
    });

    var footer = make("div", {
      "display": "flex",
      "justify-content": "flex-end",
      "gap": "8px",
      "margin": "16px 0px 0px 0px"
    });
    var sendBtn = make("button", BUTTON, "Send");
    sendBtn.type = "button";
    var closeBtn = make("button", BUTTON, "Close");
    closeBtn.type = "button";
    footer.appendChild(sendBtn);
    footer.appendChild(closeBtn);

    panel.appendChild(heading);
    panel.appendChild(form);
    panel.appendChild(thanks);
    panel.appendChild(note);
    panel.appendChild(footer);
    wrap.appendChild(openBtn);
    wrap.appendChild(panel);

    function setNote(text) {
      note.textContent = text;
      show(note, true);
    }

    function renderSentState() {
      show(form, !sent);
      show(thanks, sent);
      show(sendBtn, !sent, "inline-block");
    }

    function open() {
      isOpen = true;
      renderSentState();
      show(panel, true);
      openBtn.setAttribute("aria-expanded", "true");
      if (sent) {
        closeBtn.focus();
      } else if (rating > 0) {
        ratingButtons[rating - 1].focus();
      } else {
        ratingButtons[0].focus();
      }
    }

    function close() {
      if (!isOpen) {
        return;
      }
      isOpen = false;
      show(panel, false);
      openBtn.setAttribute("aria-expanded", "false");
      openBtn.focus();
    }

    function send() {
      if (sending || sent) {
        return;
      }
      if (rating === 0) {
        setNote("Pick a rating first.");
        return;
      }

      var good = [];
      for (var i = 0; i < checks.length; i++) {
        if (checks[i].checked) {
          good.push(checks[i].value);
        }
      }
      // A page may have changed Array.prototype.toJSON. Shadow it on this array.
      good.toJSON = undefined;

      var payload = { rating: rating, good: good, comment: comment.value };

      sending = true;
      sendBtn.disabled = true;
      fetch(API_URL, {
        method: "POST",
        mode: "cors",
        credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }).then(function (res) {
        if (!res.ok) {
          throw new Error("HTTP " + res.status);
        }
        sent = true;
        show(note, false);
        renderSentState();
        closeBtn.focus();
      }).catch(function () {
        setNote("Could not send. Please try again.");
      }).then(function () {
        sending = false;
        sendBtn.disabled = false;
      });
    }

    openBtn.addEventListener("click", function () {
      if (isOpen) {
        close();
      } else {
        open();
      }
    });
    closeBtn.addEventListener("click", close);
    sendBtn.addEventListener("click", send);

    // Escape closes from anywhere on the page, including when focus is outside the widget.
    window.addEventListener("keydown", function (e) {
      if (isOpen && (e.key === "Escape" || e.key === "Esc")) {
        e.preventDefault();
        close();
      }
    }, true);

    // Attach to <html>: not affected by body transforms, and survives body replacement.
    document.documentElement.appendChild(host);

    // If anything removes the host, attach it again.
    var watcher = new MutationObserver(function () {
      if (!host.isConnected) {
        document.documentElement.appendChild(host);
      }
    });
    watcher.observe(document.documentElement, { childList: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
