// Plumb's family: Unsent (files), Unsaid (what you type) and Intact (Word documents). All four are
// free, run on the device and live on one origin, https://bowo-prasetyo.github.io, so a file can go
// from one to another over a BroadcastChannel without being uploaded or stored:
//
//  1. the sending app keeps the file in memory and opens the receiving app in a new tab, with a
//     one-time token in its address (`#receive=<token>`; Plumb's and Intact's hash routes:
//     `#/?receive=<token>`);
//  2. the new tab asks for that token on the receiving app's channel, `<app>-tabs`;
//  3. the sender answers with the file and forgets it, or forgets it after a minute if nobody asks.
//
// This is the protocol Intact's tabs use between themselves. Unsent and Unsaid keep it in
// src/family/handoff.ts and Intact in src/family.js: change them together.

// Handoffs work only on this origin (a BroadcastChannel is per origin); a copy hosted elsewhere
// offers none. Builds for the end-to-end tests set VITE_FAMILY_ORIGIN to their local server.
export const FAMILY_ORIGIN = import.meta.env?.VITE_FAMILY_ORIGIN || 'https://bowo-prasetyo.github.io'

const APPS = {
  unsent: { name: 'Unsent', path: '/unsent/', receive: (t) => `#receive=${t}` },
  unsaid: { name: 'Unsaid', path: '/unsaid/', receive: (t) => `#receive=${t}` },
  intact: { name: 'Intact', path: '/intact/', receive: (t) => `#/?receive=${t}` },
  plumb: { name: 'Plumb', path: '/plumb/', receive: (t) => `#/?receive=${t}` },
}

export const appName = (app) => APPS[app].name

// Instruments, the page that lists all of Bowo Prasetyo's apps, this family and the others. Settings
// links to it below the family. Always the real address, wherever Plumb is hosted; plain, with no
// tracking or query parameters. It has a copy in Indonesian and in Japanese, in a folder of its own:
// the link opens the one in the interface's language, and the English page for any other.
export const INSTRUMENTS_URL = 'https://bowo-prasetyo.github.io/projects/'
const INSTRUMENTS_FOLDER = { id: 'id/', ja: 'ja/' }

/** Instruments' page in a language ('en', 'id', 'ja', 'en-XA'): its own copy, else the English one. */
export const instrumentsUrl = (lang) => INSTRUMENTS_URL + (Object.hasOwn(INSTRUMENTS_FOLDER, lang) ? INSTRUMENTS_FOLDER[lang] : '')

/** A page of a family app, by its path under the app ('' for its home). */
export const familyUrl = (app, page = '') => `${FAMILY_ORIGIN}${APPS[app].path}${page}`

/** Whether files can be handed to the other apps from here: on the family's origin, with BroadcastChannel. */
export function canHandOff() {
  return typeof BroadcastChannel !== 'undefined' && typeof location !== 'undefined' && location.origin === FAMILY_ORIGIN
}

/** Files Plumb can't open that another app can: a Word document for Intact; PDFs, pictures, archives and workbooks for Unsent. */
export function appFor(name) {
  if (/\.(docx|dotx|docm|dotm)$/i.test(name)) return 'intact'
  if (/\.(pdf|png|jpe?g|webp|gif|bmp|heic|heif|avif|zip|xlsx|xlsm)$/i.test(name)) return 'unsent'
  return null
}

/** Unsaid's page for a text file, by its extension: where "Open in Unsaid" takes it. */
export function unsaidPageFor(name) {
  const ext = /\.([^.]+)$/.exec(name)?.[1]?.toLowerCase()
  if (ext === 'json') return 'json-formatter'
  if (ext === 'yaml' || ext === 'yml') return 'yaml-to-json'
  if (ext === 'csv' || ext === 'tsv') return 'csv-viewer'
  if (ext === 'xml') return 'xml-to-json'
  return 'word-counter'
}

/** Text files Unsent converts (to Excel, between data formats): where "Open in Unsent" is offered. */
export const forUnsent = (name) => /\.(csv|tsv|json|xml|ya?ml)$/i.test(name)

const HANDOFF_WAIT = 60_000
const pending = new Map()
const channels = new Map()

function answerOn(app) {
  if (channels.has(app)) return
  const ch = new BroadcastChannel(`${app}-tabs`)
  ch.onmessage = ({ data }) => {
    const file = typeof data?.want === 'string' && pending.get(data.want)
    if (!file) return
    pending.delete(data.want)
    // The name goes with it: a File reaches some receivers as a plain Blob, without one.
    ch.postMessage({ token: data.want, file, name: file.name })
  }
  // Outside a browser (the tests), the channel mustn't keep Node running.
  ch.unref?.()
  channels.set(app, ch)
}

const newToken = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`

/**
 * Opens `page` of `app` in a new tab and hands it `file`; call it from a click or a key press.
 * Returns 'opened', 'blocked' (the browser didn't open the tab) or 'unsupported' (not on the
 * family's origin).
 */
export function handOff(app, file, page = '') {
  if (!canHandOff()) return 'unsupported'
  answerOn(app)
  const token = newToken()
  pending.set(token, file)
  const expiry = setTimeout(() => pending.delete(token), HANDOFF_WAIT)
  expiry?.unref?.() // Node only, as above
  const tab = window.open(familyUrl(app, page) + APPS[app].receive(token), '_blank')
  if (!tab) {
    pending.delete(token)
    return 'blocked'
  }
  try {
    tab.opener = null
  } catch {
    // The tab is of the same family: nothing is lost.
  }
  return 'opened'
}

/** The file another app hands to Plumb under `token`, or null if none comes in time (its tab was closed, say). */
export function receiveFile(token, wait = 5000) {
  if (typeof BroadcastChannel === 'undefined') return Promise.resolve(null)
  const ch = new BroadcastChannel('plumb-tabs')
  return new Promise((resolve) => {
    const done = (file) => {
      clearTimeout(timer)
      ch.close()
      resolve(file)
    }
    const timer = setTimeout(() => done(null), wait)
    ch.onmessage = ({ data }) => {
      if (data?.token !== token || !(data.file instanceof Blob)) return
      const f = data.file
      const name = typeof data.name === 'string' && data.name ? data.name : f instanceof File ? f.name : 'Untitled.txt'
      done(new File([f], name, { type: f.type, lastModified: f instanceof File ? f.lastModified : Date.now() }))
    }
    ch.postMessage({ want: token })
  })
}
