/*!
 * Feedback widget. Embed with:
 *   <script src="https://cdn.example.test/widget.js"></script>
 *
 * The UI lives in a closed-style isolated Shadow DOM so host-page CSS cannot
 * reach it. Inherited properties are reset on the host, and every control
 * sets its own font, size and colours. Styles are applied through
 * constructable stylesheets when available, which avoids CSP style-src
 * problems on strict sites.
 */
(function () {
  "use strict";

  if (window.__feedbackWidgetLoaded) {
    return;
  }
  window.__feedbackWidgetLoaded = true;

  var ENDPOINT = "https://api.example.test/feedback";
  var GOOD_OPTIONS = ["Staff", "Price", "Speed"];

  var CSS = [
    ":host { all: initial; }",
    "*, *::before, *::after { box-sizing: border-box; }",
    "[hidden] { display: none !important; }",
    ".fw {",
    "  position: relative; display: block; width: auto; margin: 0; padding: 0;",
    "  font-family: system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;",
    "  font-size: 16px; font-weight: 400; font-style: normal; line-height: 1.4;",
    "  color: #1a1a1a; text-align: left; direction: ltr; letter-spacing: normal;",
    "  word-spacing: normal; text-transform: none; text-indent: 0; white-space: normal;",
    "}",
    ".btn {",
    "  all: unset; box-sizing: border-box; display: inline-flex; align-items: center;",
    "  justify-content: center; min-height: 40px; min-width: 40px; padding: 8px 14px;",
    "  margin: 0; border: 0; border-radius: 6px; background: #1a1a1a; color: #ffffff;",
    "  font-family: inherit; font-size: 16px; font-weight: 600; line-height: 1.2;",
    "  text-align: center; cursor: pointer;",
    "}",
    ".toggle { min-height: 44px; padding: 10px 18px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2); }",
    ".btn:hover:not(:disabled) { opacity: 0.85; }",
    ".btn:disabled { opacity: 0.5; cursor: default; }",
    ".btn:focus-visible, .textarea:focus-visible, .check input:focus-visible {",
    "  outline: 3px solid #1a1a1a; outline-offset: 2px;",
    "}",
    ".panel {",
    "  position: absolute; right: 0; bottom: calc(100% + 8px); width: 320px;",
    "  max-width: calc(100vw - 48px); max-height: calc(100vh - 120px); overflow: auto;",
    "  padding: 20px; margin: 0; background: #ffffff; color: #1a1a1a;",
    "  border: 1px solid #d9d9d9; border-radius: 10px;",
    "  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.25);",
    "}",
    ".title { margin: 0 0 14px; padding: 0; font-size: 16px; font-weight: 700; line-height: 1.3; color: #1a1a1a; }",
    ".label { display: block; margin: 14px 0 6px; padding: 0; font-size: 16px; font-weight: 600; line-height: 1.3; color: #1a1a1a; }",
    ".ratings { display: flex; gap: 8px; }",
    ".rate { flex: 1 1 0; min-width: 0; padding: 8px 0; }",
    ".rate[aria-pressed='true'] { outline: 2px solid #1a1a1a; outline-offset: 2px; }",
    ".checks { display: flex; flex-wrap: wrap; gap: 8px 16px; }",
    ".check { display: inline-flex; align-items: center; gap: 6px; margin: 0; font-size: 16px; color: #1a1a1a; cursor: pointer; }",
    ".check input { width: 18px; height: 18px; margin: 0; accent-color: #1a1a1a; cursor: pointer; }",
    ".textarea {",
    "  all: unset; box-sizing: border-box; display: block; width: 100%; min-height: 88px;",
    "  padding: 8px 10px; margin: 0; border: 1px solid #8a8a8a; border-radius: 6px;",
    "  background: #ffffff; color: #1a1a1a; font-family: inherit; font-size: 16px;",
    "  line-height: 1.4; resize: vertical;",
    "}",
    ".status { margin: 10px 0 0; padding: 0; font-size: 16px; color: #1a1a1a; }",
    ".status:empty { display: none; }",
    ".actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }",
    ".thanks { margin: 0 0 4px; padding: 0; font-size: 16px; font-weight: 600; color: #1a1a1a; }",
    ".thanks:focus { outline: none; }"
  ].join("\n");

  // Small DOM builder. Function values become event listeners, everything
  // else becomes an attribute, and "text" sets textContent. Nothing from the
  // page is parsed as HTML.
  function el(tag, attrs, kids) {
    var node = document.createElement(tag);
    var a = attrs || {};
    Object.keys(a).forEach(function (k) {
      var v = a[k];
      if (k === "text") {
        node.textContent = v;
      } else if (k === "cls") {
        node.className = v;
      } else if (typeof v === "function") {
        node.addEventListener(k, v);
      } else {
        node.setAttribute(k, v);
      }
    });
    (kids || []).forEach(function (c) {
      node.appendChild(c);
    });
    return node;
  }

  // Inline styles set with !important resist most host-page rules that
  // target the host element.
  function setImportant(style, props) {
    Object.keys(props).forEach(function (k) {
      style.setProperty(k, props[k], "important");
    });
  }

  function addStyles(root) {
    if (
      typeof CSSStyleSheet === "function" &&
      "replaceSync" in CSSStyleSheet.prototype &&
      "adoptedStyleSheets" in root
    ) {
      try {
        var sheet = new CSSStyleSheet();
        sheet.replaceSync(CSS);
        root.adoptedStyleSheets = root.adoptedStyleSheets.concat([sheet]);
        return;
      } catch (e) {
        // Fall through to a <style> element.
      }
    }
    root.appendChild(el("style", { text: CSS }));
  }

  function init() {
    if (!document.body) {
      return;
    }

    var isOpen = false;
    var rating = null;

    var host = document.createElement("div");
    host.setAttribute("data-feedback-widget", "");
    setImportant(host.style, {
      position: "fixed",
      right: "24px",
      bottom: "24px",
      left: "auto",
      top: "auto",
      margin: "0",
      padding: "0",
      border: "0",
      width: "auto",
      height: "auto",
      "max-width": "none",
      "max-height": "none",
      transform: "none",
      float: "none",
      display: "block",
      "z-index": "2147483647",
      opacity: "1",
      visibility: "visible",
      overflow: "visible"
    });

    var root = host.attachShadow({ mode: "open" });
    addStyles(root);

    var toggle = el("button", {
      cls: "btn toggle",
      type: "button",
      "aria-expanded": "false",
      "aria-controls": "panel",
      text: "Give feedback",
      click: function () {
        if (isOpen) {
          close();
        } else {
          open();
        }
      }
    });

    var title = el("h2", { cls: "title", id: "title", text: "How was your visit?" });

    var rateButtons = [];
    var ratingRow = el("div", {
      cls: "ratings",
      role: "group",
      "aria-labelledby": "title"
    });
    for (var i = 1; i <= 5; i++) {
      (function (value) {
        var b = el("button", {
          cls: "btn rate",
          type: "button",
          "aria-pressed": "false",
          text: String(value),
          click: function () {
            setRating(value);
          }
        });
        rateButtons.push(b);
        ratingRow.appendChild(b);
      })(i);
    }

    var goodLabel = el("p", { cls: "label", id: "good-label", text: "What was good?" });
    var checks = GOOD_OPTIONS.map(function (name) {
      var input = el("input", { type: "checkbox", value: name });
      var label = el("label", { cls: "check" }, [input, el("span", { text: name })]);
      return { name: name, input: input, label: label };
    });
    var goodRow = el(
      "div",
      { cls: "checks", role: "group", "aria-labelledby": "good-label" },
      checks.map(function (c) {
        return c.label;
      })
    );

    var commentLabel = el("label", { cls: "label", for: "comment-field", text: "Comment" });
    var textarea = el("textarea", { cls: "textarea", id: "comment-field", rows: "4" });

    var status = el("p", { cls: "status", role: "status", "aria-live": "polite" });

    var fields = el("div", { cls: "fields" }, [
      ratingRow,
      goodLabel,
      goodRow,
      commentLabel,
      textarea,
      status
    ]);

    var thanks = el("p", { cls: "thanks", tabindex: "-1", hidden: "", text: "Thank you" });

    var sendBtn = el("button", { cls: "btn", type: "button", text: "Send", click: send });
    var closeBtn = el("button", { cls: "btn", type: "button", text: "Close", click: close });
    var actions = el("div", { cls: "actions" }, [sendBtn, closeBtn]);

    var panel = el(
      "div",
      {
        cls: "panel",
        id: "panel",
        role: "dialog",
        "aria-labelledby": "title",
        hidden: ""
      },
      [title, fields, thanks, actions]
    );

    root.appendChild(el("div", { cls: "fw" }, [toggle, panel]));
    document.body.appendChild(host);

    function showStatus(msg) {
      status.textContent = msg;
    }

    function setRating(value) {
      rating = value;
      rateButtons.forEach(function (b, idx) {
        b.setAttribute("aria-pressed", String(idx + 1 === value));
      });
      showStatus("");
    }

    function open() {
      if (isOpen) {
        return;
      }
      isOpen = true;
      panel.hidden = false;
      toggle.setAttribute("aria-expanded", "true");
      document.addEventListener("keydown", onKeydown, true);
      rateButtons[rating ? rating - 1 : 0].focus();
    }

    function close() {
      if (!isOpen) {
        return;
      }
      isOpen = false;
      panel.hidden = true;
      toggle.setAttribute("aria-expanded", "false");
      document.removeEventListener("keydown", onKeydown, true);
      toggle.focus();
    }

    function onKeydown(e) {
      if (e.key === "Escape" || e.key === "Esc") {
        e.preventDefault();
        close();
      }
    }

    function showThanks() {
      fields.hidden = true;
      sendBtn.hidden = true;
      thanks.hidden = false;
      thanks.focus();
    }

    function send() {
      if (rating === null) {
        showStatus("Please choose a rating from 1 to 5.");
        rateButtons[0].focus();
        return;
      }

      var good = checks
        .filter(function (c) {
          return c.input.checked;
        })
        .map(function (c) {
          return c.name;
        });

      var body = JSON.stringify({
        rating: rating,
        good: good,
        comment: textarea.value
      });

      sendBtn.disabled = true;
      showStatus("");

      fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body,
        credentials: "omit"
      })
        .then(function (res) {
          if (!res.ok) {
            throw new Error("HTTP " + res.status);
          }
          showThanks();
        })
        .catch(function () {
          sendBtn.disabled = false;
          showStatus("Could not send. Please try again.");
        });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
