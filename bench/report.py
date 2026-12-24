#!/usr/bin/env python3
"""Reads a run: report.py RUN_DIR

Total tokens follow the number of steps, which varies from one trial to the
next. The first request does not: it is what the plugin changes.
"""
import json, sys
from collections import defaultdict
from pathlib import Path
from statistics import median

rows = defaultdict(list)
for result in Path(sys.argv[1]).glob('*-s*/*__*/result.json'):
    trial = result.parent
    reward = ((json.loads(result.read_text()).get('verifier_result') or {}).get('rewards') or {}).get('reward')
    if reward is None:
        continue
    requests, skills = [], []
    for line in (trial / 'agent/opencode-v2.txt').read_text(errors='replace').splitlines():
        try:
            event = json.loads(line)
        except ValueError:
            continue
        part = event.get('part') or {}
        if event.get('type') == 'step_finish':
            t = part['tokens']
            requests.append(t['input'] + t['cache']['read'] + t['cache']['write'])
        elif part.get('tool') == 'skill':
            skills.append(part['state']['input'].get('id'))
    task = trial.name.split('__')[0]
    house = 'kestrel-go-errors' if task.startswith('go') else 'kestrel-php-errors'
    rows[trial.parent.name.rsplit('-s', 1)[0], task].append((reward == 1, house in skills, requests[0], len(requests), sum(requests), [s for s in skills if s != house]))

print(f"{'arm':16}{'fixture':18}{'pass':>6}{'loaded':>8}{'first':>8}{'steps':>7}{'total':>9}  other skills")
total = defaultdict(list)
def line(arm, task, r):
    others = sorted({s for x in r for s in x[5]})
    print(f"{arm:16}{task:18}{sum(x[0] for x in r):>3}/{len(r):<2}{sum(x[1] for x in r):>5}/{len(r):<2}" + ''.join(f'{median(x[i] for x in r):>{w}.0f}' for i, w in ((2, 8), (3, 7), (4, 9))) + '  ' + ', '.join(others))
for (arm, task), r in sorted(rows.items()):
    line(arm, task, r)
    total[arm] += r
print()
for arm, r in total.items():
    line(arm, 'all', r)
