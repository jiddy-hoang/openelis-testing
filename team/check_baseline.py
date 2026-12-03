"""Validate the team's release/image lock and documentation links (no app tests)."""
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent.parent
runtime = ROOT / 'team/runtime'
baseline = json.loads((ROOT/'team/BASELINE.json').read_text(encoding='utf-8'))
assert baseline['release'] == '3.3.0'
assert baseline['commit'] == 'bcead488e7c6a633113a5981bb2131690c1dbab3'
lock = {x['service']: x['image'] for x in json.loads((runtime/'images.lock.json').read_text(encoding='utf-8'))}
services = json.loads((runtime/'compose.json').read_text(encoding='utf-8'))['services']
assert set(lock) == set(services)
for name, service in services.items():
    assert service['image'] == lock[name]
    assert re.search(r'@sha256:[0-9a-f]{64}$', service['image'])
for path in [ROOT/'README.md', *list((ROOT/'team').glob('*.md'))]:
    for link in re.findall(r'\]\(([^)]+)\)', path.read_text(encoding='utf-8')):
        if not link.startswith(('http:', 'https:', '#')):
            assert (path.parent / link.split('#')[0]).exists(), (path, link)
print('PASS: release lock, 5 image digests and local Markdown links. Not an application test.')
