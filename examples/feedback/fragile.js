// A first attempt. It works in its own demo.
var rating = 0

var styles = document.createElement('style')
styles.textContent = `
  button { font-size: 1rem; line-height: 1.5rem; padding: 0.5rem 1rem; background: #1a1a1a; color: #fff; border: 0; border-radius: 0.4rem; cursor: pointer; }
  #feedback-open { position: fixed; right: 24px; bottom: 24px; }
  #feedback-panel { position: fixed; right: 24px; bottom: 5.5rem; width: 320px; box-sizing: border-box; padding: 1.25rem; background: #fff; color: #1a1a1a; border: 1px solid #ccc; font-size: 1rem; }
  #feedback-panel[hidden] { display: none; }
  #feedback-panel h2 { font-size: 1.1rem; margin: 0 0 0.75rem; }
  #feedback-panel p { margin: 0 0 0.25rem; }
  #feedback-panel textarea { display: block; width: 100%; box-sizing: border-box; margin: 0 0 0.75rem; font-size: 1rem; }
  .feedback-row { display: flex; gap: 0.5rem; margin-bottom: 0.75rem; }
  .feedback-row button[aria-pressed="true"] { outline: 3px solid #1a1a1a; outline-offset: 2px; }
`
document.head.appendChild(styles)

var widget = document.createElement('div')
widget.innerHTML = `
  <div id="feedback-panel" role="dialog" aria-labelledby="feedback-title" hidden>
    <h2 id="feedback-title">How was your visit?</h2>
    <div class="feedback-row">${Array.from({ length: 5 }, (_, i) => `<button type="button" aria-pressed="false" data-rating="${i + 1}">${i + 1}</button>`).join('')}</div>
    <p>What was good?</p>
    <div class="feedback-row">
      <label><input type="checkbox" value="Staff"> Staff</label>
      <label><input type="checkbox" value="Price"> Price</label>
      <label><input type="checkbox" value="Speed"> Speed</label>
    </div>
    <label for="feedback-comment">Comment</label>
    <p>Tell us more…</p>
    <textarea id="feedback-comment" rows="3"></textarea>
    <div class="feedback-row">
      <button type="button" id="feedback-send">Send</button>
      <button type="button" id="feedback-close">Close</button>
    </div>
  </div>
  <button type="button" id="feedback-open">Give feedback</button>
`
document.body.appendChild(widget)

var panel = widget.querySelector('#feedback-panel')
var opener = widget.querySelector('#feedback-open')

function closePanel() {
  panel.hidden = true
  opener.focus()
}

opener.addEventListener('click', function () {
  panel.hidden = false
})
widget.querySelector('#feedback-close').addEventListener('click', closePanel)
document.addEventListener('keydown', function (event) {
  if (event.key === 'Escape') closePanel()
})

widget.querySelectorAll('[data-rating]').forEach(function (button) {
  button.addEventListener('click', function () {
    rating = Number(button.dataset.rating)
    widget.querySelectorAll('[data-rating]').forEach(function (other) {
      other.setAttribute('aria-pressed', String(other === button))
    })
  })
})

widget.querySelector('#feedback-send').addEventListener('click', function () {
  var good = Array.from(widget.querySelectorAll('input:checked'), (input) => input.value)
  fetch('https://api.example.test/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rating: rating, good: good, comment: widget.querySelector('textarea').value }),
  }).then(function () {
    panel.innerHTML = '<p>Thank you</p>'
  })
})
