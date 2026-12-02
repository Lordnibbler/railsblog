#!/usr/bin/env python3
"""Rebuild sanitized report activity from local git metadata (no source export)."""
import csv
import json
import subprocess
from collections import Counter
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/scale-yourself'
REPOS = {'site': ROOT, 'game': Path.home() / 'Code/swift/squares'}
MONTHS = ['2025-12'] + [f'2026-{n:02}' for n in range(1, 12)]
NOTES = [
    'Dependency maintenance in the site; no Ben-authored commits recorded in these two repos.',
    'Replaced webpack/Shakapacker with esbuild and expanded site tests.',
    'Updated Tailwind and fixed flash messaging.',
    'Upgraded the site’s Ruby/Rails stack and authentication/admin dependencies.',
    'Expanded SquareCrusher tests, resolved compiler warnings, and fixed a memory leak.',
    'Simplified site CI and container deployment; reduced the JavaScript bundle.',
    'Updated esbuild and maintained site dependencies.',
    'Small site fixes and dependency maintenance.',
    'Built the Creative Engineering Lab; refreshed the frontend and moved the gallery to PostgreSQL.',
    'Refined SquareCrusher progression, game pacing, scoring, lifecycle, and leaderboard behavior; hardened the Lab.',
    'Fixed site indexing and Markdown issues, updated dependencies, and refreshed deployment documentation.',
    'Fixed legacy article links and applied framework/security maintenance.'
]
counts = {m: Counter() for m in MONTHS}
heads = {}
for name, path in REPOS.items():
    heads[name] = subprocess.check_output(['git','-C',str(path),'rev-parse','HEAD'],text=True).strip()
    rows = subprocess.check_output(['git','-C',str(path),'log','--first-parent','--format=%ct%x09%an'],text=True)
    for row in rows.splitlines():
        stamp, author = row.split('\t', 1)
        month = datetime.fromtimestamp(int(stamp), ZoneInfo('America/Los_Angeles')).strftime('%Y-%m')
        if month not in counts: continue
        if author == 'Ben Radler': kind = 'ben'
        elif '[bot]' in author.lower() or 'dependabot' in author.lower(): kind = 'bot'
        else: kind = 'other'
        counts[month][f'{name}_{kind}'] += 1
fields = ['month','site_ben','site_bot','site_other','game_ben','game_bot','game_other','summary']
records = [{'month':m, **{f:counts[m][f] for f in fields[1:-1]}, 'summary':NOTES[i]} for i,m in enumerate(MONTHS)]
with (OUT/'activity.csv').open('w',newline='') as f:
    writer = csv.DictWriter(f, fieldnames=fields); writer.writeheader(); writer.writerows(records)
data = {'period':'December 2025 – November 2026','timezone':'America/Los_Angeles','heads':heads,'months':records}
(OUT/'data.js').write_text('window.REPORT_DATA = '+json.dumps(data,ensure_ascii=False,indent=2)+';\n')
print(json.dumps({'totals':{f:sum(r[f] for r in records) for f in fields[1:-1]},'months':len(records)},indent=2))
