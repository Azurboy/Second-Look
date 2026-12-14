"""Keep the initial collection intact. Compile external contributions without remote downloads."""
from blocks import *
base=set(js(root/'catalog/frozen.json'))
catalog.extend(d for d in js(root/'lib/archive.json') if d['id'] in base)
if len(catalog)!=len(base):raise ValueError("Frozen index changed")
for name,target in [('block-data',arch),('task-samples',samples)]:
 mapping=js(root/('lib/'+name+'.json'))
 target.update({d['id']:mapping[d['id']] for d in catalog})
import append_data
