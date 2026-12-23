// Fills in the widget the way a visitor would.
//   rude-host examples/feedback/half.js --check examples/feedback/feedback.check.js
import assert from 'node:assert/strict'

export const routes = {
  'https://api.example.test/feedback': { json: { ok: true } },
}

export default async function check({ page, same, sent }) {
  await page.getByRole('button', { name: 'Give feedback' }).click()
  await same('panel')

  await page.getByRole('button', { name: '4', exact: true }).click()
  await page.getByRole('checkbox', { name: 'Staff' }).check()
  await page.getByRole('checkbox', { name: 'Price' }).check()

  // Key by key, so that a page that takes keys is noticed.
  const comment = page.getByRole('textbox', { name: 'Comment' })
  for (const key of 'It was so-so / fine') await comment.press(key)
  assert.equal(await comment.inputValue(), 'It was so-so / fine')

  await page.getByRole('button', { name: 'Send' }).click()
  const [request] = await sent('/feedback')
  assert.deepEqual(request?.json, { rating: 4, good: ['Staff', 'Price'], comment: 'It was so-so / fine' })
  await page.getByText('Thank you').waitFor()
}
