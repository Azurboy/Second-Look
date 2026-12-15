from blocks import *
groups={"生物生态","天文行星","地球环境","海洋水文","气候气象","农业食物","人口健康","城市社会","教育文化","科技传播","能源交通","经济贸易","文学艺术","历史社会","体育竞技"}
for path in sorted((root/'catalog/additions').glob("*.json")):
 d=js(path)
 if path.is_symlink() or path.with_suffix(".csv").is_symlink() or not re.fullmatch('[a-z0-9_-]{1,64}',path.stem) or path.stem!=d['id']:raise ValueError(path)
 if not all(d[k].startswith("https://") for k in ["page","direct"]):raise ValueError(path)
 if not all(d.get(k) for k in ["fields","units","org","period","steps","credit","caution","brief","question","name"]):raise ValueError(path)
 if d["group"] not in groups or len(set(d['fields']))!=len(d['fields']) or not 0<=d['plate']<len(plates):raise ValueError(path)
 img=plates[d.pop("plate")];idx=d["fields"].index(d.pop("plot"))
 with path.with_suffix(".csv").open(encoding="utf-8-sig", newline="") as f:
  reader=csv.reader(f);assert next(reader)==d["fields"];rows=list(reader)
 vals=[r[idx] for r in rows if r[idx]!=""]
 if len(rows)>400:d["brief"]+=" 任务包沿记录顺序等距抽样。"
 add(**d,img=img,rows=rows,small=sample_for(rows,320) if len(rows)>400 else rows,values=vals,metric=d['units'][idx]+'，按记录顺序')
order=['whale','cherry','shijing','barley','nightingale','challenger','berkeley','cholera-london','whickham','galton','saturn','titanic','titanic-lifeboats','enso-pacific','greenhouse-gases','guerry-france','minard-march','cavendish','mayer-moon','stars-hr','penguins','mars','kepler','wdi-demographics','wdi-energy-transition','australian-athletes','paralympic-1500','epica','sun','book-titles','butterfly','snowfall','songs','faithful','ice','nyc_marathon','michelson','treering','spaceflight','lunar','volcano','exo','sea-level','nile']
catalog.sort(key=lambda x:order.index(x['id']) if x['id'] in order else 150)
assert len(set(d['id'] for d in catalog))==len(catalog)
# The CSV digest is independent of editorial updates. Derive coverage from the full file.
from urllib.parse import urlparse
profiles=js(root/'catalog/profiles.json')
if set(profiles)!={d["id"] for d in catalog}:
 raise ValueError("Each dataset needs one matching profile in catalog/profiles.json")
for d in catalog:
 profile=profiles[d['id']]
 measure=profile.pop('measure')
 if not all(isinstance(profile.get(k),str) and profile[k].strip() for k in ('brief','rowUnit','source','collection')):
  raise ValueError(f"Incomplete profile for {d['id']}")
 if set(profile)-{'brief','rowUnit','source','collection','studies','sampleNote','period'}:
  raise ValueError(d['id'])
 for study in profile['studies']:
  study.setdefault('status','pending')
  study.setdefault('title','')
  study.setdefault('boundary','')
  if (study['status'] not in ('reviewed','metadata','pending') or
      (study['status']!='pending' and not study['title'].strip()) or
      (study['status']=='reviewed' and not study['boundary'].strip()) or study['relation'] not in ('direct','related','indicator') or not study['citation'].strip()
      or not study['summary'].strip() or not re.fullmatch(r'https://[^\s]+',study['url'])
      or not urlparse(study['url']).hostname):
   raise ValueError(f"Invalid study for {d['id']}")
 def amount(m):
  key=m[1]
  if key=='n':return f"{d['rows']:,}"
  column='economy' if key=='economies' else key
  if column not in d['fields']:raise ValueError((d['id'],column))
  with (root/'public'/d['file'].lstrip('/')).open(encoding="utf-8-sig", newline="") as f:
   values=(r[column] for r in csv.DictReader(f))
   count=sum(int(v) for v in values) if key=='count' else len({v for v in values if v})
  return f"{count:,}"
 coverage=re.sub(r'\{(\w+)\}',amount,measure)
 if not coverage or '{' in coverage or '}' in coverage:raise ValueError(d['id'])
 d.update(profile,coverage=coverage)
 d['sampleNote']=profile.get('sampleNote','')
dump(root/'lib/archive.json',catalog)
dump(root/'lib/block-data.json',arch)
dump(root/'lib/task-samples.json',samples)
dump(public/'catalog.json',[{k:v for k,v in d.items() if k not in ['plate','trend']} for d in catalog])
print('DATASETS',len(catalog),'ROWS',sum(d['rows'] for d in catalog),'SAMPLE',sum(d['sampleRows'] for d in catalog),'MAX',max(map(len,samples.values())))
print(collections.Counter(d['group'] for d in catalog))
print('bundled compressed bytes',len(gzip.compress((root/'lib/block-data.json').read_bytes())))
