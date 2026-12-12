// The family (src/family.js): files handed over by Unsaid or Unsent open as drafts; a file Plumb
// can't open is offered to Intact or Unsent; "Open in Unsaid" hands the document over. The test
// build sets the family's origin to this server; the other app's side is played by a page of the
// same origin.
import { test, expect } from '@playwright/test'
import { editorText, mod } from './helpers.js'

/** In `page`, answer on Plumb's channel with `name` and `text` for `token`, as Unsaid and Unsent do. */
const sendToPlumb = (page, token, name, text) =>
  page.evaluate(([token, name, text]) => {
    const ch = new BroadcastChannel('plumb-tabs')
    ch.onmessage = ({ data }) => {
      if (data?.want === token) ch.postMessage({ token, file: new File([text], name, { type: 'text/plain' }), name })
    }
  }, [token, name, text])

/** In `page`, ask on `channel` for the file handed over under `token`, as the receiving app does. */
const askFor = (page, channel, token) =>
  page.evaluate(([channel, token]) => new Promise((resolve) => {
    const ch = new BroadcastChannel(channel)
    const timer = setTimeout(() => resolve(null), 5000)
    ch.onmessage = async ({ data }) => {
      if (data?.token !== token) return
      clearTimeout(timer)
      resolve({ name: data.name, text: await data.file.text() })
    }
    ch.postMessage({ want: token })
  }), [channel, token])

// The app listens for drops once it has mounted: wait for the start page, as a person would see it.
const drop = async (page, name, bytes, type) => {
  await expect(page.getByRole('heading', { level: 1, name: 'Plumb: your drafts and files' })).toBeVisible()
  await page.evaluate(([name, bytes, type]) => {
    const dt = new DataTransfer()
    dt.items.add(new File([new Uint8Array(bytes)], name, { type }))
    window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }))
  }, [name, bytes, type])
}

test('a file handed over by Unsaid opens as a draft, and the address forgets the token', async ({ page, context }) => {
  const unsaid = await context.newPage()
  await unsaid.goto('./')
  await sendToPlumb(unsaid, 'token-from-unsaid', 'people.csv', 'id,name\n00123,Ada\n')
  await page.goto('./#/?receive=token-from-unsaid')
  await expect.poll(() => editorText(page)).toBe('id,name\n00123,Ada\n')
  await expect(page).not.toHaveURL(/receive=/)
  await expect(page.locator('.doc-name, input[aria-label]').first()).toBeVisible()
})

test('a handoff that never arrives says so', async ({ page }) => {
  await page.goto('./#/?receive=token-nobody-sends')
  await expect(page.locator('.toast')).toContainText('The file couldn’t be brought over from the other app', { timeout: 10_000 })
})

test('“Open in Unsaid” hands a JSON document to Unsaid’s JSON formatter', async ({ page, context }) => {
  const unsaid = await context.newPage()
  await unsaid.goto('./')
  await sendToPlumb(unsaid, 'token-json-123', 'data.json', '{"a":1}')
  await page.goto('./#/?receive=token-json-123')
  await expect.poll(() => editorText(page)).toBe('{"a":1}')
  await page.locator('.editor .cm-content').first().click()
  await page.keyboard.press(`${mod}+Shift+P`)
  await page.keyboard.type('Open in Unsaid')
  const [tab] = await Promise.all([context.waitForEvent('page'), page.keyboard.press('Enter')])
  const token = /^http:\/\/localhost:4173\/unsaid\/json-formatter#receive=([\w-]+)$/.exec(tab.url())?.[1]
  expect(token).toBeTruthy()
  expect(await askFor(tab, 'unsaid-tabs', token)).toEqual({ name: 'data.json', text: '{"a":1}' })
})

test('a Word document dropped on Plumb is offered to Intact, and handed over', async ({ page, context }) => {
  await page.goto('./')
  await drop(page, 'Letter.docx', [0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0, 0xff, 0xfe, 0, 1, 2, 3], 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
  const toast = page.locator('.toast')
  await expect(toast).toContainText('“Letter.docx” isn’t a text file, so Plumb can’t open it. Intact, from the same family, can.')
  const [tab] = await Promise.all([context.waitForEvent('page'), toast.getByRole('button', { name: 'Open in Intact' }).click()])
  const token = /^http:\/\/localhost:4173\/intact\/#\/\?receive=([\w-]+)$/.exec(tab.url())?.[1]
  expect(token).toBeTruthy()
  expect((await askFor(tab, 'intact-tabs', token))?.name).toBe('Letter.docx')
})

test('a PDF is offered to Unsent; other binary files get the plain message', async ({ page }) => {
  await page.goto('./')
  await drop(page, 'scan.pdf', [0x25, 0x50, 0x44, 0x46, 0, 0xff, 0xfe, 1, 2, 3], 'application/pdf')
  await expect(page.locator('.toast').getByRole('button', { name: 'Open in Unsent' })).toBeVisible()
  await drop(page, 'song.mp3', [0x49, 0x44, 0x33, 0, 0xff, 0xfe, 1, 2], 'audio/mpeg')
  await expect(page.locator('.toast')).toContainText('Couldn’t open “song.mp3”'.replace('’', "'"))
  await expect(page.locator('.toast').getByRole('button', { name: /Open in/ })).toHaveCount(0)
})

test('Settings names the family', async ({ page }) => {
  await page.goto('./#/settings')
  const family = page.getByTestId('family')
  await expect(family.getByRole('link', { name: 'Unsent' })).toHaveAttribute('href', 'http://localhost:4173/unsent/')
  await expect(family.getByRole('link', { name: 'Unsaid' })).toHaveAttribute('href', 'http://localhost:4173/unsaid/')
  await expect(family.getByRole('link', { name: 'Intact' })).toHaveAttribute('href', 'http://localhost:4173/intact/')
})

test('Settings links to Instruments, the page of all the apps', async ({ page }) => {
  await page.goto('./#/settings')
  const link = page.getByTestId('instruments').getByRole('link', { name: 'Instruments, all apps by Bowo Prasetyo' })
  await expect(link).toHaveAttribute('href', 'https://bowo-prasetyo.github.io/projects/')
  await expect(link.locator('svg')).toHaveAttribute('aria-hidden', 'true')
})

test('the link to Instruments opens its page in the interface’s language', async ({ page }) => {
  const instruments = page.getByTestId('instruments').getByRole('link')
  for (const [folder, href] of [['', 'https://bowo-prasetyo.github.io/projects/'], ['id/', 'https://bowo-prasetyo.github.io/projects/id/'], ['ja/', 'https://bowo-prasetyo.github.io/projects/ja/']]) {
    await page.goto(`./${folder}#/settings`)
    await expect(instruments, folder || 'English').toHaveAttribute('href', href)
  }
  // Choosing another language in Settings changes it at once.
  await page.locator('.settings-page select').first().selectOption('id')
  await expect(instruments).toHaveAttribute('href', 'https://bowo-prasetyo.github.io/projects/id/')
  // The pseudo-language is English underneath: the English page.
  await page.goto('./?lang=en-XA#/settings')
  await expect(instruments).toHaveAttribute('href', 'https://bowo-prasetyo.github.io/projects/')
})

test('the start page says clearing the shared site’s data removes drafts, unsaved edits and history', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByTestId('shared-site-note')).toContainText('Plumb shares its web address with Unsent, Unsaid and Intact')
})
