import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { suggestion } from './suggest.js'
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

async function start({ dir, skills = {}, declared = {}, options = {}, get }) {
  let hook
  const home = project(Object.fromEntries(Object.entries(declared).map(([id, value]) => [`${id}/SKILL.md`, `---\nname: ${id}\nmetadata:\n  workspace-contains: ${value}\n---\nBody\n`])))
  await plugin.setup({
    options: { skills, log: false, ...options },
    location: { directory: dir },
    skill: { list: async () => ({ data: Object.keys(declared).map((id) => ({ id, path: path.join(home, id, 'SKILL.md') })) }) },
    session: { hook: async (_name, fn) => void (hook = fn), get },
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

test('a rollout filters its share of the sessions, and draws only those with something to hide', async () => {
  const dir = project({ 'a.txt': '' })
  const log = path.join(dir, 'metrics.jsonl')
  const parents = { child: 'parent' }
  const get = async ({ sessionID }) => ({ id: sessionID, parentID: parents[sessionID] })
  const events = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : []).filter((e) => e.event === 'rollout')

  const off = await start({ dir, skills: { docs: 'never' }, options: { rollout: 0, log }, get })
  assert.equal(await off(list('docs', 'git')), list('docs', 'git'))
  await off(list('git'), 'nothing-to-hide')
  assert.deepEqual(events().map((e) => [e.sessionID, e.on]), [['s1', false]])

  const half = await start({ dir, skills: { docs: 'never' }, options: { rollout: 50, log }, get })
  const shown = async (id) => listedSkills(await half(list('docs', 'git'), id)).length
  const counts = await Promise.all(Array.from({ length: 60 }, (_, i) => shown(`s${i}`)))
  assert.deepEqual([...new Set(counts)].sort(), [1, 2])
  assert.equal(await shown('child'), await shown('parent'))
})

test('an unknown list format is left alone', async () => {
  const ask = await start({ dir: os.tmpdir(), skills: { go: 'never' } })
  for (const text of ['no list', '<available_skills>\n- go: about\n</available_skills>']) assert.equal(await ask(text), text)
})

test('loads are counted, and the command hands them to the model with the rules', async () => {
  const dir = project({ 'go.mod': '' })
  execFileSync('git', ['init', '-q'], { cwd: dir })
  const home = project({ 'php/SKILL.md': '---\nname: php\nmetadata:\n  workspace-contains: composer.json\n---\n' })
  const kept = new Map()
  const hooks = {}
  let command
  let sent
  await plugin.setup({
    options: { skills: { docs: 'never' }, log: false },
    location: { directory: dir },
    skill: { list: async () => ({ data: [{ id: 'php', path: path.join(home, 'php/SKILL.md'), description: 'For PHP' }, { id: 'docs' }, { id: 'git' }] }) },
    session: { hook: async (name, fn) => void (hooks[name] = fn), prompt: async (input) => void (sent = input) },
    tool: { hook: async (name, fn) => void (hooks[name] = fn) },
    command: { transform: async (fn) => fn({ add: (definition) => (command = definition) }) },
    storage: {
      get: async (key) => kept.get(key),
      set: async (key, value) => void kept.set(key, value),
      // One entry a page, so the paging runs too.
      scan: async ({ prefix, after = '' }) => {
        const keys = [...kept.keys()].filter((key) => key.startsWith(prefix) && key > after).sort()
        return { entries: keys.slice(0, 1).map((key) => ({ key, value: kept.get(key) })), next: keys.length > 1 ? keys[0] : undefined }
      },
    },
  })
  await hooks.context({ sessionID: 's1', system: [{ text: list('php', 'docs', 'git') }] })
  const load = (id, status = 'completed') => hooks['execute.after']({ tool: 'skill', sessionID: 's1', status, input: { id } })
  await load('php')
  await load('php')
  await load('git')
  await load('missing', 'error')
  await command.execute({ sessionID: 's1', prompt: { text: 'only PHP' }, delivery: 'queue' })
  assert.equal(sent.sessionID, 's1')
  assert.match(sent.text, /- php \| \["composer\.json"\] \| 2 loads, 2 while hidden, in skill-scope-\w+ \| For PHP/)
  assert.match(sent.text, /- docs \| "never" \| 0 loads/)
  assert.match(sent.text, /- git \| no condition \| 1 loads, 0 while hidden/)
  assert.match(sent.text, /The user adds: only PHP/)
  assert.ok(!sent.text.includes('missing'))
})

test('"never" is suggested only after two weeks of counting', () => {
  const at = (days) => suggestion({ skills: [], uses: new Map(), since: 0, now: days * 86_400_000 })
  assert.match(at(3), /No "never": loads are counted for 3 days only/)
  assert.match(at(14), /"never", in a separate list/)
})
