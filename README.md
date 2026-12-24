# opencode-skill-scope

Shows the model only the skills that fit the current project, in OpenCode v2.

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
