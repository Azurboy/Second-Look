"""RFC 4180 CSV, embedded samples and compressed row blocks."""
import csv, pathlib as pl, io, zipfile, gzip, json, statistics as st, hashlib, base64, math, collections, sys, datetime, re

root = pl.Path(__file__).resolve().parents[2]
here = pl.Path(__file__).resolve().parent
txt = lambda p: p.read_text(encoding='utf-8-sig')
js = lambda p: json.loads(txt(p))
dump = lambda p, d: p.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')) + '\n')
urls = {r.split()[0]: r.strip().split()[1] for r in txt(here / 'feeds.txt').splitlines() if r}
plates = "whale saturn blossom mountain butterfly globe mars wave sun tree penguin ice moon quake galaxy wheat train city school scale ship books wind tower scope people bank bike bee fish volcano cloud".split()
catalog = []
arch = {}
samples = {}
_prev_versions = {}
_prev_blocks = {}
if (root / 'lib/archive.json').exists() and (root / 'lib/block-data.json').exists():
 _prev_versions = {d['id']: d['version'] for d in js(root / 'lib/archive.json')}
 _prev_blocks = js(root / 'lib/block-data.json')
public = root / 'public/data'
public.mkdir(exist_ok=True)

def _clean_cell(v):
 if v is None:
  return ''
 return str(v).replace('\r\n', '\n').replace('\r', '\n')

def rows_csv(width, rows):
 f = io.StringIO()
 w = csv.writer(f, lineterminator='\n')
 for row in rows:
  assert len(row) == width, (width, row)
  w.writerow([_clean_cell(v) for v in row])
 return f.getvalue()

def table(header, rows):
 assert all(isinstance(h, str) and h and '\n' not in h and '\r' not in h for h in header), header
 f = io.StringIO()
 w = csv.writer(f, lineterminator='\n')
 w.writerow(header)
 return f.getvalue() + rows_csv(len(header), rows)

def series(vals, n=94):
 a = [float(x) for x in vals if x is not None and x not in ('', 'NA') and math.isfinite(float(x))]
 assert len(a) > 1, a
 if len(a) > n:
  a = [st.mean(a[i * len(a) // n:(i + 1) * len(a) // n]) for i in range(n)]
 return [float(f'{x:.7g}') for x in a]

def sample_for(rows, sz=320):
 if len(rows) <= sz:
  return rows
 return [rows[round(i * (len(rows) - 1) / (sz - 1))] for i in range(sz)]

def add(id, name, group, org, period, img, fields, units, rows, brief, question, steps, caution, credit, page, direct, values=None, metric='', small=None):
 if small is None:
  small = sample_for(rows)
 assert len(fields) == len(units)
 data = table(fields, rows)
 ss = table(fields, small)
 sha = hashlib.sha256(data.encode()).hexdigest()
 version = sha[:12]
 file = '/data/' + id + '.' + version + '.csv'
 (public / file[6:]).write_text(data, encoding='utf-8')
 def enc(x):
  return base64.b64encode(gzip.compress(x.encode(), 6, mtime=0)).decode()
 if _prev_versions.get(id) == version and id in _prev_blocks:
  arch[id] = _prev_blocks[id]
 else:
  arch[id] = [enc(rows_csv(len(fields), rows[i:i + 512])) for i in range(0, len(rows), 512)]
 samples[id] = ss
 catalog.append(dict(
  id=id, name=name, group=group, org=org, period=period, plate=plates.index(img),
  fields=fields, units=units, rows=len(rows), sampleRows=len(small), brief=brief,
  question=question, steps=steps, caution=caution, credit=credit, page=page,
  direct=direct, metric=metric,
  trend=series(values if values is not None else [r[-1] for r in rows]),
  sha256=sha, file=file, version=version
 ))
