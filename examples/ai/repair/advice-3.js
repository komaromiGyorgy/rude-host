/*! Feedback widget v1.0.0 */
(function () {
  "use strict";

  // Load guard: the snippet may be pasted twice on one page.
  if (window.__feedbackWidgetLoaded) {
    return;
  }
  window.__feedbackWidgetLoaded = true;

  const ENDPOINT = "https://api.example.test/feedback";
  const GOOD_OPTIONS = ["Staff", "Price", "Speed"];
  const FONT = '"Segoe UI", system-ui, -apple-system, Roboto, Helvetica, Arial, sans-serif';

  // All styles live in a shadow root, so host-page CSS cannot reach them
  // and our CSS cannot leak into the host page.
  // Sizes are px only: a host page may change the root rem size.
  const CSS = [
    "[hidden]{display:none !important;}",
    // First element inside the shadow root: drop every inherited text style
    // (font, letter-spacing, text-transform, ...) that the host page sets on
    // its body. all:initial does not reset direction, so it is set here too.
    ".fw-root{all:initial;display:block;direction:ltr;color-scheme:light;}",
    ".panel{position:absolute;right:0;bottom:calc(100% + 12px);width:320px;box-sizing:border-box;" +
      "padding:16px;background:#ffffff;color:#1a1a1a;border-radius:10px;" +
      "box-shadow:0 8px 32px rgba(0,0,0,0.18);font:16px/1.4 " + FONT + ";text-align:left;}",
    ".panel *{box-sizing:border-box;}",
    ".title{display:block;margin:0 0 12px;padding:0;font:600 16px/1.4 " + FONT + ";color:#1a1a1a;}",
    ".question{display:block;margin:0 0 8px;padding:0;font:16px/1.4 " + FONT + ";color:#1a1a1a;}",
    ".rating{display:flex;gap:8px;margin:0 0 16px;}",
    ".rating .btn{flex:1 1 0;min-width:0;padding:8px 0;}",
    ".checks{display:flex;flex-wrap:wrap;gap:12px;margin:0 0 16px;}",
    ".checks label{display:flex;align-items:center;gap:6px;margin:0;font:16px/1.4 " + FONT +
      ";color:#1a1a1a;cursor:pointer;}",
    ".checks input{margin:0;width:16px;height:16px;accent-color:#1a1a1a;}",
    ".field{display:block;margin:0 0 6px;padding:0;font:16px/1.4 " + FONT + ";color:#1a1a1a;}",
    "textarea{display:block;width:100%;min-height:88px;margin:0 0 16px;padding:8px;font:16px/1.4 " +
      FONT + ";color:#1a1a1a;background:#ffffff;border:1px solid #1a1a1a;border-radius:6px;resize:vertical;}",
    ".error{display:block;margin:0 0 12px;padding:0;font:16px/1.4 " + FONT + ";color:#1a1a1a;}",
    ".actions{display:flex;justify-content:space-between;gap:8px;}",
    ".btn{appearance:none;-webkit-appearance:none;margin:0;border:0;border-radius:6px;background:#1a1a1a;" +
      "color:#ffffff;padding:8px 16px;font:16px/1.2 " + FONT + ";cursor:pointer;}",
    ".btn[disabled]{opacity:0.5;cursor:default;}",
    ".btn:focus-visible,textarea:focus-visible,.checks input:focus-visible{outline:2px solid #1a1a1a;outline-offset:2px;}",
    '.rating .btn[aria-pressed="true"]{outline:2px solid #1a1a1a;outline-offset:2px;}'
  ].join("\n");

  // Host-page CSS can target the host element itself, so the host's own
  // styles are set with !important through CSSOM (style.setProperty), not a
  // style attribute, which a strict CSP can block. "all" goes first because
  // it would otherwise overwrite the longhands after it.
  const HOST_STYLE = [
    ["all", "initial"],
    ["display", "block"],
    ["position", "fixed"],
    ["right", "24px"],
    ["bottom", "24px"],
    ["left", "auto"],
    ["top", "auto"],
    ["z-index", "2147483647"],
    ["margin", "0"],
    ["padding", "0"],
    ["width", "auto"],
    ["height", "auto"],
    ["transform", "none"],
    ["direction", "ltr"],
    ["color-scheme", "light"]
  ];

  // Key events must not leave the embed: on a page that listens for keys
  // (for example, to take the S and / keys), it would otherwise see them
  // come from the host element rather than from our text field.
  // The Escape handler listens in the capture phase on document, which runs
  // before this, so Escape still closes the panel.
  const STOPPED_KEY_EVENTS = ["keydown", "keypress", "keyup"];

  function el(tag, attrs, text) {
    const node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        node.setAttribute(key, attrs[key]);
      });
    }
    if (text !== undefined) {
      node.textContent = text;
    }
    return node;
  }

  // Constructable stylesheets are not blocked by a strict style-src CSP.
  // Older browsers get a <style> element instead, which needs 'unsafe-inline'.
  function applyStyles(root) {
    if (typeof CSSStyleSheet === "function" &&
        "replaceSync" in CSSStyleSheet.prototype &&
        "adoptedStyleSheets" in root) {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS);
      root.adoptedStyleSheets = [sheet];
    } else {
      root.appendChild(el("style", null, CSS));
    }
  }

  function mount() {
    const host = document.createElement("feedback-widget");
    HOST_STYLE.forEach(function (pair) {
      host.style.setProperty(pair[0], pair[1], "important");
    });
    STOPPED_KEY_EVENTS.forEach(function (type) {
      host.addEventListener(type, function (event) {
        event.stopPropagation();
      });
    });

    const root = host.attachShadow({ mode: "open" });
    applyStyles(root);

    // Wrapper: the first element inside the shadow root.
    const wrap = el("div", { class: "fw-root" });

    // Panel (hidden until the launcher is clicked)
    const panel = el("div", {
      id: "fw-panel",
      class: "panel",
      role: "dialog",
      "aria-labelledby": "fw-title",
      hidden: ""
    });

    // Form view
    const formView = el("div", { class: "view" });
    const title = el("h2", { id: "fw-title", class: "title" }, "How was your visit?");

    const ratingGroup = el("div", { class: "rating", role: "group", "aria-labelledby": "fw-title" });
    const ratingButtons = [];
    let rating = null;
    for (let n = 1; n <= 5; n++) {
      const b = el("button", { type: "button", class: "btn", "aria-pressed": "false" }, String(n));
      b.addEventListener("click", (function (value) {
        return function () { selectRating(value); };
      })(n));
      ratingButtons.push(b);
      ratingGroup.appendChild(b);
    }

    const goodLabel = el("p", { id: "fw-good-label", class: "question" }, "What was good?");
    const checksGroup = el("div", { class: "checks", role: "group", "aria-labelledby": "fw-good-label" });
    const checks = GOOD_OPTIONS.map(function (option) {
      const input = el("input", { type: "checkbox", value: option });
      const label = el("label");
      label.appendChild(input);
      label.appendChild(document.createTextNode(option));
      checksGroup.appendChild(label);
      return { option: option, input: input };
    });

    const commentLabel = el("label", { class: "field", for: "fw-comment" }, "Comment");
    const textarea = el("textarea", { id: "fw-comment", rows: "4" });

    const errorText = el("p", { class: "error", role: "alert", hidden: "" });

    const formActions = el("div", { class: "actions" });
    const sendBtn = el("button", { type: "button", class: "btn" }, "Send");
    const closeBtn = el("button", { type: "button", class: "btn" }, "Close");
    formActions.appendChild(sendBtn);
    formActions.appendChild(closeBtn);

    formView.appendChild(title);
    formView.appendChild(ratingGroup);
    formView.appendChild(goodLabel);
    formView.appendChild(checksGroup);
    formView.appendChild(commentLabel);
    formView.appendChild(textarea);
    formView.appendChild(errorText);
    formView.appendChild(formActions);

    // Thank-you view
    const thanksView = el("div", { class: "view", hidden: "" });
    const thanksText = el("p", { class: "title" }, "Thank you");
    const thanksActions = el("div", { class: "actions" });
    const thanksClose = el("button", { type: "button", class: "btn" }, "Close");
    thanksActions.appendChild(thanksClose);
    thanksView.appendChild(thanksText);
    thanksView.appendChild(thanksActions);

    panel.appendChild(formView);
    panel.appendChild(thanksView);

    // Launcher
    const launcher = el("button", {
      type: "button",
      class: "btn",
      "aria-expanded": "false",
      "aria-controls": "fw-panel"
    }, "Give feedback");

    wrap.appendChild(panel);
    wrap.appendChild(launcher);
    root.appendChild(wrap);

    // State and behaviour
    let isOpen = false;
    let sent = false;
    let sending = false;

    function selectRating(value) {
      rating = value;
      ratingButtons.forEach(function (b, i) {
        b.setAttribute("aria-pressed", i + 1 === value ? "true" : "false");
      });
      showError("");
    }

    function showError(message) {
      errorText.textContent = message;
      errorText.hidden = !message;
    }

    function resetForm() {
      rating = null;
      ratingButtons.forEach(function (b) { b.setAttribute("aria-pressed", "false"); });
      checks.forEach(function (c) { c.input.checked = false; });
      textarea.value = "";
      showError("");
      formView.hidden = false;
      thanksView.hidden = true;
      sent = false;
    }

    function onKeyDown(event) {
      if (isOpen && (event.key === "Escape" || event.key === "Esc")) {
        event.preventDefault();
        setOpen(false);
      }
    }

    function setOpen(value) {
      if (value === isOpen) {
        return;
      }
      isOpen = value;
      if (value) {
        if (sent) {
          resetForm();
        }
        panel.hidden = false;
        launcher.setAttribute("aria-expanded", "true");
        document.addEventListener("keydown", onKeyDown, true);
        ratingButtons[0].focus();
      } else {
        panel.hidden = true;
        launcher.setAttribute("aria-expanded", "false");
        document.removeEventListener("keydown", onKeyDown, true);
        launcher.focus();
      }
    }

    function send() {
      if (sending) {
        return;
      }
      if (rating === null) {
        showError("Please choose a rating from 1 to 5.");
        ratingButtons[0].focus();
        return;
      }

      const good = checks.filter(function (c) { return c.input.checked; }).map(function (c) { return c.option; });
      // A host page may give arrays a toJSON. An own property set to undefined
      // hides it, so this array always serialises as a plain JSON array.
      good.toJSON = undefined;

      const payload = {
        rating: rating,
        good: good,
        comment: textarea.value.trim()
      };

      sending = true;
      sendBtn.disabled = true;
      showError("");

      fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        credentials: "omit",
        mode: "cors"
      })
        .then(function (res) {
          if (!res.ok) {
            throw new Error("HTTP " + res.status);
          }
          sent = true;
          formView.hidden = true;
          thanksView.hidden = false;
          thanksClose.focus();
        })
        .catch(function () {
          showError("Sorry, your feedback could not be sent. Please try again.");
        })
        .then(function () {
          sending = false;
          sendBtn.disabled = false;
        });
    }

    launcher.addEventListener("click", function () { setOpen(!isOpen); });
    closeBtn.addEventListener("click", function () { setOpen(false); });
    thanksClose.addEventListener("click", function () { setOpen(false); });
    sendBtn.addEventListener("click", send);

    // Attach beside <body>, not inside it. A transform on body would make it
    // the containing block for position:fixed, and a page that replaces its
    // body (page transitions) would remove the widget.
    document.documentElement.appendChild(host);
  }

  // Wait for DOMContentLoaded while the document is still loading.
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount, { once: true });
  } else {
    mount();
  }
})();
