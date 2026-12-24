#!/usr/bin/env python3
"""Prepares the pearl suite: images, tasks in Harbor's cache, skills, suite.json.

  prepare.py SUITE.json SKILLS.json TABLE.json

SUITE.json   a pearl suite; its `base` gives the model and the provider
SKILLS.json  your installed skills: [{"id": ..., "src": ["~/dir"]}, ...]
TABLE.json   the `skills` option of the plugin

Everything lands in .work/, which Git ignores: it describes your own machine.
"""
import json, re, shutil, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

here = Path(__file__).resolve().parent
work = here / '.work'
shutil.rmtree(work, ignore_errors=True)
work.mkdir()
suite, skills, table = (json.loads(Path(p).read_text()) for p in sys.argv[1:4])
fixtures = sorted(p.name for p in (here / 'fixtures').iterdir())

build = lambda f: subprocess.run(['docker', 'build', '-q', '--build-arg', f'FIXTURE={f}', '-t', f'skill-scope/{f}:1', here], check=True, stdout=subprocess.DEVNULL)
with ThreadPoolExecutor() as pool:
    list(pool.map(build, fixtures))

# pearl reads tasks from Harbor's cache only.
for f in fixtures:
    link = Path.home() / '.cache/harbor/tasks/packages/skill-scope' / f / 'local'
    link.parent.mkdir(parents=True, exist_ok=True)
    link.unlink(missing_ok=True)
    link.symlink_to(here / 'fixtures' / f)

# The front matter of every skill you have, which is all the list shows. The
# body stays out, so nothing personal enters a container.
for s in skills:
    if not s['src']:
        continue
    text = (Path(s['src'][0]).expanduser() / 'SKILL.md').read_text(errors='replace')
    front = re.match(r'---\r?\n.*?\n---', text, re.S)
    if front:
        (work / 'mine' / s['id']).mkdir(parents=True)
        (work / 'mine' / s['id'] / 'SKILL.md').write_text(front[0] + '\n\nNothing here applies to this benchmark.\n')
shutil.copytree(here / 'skills', work / 'house')
plugin = work / 'plugin'
plugin.mkdir()
for name in ('index.js', 'suggest.js', 'package.json'):
    shutil.copy(here.parent / name, plugin)
shutil.copytree(here.parent / 'node_modules', plugin / 'node_modules')

base = suite['base']
base['environment']['extra_docker_compose'] = [c for c in base['environment'].get('extra_docker_compose', []) if 'ready-images' not in c]
base['datasets'] = [{'name': 'skill-scope'}]
mine, house = str(work / 'mine'), str(work / 'house')
mounts = base['environment'].get('mounts', []) + [{'type': 'bind', 'source': str(plugin), 'target': '/opt/skill-scope', 'read_only': True}]
option = {'package': '/opt/skill-scope', 'options': {'log': '/logs/agent/skill-scope.jsonl', 'skills': table}}
(work / 'suite.json').write_text(json.dumps({
    'base': base,
    'arms': {
        # The control: without the house skill, no fixture should pass.
        'no-house-skill': {'agents': [{'skills': [mine]}]},
        'all-skills': {'agents': [{'skills': [mine, house]}]},
        'scoped': {'agents': [{'skills': [mine, house], 'kwargs': {'opencode_config': {'plugins': [option]}}}], 'environment': {'mounts': mounts}},
    },
    'tasks': {'fixtures': [f'skill-scope/{f}' for f in fixtures]},
    'samples': 5,
    'slots': 8,
}, indent=2))
print(work / 'suite.json', len(list((work / 'mine').iterdir())), 'skills')
