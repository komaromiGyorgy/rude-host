// Turnstile thinks for a moment. The test key always ends with "Success!", in a frame of its own.
export const timeout = 10_000

export const ready = ({ page }) => page.frameLocator('iframe').first().getByText('Success!').waitFor()
