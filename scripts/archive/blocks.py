"""Flat CSV, embedded samples and compressed row blocks."""
import csv, pathlib as pl, io, zipfile, gzip, json, statistics as st, hashlib,base64,math,collections,sys,datetime,re
root=pl.Path(__file__).resolve().parents[2]
here=pl.Path(__file__).resolve().parent
txt=lambda p:p.read_text(encoding='utf-8-sig')
js=lambda p:json.loads(txt(p))
dump=lambda p,d:p.write_text(json.dumps(d,ensure_ascii=False,separators=(',',':'))+'\n')
urls={r.split()[0]:r.strip().split()[1] for r in txt(here/'feeds.txt').splitlines() if r}
plates="whale saturn blossom mountain butterfly globe mars wave sun tree penguin ice moon quake galaxy wheat train city school scale ship books wind tower scope people bank bike bee fish volcano cloud".split()
catalog=[];arch={};samples={}
public=root/'public/data'
public.mkdir(exist_ok=True)
def table(header,rows):
 f=io.StringIO()
 w=csv.writer(f,lineterminator='\n')
 w.writerow(header)
 for row in rows:
  assert len(row)==len(header) and not any(',' in str(v) or '\n' in str(v) for v in row),(header,row)
  w.writerow(row)
 return f.getvalue()
def series(vals,n=94):
 a=[float(x) for x in vals if x is not None and x not in ('','NA') and math.isfinite(float(x))]
 assert len(a)>1,a
 if len(a)>n:a=[st.mean(a[i*len(a)//n:(i+1)*len(a)//n]) for i in range(n)]
 return [float(f'{x:.7g}') for x in a]
def sample_for(rows,sz=320):
 if len(rows)<=sz:return rows
 return [rows[round(i*(len(rows)-1)/(sz-1))] for i in range(sz)]
def add(id,name,group,org,period,img,fields,units,rows,brief,question,steps,caution,credit,page,direct,values=None,metric='',small=None):
 if small is None:small=sample_for(rows)
 assert len(fields)==len(units)
 data=table(fields,rows);ss=table(fields,small)
 sha=hashlib.sha256(data.encode()).hexdigest()
 version=sha[:12]
 file='/data/'+id+'.'+version+'.csv'
 (public/file[6:]).write_text(data)
 def enc(x):return base64.b64encode(gzip.compress(x.encode(),6,mtime=0)).decode()
 arch[id]=[enc(table(fields,rows[i:i+512]).split('\n',1)[1]) for i in range(0,len(rows),512)]
 samples[id]=ss
 catalog.append(dict(id=id,name=name,group=group,org=org,period=period,plate=plates.index(img),fields=fields,units=units,rows=len(rows),sampleRows=len(small),brief=brief,question=question,steps=steps,caution=caution,credit=credit,page=page,direct=direct,metric=metric,trend=series(values if values is not None else [r[-1] for r in rows]),sha256=sha,file=file,version=version))
