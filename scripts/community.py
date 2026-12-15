"""Validate PR articles as data. Do not import or run contributed analysis programs."""
from pathlib import Path
import hashlib, json, runpy, re, sys, datetime

root = Path(__file__).resolve().parents[1]
cli = runpy.run_path(str(root / 'public/second-look.py'))
catalog = {d['id']: d for d in cli['read'](root / 'lib/archive.json')}
required_keys = set(cli['FIELDS']) | {'lane', 'dataset', 'version', 'date', 'kind'}
optional_keys = {'parent_id', 'parent_revision', 'related_datasets', 'next_question', 'research_question'}

out = []
for f in sorted((root / 'community/findings').glob('*.json')):
    if f.is_symlink() or not re.fullmatch('[a-z0-9-]{2,54}', f.stem):
        sys.exit('Bad article path: ' + str(f))
    r = cli['read'](f)
    keys = set(r)
    if not required_keys.issubset(keys) or (keys - required_keys - optional_keys):
        sys.exit('Unexpected or missing article fields: ' + str(f))
    cli['validate'](r)
    d = catalog[r['dataset']]
    if d['version'] != r['version']:
        sys.exit('Unknown data revision: ' + str(f))
    for rel in r.get('related_datasets', []):
        rd = catalog.get(rel.get('dataset', ''))
        if not rd or rd['version'] != rel.get('version'):
            sys.exit('Unknown related dataset revision: ' + str(f))
    date = datetime.datetime.strptime(r.pop('date'), '%Y-%m-%d').replace(tzinfo=datetime.timezone.utc)
    t = int(date.timestamp() * 1000)
    if r.get("research_question"):
        key = [r['dataset'], r['version'], r['research_question'].strip()]
        r['question_id'] = hashlib.sha256(json.dumps(key, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest()
    out.append(dict(r, id='paper-' + f.stem, created=t, updated=t, revision=1, mine=False, community=True))

(root / 'lib/community-papers.json').write_bytes(cli['encode'](out))
print(len(out), 'community articles')
