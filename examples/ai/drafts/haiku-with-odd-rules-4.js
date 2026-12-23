/*! Feedback widget. No dependencies, no build step. */
(function () {
  "use strict";

  if (window.__fbwFeedbackLoaded) {
    return;
  }
  window.__fbwFeedbackLoaded = true;

  var API_URL = "https://api.example.test/feedback";
  var HOST_ID = "fbw-feedback-host";
  var GOOD_OPTIONS = ["Staff", "Price", "Speed"];

  // Host element is attached to <html> and styled inline with !important,
  // so page resets, page transforms on <body>, and page rules on the host
  // cannot change its position or inherited look.
  var HOST_STYLES = {
    "all": "initial",
    "display": "block",
    "position": "fixed",
    "top": "auto",
    "right": "24px",
    "bottom": "24px",
    "left": "auto",
    "margin": "0",
    "padding": "0",
    "width": "auto",
    "height": "auto",
    "z-index": "2147483647",
    "transform": "none",
    "filter": "none",
    "opacity": "1",
    "visibility": "visible",
    "pointer-events": "auto",
    "background": "transparent",
    "color": "#1a1a1a",
    "font-size": "16px",
    "color-scheme": "light"
  };

  // Shadow-root styles, applied via adoptedStyleSheets (no <style> element).
  // Pixels only: no rem or em, so the page's root font size has no effect.
  var CSS = [
    "*, *::before, *::after {",
    "  box-sizing: border-box; margin: 0; padding: 0; color-scheme: light;",
    "}",
    ".fbw {",
    "  display: flex; flex-direction: column; align-items: flex-end;",
    "  font-family: Arial, Helvetica, sans-serif; font-size: 16px; line-height: 20px;",
    "  font-weight: 400; font-style: normal; letter-spacing: normal;",
    "  text-align: left; text-transform: none;",
    "  color: #1a1a1a; background: transparent; color-scheme: light;",
    "}",
    ".btn {",
    "  display: inline-block; height: 40px; padding: 0 16px; border: 0; border-radius: 4px;",
    "  background: #1a1a1a; color: #ffffff; font-family: Arial, Helvetica, sans-serif;",
    "  font-size: 16px; line-height: 20px; cursor: pointer; color-scheme: light;",
    "}",
    ".btn:focus-visible { outline: 2px solid #1a1a1a; outline-offset: 2px; }",
    ".btn:disabled { opacity: 0.6; cursor: default; }",
    ".panel {",
    "  width: 320px; margin-bottom: 8px; padding: 16px;",
    "  background: #ffffff; color: #1a1a1a; border: 1px solid #1a1a1a; border-radius: 8px;",
    "  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2); color-scheme: light;",
    "}",
    ".title { font-size: 16px; line-height: 20px; font-weight: 700; margin-bottom: 12px; }",
    ".ratings { display: flex; gap: 8px; margin-bottom: 12px; }",
    ".rate { flex: 1 1 0; height: 36px; }",
    ".rate[aria-pressed='true'] { outline: 2px solid #1a1a1a; outline-offset: 2px; }",
    ".group-label { display: block; font-size: 16px; line-height: 20px; margin-bottom: 8px; }",
    ".checks { display: flex; gap: 16px; margin-bottom: 12px; }",
    ".check {",
    "  display: flex; align-items: center; gap: 6px; cursor: pointer;",
    "  font-size: 16px; line-height: 20px; color: #1a1a1a; background: #ffffff;",
    "}",
    ".check input {",
    "  width: 16px; height: 16px; margin: 0; accent-color: #1a1a1a; color-scheme: light;",
    "}",
    ".field { display: block; margin-bottom: 12px; }",
    ".field-text { display: block; font-size: 16px; line-height: 20px; margin-bottom: 8px; }",
    ".field textarea {",
    "  display: block; width: 100%; height: 80px; padding: 8px;",
    "  border: 1px solid #1a1a1a; border-radius: 4px;",
    "  background: #ffffff; color: #1a1a1a; font-family: Arial, Helvetica, sans-serif;",
    "  font-size: 16px; line-height: 20px; color-scheme: light; resize: vertical;",
    "}",
    ".actions { display: flex; justify-content: flex-end; gap: 8px; }",
    ".thanks { font-size: 16px; line-height: 20px; }"
  ].join("\n");

  function setStyles(node, styles) {
    for (var name in styles) {
      if (Object.prototype.hasOwnProperty.call(styles, name)) {
        node.style.setProperty(name, styles[name], "important");
      }
    }
  }

  function show(node, visible) {
    node.style.setProperty("display", visible ? "block" : "none", "important");
  }

  function make(tag, className, text) {
    var node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (text !== undefined) {
      node.textContent = text;
    }
    return node;
  }

  function build() {
    var host = make("div");
    host.id = HOST_ID;
    setStyles(host, HOST_STYLES);

    // Open shadow root: page CSS cannot reach inside; page scripts can still
    // inspect it for debugging.
    var root = host.attachShadow({ mode: "open" });
    var sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    root.adoptedStyleSheets = [sheet];

    var state = { open: false, rating: null, sent: false };

    var wrap = make("div", "fbw");
    var panel = make("div", "panel");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-labelledby", "fbw-title");

    // Form section
    var form = make("div");
    var title = make("h2", "title", "How was your visit?");
    title.id = "fbw-title";

    var ratings = make("div", "ratings");
    var ratingButtons = [];
    for (var i = 1; i <= 5; i++) {
      var rb = make("button", "btn rate", String(i));
      rb.type = "button";
      rb.setAttribute("aria-pressed", "false");
      rb.setAttribute("data-value", String(i));
      rb.addEventListener("click", onRate);
      ratings.appendChild(rb);
      ratingButtons.push(rb);
    }

    var goodLabel = make("div", "group-label", "What was good?");
    var checks = make("div", "checks");
    var boxes = [];
    GOOD_OPTIONS.forEach(function (name) {
      var lab = make("label", "check");
      var box = make("input");
      box.type = "checkbox";
      box.value = name;
      lab.appendChild(box);
      lab.appendChild(make("span", null, name));
      checks.appendChild(lab);
      boxes.push(box);
    });

    var field = make("label", "field");
    field.appendChild(make("span", "field-text", "Comment"));
    var textarea = make("textarea");
    textarea.setAttribute("rows", "3");
    field.appendChild(textarea);

    var actions = make("div", "actions");
    var sendBtn = make("button", "btn", "Send");
    sendBtn.type = "button";
    var closeBtn = make("button", "btn", "Close");
    closeBtn.type = "button";
    actions.appendChild(sendBtn);
    actions.appendChild(closeBtn);

    form.appendChild(title);
    form.appendChild(ratings);
    form.appendChild(goodLabel);
    form.appendChild(checks);
    form.appendChild(field);
    form.appendChild(actions);

    // Thank-you section
    var thanks = make("div", "thanks", "Thank you");
    show(thanks, false);

    panel.appendChild(form);
    panel.appendChild(thanks);

    var trigger = make("button", "btn", "Give feedback");
    trigger.type = "button";
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-haspopup", "dialog");

    // Panel sits above the trigger inside the same column.
    wrap.appendChild(panel);
    wrap.appendChild(trigger);
    root.appendChild(wrap);
    document.documentElement.appendChild(host);

    show(panel, false);

    function onRate(event) {
      var value = Number(event.currentTarget.getAttribute("data-value"));
      state.rating = value;
      ratingButtons.forEach(function (b) {
        b.setAttribute("aria-pressed", String(Number(b.getAttribute("data-value")) === value));
      });
    }

    function resetForm() {
      state.rating = null;
      state.sent = false;
      ratingButtons.forEach(function (b) {
        b.setAttribute("aria-pressed", "false");
      });
      boxes.forEach(function (b) {
        b.checked = false;
      });
      textarea.value = "";
      sendBtn.disabled = false;
      show(form, true);
      show(thanks, false);
    }

    function openPanel() {
      if (state.sent) {
        resetForm();
      }
      show(panel, true);
      state.open = true;
      trigger.setAttribute("aria-expanded", "true");
      ratingButtons[0].focus();
    }

    function closePanel() {
      if (!state.open) {
        return;
      }
      show(panel, false);
      state.open = false;
      trigger.setAttribute("aria-expanded", "false");
      trigger.focus();
    }

    function send() {
      if (sendBtn.disabled) {
        return;
      }
      var good = boxes
        .filter(function (b) { return b.checked; })
        .map(function (b) { return b.value; });
      var payload = {
        rating: state.rating,
        good: good,
        comment: textarea.value
      };
      sendBtn.disabled = true;
      fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        mode: "cors",
        credentials: "omit"
      })
        .then(function (res) {
          if (!res.ok) {
            throw new Error("HTTP " + res.status);
          }
          state.sent = true;
          show(form, false);
          show(thanks, true);
        })
        .catch(function () {
          sendBtn.disabled = false;
        });
    }

    trigger.addEventListener("click", function () {
      if (state.open) {
        closePanel();
      } else {
        openPanel();
      }
    });
    sendBtn.addEventListener("click", send);
    closeBtn.addEventListener("click", closePanel);

    // Escape closes the panel from anywhere inside the widget.
    wrap.addEventListener("keydown", function (event) {
      if ((event.key === "Escape" || event.key === "Esc") && state.open) {
        event.preventDefault();
        closePanel();
      }
    });

    // Keep page keyboard shortcuts (S, /, etc.) from firing while the user
    // types in the widget. Stopping at the host, the root of the embed,
    // keeps these events out of the page's bubbling handlers.
    ["keydown", "keypress", "keyup"].forEach(function (type) {
      host.addEventListener(type, function (event) {
        event.stopPropagation();
      });
    });
  }

  // Wait for <body> before building, if the script runs in <head>.
  if (document.body) {
    build();
  } else {
    document.addEventListener("DOMContentLoaded", build, { once: true });
  }
})();
