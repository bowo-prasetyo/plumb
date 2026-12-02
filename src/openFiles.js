import { importFile, BinaryFileError, requestPersistence } from './store'
import { openSingleFile } from './recent'
import { showToast } from './toast'
import { t } from './i18n'
import { appFor, appName, canHandOff, handOff } from './family'

// Text-ish files the picker offers (anything can still be dropped; binary
// files are detected and refused).
export const TEXT_ACCEPT = [
  'text/*', '.txt', '.md', '.markdown', '.csv', '.tsv', '.json', '.xml', '.yaml', '.yml', '.toml',
  '.ini', '.cfg', '.conf', '.log', '.html', '.htm', '.css', '.js', '.mjs', '.ts', '.jsx', '.tsx',
  '.vue', '.py', '.rb', '.java', '.c', '.h', '.cpp', '.cs', '.go', '.rs', '.php', '.sh', '.bat',
  '.sql', '.srt', '.tex', '.rst', '.org', '.adoc', '.env', '.gitignore',
].join(',')

// Open files and show the last one. Each entry is a File, or { file, handle }
// when the browser gave us a handle to save back to. With a handle, the file
// is a file (in Recent files, its text on disk; opening it again shows the
// same one); without (Firefox, Safari), it becomes a draft. Returns the docs.
export async function openFiles(entries, router) {
  const opened = []
  const refused = []
  for (const entry of entries) {
    const { file, handle } = entry instanceof Blob ? { file: entry, handle: null } : entry
    try {
      const doc = handle?.kind === 'file' ? await openSingleFile(file, handle) : await importFile(file)
      opened.push(doc)
    } catch (e) {
      if (e instanceof BinaryFileError) refused.push(file)
      else throw e
    }
  }
  // A file Plumb can't open, but another app of the family can (a Word document for Intact; a PDF,
  // picture or archive for Unsent): say so, with a button that hands it over (family.js).
  const only = refused.length === 1 ? refused[0] : null
  const app = only && canHandOff() ? appFor(only.name) : null
  if (app) {
    showToast(t('family.notTextFor', { name: only.name, app: appName(app) }), {
      action: { label: t('family.openIn', { app: appName(app) }), run: () => handOffOrSay(app, only) },
      timeout: 15000,
    })
  } else if (refused.length) {
    showToast(
      refused.length === 1
        ? t('open.notTextOne', { name: refused[0].name })
        : t('open.notText', { count: refused.length }),
    )
  } else if (opened.length > 1) {
    showToast(t('open.opened', { count: opened.length }))
  }
  if (opened.length) {
    requestPersistence()
    router.push({ name: 'edit', params: { id: opened.at(-1).id } })
  }
  return opened
}

// Hands `file` to another app of the family in a new tab, or says why it couldn't.
export function handOffOrSay(app, file, page = '') {
  const result = handOff(app, file, page)
  if (result === 'blocked') showToast(t('family.blocked', { app: appName(app) }))
}
