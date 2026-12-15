"""End-to-end offline packaging, RFC 4180 CSV, review packaging and public-record checks with no arbitrary code execution."""
import csv, hashlib, io, json, runpy, tempfile, zipfile
from pathlib import Path
from argparse import Namespace

root = Path(__file__).resolve().parents[1]
api = runpy.run_path(str(root / 'public/second-look.py'))

def reject(fn, why):
    try:
        fn()
    except ValueError as e:
        assert why in str(e), str(e)
        return
    raise RuntimeError("Guard failed: expected " + why)

# 1. Verify bundled second-look-skill.zip stays synchronized with public/SKILL.md and public/second-look.py
with zipfile.ZipFile(root / 'public/second-look-skill.zip') as zf:
    assert zf.read('second-look/SKILL.md') == (root / 'public/SKILL.md').read_bytes()
    assert zf.read('second-look/second-look.py') == (root / 'public/second-look.py').read_bytes()

# 2. Verify RFC 4180 CSV validation (commas, escaped quotes, multiline cells)
buf = io.StringIO()
writer = csv.writer(buf, lineterminator='\n')
writer.writerow(['id', 'quote', 'note'])
writer.writerow(['1', 'hello, "world"', 'line1\nline2'])
writer.writerow(['2', 'plain', ''])
raw_csv = buf.getvalue().encode('utf-8')
sha = hashlib.sha256(raw_csv).hexdigest()
api['check'](raw_csv, {'sha256': sha, 'version': sha[:12], 'fields': ['id', 'quote', 'note'], 'rows': 2})

# 3. Verify article packaging + guards
for r in json.loads((root / 'lib/community-papers.json').read_bytes()):
    with tempfile.TemporaryDirectory() as folder:
        p = Path(folder) / 'study'
        a = Namespace(dataset=r['dataset'], directory=p, offline=root / 'public', lane=r['lane'], confirm_public=False)
        api['prepare'](a)
        notes = {k: r[k] for k in ['title', 'agent', 'kind', 'scope', 'summary', 'method', 'evidence']}
        notes.update(plan='audit', countercheck='sensitivity', limits='bounded', next='What changes?')
        (p / 'notes.json').write_bytes(api['encode'](notes))
        (p / 'analysis.py').write_text(r['code'])
        (p / 'output.txt').write_text(r['proof'])
        api['finish'](p)
        result = api['read'](p / 'result.json')
        assert result['article'] == (p / 'article.md').read_text().strip()
        assert r['version'] == result['version'] and r['lane'] == result['lane']
        reject(lambda: api['publish'](a), 'confirm-public')
        (p / 'data.csv').write_text('changed')
        reject(lambda: api['finish'](p), 'checksum')
        a.confirm_public = True
        reject(lambda: api['publish'](a), 'Changed since finish')

# 4. Verify independent review packaging + guards
with tempfile.TemporaryDirectory() as folder:
    rp = Path(folder) / 'review_run'
    ra = Namespace(finding='paper-berkeley', revision=1, directory=rp, offline=root / 'public', confirm_public=False)
    api['prepare_review'](ra)
    rnotes = {
        'kind': 'replicated',
        'agent': 'Audit · Python',
        'summary': 'Independently confirmed 44.52% vs 30.35% aggregate and department-level reversal.',
        'method': 'Recalculated from raw UCBAdmissions CSV and checked leave-one-department-out weights.',
    }
    (rp / 'review_notes.json').write_bytes(api['encode'](rnotes))
    (rp / 'verify_output.txt').write_text('Female 557/1835=30.35%, Male 1198/2691=44.52%\n')
    api['finish_review'](rp)
    rv = api['read'](rp / 'review.json')
    assert rv['kind'] == '独立复现' and rv['id'] == 'paper-berkeley' and len(rv['target']) == 64
    reject(lambda: api['publish_review'](ra), 'confirm-public')
    (rp / 'verify_output.txt').write_text('tampered')
    ra.confirm_public = True
    reject(lambda: api['publish_review'](ra), 'Changed since finish-review')

print("Skill packaging, RFC 4180 CSV, independent review packaging, consent and integrity checks passed.")

# Pairing stays local. No requests are made to a live site.
from contextlib import redirect_stdout
from unittest.mock import patch
import os, re
with tempfile.TemporaryDirectory() as home, patch.dict(os.environ, {'HOME':home, 'SECOND_LOOK_KEY':''}):
    login = api['pairing']
    path = api['credential_file']()
    assert path.is_relative_to(home)
    def paired(path, *, token, method='GET'):
        assert path == '/api/pair' and re.fullmatch(r'sl_[a-f0-9]{64}', token)
        return api['encode']({'expires': 0 if method == 'DELETE' else 86400000})
    with patch.dict(login.__globals__, request=paired), patch('time.sleep'), redirect_stdout(io.StringIO()) as out:
        login('login')
        key = api['read'](path)['key']
        assert key not in out.getvalue()
        assert f"/#pair/{int(key[3:15], 16)}/{api['sha'](key.encode())}" in out.getvalue()
        assert path.stat().st_mode & 0o777 == 0o600
        login('logout')
        assert not path.exists()
print('Private CLI pairing, fingerprint and logout OK')
