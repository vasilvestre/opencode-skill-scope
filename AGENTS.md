# opencode-skill-scope

`index.js` is an OpenCode v2 `context` hook that edits the `<available_skills>`
list. `suggest.js` writes the prompt of the `/skill-scope` command. Tests sit
beside them, `npm test` runs them.

- When in doubt, hide nothing. Only an explicit `"never"` applies everywhere.
- Decide once per session. A changing list breaks the prompt cache.
- Do not use permissions to hide: they also refuse the load.
- `ctx.skill.list()` does not expose `metadata`, so the plugin reads `SKILL.md`.
- A skill may say where it is relevant, never that it is recommended.
- Usage may suggest a rule, never apply one: a hidden skill is loaded less, so
  the count would confirm itself.
- Commit subjects: imperative, 72 characters or fewer, no trailing period.
  No em dashes in prose.
- `bench/` proves the behaviour with a real model, through pearl. Run it again after
  a change to the note or to the format of the list. `bench/.work/` describes your
  own machine: never commit it.
