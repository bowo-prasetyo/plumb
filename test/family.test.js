// The family (src/family.js): which app takes a file Plumb can't open, which of Unsaid's pages a
// text file opens in, and the handoff itself: a one-time token in the new tab's address, answered
// once on the receiving app's BroadcastChannel.
import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { FAMILY_ORIGIN, INSTRUMENTS_URL, appFor, instrumentsUrl, canHandOff, familyUrl, forUnsent, handOff, receiveFile, unsaidPageFor } from '../src/family.js'

const saved = {}
function onPage(href, { blockTabs = false } = {}) {
  const opened = []
  for (const k of ['location', 'window']) saved[k] ??= Object.getOwnPropertyDescriptor(globalThis, k)
  Object.defineProperty(globalThis, 'location', { value: { origin: new URL(href).origin }, configurable: true })
  Object.defineProperty(globalThis, 'window', { value: { open: (to) => (opened.push(to), blockTabs ? null : {}) }, configurable: true })
  return opened
}
afterEach(() => {
  for (const [k, d] of Object.entries(saved)) {
    if (d) Object.defineProperty(globalThis, k, d)
    else delete globalThis[k]
    delete saved[k]
  }
})

test('the family lives at one origin, each app at its path', () => {
  assert.equal(FAMILY_ORIGIN, 'https://bowo-prasetyo.github.io')
  assert.equal(familyUrl('unsaid', 'json-formatter'), 'https://bowo-prasetyo.github.io/unsaid/json-formatter')
  assert.equal(familyUrl('intact'), 'https://bowo-prasetyo.github.io/intact/')
})

test('a file Plumb can’t open goes to the app that can', () => {
  assert.equal(appFor('Letter.docx'), 'intact')
  assert.equal(appFor('Template.DOTX'), 'intact')
  for (const n of ['scan.pdf', 'photo.HEIC', 'shot.png', 'site.zip', 'budget.xlsx']) assert.equal(appFor(n), 'unsent', n)
  assert.equal(appFor('old.doc'), null)
  assert.equal(appFor('song.mp3'), null)
})

test('a text file opens in the Unsaid tool for its format', () => {
  assert.equal(unsaidPageFor('data.json'), 'json-formatter')
  assert.equal(unsaidPageFor('ci.YML'), 'yaml-to-json')
  assert.equal(unsaidPageFor('people.tsv'), 'csv-viewer')
  assert.equal(unsaidPageFor('feed.xml'), 'xml-to-json')
  assert.equal(unsaidPageFor('notes.md'), 'word-counter')
  assert.equal(unsaidPageFor('Untitled'), 'word-counter')
  assert.ok(forUnsent('people.csv') && forUnsent('a.yaml') && !forUnsent('notes.md'))
})

test('handoffs are offered only on the family’s origin', () => {
  onPage('https://example.org/plumb/')
  assert.equal(canHandOff(), false)
  assert.equal(handOff('unsaid', new File(['x'], 'x.json')), 'unsupported')
})

test('a handoff opens the app with a one-time token and answers its tab once', async () => {
  const opened = onPage('https://bowo-prasetyo.github.io/plumb/')
  assert.equal(handOff('unsaid', new File(['{"a":1}'], 'data.json'), 'json-formatter'), 'opened')
  const token = /^https:\/\/bowo-prasetyo\.github\.io\/unsaid\/json-formatter#receive=([\w-]+)$/.exec(opened[0])?.[1]
  assert.ok(token, opened[0])
  // Unsaid's side, asking on its channel.
  const got = await new Promise((resolve) => {
    const ch = new BroadcastChannel('unsaid-tabs')
    ch.onmessage = async ({ data }) => {
      if (data?.token !== token) return
      ch.close()
      resolve({ name: data.name, text: await data.file.text() })
    }
    ch.postMessage({ want: token })
  })
  assert.deepEqual(got, { name: 'data.json', text: '{"a":1}' })
})

test('Plumb receives a file handed to it, with its name, or null when none comes', async () => {
  const sender = new BroadcastChannel('plumb-tabs')
  sender.onmessage = ({ data }) => {
    if (data?.want === 'token-123456') sender.postMessage({ token: 'token-123456', file: new Blob(['# Notes']), name: 'notes.md' })
  }
  const file = await receiveFile('token-123456')
  assert.equal(file.name, 'notes.md')
  assert.equal(await file.text(), '# Notes')
  assert.equal(await receiveFile('token-nobody-sends', 200), null)
  sender.close()
})

test('Instruments, the page of all the apps, is linked at its real address with no parameters', () => {
  assert.equal(INSTRUMENTS_URL, 'https://bowo-prasetyo.github.io/projects/')
})

test('Instruments opens in the interface’s language: its Indonesian and Japanese pages, else the English one', () => {
  assert.equal(instrumentsUrl('en'), 'https://bowo-prasetyo.github.io/projects/')
  assert.equal(instrumentsUrl('id'), 'https://bowo-prasetyo.github.io/projects/id/')
  assert.equal(instrumentsUrl('ja'), 'https://bowo-prasetyo.github.io/projects/ja/')
  assert.equal(instrumentsUrl('en-XA'), 'https://bowo-prasetyo.github.io/projects/')
  assert.equal(instrumentsUrl('toString'), 'https://bowo-prasetyo.github.io/projects/')
})
