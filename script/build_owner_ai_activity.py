#!/usr/bin/env python3
"""Export aggregate personal Codex metadata only. No conversation text or identifiers."""
import csv,json,sqlite3
from collections import Counter
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
root=Path(__file__).resolve().parents[1]
zone=ZoneInfo('America/Los_Angeles')
connection=sqlite3.connect(f'file:{Path.home()}/.codex/state_5.sqlite?mode=ro',uri=True)
counts=Counter()
for (created,) in connection.execute("SELECT created_at FROM threads WHERE cwd=? AND source='vscode' AND agent_path IS NULL AND attached_thread_parent_id IS NULL",(str(root),)):
    month=datetime.fromtimestamp(created,zone).strftime('%Y-%m')
    if '2025-12'<=month<='2026-11':counts[month]+=1
connection.close()
report=json.loads((root/'public/scale-yourself/data.js').read_text().split('=',1)[1].strip().rstrip(';'))
rows=[{'month':m['month'],'codex_threads_started':counts[m['month']],'site_authored_commits':m['site_ben']} for m in report['months']]
data={'scope':'Top-level personal Codex threads started in my site workspace; retained local metadata only. Subagents and other workspaces excluded.','months':rows,'total_threads':sum(counts.values()),'first_recorded_month':min(counts)}
(root/'public/scale-yourself/ai-activity.js').write_text('window.AI_ACTIVITY = '+json.dumps(data,indent=2)+';\n')
with (root/'public/scale-yourself/ai-activity.csv').open('w') as f:
    w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
print(json.dumps(data,indent=2))
