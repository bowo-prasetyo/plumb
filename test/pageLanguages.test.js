// Plumb's page in each language, for search engines (docs/i18n-family.md §7, src/pageLanguages.js,
// build/languagePages.js): a copy of the page in each language's folder (/plumb/ja/), with its
// language, title and description in it before any script runs, kept from search engines until a
// speaker has reviewed it. The copies in a browser: e2e/language-pages.spec.js.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { INDEXED_LANGUAGES, PAGE_LANGUAGES, appRoot, languageCopyPath, pageLanguage } from '../src/pageLanguages.js'
import { languagePage, sitemap } from '../build/languagePages.js'
import { serviceWorkerSource } from '../build/pwa.js'

const SHELL = '<html lang="en">\n  <head>\n    <meta name="description" content="x" />\n    <link rel="icon" href="./favicon.ico" />\n    <title>x</title>\n    <script type="module" src="./assets/index.js"></script>\n  </head>\n</html>'
const SITE = 'https://example.org/plumb/'
const catalog = (lang) => JSON.parse(readFileSync(new URL(`../src/locales/${lang}.json`, import.meta.url), 'utf8'))

test('the copies are the translations there are; only reviewed ones are indexed', () => {
  const translations = readdirSync(new URL('../src/locales/', import.meta.url))
    .filter((f) => f.endsWith('.json') && f !== 'en.json')
    .map((f) => f.slice(0, -5))
    .sort()
  assert.deepEqual([...PAGE_LANGUAGES].sort(), translations)
  for (const lang of INDEXED_LANGUAGES) assert.ok(PAGE_LANGUAGES.includes(lang))
})

test('the English page says what Plumb says it is in index.html', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const en = catalog('en')
  assert.ok(html.includes(`<title>${en.page.title}</title>`))
  assert.ok(html.includes(`<meta name="description" content="${en.page.description}" />`))
})

test('the folder names the language, wherever the app is served from', () => {
  assert.equal(pageLanguage('/plumb/ja/'), 'ja')
  assert.equal(pageLanguage('/plumb/ja/index.html'), 'ja')
  assert.equal(pageLanguage('/ja/'), 'ja')
  assert.equal(pageLanguage('/plumb/'), '')
  assert.equal(pageLanguage('/plumb/index.html'), '')
  assert.equal(pageLanguage('/plumb/fr/'), '')
  assert.equal(appRoot('/plumb/ja/index.html'), '/plumb/')
  assert.equal(appRoot('/plumb/'), '/plumb/')
  assert.equal(appRoot('/'), '/')
  assert.equal(languageCopyPath('/plumb/', 'ja'), '/plumb/ja/')
  assert.equal(languageCopyPath('/plumb/ja/', 'id'), '/plumb/id/')
  assert.equal(languageCopyPath('/plumb/ja/', 'en'), '/plumb/')
  assert.equal(languageCopyPath('/plumb/ja/', 'en-XA'), '/plumb/', 'the pseudo-language has no copy')
})

test('a copy is in its language, finds the app one folder up, and is kept from search engines until reviewed', () => {
  const { fileName, html } = languagePage(SHELL, 'ja', { siteUrl: SITE, indexed: [] })
  assert.equal(fileName, 'ja/index.html')
  assert.match(html, /<html lang="ja">/)
  assert.ok(html.includes(`<title>${catalog('ja').page.title}</title>`))
  assert.ok(html.includes(`<meta name="description" content="${catalog('ja').page.description}" />`))
  assert.match(html, /<meta property="og:locale" content="ja_JP" \/>/)
  assert.match(html, /href="\.\.\/favicon\.ico"/)
  assert.match(html, /src="\.\.\/assets\/index\.js"/)
  assert.match(html, /<meta name="robots" content="noindex" \/>/)
  assert.doesNotMatch(html, /canonical|hreflang/)
  const english = languagePage(SHELL, '', { siteUrl: SITE, indexed: [] })
  assert.equal(english.fileName, 'index.html')
  assert.ok(english.html.includes(`<title>${catalog('en').page.title}</title>`))
  assert.match(english.html, /<link rel="canonical" href="https:\/\/example\.org\/plumb\/" \/>/)
  assert.doesNotMatch(english.html, /hreflang|noindex|og:locale:alternate/)
  assert.match(english.html, /src="\.\/assets\/index\.js"/)
  assert.doesNotMatch(sitemap(SITE, []), /\/ja\/|xhtml/)
})

test('once reviewed, every copy names itself canonical and all the copies, English as the default (§7.4)', () => {
  const { html } = languagePage(SHELL, 'ja', { siteUrl: SITE, indexed: ['ja'] })
  assert.doesNotMatch(html, /noindex/)
  assert.match(html, /<link rel="canonical" href="https:\/\/example\.org\/plumb\/ja\/" \/>/)
  assert.match(html, /<link rel="alternate" hreflang="en" href="https:\/\/example\.org\/plumb\/" \/>/)
  assert.match(html, /<link rel="alternate" hreflang="ja" href="https:\/\/example\.org\/plumb\/ja\/" \/>/)
  assert.match(html, /<link rel="alternate" hreflang="x-default" href="https:\/\/example\.org\/plumb\/" \/>/)
  assert.doesNotMatch(html, /hreflang="id"/, 'not reviewed')
  assert.match(html, /<meta property="og:locale:alternate" content="en_US" \/>/)
  const english = languagePage(SHELL, '', { siteUrl: SITE, indexed: ['ja'] }).html
  assert.match(english, /<link rel="alternate" hreflang="ja" href="https:\/\/example\.org\/plumb\/ja\/" \/>/)
  assert.match(english, /<meta property="og:locale:alternate" content="ja_JP" \/>/)
  // Without the site's address (a self-hosted build), no address is named.
  assert.doesNotMatch(languagePage(SHELL, 'ja', { siteUrl: '', indexed: ['ja'] }).html, /canonical|hreflang/)
  const xml = sitemap(SITE, ['ja'])
  assert.match(xml, /<loc>https:\/\/example\.org\/plumb\/ja\/<\/loc>/)
  assert.match(xml, /xmlns:xhtml/)
  assert.equal(xml.match(/hreflang="x-default"/g).length, 2)
  assert.doesNotMatch(xml, /\/id\//)
})

test('a title or description with markup characters is escaped', () => {
  const tricky = { page: { title: 'A & <B>', description: 'say "hi"' } }
  const { html } = languagePage(SHELL, 'id', { siteUrl: '', indexed: [], catalog: tricky })
  assert.match(html, /<title>A &amp; &lt;B&gt;<\/title>/)
  assert.match(html, /content="say &quot;hi&quot;"/)
})

test('the service worker knows the languages with a copy, to open it offline', () => {
  const template = readFileSync(new URL('../build/sw-template.js', import.meta.url), 'utf8')
  const sw = serviceWorkerSource(['index.html', 'ja/index.html'], '<html></html>', template)
  assert.ok(sw.includes(`const PAGE_LANGUAGES = ${JSON.stringify(PAGE_LANGUAGES)}`))
  assert.ok(!sw.includes('__PAGE_LANGUAGES__'))
})
