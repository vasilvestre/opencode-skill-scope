# Does hiding skills cost anything?

Four small Git repositories, run with [pearl](https://github.com/vasilvestre/pearl).
Each asks for code that follows a rule of an invented company, Kestrel. The rule
is written in one skill and nowhere else, so a trial passes only when the model
finds that skill and loads it.

| Fixture | The skill it needs is | What it proves |
| --- | --- | --- |
| `go-shown` | listed: `go.mod` is there | The filter keeps what fits |
| `php-shown` | listed: `composer.json` is there | The same, for another language |
| `php-from-scratch` | hidden: no `composer.json` yet | The model loads a hidden skill by ID |
| `php-inside-go` | hidden: `composer.json` is not at the root | The same, when the condition is wrong |

| Arm | Skills |
| --- | --- |
| `no-house-skill` | Yours, without Kestrel's: the control, it must fail |
| `all-skills` | Yours and Kestrel's, no plugin |
| `scoped` | The same, with the plugin |

## Results

2026-12-24, OpenCode 2.6.3, `muse-ember-1.1`, five trials per fixture and arm, 90
installed skills plus Kestrel's two. The table of the plugin says `"never"` for
50 skills and gives conditions to the Go, Rust, PHP and Symfony ones.

| Arm | Passed | Loaded the right skill | First request | Whole trial | Steps |
| --- | --- | --- | --- | --- | --- |
| `no-house-skill` | 0 of 20 | 0 of 20 | 17,795 | 291,748 | 12 |
| `all-skills` | 20 of 20 | 20 of 20 | 17,919 | 154,083 | 8 |
| `scoped` | 20 of 20 | 20 of 20 | 11,146 | 107,788 | 8 |

Tokens and steps are medians, input only.

- The first request is 38% smaller, the whole trial 30% smaller.
- The skill was hidden in 10 of the 20 `scoped` trials. The model loaded it by ID
  every time.
- It is not cheaper here: $0.0025 a trial against $0.0022. The provider caches
  the list, so the tokens saved were almost free, and output varies more.
- The prompt cache holds within a session: 892 tokens outside the cache per step,
  against 830.

What this does not say: these skills have names that announce their content, and
each request mentions Kestrel's conventions. A hidden skill with a vague name, or
a request that gives no hint, is not tested. Neither is another model. The tests
check one rule, not the quality of the code.

## Run it

You need Docker, pearl, and a pearl suite whose `base` names your model.

```bash
python3 bench/prepare.py SUITE.json SKILLS.json TABLE.json
bench/selfcheck.sh
pearl run bench/.work/suite.json --name scope
python3 bench/report.py jobs/scope
```

`prepare.py` explains its three files. It links the fixtures into Harbor's cache,
under `skill-scope/`, because pearl reads tasks from there only. It copies the
front matter of your skills, not their body.

`selfcheck.sh` calls no model. It checks that every test accepts code that
follows the rule and refuses the same code without it.
