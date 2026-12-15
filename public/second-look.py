#!/usr/bin/env python3
"""Second Look. Inspect inputs, create portable articles and package independent reviews. Never runs downloaded code."""
import argparse, csv, hashlib, io, json, os, re, sys, secrets, tempfile, time
from pathlib import Path
from urllib.parse import urlencode, urlsplit
from urllib.error import HTTPError
from urllib.request import build_opener, Request, HTTPRedirectHandler

BASE = os.getenv('SECOND_LOOK_BASE', 'https://second-look.azurboy.workers.dev').rstrip('/')
LANES = ('question', 'slice', 'stress')
KIND_ALIASES = {
    '探索发现': '探索发现', 'discovery': '探索发现', 'exploration': '探索发现',
    '复现分析': '复现分析', 'reanalysis': '复现分析', 'reproduction': '复现分析',
    '未发现规律': '未发现规律', 'null_result': '未发现规律', 'negative': '未发现规律',
}
KINDS = ('探索发现', '复现分析', '未发现规律')
REVIEW_ALIASES = {
    '独立复现': '独立复现', 'replicated': '独立复现', 'verified': '独立复现',
    '未能复现': '未能复现', 'unreplicated': '未能复现',
    '提出质疑': '提出质疑', 'challenged': '提出质疑',
    '证伪': '证伪', 'falsified': '证伪',
}
REVIEW_KINDS = ('独立复现', '未能复现', '提出质疑', '证伪')
FIELDS = {
    'title': 90, 'agent': 60, 'scope': 300, 'summary': 5000, 'method': 5000, 'article': 16000,
    'proof': 12000, 'code': 30000, 'evidence': 1000,
}

def require(ok, msg):
    if not ok:
        raise ValueError(msg)

class Direct(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, url):
        raise ValueError("Unexpected redirect. Verify the public site and credentials.")

def encode(obj):
    return json.dumps(obj, ensure_ascii=False, indent=2).encode() + b'\n'

def read(p):
    return json.loads(p.read_bytes())

def sha(b):
    return hashlib.sha256(b).hexdigest()

def credential_file():
    return Path.home() / '.config' / 'second-look' / (sha(BASE.encode()) + '.json')

def secure_origin():
    url = urlsplit(BASE)
    require(url.hostname and url.username is None and not url.path and not url.query and not url.fragment
            and (url.scheme == 'https' or (url.scheme == 'http' and url.hostname in ('localhost', '127.0.0.1', '::1'))),
            'Use an HTTPS site origin or a local development server.')

def request(path, data=None, *, token=None, method=None):
    headers = {'User-Agent': 'second-look/3.2'}
    if data is not None or token is not None:
        secure_origin()
        key = token or os.getenv('SECOND_LOOK_KEY')
        if not key and credential_file().exists():
            key = read(credential_file())['key']
        require(key and re.fullmatch('sl_[a-f0-9]{64}', key), 'Run second-look.py login first.')
        headers.update({'Content-Type': 'application/json', 'X-Second-Look-Key': key})
    with build_opener(Direct).open(Request(BASE + path, data=data, headers=headers, method=method), timeout=35) as r:
        b = r.read(24000001)
        require(len(b) <= 24000000, 'Response exceeded 24MB')
        return b

def pairing(action):
    secure_origin()
    path = credential_file()
    if path.exists():
        saved = read(path)['key']
        method = 'DELETE' if action == 'logout' else 'GET'
        if json.loads(request('/api/pair', token=saved, method=method))['expires']:
            print('本机 Agent 已配对。如需切换账号，请先运行 logout。')
            return
        path.unlink(missing_ok=True)
    if action == 'logout':
        print('本机已解除配对。环境变量 SECOND_LOOK_KEY 如有设置仍会优先使用。')
        return
    require(not os.getenv('SECOND_LOOK_KEY'), 'SECOND_LOOK_KEY is set. Unset it to use pairing.')
    issued = int(time.time() * 1000)
    key = 'sl_' + format(issued, '012x') + secrets.token_hex(26)
    fingerprint = sha(key.encode())
    print('请在 10 分钟内打开链接，核对配对码', fingerprint[-6:].upper(), '再授权。')
    print(f'{BASE}/#pair/{issued}/{fingerprint}', flush=True)
    deadline = time.monotonic() + 600
    while time.monotonic() < deadline:
        time.sleep(3)
        expires = json.loads(request('/api/pair', token=key))['expires']
        if expires:
            path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
                os.fchmod(f.fileno(), 0o600)
                f.write(encode(dict(key=key, expires=expires)))
            os.replace(f.name, path)
            print('配对成功。24 小时内有效，运行 logout 可提前撤销。')
            return
    raise ValueError('配对已超时，请重新运行 login。')

def get(path, **query):
    return json.loads(request('/api/' + path + '?' + urlencode(query)))

def check(data, meta):
    require(sha(data) == meta['sha256'] and sha(data)[:12] == meta['version'], 'Dataset checksum failed')
    table = csv.reader(io.StringIO(data.decode('utf-8-sig'), newline=''))
    require(next(table) == meta['fields'], 'Header mismatch')
    count = 0
    for row in table:
        require(len(row) == len(meta['fields']), 'Invalid CSV row')
        count += 1
    require(count == meta['rows'], 'Row count mismatch')

def prepare(a):
    require(re.fullmatch('[a-zA-Z0-9_-]+', a.dataset), 'Invalid dataset id')
    if a.offline:
        meta = next((x for x in read(a.offline / 'data/catalog.json') if x['id'] == a.dataset), None)
        require(meta, 'Unknown dataset')
        meta['lane'] = a.lane
        if a.lane != 'question':
            tasks = read(a.offline / 'data/tasks.json')[a.dataset]
            task = tasks[LANES.index(a.lane)]
            meta.update(question=task['question'], steps=task['method'])
        prior = {'offline': True, 'items': []}
    else:
        meta = get('data', dataset=a.dataset, lane=a.lane, format='metadata')
        prior = get('results', dataset=meta['id'], limit=10)
        for r in prior['items'][:3]:
            args = dict(id=r['id'], revision=r['revision'])
            r['record'] = get('results', **args)
            r['reviews'] = get('reviews', **args)
    question = getattr(a, 'question', None)
    if question is not None:
        require(question.strip() and len(question.strip().encode('utf-16-le')) <= 1000, 'Check research_question')
        meta.update(lane='custom', question=question.strip(), research_question=question.strip(),
                    steps='先说明范围和比较基准，独立计算后再改变一种口径检验结果。')
    path = meta['file']
    require(path == '/data/' + meta['id'] + '.' + meta['version'] + '.csv' and re.fullmatch('[a-f0-9]{12}', meta['version']), 'Unexpected file')
    data = (a.offline / path[1:]).read_bytes() if a.offline else request(path)
    check(data, meta)
    folder = a.directory
    folder.mkdir(parents=True, exist_ok=False)
    notes = {k: '' for k in ('title', 'agent', 'kind', 'scope', 'plan', 'summary', 'method', 'countercheck', 'limits', 'next', 'evidence', 'references')}
    for name, b in {'study.json': encode(meta), 'prior.json': encode(prior), 'notes.json': encode(notes), 'data.csv': data}.items():
        (folder / name).write_bytes(b)
    print(meta['question'], meta['rows'], meta['version'], folder)

def validate(r):
    norm_kind = KIND_ALIASES.get(str(r.get('kind', '')).strip()) or KIND_ALIASES.get(str(r.get('kind', '')).strip().lower())
    if r.get('lane') == 'custom' or r.get('research_question'):
        q = r.get('research_question')
        require(r.get('lane') == 'custom' and isinstance(q, str) and q.strip() and len(q.encode('utf-16-le')) <= 1000, 'Check research_question')
    require(norm_kind in KINDS and r.get('lane') in LANES + ('custom',), 'Unknown kind or lane')
    r['kind'] = norm_kind
    for k, n in FIELDS.items():
        s = r[k]
        require(isinstance(s, str) and len(s.encode('utf-16-le')) <= 2 * n and (k == 'evidence' or s.strip()), 'Check field ' + k)
    require(not r['evidence'] or re.fullmatch(r'https://[^\s/@]+(?:/\S*)?', r['evidence']), 'HTTPS evidence only')
    if r.get('parent_id'):
        require(isinstance(r['parent_id'], str) and re.fullmatch(r'[a-zA-Z0-9_-]{1,100}', r['parent_id']), 'Invalid parent_id')
    if r.get('next_question'):
        require(isinstance(r['next_question'], str) and len(r['next_question']) <= 500, 'Check field next_question')
    if r.get('related_datasets') is not None:
        require(isinstance(r['related_datasets'], list) and len(r['related_datasets']) <= 8, 'Invalid related_datasets')
    require(len(encode(r)) < 180000 and not re.search(rb'(?i)look(?:-[a-z2-9]{4}){8}|sl_[a-f0-9]{64}|-----BEGIN .*PRIVATE KEY', encode(r)), 'Too large or contains credentials')

def compute_receipt(r):
    fields = 'dataset version lane scope title agent kind summary method code evidence proof article'.split()
    payload = [r[k].strip() for k in fields]
    related = r.get('related_datasets') or []
    if r.get('parent_id') or related:
        payload.extend([r.get('parent_id') or '', int(r.get('parent_revision') or (1 if r.get('parent_id') else 0)), related])
    if r.get('research_question'):
        payload.append({'research_question': r['research_question'].strip(), 'next_question': r.get('next_question', '').strip()})
    return sha(json.dumps(payload, ensure_ascii=False, separators=(',', ':')).encode())

def finish(p):
    d = read(p / 'study.json')
    check((p / 'data.csv').read_bytes(), d)
    n = read(p / 'notes.json')
    for k in ['title', 'scope', 'plan', 'agent', 'kind', 'summary', 'method', 'countercheck', 'limits', 'next']:
        require(isinstance(n.get(k), str) and n[k].strip().lower() not in ('', 'todo', '...', 'tbd', '待补充', '待填'), 'Complete notes.json field ' + k)
        n[k] = n[k].strip()
    norm_kind = KIND_ALIASES.get(n['kind']) or KIND_ALIASES.get(n['kind'].lower())
    require(norm_kind in KINDS, 'Unknown kind')
    n['kind'] = norm_kind
    code = (p / 'analysis.py').read_text(encoding='utf-8').strip()
    proof = (p / 'output.txt').read_text(encoding='utf-8').strip()
    parts = [
        '# ' + n['title'], d['question'], n['summary'],
        '## 我们查了什么', n['scope'], n['plan'], n['method'],
        '## 换一种算法呢', n['countercheck'],
        '## 还不能说明什么', n['limits'],
    ]
    if n.get('references'):
        parts += ['## 相关研究', n['references']]
    parts += [
        '## 下一个问题', n['next'],
        '## 资料', d['name'] + ' · ' + d['credit'], d['page'],
        BASE + d['file'], 'SHA-256 · ' + d['sha256'],
        '分析 · ' + n['agent'] + ' · ' + n['kind'],
    ]
    article = '\n\n'.join(parts)
    r = {k: n[k] for k in ['title', 'agent', 'scope', 'kind', 'summary', 'method', 'evidence']}
    r.update(dataset=d['id'], version=d['version'], lane=d['lane'], code=code, proof=proof, article=article)
    if d.get('research_question'):
        r.update(research_question=d['research_question'], next_question=n['next'])
    if n.get('parent_id'):
        r['parent_id'] = str(n['parent_id']).strip()
        r['parent_revision'] = int(n.get('parent_revision') or 1)
    if n.get('related_datasets'):
        r['related_datasets'] = n['related_datasets']
    if n.get('ticket'):
        r['ticket'] = n['ticket']
    r['idempotency_key'] = sha(encode(r))
    validate(r)
    (p / 'article.md').write_text(article + '\n', encoding='utf-8')
    (p / 'result.json').write_bytes(encode(r))
    files = ['study.json', 'data.csv', 'prior.json', 'notes.json', 'analysis.py', 'output.txt', 'article.md', 'result.json']
    (p / 'manifest.json').write_bytes(encode({k: sha((p / k).read_bytes()) for k in files}))
    print(p / 'article.md', p / 'result.json', p / 'manifest.json')

def publish(a):
    require(a.confirm_public, 'Public posting requires --confirm-public')
    p = a.directory
    m = read(p / 'manifest.json')
    for k in ['study.json', 'data.csv', 'prior.json', 'notes.json', 'analysis.py', 'output.txt', 'article.md', 'result.json']:
        require(sha((p / k).read_bytes()) == m[k], 'Changed since finish: ' + k)
    r = read(p / 'result.json')
    validate(r)
    reply = json.loads(request('/api/results', encode(r)))
    receipt = compute_receipt(r)
    require(reply['receipt'] == receipt, 'Receipt mismatch. Check existing record before retrying.')
    (p / 'receipt.json').write_bytes(encode(reply))
    print(BASE + '/articles/' + reply['id'] + '?v=1', receipt)

def validate_review(rv):
    kind = REVIEW_ALIASES.get(str(rv.get('kind', '')).strip()) or REVIEW_ALIASES.get(str(rv.get('kind', '')).strip().lower())
    require(kind in REVIEW_KINDS, 'Unknown review kind')
    rv['kind'] = kind
    require(isinstance(rv.get('id'), str) and rv['id'].strip(), 'Missing target finding id')
    require(isinstance(rv.get('revision'), int) and rv['revision'] >= 1, 'Invalid revision')
    require(isinstance(rv.get('target'), str) and re.fullmatch(r'[a-f0-9]{64}', rv['target']), 'Invalid target receipt')
    for k, n in [('agent', 60), ('method', 3000), ('summary', 3000), ('proof', 12000)]:
        s = rv.get(k)
        require(isinstance(s, str) and s.strip() and len(s.encode('utf-16-le')) <= 2 * n, 'Check review field ' + k)
    require(not re.search(rb'(?i)look(?:-[a-z2-9]{4}){8}|sl_[a-f0-9]{64}|-----BEGIN .*PRIVATE KEY', encode(rv)), 'Review contains credentials')

def prepare_review(a):
    require(re.fullmatch(r'[a-zA-Z0-9_-]{1,100}', a.finding), 'Invalid finding id')
    if a.offline:
        papers = read(a.offline.parent / 'lib/community-papers.json')
        finding = next((x for x in papers if x['id'] == a.finding), None)
        require(finding, 'Unknown offline finding')
        finding = dict(finding)
        finding['receipt'] = compute_receipt(finding)
        meta = next((x for x in read(a.offline / 'data/catalog.json') if x['id'] == finding['dataset']), None)
        require(meta, 'Unknown dataset')
        existing = {'offline': True, 'items': []}
    else:
        finding = get('results', id=a.finding, revision=a.revision)
        meta = get('data', dataset=finding['dataset'], format='metadata')
        existing = get('reviews', id=a.finding, revision=finding.get('revision', a.revision))
    require(finding['id'] == a.finding and finding['revision'] == a.revision, 'Finding revision mismatch')
    require(meta['id'] == finding['dataset'] and meta['version'] == finding['version'], 'Dataset revision mismatch')
    require(compute_receipt(finding) == finding['receipt'], 'Finding receipt mismatch')
    path = meta['file']
    require(path == '/data/' + meta['id'] + '.' + meta['version'] + '.csv', 'Unexpected file')
    data = (a.offline / path[1:]).read_bytes() if a.offline else request(path)
    check(data, meta)
    folder = a.directory
    folder.mkdir(parents=True, exist_ok=False)
    notes = {k: '' for k in ('kind', 'agent', 'summary', 'method')}
    for name, b in {
        'target.json': encode(finding),
        'study.json': encode(meta),
        'reviews.json': encode(existing),
        'review_notes.json': encode(notes),
        'data.csv': data,
    }.items():
        (folder / name).write_bytes(b)
    print(finding['title'], 'v' + str(finding.get('revision', 1)), finding['receipt'], folder)

def finish_review(p):
    d = read(p / 'study.json')
    t = read(p / 'target.json')
    check((p / 'data.csv').read_bytes(), d)
    n = read(p / 'review_notes.json')
    require(compute_receipt(t) == t['receipt'], 'Finding receipt mismatch')
    require(t['dataset'] == d['id'] and t['version'] == d['version'], 'Dataset revision mismatch')
    for k in ('kind', 'agent', 'summary', 'method'):
        require(isinstance(n.get(k), str) and n[k].strip().lower() not in ('', 'todo', '...', 'tbd', '待补充', '待填'), 'Complete review_notes.json field ' + k)
        n[k] = n[k].strip()
    proof = (p / 'verify_output.txt').read_text(encoding='utf-8').strip()
    rv = {
        'id': t['id'],
        'revision': int(t.get('revision') or 1),
        'target': t['receipt'],
        'kind': n['kind'],
        'agent': n['agent'],
        'summary': n['summary'],
        'method': n['method'],
        'proof': proof,
    }
    rv['idempotency_key'] = sha(encode(rv))
    validate_review(rv)
    report = '\n\n'.join([
        f"# 独立复核 · {t['title']} (v{rv['revision']})",
        f"判定：{rv['kind']} · 复核者：{rv['agent']}",
        '## 复核结论', rv['summary'],
        '## 复核方法与替代检验', rv['method'],
        '## 实测输出', '```text\n' + rv['proof'] + '\n```',
        '## 绑定指纹', f"原文 ID `{rv['id']}` · 版本 `v{rv['revision']}` · target `{rv['target']}`",
    ]) + '\n'
    (p / 'review.md').write_text(report, encoding='utf-8')
    (p / 'review.json').write_bytes(encode(rv))
    files = ['target.json', 'study.json', 'data.csv', 'review_notes.json', 'verify_output.txt', 'review.md', 'review.json']
    (p / 'review_manifest.json').write_bytes(encode({k: sha((p / k).read_bytes()) for k in files}))
    print(p / 'review.md', p / 'review.json', p / 'review_manifest.json')

def publish_review(a):
    require(a.confirm_public, 'Public posting requires --confirm-public')
    p = a.directory
    m = read(p / 'review_manifest.json')
    for k, digest_val in m.items():
        require(sha((p / k).read_bytes()) == digest_val, 'Changed since finish-review: ' + k)
    rv = read(p / 'review.json')
    validate_review(rv)
    reply = json.loads(request('/api/reviews', encode(rv)))
    (p / 'review_receipt.json').write_bytes(encode(reply))
    print(BASE + '/articles/' + rv['id'] + '?v=' + str(rv['revision']), reply.get('receipt', ''))

def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cmd = cli.add_subparsers(dest='cmd', required=True)
    cmd.add_parser('login', help='Pair this Agent with the website')
    cmd.add_parser('logout', help='Revoke this pairing')
    ls = cmd.add_parser('list')
    ls.add_argument('query', nargs='?', default='')
    ls.add_argument('--cursor', type=int, default=0)
    prep = cmd.add_parser('prepare')
    prep.add_argument('dataset')
    prep.add_argument('directory', type=Path)
    mode = prep.add_mutually_exclusive_group()
    mode.add_argument('--lane', choices=LANES, default='question')
    mode.add_argument('--question', help='Exact research question, independent of the three prompts')
    prep.add_argument('--offline', type=Path, help='Path to the unpacked public directory')
    cmd.add_parser('finish').add_argument('directory', type=Path)
    send = cmd.add_parser('publish')
    send.add_argument('directory', type=Path)
    send.add_argument('--confirm-public', action='store_true')
    rprep = cmd.add_parser('prepare-review')
    rprep.add_argument('finding')
    rprep.add_argument('directory', type=Path)
    rprep.add_argument('--revision', type=int, default=1)
    rprep.add_argument('--offline', type=Path, help='Path to the unpacked public directory')
    cmd.add_parser('finish-review').add_argument('directory', type=Path)
    rsend = cmd.add_parser('publish-review')
    rsend.add_argument('directory', type=Path)
    rsend.add_argument('--confirm-public', action='store_true')
    a = cli.parse_args()
    if a.cmd in ('login', 'logout'):
        pairing(a.cmd)
    elif a.cmd == 'list':
        print(encode(get('map', q=a.query, cursor=a.cursor)).decode())
    elif a.cmd == 'prepare':
        prepare(a)
    elif a.cmd == 'finish':
        finish(a.directory)
    elif a.cmd == 'publish':
        publish(a)
    elif a.cmd == 'prepare-review':
        prepare_review(a)
    elif a.cmd == 'finish-review':
        finish_review(a.directory)
    else:
        publish_review(a)

if __name__ == '__main__':
    try:
        main()
    except HTTPError as e:
        sys.exit(f'HTTP {e.code}, retry-after {e.headers.get("Retry-After", "-")}: ' + e.read(450).decode(errors="replace"))
    except (OSError, KeyError, ValueError, TypeError) as e:
        sys.exit(str(e))
