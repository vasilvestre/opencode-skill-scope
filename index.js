// skill-scope: OpenCode v2 plugin.
//
// OpenCode announces every installed skill in every request. This plugin takes
// out the ones that do not fit the project. A skill declares the files it is
// about, code checks them, and the user has the last word:
//
//   metadata:
//     workspace-contains: "composer.json"
//
// It hides, it does not block: a hidden skill still loads by ID. Permission
// rules would refuse it, and a user's `skill * allow` would cancel them.
//
// When in doubt it hides nothing: no git repository, git too slow, or a list
// whose format changed. Only an explicit "never" applies everywhere.

import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { promisify } from 'node:util'
import { makeLogger } from '@vasilvestre/opencode-plugin-kit'

const run = promisify(execFile)
const MAX_SESSIONS = 200

const source = (glob) =>
  glob.replace(/\*\*\/|\*\*|\*|[.+?^${}()|[\]\\]/g, (m) =>
    m === '**/' ? '(?:.*/)?' : m === '**' ? '.*' : m === '*' ? '[^/]*' : `\\${m}`,
  )

// As in VS Code's `workspaceContains`: "go.mod" is the one at the root of the
// repository, "**/go.mod" is any of them. A test fixture must not count.
export const matcher = (glob) => new RegExp(`^${source(glob)}$`)

// The patterns of a SKILL.md, separated by spaces like `allowed-tools`: the
// Agent Skills spec allows only strings under `metadata`.
export function declaredPatterns(text) {
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? ''
  const block = /^metadata:[ \t]*\r?\n((?:[ \t]+.*(?:\r?\n|$)|\r?\n)*)/m.exec(front)?.[1] ?? ''
  const value = /^[ \t]+workspace-contains:[ \t]*(.+?)[ \t]*$/m.exec(block)?.[1] ?? ''
  return value.replace(/^(["'])(.*)\1$/, '$2').split(/\s+/).filter(Boolean)
}

// The user's rule for a skill: its exact ID first, then the last matching glob.
export function userRule(rules, id) {
  if (Object.hasOwn(rules, id)) return rules[id]
  return Object.entries(rules).findLast(([glob]) => glob.includes('*') && matcher(glob).test(id))?.[1]
}

// "never", "irrelevant" or null for a skill to show. `files` is null when the
// project could not be read.
export function verdict(rule, declared, files) {
  if (rule === 'never') return 'never'
  if (rule === 'always') return null
  const patterns = rule === undefined ? declared : [rule].flat()
  if (!files || patterns.length === 0) return null
  const matchers = patterns.map(matcher)
  return files.some((file) => matchers.some((re) => re.test(file))) ? null : 'irrelevant'
}

// Every file of the repository, new ones included, ignored ones left out.
export async function projectFiles(directory) {
  try {
    const { stdout } = await run('git', ['ls-files', '-coz', '--exclude-standard', '--full-name', ':/'], {
      cwd: directory,
      maxBuffer: 1 << 28,
      timeout: 5000,
    })
    return stdout.split('\0').filter(Boolean)
  } catch {
    return null
  }
}

const LIST = /<available_skills>[\s\S]*?<\/available_skills>/
const ENTRY = /\s*<skill>\s*<id>([^<]+)<\/id>[\s\S]*?<\/skill>/g

export const listedSkills = (text) => [...(LIST.exec(text)?.[0] ?? '').matchAll(ENTRY)].map((m) => m[1])

export function filterList(text, verdicts) {
  const later = []
  const out = text.replace(LIST, (list) =>
    list.replace(ENTRY, (entry, id) => {
      const why = verdicts.get(id)
      if (why === 'irrelevant') later.push(id)
      return why ? '' : entry
    }),
  )
  if (later.length === 0) return out
  const note = `\nInstalled but not listed, because this project has none of their files: ${later.join(', ')}. Load one by ID when the task needs it.`
  return out.replace('</available_skills>', () => `</available_skills>${note}`)
}

export default {
  id: 'vasilvestre.opencode-skill-scope',

  async setup(ctx) {
    const rules = ctx.options?.skills ?? {}
    const log = makeLogger('opencode-skill-scope', ctx.options)
    // One decision per session: a list that changes midway breaks the
    // provider's prompt cache.
    const sessions = new Map()

    async function decide() {
      const [files, skills] = await Promise.all([
        projectFiles(ctx.location.directory),
        Promise.resolve(ctx.skill.list()).then((r) => r?.data ?? [], () => []),
      ])
      const paths = new Map(skills.map((skill) => [skill.id, skill.path]))
      const known = new Map()
      return async (id) => {
        if (!known.has(id)) {
          const rule = userRule(rules, id)
          const file = rule === undefined && paths.get(id)
          const declared = file ? await readFile(file, 'utf8').then(declaredPatterns, () => []) : []
          known.set(id, verdict(rule, declared, files))
        }
        return known.get(id)
      }
    }

    await ctx.session.hook('context', async (event) => {
      const part = event.system?.find?.((p) => typeof p?.text === 'string' && LIST.test(p.text))
      if (!part) return
      const first = !sessions.has(event.sessionID)
      if (first) {
        if (sessions.size >= MAX_SESSIONS) sessions.delete(sessions.keys().next().value)
        sessions.set(event.sessionID, decide())
      }
      const judge = await sessions.get(event.sessionID)
      const ids = listedSkills(part.text)
      const verdicts = new Map(await Promise.all(ids.map(async (id) => [id, await judge(id)])))
      const before = part.text.length
      part.text = filterList(part.text, verdicts)
      if (first) {
        const count = (why) => [...verdicts.values()].filter((v) => v === why).length
        log('scope', { listed: ids.length, irrelevant: count('irrelevant'), never: count('never'), chars: part.text.length - before })
      }
    })
  },
}
