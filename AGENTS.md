# opencode-skill-scope

One file, `index.js`: an OpenCode v2 `context` hook that edits the
`<available_skills>` list. Tests sit beside it, `npm test` runs them.

- When in doubt, hide nothing. Only an explicit `"never"` applies everywhere.
- Decide once per session. A changing list breaks the prompt cache.
- Do not use permissions to hide: they also refuse the load.
- `ctx.skill.list()` does not expose `metadata`, so the plugin reads `SKILL.md`.
- A skill may say where it is relevant, never that it is recommended.
- Commit subjects: imperative, 72 characters or fewer, no trailing period.
  No em dashes in prose.
