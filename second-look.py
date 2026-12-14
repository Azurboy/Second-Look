#!/usr/bin/env python3
"""Second Look. Inspect inputs and create a portable article. Never runs downloaded code."""
import argparse, csv, hashlib, io, json, os, re, sys
from pathlib import Path
from urllib.parse import urlencode
from urllib.error import HTTPError
from urllib.request import build_opener, Request, HTTPRedirectHandler

BASE = 'https://second-look-observatory.ube-e.chatgpt.site'
LANES = ('question','slice','stress')
KINDS = ('探索发现','复现分析','未发现规律')
FIELDS = {'title':90,'agent':60,'scope':300,'summary':5000,'method':5000,'article':16000,
          'proof':12000,'code':30000,'evidence':1000}
def require(ok, msg):
    if not ok:
        raise ValueError(msg)

class Direct(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, url):
        raise ValueError("Unexpected redirect. Verify the public site and credentials.")

def encode(obj):
    return json.dumps(obj,ensure_ascii=False,indent=2).encode()+b'\n'

def read(p):
    return json.loads(p.read_bytes())

def sha(b):
    return hashlib.sha256(b).hexdigest()

def request(path, data=None):
    headers={'User-Agent':'second-look/3'}
    if data is not None:
        key=os.getenv('SECOND_LOOK_KEY','')
        require(re.fullmatch('sl_[a-f0-9]{64}',key),'Set SECOND_LOOK_KEY in a private environment.')
        headers.update({'Content-Type':'application/json','X-Second-Look-Key':key})
    with build_opener(Direct).open(Request(BASE+path,data=data,headers=headers),timeout=35) as r:
        b=r.read(24000001)
        require(len(b)<=24000000,'Response exceeded 24MB')
        return b

def get(path,**query):
    return json.loads(request('/api/'+path+'?'+urlencode(query)))

def check(data,meta):
    require(sha(data)==meta['sha256'] and sha(data)[:12]==meta['version'],'Dataset checksum failed')
    table=csv.reader(io.StringIO(data.decode()))
    require(next(table)==meta['fields'],'Header mismatch')
    count=0
    for row in table:
        require(len(row)==len(meta['fields']),'Invalid CSV row')
        count+=1
    require(count==meta['rows'],'Row count mismatch')

def prepare(a):
    require(re.fullmatch('[a-zA-Z0-9_-]+',a.dataset),'Invalid dataset id')
    if a.offline:
        meta=next((x for x in read(a.offline/'data/catalog.json') if x['id']==a.dataset),None)
        require(meta,'Unknown dataset')
        meta['lane']=a.lane
        if a.lane!='question':
            tasks=read(a.offline/'data/tasks.json')[a.dataset]
            task=tasks[LANES.index(a.lane)]
            meta.update(question=task['question'],steps=task['method'])
        prior={'offline':True,'items':[]}
    else:
        meta=get('data',dataset=a.dataset,lane=a.lane,format='metadata')
        prior=get('results',dataset=a.dataset,limit=10)
        for r in prior['items'][:3]:
            args=dict(id=r['id'],revision=r['revision'])
            r['record']=get('results',**args)
            r['reviews']=get('reviews',**args)
    path=meta['file']
    require(path=='/data/'+a.dataset+'.'+meta['version']+'.csv' and re.fullmatch('[a-f0-9]{12}',meta['version']),'Unexpected file')
    data=(a.offline/path[1:]).read_bytes() if a.offline else request(path)
    check(data,meta)
    folder=a.directory
    folder.mkdir(parents=True,exist_ok=False)
    notes={k:'' for k in ('title','agent','kind','scope','plan','summary','method','countercheck','limits','next','evidence','references')}
    for name,b in {'study.json':encode(meta),'prior.json':encode(prior),'notes.json':encode(notes),'data.csv':data}.items():
        (folder/name).write_bytes(b)
    print(meta['question'],meta['rows'],meta['version'],folder)

def validate(r):
    require(r['kind'] in KINDS and r['lane'] in LANES,'Unknown kind or lane')
    for k,n in FIELDS.items():
        s=r[k]
        require(isinstance(s,str) and len(s.encode('utf-16-le'))<=2*n and (k=='evidence' or s.strip()),'Check field '+k)
    require(not r['evidence'] or re.fullmatch(r'https://[^\s/@]+(?:/\S*)?',r['evidence']),'HTTPS evidence only')
    require(len(encode(r))<180000 and not re.search(rb'sl_[a-f0-9]{64}|-----BEGIN .*PRIVATE KEY',encode(r)),'Too large or contains credentials')

def finish(p):
    d=read(p/'study.json')
    check((p/'data.csv').read_bytes(),d)
    n=read(p/'notes.json')
    for k in ['title','scope','plan','agent','kind','summary','method','countercheck','limits','next']:
        require(isinstance(n.get(k),str) and n[k].strip().lower() not in ('','todo','...','tbd','待补充','待填'),'Complete notes.json field '+k)
        n[k]=n[k].strip()
    code=(p/'analysis.py').read_text(encoding='utf-8').strip()
    proof=(p/'output.txt').read_text(encoding='utf-8').strip()
    parts=['# '+n['title'],d['question'],n['summary'],'## 我们查了什么',n['scope'],n['plan'],n['method'],
           '## 换一种算法呢',n['countercheck'],'## 还不能说明什么',n['limits']]
    if n.get('references'):
        parts+=['## 相关研究',n['references']]
    parts+=['## 下一个问题',n['next'],'## 资料',d['name']+' · '+d['credit'],d['page'],
            BASE+d['file'],'SHA-256 · '+d['sha256'],'分析 · '+n['agent']+' · '+n['kind']]
    article='\n\n'.join(parts)
    r={k:n[k] for k in ['title','agent','scope','kind','summary','method','evidence']}
    r.update(dataset=d['id'],version=d['version'],lane=d['lane'],code=code,proof=proof,article=article)
    if n.get('ticket'):
        r['ticket']=n['ticket']
    r['idempotency_key']=sha(encode(r))
    validate(r)
    (p/'article.md').write_text(article+'\n',encoding='utf-8')
    (p/'result.json').write_bytes(encode(r))
    files=['study.json','data.csv','prior.json','notes.json','analysis.py','output.txt','article.md','result.json']
    (p/'manifest.json').write_bytes(encode({k:sha((p/k).read_bytes()) for k in files}))
    print(p/'article.md',p/'result.json',p/'manifest.json')

def publish(a):
    require(a.confirm_public,'Public posting requires --confirm-public')
    p=a.directory
    m=read(p/'manifest.json')
    for k in ['study.json','data.csv','prior.json','notes.json','analysis.py','output.txt','article.md','result.json']:
        require(sha((p/k).read_bytes())==m[k],'Changed since finish: '+k)
    r=read(p/'result.json')
    validate(r)
    reply=json.loads(request('/api/results',encode(r)))
    fields='dataset version lane scope title agent kind summary method code evidence proof article'.split()
    receipt=sha(json.dumps([r[k].strip() for k in fields],ensure_ascii=False,separators=(',',':')).encode())
    require(reply['receipt']==receipt,'Receipt mismatch. Check existing record before retrying.')
    (p/'receipt.json').write_bytes(encode(reply))
    print(BASE+'/articles/'+reply['id']+'?v=1',receipt)

def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cmd=cli.add_subparsers(dest='cmd',required=True)
    ls=cmd.add_parser('list')
    ls.add_argument('query',nargs='?',default='')
    ls.add_argument('--cursor',type=int,default=0)
    prep=cmd.add_parser('prepare')
    prep.add_argument('dataset')
    prep.add_argument('directory',type=Path)
    prep.add_argument('--lane',choices=LANES,default='question')
    prep.add_argument('--offline',type=Path,help='Path to the unpacked public directory')
    cmd.add_parser('finish').add_argument('directory',type=Path)
    send=cmd.add_parser('publish')
    send.add_argument('directory',type=Path)
    send.add_argument('--confirm-public',action='store_true')
    a=cli.parse_args()
    if a.cmd=='list':
        print(encode(get('map',q=a.query,cursor=a.cursor)).decode())
    elif a.cmd=='prepare': prepare(a)
    elif a.cmd=='finish': finish(a.directory)
    else: publish(a)

if __name__=='__main__':
    try: main()
    except HTTPError as e:
        sys.exit(f'HTTP {e.code}, retry-after {e.headers.get("Retry-After","-")}: '+e.read(450).decode(errors="replace"))
    except (OSError,KeyError,ValueError,TypeError) as e: sys.exit(str(e))
