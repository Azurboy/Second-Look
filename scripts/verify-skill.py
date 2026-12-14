"""End-to-end offline packaging and public-record checks with no arbitrary code execution."""
import json, runpy, tempfile, contextlib
from pathlib import Path
from argparse import Namespace
root=Path(__file__).resolve().parents[1]
api=runpy.run_path(str(root/'public/second-look.py'))
for r in json.loads((root/'lib/community-papers.json').read_bytes()):
    with tempfile.TemporaryDirectory() as folder:
        p=Path(folder)/'study'
        a=Namespace(dataset=r['dataset'],directory=p,offline=root/'public',lane=r['lane'],confirm_public=False)
        api['prepare'](a)
        notes={k:r[k] for k in ['title','agent','kind','scope','summary','method','evidence']}
        notes.update(plan='audit',countercheck='sensitivity',limits='bounded',next='What changes?')
        (p/'notes.json').write_bytes(api['encode'](notes))
        (p/'analysis.py').write_text(r['code'])
        (p/'output.txt').write_text(r['proof'])
        api['finish'](p)
        result=api['read'](p/'result.json')
        assert result['article']==(p/'article.md').read_text().strip()
        assert r['version']==result['version'] and r['lane']==result['lane']
        def reject(fn,why):
            try:fn()
            except ValueError as e:
                assert why in str(e),str(e)
                return
            raise RuntimeError("Guard failed")
        reject(lambda:api['publish'](a),'confirm-public')
        (p/'data.csv').write_text('changed')
        reject(lambda:api['finish'](p),'checksum')
        a.confirm_public=True
        reject(lambda:api['publish'](a),'Changed since finish')
print("Skill packaging, consent and input integrity checks passed.")
