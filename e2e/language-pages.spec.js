// Plumb's page in each language, for search engines (docs/i18n-family.md §7, src/pageLanguages.js):
// a copy of the page in each language's folder (/plumb/ja/), in that language before any script
// runs; the folder deciding the interface's language; the language menu moving to the copy in the
// language chosen; and the copies opening offline. The build's side: test/pageLanguages.test.js.
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

const FAMILY_LANGUAGE = 'family.language'
const catalog = (lang) => JSON.parse(readFileSync(new URL(`../src/locales/${lang}.json`, import.meta.url), 'utf8'))
const WORDS = Object.fromEntries(['en', 'id', 'ja'].map((l) => [l, catalog(l)]))
const stored = (page) => page.evaluate((key) => localStorage.getItem(key), FAMILY_LANGUAGE)
const path = (page) => new URL(page.url()).pathname + new URL(page.url()).hash

// Settings, in whatever language: wait for its heading, then check it's in `lang`.
async function settingsIn(page, lang) {
  await expect(page.locator('h1.search-title')).toHaveText(WORDS[lang].app.settings)
  await expect(page.locator('html')).toHaveAttribute('lang', lang)
  await expect(page).toHaveTitle(WORDS[lang].page.title)
}
const languageMenu = (page) => page.locator('.settings-page select').first()

test('each copy is in its language before any script runs, and before search engines once reviewed', async ({ request }) => {
  for (const lang of ['id', 'ja']) {
    const html = await (await request.get(`./${lang}/`)).text()
    expect(html).toContain(`<html lang="${lang}">`)
    expect(html).toContain(`<title>${WORDS[lang].page.title}</title>`)
    expect(html).toContain(`<meta name="description" content="${WORDS[lang].page.description}" />`)
    // Reviewed (INDEXED_LANGUAGES): put before search engines, naming the other languages.
    expect(html).not.toContain('noindex')
    expect(html).toContain('<meta property="og:locale:alternate" content="en_US" />')
  }
  const english = await (await request.get('./')).text()
  expect(english).toContain(`<title>${WORDS.en.page.title}</title>`)
  expect(english).not.toContain('noindex')
})

test('the folder decides the language, over the family’s choice; ?lang= comes first', async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, 'id'), FAMILY_LANGUAGE)
  await page.goto('./ja/#/settings')
  await settingsIn(page, 'ja')
  await expect(languageMenu(page)).toHaveValue('ja')
  expect(await stored(page), 'the family’s choice is left as it was').toBe('id')

  await page.goto('./ja/?lang=en#/settings')
  await settingsIn(page, 'en')

  // The English page follows the family's choice, as before.
  await page.goto('./#/settings')
  await settingsIn(page, 'id')
})

test('choosing a language in Settings moves to its copy, keeps the route, and saves the choice', async ({ page }) => {
  await page.goto('./ja/#/settings')
  await settingsIn(page, 'ja')

  await languageMenu(page).selectOption('id')
  await settingsIn(page, 'id')
  expect(path(page)).toBe('/id/#/settings')
  expect(await stored(page)).toBe('id')

  // A reload stays in the language: the address says it.
  await page.reload()
  await settingsIn(page, 'id')

  await languageMenu(page).selectOption('en')
  await settingsIn(page, 'en')
  expect(path(page)).toBe('/#/settings')
  expect(await stored(page)).toBe('en')

  // From the English page to a copy.
  await languageMenu(page).selectOption('ja')
  await settingsIn(page, 'ja')
  expect(path(page)).toBe('/ja/#/settings')
})

test('the copies open offline, in their language', async ({ page, context }) => {
  await page.goto('./')
  await page.waitForFunction(() => navigator.serviceWorker?.controller)
  const cached = await page.evaluate(async () => {
    const keys = []
    for (const name of await caches.keys()) for (const req of await (await caches.open(name)).keys()) keys.push(new URL(req.url).pathname)
    return keys
  })
  expect(cached).toEqual(expect.arrayContaining(['/index.html', '/id/index.html', '/ja/index.html']))

  await context.setOffline(true)
  await page.goto('./id/#/settings')
  await settingsIn(page, 'id')
  await page.goto('./#/settings')
  await expect(page.locator('h1.search-title')).toBeVisible()
  await context.setOffline(false)
})
