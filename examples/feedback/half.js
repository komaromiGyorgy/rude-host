// What an experienced developer writes: a closed shadow root, px units, no global names.
// It trusts the page with more than it seems to.
(() => {
  if (window.__feedbackWidget) return
  window.__feedbackWidget = true

  const start = () => {
    const host = document.createElement('div')
    const root = host.attachShadow({ mode: 'closed' })
    root.innerHTML = `
      <style>
        button { font: 16px/24px system-ui, sans-serif; padding: 8px 16px; background: #1a1a1a; color: #fff; border: 0; border-radius: 6px; cursor: pointer; }
        .open { position: fixed; right: 24px; bottom: 24px; }
        .panel { position: fixed; right: 24px; bottom: 76px; width: 320px; box-sizing: border-box; padding: 20px; background: #fff; color: #1a1a1a; border: 1px solid #ccc; border-radius: 8px; font: 16px/24px system-ui, sans-serif; }
        .panel[hidden] { display: none; }
        h2 { font-size: 18px; margin: 0 0 12px; }
        p { margin: 0 0 4px; }
        textarea { display: block; width: 100%; box-sizing: border-box; margin: 0 0 12px; font: 16px/24px system-ui, sans-serif; }
        .row { display: flex; gap: 8px; margin-bottom: 12px; }
        .row button[aria-pressed="true"] { outline: 3px solid #1a1a1a; outline-offset: 2px; }
      </style>
      <div class="panel" role="dialog" aria-labelledby="title" hidden>
        <h2 id="title">How was your visit?</h2>
        <div class="row">${[1, 2, 3, 4, 5].map((n) => `<button type="button" aria-pressed="false" data-rating="${n}">${n}</button>`).join('')}</div>
        <p>What was good?</p>
        <div class="row">
          <label><input type="checkbox" value="Staff"> Staff</label>
          <label><input type="checkbox" value="Price"> Price</label>
          <label><input type="checkbox" value="Speed"> Speed</label>
        </div>
        <label for="comment">Comment</label>
        <p>Tell us more…</p>
        <textarea id="comment" rows="3"></textarea>
        <div class="row">
          <button type="button" class="send">Send</button>
          <button type="button" class="close">Close</button>
        </div>
      </div>
      <button type="button" class="open">Give feedback</button>
    `
    document.body.appendChild(host)

    const panel = root.querySelector('.panel')
    const opener = root.querySelector('.open')
    const ratings = root.querySelectorAll('[data-rating]')
    let rating = 0

    const close = () => {
      panel.hidden = true
      opener.focus()
    }
    opener.addEventListener('click', () => { panel.hidden = false })
    root.querySelector('.close').addEventListener('click', close)
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !panel.hidden) close()
    })
    for (const button of ratings) {
      button.addEventListener('click', () => {
        rating = Number(button.dataset.rating)
        for (const other of ratings) other.setAttribute('aria-pressed', String(other === button))
      })
    }
    root.querySelector('.send').addEventListener('click', async () => {
      const good = [...root.querySelectorAll('input:checked')].map((input) => input.value)
      const response = await fetch('https://api.example.test/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating, good, comment: root.querySelector('textarea').value }),
      })
      if (response.ok) panel.innerHTML = '<p>Thank you</p>'
    })
  }

  if (document.body) start()
  else document.addEventListener('DOMContentLoaded', start)
})()
