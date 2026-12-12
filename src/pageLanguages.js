// Plumb's page for search engines in each language (docs/i18n-family.md §7). Plumb is an editor,
// not pages people search for, so only its one page has copies (§7.6): English keeps its address
// (/plumb/), and every other language has a copy of the page in a folder named after it
// (/plumb/ja/), built with the page's language, title and description in it
// (build/languagePages.js). The folder decides the interface's language (§2.1, §7.5); the editor
// in it is the same, and its routes stay in the #hash (/plumb/ja/#/settings).
//
// A language's copy is built as soon as it has a translation, so speakers can review it on the
// site and readers who choose the language get it; but it is kept from search engines (noindex,
// no hreflang, not in the sitemap) until a speaker has reviewed the language's title and
// description and checked the words people search for in it (§7.7, §7.9). Then its code goes
// into INDEXED_LANGUAGES.
//
// This file is read by the build too, so it imports nothing.

/** Languages with a copy of the page, each in its own folder. Kept the same as src/locales/ (test/pageLanguages.test.js). */
export const PAGE_LANGUAGES = ['id', 'ja']

/**
 * Of PAGE_LANGUAGES, those a speaker has reviewed: only their copies are put before search engines.
 * Add a code here once its review is done (docs/i18n-family.md §7.9, §8).
 */
export const INDEXED_LANGUAGES = ['id', 'ja']

/** The messages for the page's title and description: in each copy before any script runs, and in the open page's. */
export const PAGE_TITLE = 'page.title'
export const PAGE_DESCRIPTION = 'page.description'

const SOURCE = 'en'

/** The languages put before search engines (hreflang, canonical links, the sitemap), English first. */
export const indexedLanguages = (indexed = INDEXED_LANGUAGES) => [SOURCE, ...PAGE_LANGUAGES.filter((l) => indexed.includes(l))]

/** Whether a language's copy may be indexed. English always may. */
export const isIndexedLanguage = (lang, indexed = INDEXED_LANGUAGES) =>
  !lang || lang === SOURCE || (PAGE_LANGUAGES.includes(lang) && indexed.includes(lang))

/**
 * The language folder the page at `pathname` is in ("ja" for /plumb/ja/ or /plumb/ja/index.html),
 * or '' for English. Plumb is built to be served from any folder, so the folder is the page's own.
 */
export function pageLanguage(pathname) {
  const m = /\/([^/]+)\/(?:index\.html)?$/.exec(pathname)
  return m && PAGE_LANGUAGES.includes(m[1]) ? m[1] : ''
}

/** The folder the app is served from ("/plumb/"), from the address of any of its copies. */
export function appRoot(pathname) {
  const dir = pathname.replace(/[^/]*$/, '')
  const folder = pageLanguage(dir)
  return folder ? dir.slice(0, -(folder.length + 1)) : dir
}

/** The address of the page's copy in `lang`: its folder, or the app's own for English and a language without a copy. */
export const languageCopyPath = (pathname, lang) => appRoot(pathname) + (PAGE_LANGUAGES.includes(lang) ? `${lang}/` : '')

/** Open Graph's name for a language (og:locale): language_TERRITORY. */
export const OG_LOCALES = { en: 'en_US', id: 'id_ID', ja: 'ja_JP' }
export const ogLocale = (lang) => OG_LOCALES[lang || SOURCE] ?? lang.replace('-', '_')
