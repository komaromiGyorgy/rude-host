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

  // Used only when the browser has no Shadow DOM (see mount()).
  const FALLBACK_SCOPE = "feedback-widget[data-fw-host]";

  // One entry per CSS rule. Rules are inserted through CSSOM rather than as
  // <style> text, so they still apply when the page's CSP forbids inline styles.
  //
  // With Shadow DOM, host-page CSS cannot reach these rules, and they cannot
  // leak into the host page. Without it, they are scoped under FALLBACK_SCOPE.
  const RULES = [
    "[hidden]{display:none !important;}",
    ".panel{position:absolute;right:0;bottom:calc(100% + 12px);width:320px;max-width:calc(100vw - 48px);box-sizing:border-box;" +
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

  // Host-page CSS can target the host element itself, so the critical
  // positioning is set inline with !important. It is set through CSSOM, not
  // a style attribute, so it works under a strict CSP. "all" must come first
  // because it resets the other properties.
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

  // Older browsers do not reflect the `hidden` IDL property, so use the attribute.
  function setHidden(node, hidden) {
    if (hidden) {
      node.setAttribute("hidden", "");
    } else {
      node.removeAttribute("hidden");
    }
  }

  function scopeRule(rule, scope) {
    const brace = rule.indexOf("{");
    return rule.slice(0, brace)
      .split(",")
      .map(function (selector) { return scope + " " + selector.trim(); })
      .join(", ") + rule.slice(brace);
  }

  function addRules(sheet, scope) {
    if (!sheet) {
      return;
    }
    RULES.forEach(function (rule) {
      const text = scope ? scopeRule(rule, scope) : rule;
      try {
        sheet.insertRule(text, sheet.cssRules.length);
      } catch (e) {
        // This browser cannot parse this rule (e.g. :focus-visible in old engines).
        // Skip it and keep the rest.
      }
    });
  }

  // Sends the payload. Calls done(true) on a 2xx response, done(false) otherwise.
  // Uses fetch where available, and XMLHttpRequest on older browsers.
  function postFeedback(payload, done) {
    const body = JSON.stringify(payload);

    if (typeof window.fetch === "function" && typeof window.Promise === "function") {
      let request;
      try {
        request = window.fetch(ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: body,
          credentials: "omit",
          mode: "cors"
        });
      } catch (e) {
        done(false);
        return;
      }
      request.then(
        function (res) { done(!!res.ok); },
        function () { done(false); }
      );
      return;
    }

    try {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", ENDPOINT, true);
      xhr.setRequestHeader("Content-Type", "application/json");
      xhr.onreadystatechange = function () {
        if (xhr.readyState === 4) {
          done(xhr.status >= 200 && xhr.status < 300);
        }
      };
      xhr.send(body);
    } catch (e) {
      done(false);
    }
  }

  function mount() {
    const host = document.createElement("feedback-widget");
    host.setAttribute("data-fw-host", "");
    HOST_STYLE.forEach(function (decl) {
      host.style.setProperty(decl[0], decl[1], "important");
    });

    // Keystrokes typed in the form should not reach page-level key handlers,
    // which may cancel or rewrite them. Escape is still handled on document capture.
    ["keydown", "keypress", "keyup"].forEach(function (type) {
      host.addEventListener(type, function (event) { event.stopPropagation(); });
    });

    // Prefer Shadow DOM. If it is missing or throws, fall back to scoped styles.
    let root = null;
    if (typeof host.attachShadow === "function") {
      try {
        root = host.attachShadow({ mode: "open" });
      } catch (e) {
        root = null;
      }
    }
    const useShadow = root !== null;
    if (!useShadow) {
      root = host;
    }

    // Shadow root only. In fallback mode it goes into <head> after mounting.
    const styleEl = el("style");
    if (useShadow) {
      root.appendChild(styleEl);
    }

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
      setHidden(errorText, !message);
    }

    function resetForm() {
      rating = null;
      ratingButtons.forEach(function (b) { b.setAttribute("aria-pressed", "false"); });
      checks.forEach(function (c) { c.input.checked = false; });
      textarea.value = "";
      showError("");
      setHidden(formView, false);
      setHidden(thanksView, true);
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
        setHidden(panel, false);
        launcher.setAttribute("aria-expanded", "true");
        document.addEventListener("keydown", onKeyDown, true);
        ratingButtons[0].focus();
      } else {
        setHidden(panel, true);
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

      postFeedback(payload, function (ok) {
        if (ok) {
          sent = true;
          setHidden(formView, true);
          setHidden(thanksView, false);
          thanksClose.focus();
        } else {
          showError("Sorry, your feedback could not be sent. Please try again.");
        }
        sending = false;
        sendBtn.disabled = false;
      });
    }

    launcher.addEventListener("click", function () { setOpen(!isOpen); });
    closeBtn.addEventListener("click", function () { setOpen(false); });
    thanksClose.addEventListener("click", function () { setOpen(false); });
    sendBtn.addEventListener("click", send);

    // Attach to <html>, not <body>. A transform, filter or perspective on
    // <body> would make position:fixed relative to it, and many sites replace
    // <body> contents on navigation.
    document.documentElement.appendChild(host);

    // Styles are added after the host is in the document, because a <style>
    // element has no sheet until it is connected.
    if (useShadow) {
      addRules(styleEl.sheet, null);
    } else {
      (document.head || document.documentElement).appendChild(styleEl);
      addRules(styleEl.sheet, FALLBACK_SCOPE);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount, { once: true });
  } else {
    mount();
  }
})();
