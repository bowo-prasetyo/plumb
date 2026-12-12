// Vite plugin: Plumb's page in each language, for search engines (docs/i18n-family.md §7,
// src/pageLanguages.js). It writes a copy of index.html into each language's folder
// (id/index.html, ja/index.html), in that language before any script runs; fills in the English
// page's <head> the same way; and, when SITE_URL is set, writes sitemap.xml and robots.txt.
import { readFileSync } from 'node:fs'
import { INDEXED_LANGUAGES, PAGE_DESCRIPTION, PAGE_LANGUAGES, PAGE_TITLE, indexedLanguages, isIndexedLanguage, ogLocale } from '../src/pageLanguages.js'

// SITE_URL: the site's public address, ending in "/" (https://<user>.github.io/<repo>/), for
// canonical links, hreflang links and sitemap.xml. The deploy workflow sets it; a build without it
// (a self-hosted copy, the tests) names no address and writes no sitemap.
export const SITE_URL = process.env.SITE_URL ? process.env.SITE_URL.replace(/\/?$/, '/') : ''

const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const readCatalog = (lang) => JSON.parse(readFileSync(new URL(`../src/locales/${lang}.json`, import.meta.url), 'utf8'))
const lookup = (catalog, key) => key.split('.').reduce((node, part) => node?.[part], catalog)

/** The copy of the page in `lang` ('' for English): its file, and its HTML with its language, title, description and <head>. */
export function languagePage(shell, lang, { siteUrl = SITE_URL, indexed = INDEXED_LANGUAGES, catalog = readCatalog(lang || 'en'), english = readCatalog('en') } = {}) {
  const tr = (key) => lookup(catalog, key) || lookup(english, key)
  const path = lang ? `${lang}/` : ''
  const alternates = indexedLanguages(indexed).length > 1 ? indexedLanguages(indexed) : []
  const head = [
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="Plumb" />',
    `<meta property="og:title" content="${escapeHtml(tr(PAGE_TITLE))}" />`,
    `<meta property="og:description" content="${escapeHtml(tr(PAGE_DESCRIPTION))}" />`,
    `<meta property="og:locale" content="${ogLocale(lang)}" />`,
  ]
  if (!isIndexedLanguage(lang, indexed)) {
    // Not reviewed yet (§7.9): reachable, but kept from search engines.
    head.push('<meta name="robots" content="noindex" />')
  } else {
    for (const l of alternates) if (l !== (lang || 'en')) head.push(`<meta property="og:locale:alternate" content="${ogLocale(l)}" />`)
    if (siteUrl) {
      head.push(`<link rel="canonical" href="${escapeHtml(siteUrl + path)}" />`, `<meta property="og:url" content="${escapeHtml(siteUrl + path)}" />`)
      // Every copy names all of them, and English as the default (§7.4).
      for (const l of alternates) head.push(`<link rel="alternate" hreflang="${l}" href="${escapeHtml(siteUrl + (l === 'en' ? '' : `${l}/`))}" />`)
      if (alternates.length) head.push(`<link rel="alternate" hreflang="x-default" href="${escapeHtml(siteUrl)}" />`)
    }
  }
  let html = shell
    .replace(/<html lang="[^"]*">/, () => `<html lang="${lang || 'en'}">`)
    .replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(tr(PAGE_TITLE))}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, (_, open, close) => `${open}${escapeHtml(tr(PAGE_DESCRIPTION))}${close}`)
    .replace(/\n(\s*)<\/head>/, (_, indent) => `\n${head.map((tag) => `${indent}  ${tag}\n`).join('')}${indent}</head>`)
  // The app's files are beside the English page: one folder up from a copy.
  if (lang) html = html.replace(/(\s(?:src|href)=")\.\//g, '$1../')
  return { fileName: `${path}index.html`, html }
}

/** sitemap.xml: the page and its copies put before search engines, each naming all of them (§7.4). */
export function sitemap(siteUrl, indexed = INDEXED_LANGUAGES) {
  const languages = indexedLanguages(indexed)
  const url = (l) => escapeHtml(siteUrl + (l === 'en' ? '' : `${l}/`))
  const links =
    languages.length > 1
      ? [...languages.map((l) => [l, url(l)]), ['x-default', url('en')]].map(([l, href]) => `\n    <xhtml:link rel="alternate" hreflang="${l}" href="${href}" />`).join('')
      : ''
  const entries = languages.map((l) => `  <url>\n    <loc>${url(l)}</loc>${links}\n  </url>`).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${links ? ' xmlns:xhtml="http://www.w3.org/1999/xhtml"' : ''}>\n${entries}\n</urlset>\n`
}

export default function languagePages() {
  return {
    name: 'plumb-language-pages',
    apply: 'build',
    // After Vite has written index.html into the bundle.
    enforce: 'post',
    generateBundle(_, bundle) {
      const index = bundle['index.html']
      const shell = String(index.source)
      index.source = languagePage(shell, '').html
      for (const lang of PAGE_LANGUAGES) {
        const { fileName, html } = languagePage(shell, lang)
        this.emitFile({ type: 'asset', fileName, source: html })
      }
      if (SITE_URL) {
        this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap(SITE_URL) })
        this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}sitemap.xml\n` })
      }
    },
  }
}
