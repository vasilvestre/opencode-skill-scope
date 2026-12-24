import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import plugin, { declaredPatterns, filterList, listedSkills, matcher, projectFiles, userRule, verdict } from './index.js'

const skill = (id, text = 'about') => `  <skill>\n    <id>${id}</id>\n    <name>${id}</name>\n    <description>${text}</description>\n  </skill>`
const list = (...ids) => `Skills help.\n<available_skills>\n${ids.map((id) => skill(id)).join('\n')}\n</available_skills>\nAfter.`

function project(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-scope-'))
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true })
    fs.writeFileSync(path.join(dir, name), text)
  }
  return dir
}

async function start({ dir, skills = {}, declared = {} }) {
  let hook
  const home = project(Object.fromEntries(Object.entries(declared).map(([id, value]) => [`${id}/SKILL.md`, `---\nname: ${id}\nmetadata:\n  workspace-contains: ${value}\n---\nBody\n`])))
  await plugin.setup({
    options: { skills, log: false },
    location: { directory: dir },
    skill: { list: async () => ({ data: Object.keys(declared).map((id) => ({ id, path: path.join(home, id, 'SKILL.md') })) }) },
    session: { hook: async (_name, fn) => void (hook = fn) },
  })
  return async (text, sessionID = 's1') => {
    const event = { sessionID, system: [{ type: 'text', text: 'Rules.' }, { type: 'text', text }] }
    await hook(event)
    assert.equal(event.system[0].text, 'Rules.')
    return event.system[1].text
  }
}

test('a plain name is at the root, ** goes to any depth', () => {
  const hit = (glob, file) => matcher(glob).test(file)
  assert.ok(hit('go.mod', 'go.mod'))
  assert.ok(!hit('go.mod', 'test/fixtures/go.mod'))
  assert.ok(!hit('go.mod', 'goxmod'))
  assert.ok(hit('**/go.mod', 'go.mod') && hit('**/go.mod', 'tools/x/go.mod'))
  assert.ok(!hit('**/go.mod', 'cargo.mod'))
  assert.ok(hit('*.tf', 'main.tf') && !hit('*.tf', 'infra/main.tf'))
  assert.ok(hit('src/**/*.php', 'src/a/b/c.php') && hit('src/**/*.php', 'src/c.php'))
  assert.ok(hit('src/**', 'src/a/b.php') && !hit('src/**', 'lib/src/a.php'))
})

test('patterns come from the metadata block only', () => {
  const front = (yaml) => `---\n${yaml}\n---\nBody\n  workspace-contains: body.txt\n`
  assert.deepEqual(declaredPatterns(front('name: a\nmetadata:\n  author: me\n  workspace-contains: "composer.json symfony.lock"')), ['composer.json', 'symfony.lock'])
  assert.deepEqual(declaredPatterns(front('metadata:\n  workspace-contains: go.mod\nlicense: MIT')), ['go.mod'])
  assert.deepEqual(declaredPatterns(front('metadata:\r\n  workspace-contains: go.mod\r')), ['go.mod'])
  assert.deepEqual(declaredPatterns(front('name: a\nother:\n  workspace-contains: go.mod')), [])
  assert.deepEqual(declaredPatterns('no front matter'), [])
})

test('an exact rule wins over a glob, and the last glob wins', () => {
  const rules = { 'golang-testing': 'always', 'golang-*': 'go.mod', '*-testing': 'never' }
  assert.equal(userRule(rules, 'golang-testing'), 'always')
  assert.equal(userRule(rules, 'rust-testing'), 'never')
  assert.equal(userRule(rules, 'golang-style'), 'go.mod')
  assert.equal(userRule(rules, 'toString'), undefined)
})

test('the user has the last word over what a skill declares', () => {
  assert.equal(verdict('always', ['go.mod'], []), null)
  assert.equal(verdict('never', ['go.mod'], ['go.mod']), 'never')
  assert.equal(verdict(['a', 'b'], [], ['b']), null)
  assert.equal(verdict(undefined, ['go.mod'], ['main.rs']), 'irrelevant')
})

test('a skill without a condition is shown, and so is everything when the project is unknown', () => {
  assert.equal(verdict(undefined, [], []), null)
  assert.equal(verdict(undefined, ['go.mod'], null), null)
  assert.equal(verdict('go.mod', [], null), null)
  assert.equal(verdict('never', [], null), 'never')
})

test('files cover the whole repository, new files too, without the ignored ones', async () => {
  const dir = project({ 'composer.json': '{}', 'api/a.php': '', '.gitignore': 'vendor/', 'vendor/go.mod': '', 'é b.txt': '' })
  execFileSync('git', ['init', '-q'], { cwd: dir })
  const files = await projectFiles(path.join(dir, 'api'))
  assert.deepEqual(files.sort(), ['.gitignore', 'api/a.php', 'composer.json', 'é b.txt'].sort())
  assert.equal(await projectFiles(project({ 'go.mod': '' })), null)
})

test('the list loses the hidden entries and names only the irrelevant ones', () => {
  const out = filterList(list('git', 'php', 'pptx'), new Map([['php', 'irrelevant'], ['pptx', 'never'], ['git', null]]))
  assert.deepEqual(listedSkills(out), ['git'])
  assert.match(out, /none of their files: php\. Load one by ID/)
  assert.ok(!out.includes('pptx'))
  assert.ok(out.startsWith('Skills help.') && out.endsWith('\nAfter.'))
})

test('a project shows its own skills, by declaration or by the user table', async () => {
  const dir = project({ 'go.mod': 'module x' })
  execFileSync('git', ['init', '-q'], { cwd: dir })
  const ask = await start({ dir, declared: { go: 'go.mod', php: '"composer.json"' }, skills: { 'rust-*': 'Cargo.toml', docs: 'never' } })
  assert.deepEqual(listedSkills(await ask(list('go', 'php', 'rust-a', 'docs', 'git'))), ['go', 'git'])
})

test('a session keeps its first decision, a new one looks again', async () => {
  const dir = project({ 'a.txt': '' })
  execFileSync('git', ['init', '-q'], { cwd: dir })
  const ask = await start({ dir, skills: { go: 'go.mod' } })
  const first = await ask(list('go', 'git'))
  fs.writeFileSync(path.join(dir, 'go.mod'), '')
  assert.equal(await ask(list('go', 'git')), first)
  assert.deepEqual(listedSkills(await ask(list('go', 'git'), 's2')), ['go', 'git'])
})

test('an unknown list format is left alone', async () => {
  const ask = await start({ dir: os.tmpdir(), skills: { go: 'never' } })
  for (const text of ['no list', '<available_skills>\n- go: about\n</available_skills>']) assert.equal(await ask(text), text)
})
