// The same widget, written for a page it knows nothing about.
// Plain ASCII, so the encoding of the page cannot change its text.
(() => {
  if (window.__feedbackWidget) return
  window.__feedbackWidget = true

  // px only: rem belongs to the page.
  const CSS = `
    .widget {
      all: initial;
      direction: ltr;
      color-scheme: light;
      position: fixed;
      right: 24px;
      bottom: 24px;
      z-index: 2147483647;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 12px;
      color: #1a1a1a;
      font: 16px/24px system-ui, sans-serif;
    }
    button { font: inherit; margin: 0; padding: 8px 16px; background: #1a1a1a; color: #fff; border: 0; border-radius: 6px; cursor: pointer; }
    .panel { width: 320px; box-sizing: border-box; padding: 20px; background: #fff; border: 1px solid #ccc; border-radius: 8px; }
    [hidden] { display: none; }
    h2 { font: inherit; font-weight: 700; margin: 0 0 12px; }
    p { margin: 0 0 4px; }
    textarea { display: block; width: 100%; box-sizing: border-box; margin: 0 0 12px; font: inherit; color: #1a1a1a; background: #fff; border: 1px solid #767676; }
    .row { display: flex; gap: 8px; margin-bottom: 12px; }
    .row button[aria-pressed="true"] { outline: 3px solid #1a1a1a; outline-offset: 2px; }
    input { margin: 0 4px 0 0; }
  `

  // DOM calls only: a strict page refuses HTML strings.
  const element = (tag, attributes, ...children) => {
    const node = document.createElement(tag)
    for (const name in attributes) node.setAttribute(name, attributes[name])
    node.append(...children)
    return node
  }

  const start = () => {
    const ratings = [1, 2, 3, 4, 5].map((n) => element('button', { type: 'button', 'aria-pressed': 'false' }, String(n)))
    const boxes = ['Staff', 'Price', 'Speed'].map((value) => element('input', { type: 'checkbox', value }))
    const comment = element('textarea', { id: 'comment', rows: '3' })
    const send = element('button', { type: 'button' }, 'Send')
    const close = element('button', { type: 'button' }, 'Close')
    const opener = element('button', { type: 'button' }, 'Give feedback')
    const panel = element('div', { class: 'panel', role: 'dialog', 'aria-labelledby': 'title', hidden: '' },
      element('h2', { id: 'title' }, 'How was your visit?'),
      element('div', { class: 'row' }, ...ratings),
      element('p', {}, 'What was good?'),
      element('div', { class: 'row' }, ...boxes.map((box) => element('label', {}, box, box.value))),
      element('label', { for: 'comment' }, 'Comment'),
      element('p', {}, 'Tell us more\u2026'),
      comment,
      element('div', { class: 'row' }, send, close),
    )
    const widget = element('div', { class: 'widget' }, panel, opener)

    // A custom name, so that no page rule for div matches it, and it is never "an empty div".
    const host = document.createElement('feedback-widget')
    host.style.setProperty('all', 'initial', 'important')
    const root = host.attachShadow({ mode: 'open' })
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(CSS)
    root.adoptedStyleSheets = [sheet]
    root.append(widget)
    // Beside the body, so that nothing done to the body reaches it.
    document.documentElement.append(host)

    let rating = 0
    const shut = () => {
      panel.hidden = true
      opener.focus()
    }
    opener.addEventListener('click', () => { panel.hidden = false })
    close.addEventListener('click', shut)
    for (const button of ratings) {
      button.addEventListener('click', () => {
        rating = Number(button.textContent)
        for (const other of ratings) other.setAttribute('aria-pressed', String(other === button))
      })
    }
    send.addEventListener('click', async () => {
      const good = []
      for (const box of boxes) if (box.checked) good.push(box.value)
      // Prototype.js gives every array a toJSON that returns a string.
      good.toJSON = undefined
      const response = await fetch('https://api.example.test/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating, good, comment: comment.value }),
      })
      if (response.ok) panel.replaceChildren(element('p', {}, 'Thank you'))
    })

    // Keys typed here stay here: the page cannot tell that they were typed into a text field.
    for (const type of ['keydown', 'keypress', 'keyup']) {
      root.addEventListener(type, (event) => {
        if (type === 'keydown' && event.key === 'Escape' && !panel.hidden) shut()
        event.stopPropagation()
      })
    }
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !panel.hidden) shut()
    })
  }

  if (document.body) start()
  else document.addEventListener('DOMContentLoaded', start)
})()
