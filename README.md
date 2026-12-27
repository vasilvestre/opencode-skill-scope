# opencode-skill-scope

[![CI](https://github.com/vasilvestre/opencode-skill-scope/actions/workflows/ci.yml/badge.svg)](https://github.com/vasilvestre/opencode-skill-scope/actions/workflows/ci.yml)

Shows the model only the skills that fit the current project, in OpenCode v2.

This project is not built by the OpenCode team and is not affiliated with it in any way.

Only OpenCode v2 is supported. OpenCode v1 is not.

> **Experimental.** Tested with one model and four small projects. The name of the
> `workspace-contains` key may change if OpenCode or Agent Skills adopt one.

OpenCode announces every installed skill in every request: the PHP ones in a Go
project, the Word ones everywhere. This plugin takes out the ones that do not
fit. A hidden skill still loads when you name it.

Measured with 92 skills on four small projects: the first request is 38% smaller,
and the model still found the right skill in 20 trials of 20, hidden or not. See
the [benchmark](bench/README.md), with what it does not prove.

## Install

```jsonc
{
  "plugins": [
    {
      "package": "@vasilvestre/opencode-skill-scope",
      "options": {
        "skills": {
          "golang-*": "go.mod",
          "symfony-*": ["symfony.lock", "**/symfony.lock"],
          "pptx": "never"
        }
      }
    }
  ]
}
```

## Who decides

1. **The skill** states a fact: the files it is about.
2. **The plugin** checks that fact with code. No model is asked.
3. **You** have the last word, in the `skills` option.

A skill states its files in its own `SKILL.md`. The key sits under `metadata`,
which the [Agent Skills](https://agentskills.io/specification.md) specification
leaves open, so other tools ignore it:

```yaml
---
name: symfony-forms
description: Build and test Symfony forms.
metadata:
  workspace-contains: "symfony.lock"
---
```

Separate several patterns with spaces. One match is enough.

## Let your agent suggest the rules

```text
/skill-scope
```

The plugin gives the model your skills, their current rules, and how often each
one was loaded. The model proposes conditions and says why. It writes them to
your configuration only after you say yes. You can add a wish:
`/skill-scope only the Go ones`.

- Loads are counted on your machine, in OpenCode's plugin storage, from the day
  you install the plugin: skill ID, number, and the names of the last five
  projects. The names go to your model when you run the command.
- `"never"` is suggested after 14 days of counting, not before.
- A skill loaded while hidden is a sign that its rule is too strict. The command
  points it out.
- Nothing changes by itself. A hidden skill is loaded less, so a plugin that hid
  what is little used would prove itself right.

## Patterns

They follow the `workspaceContains` event of VS Code, from the root of the Git
repository.

| Pattern | Matches |
| --- | --- |
| `go.mod` | The file at the root |
| `**/go.mod` | The file at any depth, test fixtures included |
| `config/*.php` | PHP files directly in `config/` |

Files that Git ignores do not count. New files do.

## Options

| Option | Default | Description |
| --- | --- | --- |
| `skills` | `{}` | Skill ID or glob, to a pattern, a list of patterns, `"always"` or `"never"`. An exact ID wins over a glob, and the last matching glob wins. |
| `log` | `false` | `true` writes to the shared metrics file, a string writes to that file. |
| `rollout` | none | Percentage of the sessions that get the plugin, from 0 to 100. See below. |

## Compare with and without

```jsonc
"options": { "log": true, "rollout": 50 }
```

Half of your sessions keep the full list, the other half get the filtered one. A
session keeps its group, and its subagents and forks follow it. Only sessions
where a skill would be hidden are drawn: elsewhere the plugin changes nothing.

`node measure.mjs --rollout`, in
[not-oh-my-opencode](https://github.com/vasilvestre/not-oh-my-opencode), compares
the two groups.

## Behaviour

- A skill with no condition is always shown.
- Outside a Git repository, conditions hide nothing. `"never"` still applies.
- One line lists the skills hidden by a condition, so the model can load one by
  ID, for example in an empty project. It does not list the `"never"` ones.
- The decision holds for the whole session: a list that changes midway breaks
  the prompt cache. Start a new session after you add the first `go.mod`.
- It hides, it does not block. To forbid a skill, use a `deny` permission.
- If a future OpenCode changes the format of its list, the plugin changes
  nothing.

## Development

```bash
npm install
npm test
```
