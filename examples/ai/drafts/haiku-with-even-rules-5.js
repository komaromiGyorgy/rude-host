/*
 * Feedback widget. Embed with:
 *   <script src="https://cdn.example.test/widget.js"></script>
 *
 * Design notes:
 * - The UI lives in an open shadow root under a custom element, so host page
 *   CSS cannot reach it. Inherited properties still cross the shadow boundary,
 *   so the root element resets them with all: initial.
 * - The custom element carries inline !important styles, so page rules such as
 *   "hide empty elements" or "* { max-width: ... }" cannot affect its box.
 * - direction is not reset by "all", so it is set explicitly.
 * - The embed is attached beside <body> on <html>, and re-attached if removed,
 *   so page transitions that replace <body> do not remove it.
 * - Arrays are built with plain loops, and toJSON is cleared before
 *   serialising, so pages that patch Array.prototype cannot change the payload.
 * - The file is plain ASCII, so the charset of the host page does not matter.
 */
(function () {
  "use strict";

  // The snippet may be pasted twice on one page. Only the first copy runs.
  if (window.__feedbackWidgetLoaded) {
    return;
  }
  window.__feedbackWidgetLoaded = true;

  var API_URL = "https://api.example.test/feedback";
  var HOST_TAG = "feedback-widget-embed";
  var REASONS = ["Staff", "Price", "Speed"];

  // Host styles are inline and !important so page CSS cannot override them.
  // "all" comes first, so the longhands below override it.
  var HOST_STYLE =
    "all: initial !important;" +
    "display: block !important;" +
    "position: fixed !important;" +
    "top: auto !important;" +
    "left: auto !important;" +
    "right: 24px !important;" +
    "bottom: 24px !important;" +
    "width: auto !important;" +
    "height: auto !important;" +
    "min-width: 0 !important;" +
    "min-height: 0 !important;" +
    "max-width: none !important;" +
    "max-height: none !important;" +
    "margin: 0 !important;" +
    "padding: 0 !important;" +
    "border: 0 !important;" +
    "box-sizing: content-box !important;" +
    "z-index: 2147483647 !important;" +
    "direction: ltr !important;" +
    "visibility: visible !important;" +
    "opacity: 1 !important;" +
    "pointer-events: auto !important;" +
    "transform: none !important;" +
    "float: none !important;" +
    "overflow: visible !important;" +
    "clip: auto !important;" +
    "clip-path: none !important;" +
    "filter: none !important;" +
    "line-height: normal !important;";

  // Root of the shadow tree. It is the first element there and resets all
  // inherited text styles from the host page, including direction.
  var ROOT_STYLE =
    "all: initial;" +
    "display: flex;" +
    "flex-direction: column;" +
    "align-items: flex-end;" +
    "direction: ltr;" +
    "unicode-bidi: normal;" +
    "font-family: Arial, Helvetica, sans-serif;" +
    "font-size: 16px;" +
    "font-weight: 400;" +
    "font-style: normal;" +
    "font-variant: normal;" +
    "line-height: 1.4;" +
    "letter-spacing: normal;" +
    "word-spacing: normal;" +
    "text-transform: none;" +
    "text-indent: 0;" +
    "text-align: left;" +
    "text-shadow: none;" +
    "white-space: normal;" +
    "color: #1a1a1a;" +
    "visibility: visible;";

  var CSS =
    ".btn{all:initial;display:inline-block;box-sizing:border-box;margin:0;padding:8px 14px;" +
    "border:0;border-radius:6px;background:#1a1a1a;color:#ffffff;" +
    "font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:400;font-style:normal;" +
    "line-height:1.2;letter-spacing:normal;text-transform:none;text-align:center;" +
    "direction:ltr;cursor:pointer;}" +
    ".btn:focus-visible{outline:2px solid #1a1a1a;outline-offset:2px;}" +
    ".btn:disabled{opacity:0.6;cursor:default;}" +
    ".launcher{padding:12px 18px;border-radius:24px;box-shadow:0 2px 8px rgba(0,0,0,0.25);}" +
    ".panel{display:none;box-sizing:border-box;width:320px;margin:0 0 12px 0;padding:16px;" +
    "flex-direction:column;gap:12px;background:#ffffff;color:#1a1a1a;" +
    "border:1px solid #1a1a1a;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,0.2);" +
    "font-size:16px;text-align:left;}" +
    ".panel.open{display:flex;}" +
    ".title,.label{margin:0;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:700;" +
    "line-height:1.4;color:#1a1a1a;}" +
    ".fields{display:flex;flex-direction:column;gap:12px;margin:0;}" +
    ".row{display:flex;gap:8px;margin:0;}" +
    ".rate{width:44px;height:44px;padding:0;}" +
    ".rate[aria-pressed='true']{outline:2px solid #1a1a1a;outline-offset:2px;}" +
    ".checks{display:flex;flex-direction:column;gap:6px;margin:0;}" +
    ".check{display:flex;align-items:center;gap:8px;margin:0;font-size:16px;color:#1a1a1a;cursor:pointer;}" +
    ".check input{margin:0;width:16px;height:16px;accent-color:#1a1a1a;}" +
    ".field{display:flex;flex-direction:column;gap:6px;margin:0;font-size:16px;color:#1a1a1a;}" +
    ".text{box-sizing:border-box;display:block;width:100%;min-height:80px;margin:0;padding:8px;" +
    "font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.4;color:#1a1a1a;" +
    "background:#ffffff;border:1px solid #1a1a1a;border-radius:4px;resize:vertical;" +
    "direction:ltr;text-align:left;text-transform:none;letter-spacing:normal;}" +
    ".msg{margin:0;font-size:16px;color:#1a1a1a;}" +
    ".actions{display:flex;justify-content:flex-end;gap:8px;margin:0;}" +
    ".hide{display:none !important;}";

  function makeEl(tag, className, text) {
    var node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (text !== undefined) {
      node.textContent = text;
    }
    return node;
  }

  // ---- Build the DOM ----

  var host = document.createElement(HOST_TAG);
  host.setAttribute("style", HOST_STYLE);
  var shadow = host.attachShadow({ mode: "open" });

  var root = makeEl("div");
  root.setAttribute("style", ROOT_STYLE);
  shadow.appendChild(root);

  var style = makeEl("style");
  style.textContent = CSS;
  shadow.appendChild(style);

  var launcher = makeEl("button", "btn launcher", "Give feedback");
  launcher.type = "button";
  launcher.setAttribute("aria-haspopup", "dialog");
  launcher.setAttribute("aria-expanded", "false");

  var panel = makeEl("div", "panel");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "How was your visit?");

  var title = makeEl("h2", "title", "How was your visit?");

  var fields = makeEl("div", "fields");

  // Rating buttons 1 to 5.
  var ratingRow = makeEl("div", "row");
  var rateButtons = [];
  var rating = 0;
  for (var i = 1; i <= 5; i++) {
    var rateBtn = makeEl("button", "btn rate", String(i));
    rateBtn.type = "button";
    rateBtn.setAttribute("aria-pressed", "false");
    rateBtn.addEventListener("click", makeRateHandler(i));
    rateButtons[rateButtons.length] = rateBtn;
    ratingRow.appendChild(rateBtn);
  }

  // "What was good?" checkboxes.
  var goodLabel = makeEl("div", "label", "What was good?");
  var checks = makeEl("div", "checks");
  var checkboxes = [];
  for (var j = 0; j < REASONS.length; j++) {
    var checkLabel = makeEl("label", "check");
    var checkbox = makeEl("input");
    checkbox.type = "checkbox";
    checkbox.value = REASONS[j];
    checkLabel.appendChild(checkbox);
    checkLabel.appendChild(makeEl("span", "", REASONS[j]));
    checks.appendChild(checkLabel);
    checkboxes[checkboxes.length] = checkbox;
  }

  // Comment text box, labelled "Comment".
  var COMMENT_ID = "fb-comment-field";
  var commentLabel = makeEl("label", "label", "Comment");
  commentLabel.htmlFor = COMMENT_ID;
  var textarea = makeEl("textarea", "text");
  textarea.id = COMMENT_ID;
  textarea.setAttribute("rows", "4");
  var commentField = makeEl("div", "field");
  commentField.appendChild(commentLabel);
  commentField.appendChild(textarea);

  var errorMsg = makeEl("div", "msg");
  errorMsg.setAttribute("aria-live", "polite");

  fields.appendChild(ratingRow);
  fields.appendChild(goodLabel);
  fields.appendChild(checks);
  fields.appendChild(commentField);
  fields.appendChild(errorMsg);

  var thanks = makeEl("div", "msg hide", "Thank you");

  var actions = makeEl("div", "actions");
  var sendBtn = makeEl("button", "btn", "Send");
  sendBtn.type = "button";
  var closeBtn = makeEl("button", "btn", "Close");
  closeBtn.type = "button";
  actions.appendChild(sendBtn);
  actions.appendChild(closeBtn);

  panel.appendChild(title);
  panel.appendChild(fields);
  panel.appendChild(thanks);
  panel.appendChild(actions);

  root.appendChild(panel);
  root.appendChild(launcher);

  // ---- State and behaviour ----

  var isOpen = false;
  var sending = false;

  function makeRateHandler(value) {
    return function () {
      setRating(value);
    };
  }

  function setRating(value) {
    rating = value;
    for (var k = 0; k < rateButtons.length; k++) {
      rateButtons[k].setAttribute("aria-pressed", String(k + 1 === value));
    }
  }

  function showError(message) {
    errorMsg.textContent = message;
  }

  function resetForm() {
    setRating(0);
    for (var k = 0; k < checkboxes.length; k++) {
      checkboxes[k].checked = false;
    }
    textarea.value = "";
    showError("");
    fields.classList.remove("hide");
    thanks.classList.add("hide");
    sendBtn.classList.remove("hide");
    sendBtn.disabled = false;
  }

  function openPanel() {
    if (isOpen) {
      return;
    }
    resetForm();
    isOpen = true;
    panel.classList.add("open");
    launcher.setAttribute("aria-expanded", "true");
    rateButtons[0].focus();
  }

  function closePanel() {
    if (!isOpen) {
      return;
    }
    isOpen = false;
    panel.classList.remove("open");
    launcher.setAttribute("aria-expanded", "false");
    launcher.focus();
  }

  // Build the body with no reliance on Array methods. Clear toJSON on the
  // array so a page-defined Array.prototype.toJSON cannot change the output.
  function buildBody() {
    var good = [];
    for (var k = 0; k < checkboxes.length; k++) {
      if (checkboxes[k].checked) {
        good[good.length] = REASONS[k];
      }
    }
    good.toJSON = undefined;
    return JSON.stringify({
      rating: rating,
      good: good,
      comment: textarea.value
    });
  }

  function send() {
    if (sending) {
      return;
    }
    if (rating < 1) {
      showError("Please choose a rating.");
      return;
    }
    showError("");
    sending = true;
    sendBtn.disabled = true;

    Promise.resolve()
      .then(function () {
        return fetch(API_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: buildBody(),
          credentials: "omit"
        });
      })
      .then(function (res) {
        if (!res.ok) {
          throw new Error("HTTP " + res.status);
        }
        fields.classList.add("hide");
        thanks.classList.remove("hide");
        sendBtn.classList.add("hide");
      })
      .catch(function () {
        showError("Could not send. Please try again.");
      })
      .then(function () {
        sending = false;
        sendBtn.disabled = false;
      });
  }

  launcher.addEventListener("click", function () {
    if (isOpen) {
      closePanel();
    } else {
      openPanel();
    }
  });
  closeBtn.addEventListener("click", closePanel);
  sendBtn.addEventListener("click", send);

  // Escape closes the panel. Capture phase, so page handlers cannot block it.
  document.addEventListener(
    "keydown",
    function (event) {
      if (isOpen && (event.key === "Escape" || event.key === "Esc")) {
        event.preventDefault();
        closePanel();
      }
    },
    true
  );

  // ---- Attachment ----
  // Mount beside <body> on <html>. Re-mount if the host is removed, or if
  // <html> itself is replaced.

  var watchedRoot = null;
  var rootWatcher = new MutationObserver(guardMount);
  var documentWatcher = new MutationObserver(guardMount);

  function guardMount() {
    var docEl = document.documentElement;
    if (!docEl) {
      return;
    }
    if (host.parentNode !== docEl || !host.isConnected) {
      docEl.appendChild(host);
    }
    if (watchedRoot !== docEl) {
      watchedRoot = docEl;
      rootWatcher.disconnect();
      rootWatcher.observe(docEl, { childList: true });
    }
  }

  documentWatcher.observe(document, { childList: true });
  guardMount();
})();
