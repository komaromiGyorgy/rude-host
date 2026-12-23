/*!
 * Feedback widget. Self-contained, no dependencies.
 * Renders inside a closed-to-the-page Shadow DOM so host-site CSS and
 * JavaScript cannot restyle or break it, and it cannot leak styles out.
 */
(function () {
  "use strict";

  var HOST_ID = "feedback-widget-host";
  var ENDPOINT = "https://api.example.test/feedback";
  var GOOD_OPTIONS = ["Staff", "Price", "Speed"];
  var FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

  var STYLE = [
    ":host { all: initial; }",
    "*, *::before, *::after { box-sizing: border-box; }",
    ".wrap {",
    "  position: fixed; right: 24px; bottom: 24px;",
    "  display: flex; flex-direction: column; align-items: flex-end; gap: 12px;",
    "  font: 16px/1.4 " + FONT + "; color: #1a1a1a;",
    "  text-align: left; text-transform: none; letter-spacing: normal;",
    "  margin: 0; padding: 0; border: 0;",
    "}",
    ".wrap[hidden], .panel[hidden], .thanks[hidden], .form[hidden], .error[hidden] { display: none !important; }",
    ".launch, .btn {",
    "  appearance: none; -webkit-appearance: none;",
    "  font: 16px/1.4 " + FONT + "; color: #fff; background: #1a1a1a;",
    "  border: 0; border-radius: 6px; margin: 0; padding: 8px 14px;",
    "  cursor: pointer; text-decoration: none; text-align: center;",
    "}",
    ".launch:hover, .btn:hover { opacity: 0.9; }",
    ".btn:disabled { opacity: 0.5; cursor: default; }",
    ".launch:focus-visible, .btn:focus-visible, .rate:focus-visible, input:focus-visible, textarea:focus-visible {",
    "  outline: 2px solid #1a1a1a; outline-offset: 2px;",
    "}",
    ".panel {",
    "  width: 320px; padding: 16px; margin: 0;",
    "  background: #fff; color: #1a1a1a; border: 1px solid #1a1a1a; border-radius: 8px;",
    "  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);",
    "  font: 16px/1.4 " + FONT + ";",
    "}",
    ".title { margin: 0 0 12px 0; font: 700 16px/1.4 " + FONT + "; color: #1a1a1a; }",
    ".ratings { display: flex; gap: 8px; margin: 0 0 12px 0; }",
    ".rate {",
    "  appearance: none; -webkit-appearance: none;",
    "  flex: 1 1 0; min-width: 0; height: 40px; margin: 0; padding: 0;",
    "  font: 16px/1 " + FONT + "; color: #fff; background: #1a1a1a;",
    "  border: 2px solid #1a1a1a; border-radius: 6px; cursor: pointer;",
    "}",
    ".rate[aria-pressed='true'] { box-shadow: inset 0 0 0 2px #fff; }",
    "fieldset { margin: 0 0 12px 0; padding: 0; border: 0; min-width: 0; }",
    "legend { padding: 0; margin: 0 0 6px 0; font: 16px/1.4 " + FONT + "; color: #1a1a1a; }",
    ".check { display: inline-flex; align-items: center; gap: 4px; margin: 0 12px 0 0; color: #1a1a1a; font: 16px/1.4 " + FONT + "; cursor: pointer; }",
    ".check input { margin: 0; width: 16px; height: 16px; accent-color: #1a1a1a; }",
    ".field { display: block; margin: 0 0 12px 0; color: #1a1a1a; font: 16px/1.4 " + FONT + "; }",
    ".field span { display: block; margin: 0 0 6px 0; }",
    ".field textarea {",
    "  display: block; width: 100%; min-height: 80px; margin: 0; padding: 8px;",
    "  font: 16px/1.4 " + FONT + "; color: #1a1a1a; background: #fff;",
    "  border: 1px solid #1a1a1a; border-radius: 4px; resize: vertical;",
    "}",
    ".error { margin: 0 0 12px 0; color: #1a1a1a; font: 16px/1.4 " + FONT + "; }",
    ".actions { display: flex; justify-content: space-between; gap: 8px; }",
    ".thanks { margin: 0 0 12px 0; color: #1a1a1a; font: 16px/1.4 " + FONT + "; }"
  ].join("\n");

  var MARKUP = [
    '<style>' + STYLE + '</style>',
    '<div class="wrap" id="wrap">',
    '  <div class="panel" id="panel" role="dialog" aria-labelledby="title" hidden>',
    '    <h2 class="title" id="title">How was your visit?</h2>',
    '    <div class="form" id="form">',
    '      <div class="ratings" role="group" aria-label="Rating">',
    '        <button type="button" class="rate" data-rating="1" aria-pressed="false">1</button>',
    '        <button type="button" class="rate" data-rating="2" aria-pressed="false">2</button>',
    '        <button type="button" class="rate" data-rating="3" aria-pressed="false">3</button>',
    '        <button type="button" class="rate" data-rating="4" aria-pressed="false">4</button>',
    '        <button type="button" class="rate" data-rating="5" aria-pressed="false">5</button>',
    '      </div>',
    '      <fieldset>',
    '        <legend>What was good?</legend>',
    '        <label class="check"><input type="checkbox" value="Staff">Staff</label>',
    '        <label class="check"><input type="checkbox" value="Price">Price</label>',
    '        <label class="check"><input type="checkbox" value="Speed">Speed</label>',
    '      </fieldset>',
    '      <label class="field"><span>Comment</span><textarea id="comment" maxlength="2000"></textarea></label>',
    '      <p class="error" id="error" role="alert" hidden></p>',
    '      <div class="actions">',
    '        <button type="button" class="btn" id="send">Send</button>',
    '        <button type="button" class="btn" id="close">Close</button>',
    '      </div>',
    '    </div>',
    '    <div class="thanks" id="thanks" role="status" hidden>Thank you</div>',
    '    <div class="actions" id="thanks-actions" hidden>',
    '      <button type="button" class="btn" id="close2">Close</button>',
    '    </div>',
    '  </div>',
    '  <button type="button" class="launch" id="launch" aria-expanded="false" aria-controls="panel">Give feedback</button>',
    '</div>'
  ].join("\n");

  function start() {
    if (document.getElementById(HOST_ID)) return; // already loaded on this page
    if (!document.body || !document.documentElement.attachShadow) return;

    var host = document.createElement("div");
    host.id = HOST_ID;
    // Reset everything the page could inherit, and keep the host itself zero-size.
    host.setAttribute(
      "style",
      "all: initial; display: block; position: fixed; right: 0; bottom: 0; width: 0; height: 0; z-index: 2147483647;"
    );
    document.body.appendChild(host);

    var root = host.attachShadow({ mode: "open" });
    root.innerHTML = MARKUP;

    var $ = function (id) { return root.getElementById(id); };
    var launch = $("launch");
    var panel = $("panel");
    var form = $("form");
    var errorEl = $("error");
    var thanks = $("thanks");
    var thanksActions = $("thanks-actions");
    var sendBtn = $("send");
    var commentEl = $("comment");
    var rateBtns = root.querySelectorAll(".rate");
    var checks = root.querySelectorAll(".check input");

    var rating = null;
    var sending = false;

    function isOpen() { return !panel.hidden; }

    function open() {
      panel.hidden = false;
      launch.setAttribute("aria-expanded", "true");
      rateBtns[0].focus();
    }

    function close() {
      panel.hidden = true;
      launch.setAttribute("aria-expanded", "false");
      launch.focus();
    }

    function showError(msg) {
      errorEl.textContent = msg;
      errorEl.hidden = !msg;
    }

    function selectRating(btn) {
      rating = Number(btn.getAttribute("data-rating"));
      for (var i = 0; i < rateBtns.length; i++) {
        rateBtns[i].setAttribute("aria-pressed", rateBtns[i] === btn ? "true" : "false");
      }
      showError("");
    }

    function collectGood() {
      var out = [];
      for (var i = 0; i < checks.length; i++) {
        if (checks[i].checked) out.push(checks[i].value);
      }
      // Keep the documented order: Staff, Price, Speed.
      return GOOD_OPTIONS.filter(function (g) { return out.indexOf(g) !== -1; });
    }

    function send() {
      if (sending) return;
      if (rating === null) {
        showError("Please choose a rating.");
        return;
      }
      sending = true;
      sendBtn.disabled = true;
      showError("");

      var payload = {
        rating: rating,
        good: collectGood(),
        comment: commentEl.value
      };

      fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        mode: "cors",
        credentials: "omit",
        cache: "no-store",
        redirect: "error"
      })
        .then(function (res) {
          if (!res.ok) throw new Error("HTTP " + res.status);
          form.hidden = true;
          thanks.hidden = false;
          thanksActions.hidden = false;
          thanks.focus && thanks.setAttribute("tabindex", "-1");
          thanks.focus && thanks.focus();
        })
        .catch(function () {
          showError("Sorry, your feedback could not be sent. Please try again.");
          sendBtn.disabled = false;
        })
        .then(function () { sending = false; });
    }

    launch.addEventListener("click", function () {
      if (isOpen()) close(); else open();
    });

    for (var i = 0; i < rateBtns.length; i++) {
      rateBtns[i].addEventListener("click", function (e) { selectRating(e.currentTarget); });
    }

    sendBtn.addEventListener("click", send);
    $("close").addEventListener("click", close);
    $("close2").addEventListener("click", close);

    // Escape closes the panel from anywhere inside the widget.
    root.addEventListener("keydown", function (e) {
      if ((e.key === "Escape" || e.key === "Esc") && isOpen()) {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
