/*! Feedback widget v1.0.0 */
(function () {
  "use strict";

  // Load guard: the snippet may be pasted twice on one page.
  if (window.__feedbackWidgetLoaded) {
    return;
  }
  window.__feedbackWidgetLoaded = true;

  // Without Shadow DOM the styles would leak into the host page, and without
  // fetch the widget cannot send anything. In that case do nothing at all.
  if (
    !document.documentElement ||
    typeof document.documentElement.attachShadow !== "function" ||
    typeof window.fetch !== "function"
  ) {
    return;
  }

  const ENDPOINT = "https://api.example.test/feedback";
  const GOOD_OPTIONS = ["Staff", "Price", "Speed"];
  const FONT = '"Segoe UI", system-ui, -apple-system, Roboto, Helvetica, Arial, sans-serif';

  // All styles live in a shadow root, so host-page CSS cannot reach them
  // and our CSS cannot leak into the host page.
  //
  // Each entry is one complete rule. Rules are added with CSSOM insertRule,
  // not as <style> text, so they still apply where a strict style-src CSP
  // forbids inline styles.
  const RULES = [
    "[hidden]{display:none !important;}",
    ".panel{position:absolute;right:0;bottom:calc(100% + 12px);width:320px;box-sizing:border-box;" +
      "max-width:calc(100vw - 48px);max-height:calc(100vh - 120px);overflow:auto;" +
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
  ];

  // Used only if the browser rejects the :focus-visible rule above.
  const FOCUS_FALLBACK =
    ".btn:focus,textarea:focus,.checks input:focus{outline:2px solid #1a1a1a;outline-offset:2px;}";

  // Host-page CSS can target the host element itself, so the critical
  // positioning is set inline with !important. It is set through CSSOM
  // (style.setProperty), not a style attribute, so CSP cannot block it.
  // "all" must come first, because it resets every longhand.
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
    ["transform", "none"]
  ];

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

  function addRules(sheet) {
    if (!sheet) {
      return;
    }
    let focusFallback = false;
    RULES.forEach(function (rule) {
      try {
        sheet.insertRule(rule, sheet.cssRules.length);
      } catch (e) {
        // An old browser rejected this rule (for example, :focus-visible).
        // Skip it, so the rest still applies.
        if (rule.indexOf(":focus-visible") !== -1) {
          focusFallback = true;
        }
      }
    });
    if (focusFallback) {
      try {
        sheet.insertRule(FOCUS_FALLBACK, sheet.cssRules.length);
      } catch (e) {
        // Nothing more to do.
      }
    }
  }

  function mount() {
    const host = document.createElement("feedback-widget");
    HOST_STYLE.forEach(function (decl) {
      host.style.setProperty(decl[0], decl[1], "important");
    });

    const root = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    root.appendChild(style);
    addRules(style.sheet);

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

    root.appendChild(panel);
    root.appendChild(launcher);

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

      const payload = {
        rating: rating,
        good: checks.filter(function (c) { return c.input.checked; }).map(function (c) { return c.option; }),
        comment: textarea.value.trim()
      };

      sending = true;
      sendBtn.disabled = true;
      showError("");

      // The executor form turns a synchronous throw from fetch (for example,
      // from a page's fetch wrapper) into a rejection, so the button is re-enabled.
      new Promise(function (resolve) {
        resolve(fetch(ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          credentials: "omit",
          mode: "cors"
        }));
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

    // Attached to <html>, not <body>. Pages often put transform or filter on
    // body, which would break position:fixed, or replace body's contents,
    // which would remove the widget.
    document.documentElement.appendChild(host);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount, { once: true });
  } else {
    mount();
  }
})();
