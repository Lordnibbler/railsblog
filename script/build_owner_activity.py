#!/usr/bin/env python3
"""Rebuild sanitized activity and linked evidence from the two local repositories."""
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
    'Dependency maintenance in my site; no changes authored by me recorded in these two repos.',
    'Replaced webpack/Shakapacker with esbuild and expanded my site tests.',
    'Updated Tailwind and fixed flash messaging.',
    'Upgraded my site’s Ruby/Rails stack and authentication/admin dependencies.',
    'Expanded SquareCrusher tests, resolved compiler warnings, and fixed a memory leak.',
    'Simplified my site’s CI and container deployment; reduced the JavaScript bundle.',
    'Updated esbuild and maintained site dependencies.',
    'Small site fixes and dependency maintenance.',
    'Built my Creative Engineering Lab; refreshed the frontend and moved the gallery to PostgreSQL.',
    'Refined SquareCrusher progression, game pacing, scoring, lifecycle, and leaderboard behavior; hardened my Lab.',
    'Fixed site indexing and Markdown issues, updated dependencies, and refreshed deployment documentation.',
    'Fixed legacy article links and applied framework/security maintenance.'
]
# Curated evidence, not an exhaustive classification. Each entry is checked against history.
SELECTION = [
 ('site',343,['infrastructure'],'A simpler frontend build','Replaced webpack/Shakapacker with esbuild.',True),
 ('site',344,['testing'],'Backfill tests','Expanded the site’s automated test coverage.',False),
 ('site',349,['infrastructure','design'],'Refresh the styling foundation','Updated Tailwind.',False),
 ('site',348,['reliability','design'],'Fix flash messaging','Corrected feedback shown to site visitors.',False),
 ('site',361,['infrastructure'],'Keep Rails current','Upgraded the application framework.',False),
 ('site',362,['infrastructure'],'Move to Ruby 4','Updated the runtime.',False),
 ('game',54,['testing'],'Test the game’s behavior','Added automated tests across the game.',True),
 ('game',56,['reliability'],'Fix a memory leak','Improved the game’s lifecycle reliability.',False),
 ('site',381,['infrastructure'],'Simplify delivery','Simplified the site’s CI workflow.',True),
 ('site',379,['infrastructure'],'Reduce the JavaScript bundle','Trimmed the frontend delivery payload.',False),
 ('site',385,['infrastructure'],'Maintain the build tooling','Updated esbuild.',False),
 ('site',406,['infrastructure','reliability'],'Rework photo delivery','Stored the gallery in PostgreSQL and removed Redis.',False),
 ('site',412,['design'],'Refine the visual identity','Introduced adaptive liquid-glass styling.',False),
 ('site',416,['design','ai','product'],'Open the Creative Engineering Lab','Connected interactive experiences, photography analysis, and operations.',True),
 ('site',402,['testing','reliability'],'Improve loading and test isolation','Addressed frontend performance and isolated the test database.',False),
 ('game',60,['design','product'],'Make the next reward visible','Clarified rank progression, round results, and Crushmart unlocks.',True),
 ('game',61,['product','reliability','testing'],'Find the game’s rhythm','Fixed gameplay bugs and refined the opening difficulty ramp, with regression tests.',False),
 ('game',59,['reliability'],'Keep input responsive','Prevented a signed-out leaderboard from blocking play.',False),
 ('site',419,['design'],'Improve accessibility','Refined portfolio presentation and accessibility.',False),
 ('site',424,['testing','reliability'],'Make production inventory accurate','Fixed production Lab test inventory and map tiles.',False),
 ('site',428,['reliability'],'Fix discovery and indexing','Corrected canonical URLs and gallery indexing.',True),
 ('site',430,['infrastructure'],'Document the real deployment path','Updated development and deployment instructions.',False),
 ('site',432,['reliability'],'Keep older content usable','Fixed legacy article URLs and malformed Markdown links.',True),
]
counts = {m: Counter() for m in MONTHS}
commits = {m: [] for m in MONTHS}
heads, history = {}, {}
for name, path in REPOS.items():
    # Freeze the reviewed evidence snapshot across rebuilds of the report itself.
    previous = OUT / 'data.js'
    saved = json.loads(previous.read_text().removeprefix('window.REPORT_DATA = ').strip().removesuffix(';')) if previous.exists() else {}
    heads[name] = saved.get('heads',{}).get(name) or subprocess.check_output(['git','-C',str(path),'rev-parse','HEAD'],text=True).strip()
    rows = subprocess.check_output(['git','-C',str(path),'log',heads[name],'--first-parent','--format=%H%x09%ct%x09%an%x09%s'],text=True)
    history[name] = []
    for row in rows.splitlines():
        sha, stamp, author, subject = row.split('\t', 3)
        month = datetime.fromtimestamp(int(stamp), ZoneInfo('America/Los_Angeles')).strftime('%Y-%m')
        if month not in counts: continue
        kind = 'ben' if author == 'Ben Radler' else 'bot' if '[bot]' in author.lower() or 'dependabot' in author.lower() else 'other'
        counts[month][f'{name}_{kind}'] += 1
        entry = {'sha':sha,'month':month,'subject':subject,'kind':kind}
        history[name].append(entry)
        if name == 'site':
            commits[month].append({**entry,'url':f'https://github.com/Lordnibbler/railsblog/commit/{sha}'})
fields = ['month','site_ben','site_bot','site_other','game_ben','game_bot','game_other','summary']
records = [{'month':m, **{f:counts[m][f] for f in fields[1:-1]}, 'summary':NOTES[i], 'site_commits':commits[m]} for i,m in enumerate(MONTHS)]
with (OUT/'activity.csv').open('w',newline='') as f:
    writer = csv.DictWriter(f, fieldnames=fields,extrasaction='ignore'); writer.writeheader(); writer.writerows(records)
events=[]
for repo, pr, areas, title, description, milestone in SELECTION:
    matches=[c for c in history[repo] if f'(#{pr})' in c['subject']]
    assert len(matches)==1, f'Expected one evidence commit for {repo} #{pr}'
    c=matches[0]
    events.append({'repo':repo,'pr':pr,'month':c['month'],'areas':areas,'title':title,'description':description,'milestone':milestone,'url':f'https://github.com/Lordnibbler/railsblog/pull/{pr}' if repo=='site' else None})
data={'period':'December 2025 – November 2026','timezone':'America/Los_Angeles','heads':heads,'months':records,'events':events,'areas':{'design':'Design & experience','product':'Product & gameplay','infrastructure':'Build & delivery','reliability':'Reliability & fixes','testing':'Testing','ai':'Applied AI'}}
(OUT/'data.js').write_text('window.REPORT_DATA = '+json.dumps(data,ensure_ascii=False,indent=2)+';\n')
print(json.dumps({'totals':{f:sum(r[f] for r in records) for f in fields[1:-1]},'selected_evidence':len(events),'linked_site_commits':sum(len(v) for v in commits.values())},indent=2))
