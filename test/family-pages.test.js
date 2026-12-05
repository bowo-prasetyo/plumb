// src/family-pages.json lists the family pages Plumb links or hands files to, for
// build/check-family-links.mjs (here and in the other three apps' CI).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { unsaidPageFor } from '../src/family.js'

const list = JSON.parse(readFileSync(new URL('../src/family-pages.json', import.meta.url), 'utf8'))

test('family-pages.json is a valid list for Plumb', () => {
  assert.equal(list.self, 'plumb')
  assert.ok(list.page.includes('{slug}'))
  for (const [app, pages] of Object.entries(list.links)) {
    assert.ok(['unsent', 'unsaid', 'intact'].includes(app), app)
    for (const page of pages) assert.match(page, /^(|[a-z0-9]+(?:-[a-z0-9]+)*)$/, app)
  }
})

test('it lists every Unsaid page "Open in Unsaid" opens, and every app home Plumb links to', () => {
  for (const name of ['a.json', 'a.yaml', 'a.yml', 'a.csv', 'a.tsv', 'a.xml', 'a.md', 'Untitled']) {
    assert.ok(list.links.unsaid.includes(unsaidPageFor(name)), `${name} -> ${unsaidPageFor(name)}`)
  }
  for (const app of ['unsent', 'unsaid', 'intact']) assert.ok(list.links[app].includes(''), app)
})
