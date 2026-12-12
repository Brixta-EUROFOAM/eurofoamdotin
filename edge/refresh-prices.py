#!/usr/bin/env python3
"""Read-only quote snapshot from GADDA production; no orders or enquiries."""
import json, urllib.request, datetime, os
from pathlib import Path
ROOT=Path(__file__).resolve().parent
sizes=[f'{g} {l} × {w} in' for g,ws in [('Single',[30,35,36]),('Double',[42,48]),('Queen',[60,66]),('King',[72])] for w in ws for l in [72,75,78]]
items=[dict(slug='gadda-pro',size=s,height=h,variant=v,quantity=1) for s in sizes for h in ['6 inch','8 inch'] for v in ['32D HR foam','Pocket springs']]
def fetch_snapshot(quote):
    lines=[]
    for i in range(0,len(items),20):
        batch=items[i:i+20]; data=quote(batch); rows=data.get('lines',[])
        if len(rows)!=len(batch): raise ValueError('Missing live configuration; no snapshot published')
        for request,x in zip(batch,rows):
            if any(x.get(k)!=v for k,v in request.items()): raise ValueError('Catalogue selection changed; inspect live variants before publishing')
            n=x.get('unitPrice');
            if type(n) is not int or n<=0 or x.get('lineTotal')!=n: raise ValueError('Invalid quote')
            lines.append({**request,'unitPrice':n})
        if data.get('total')!=sum(x['unitPrice'] for x in rows): raise ValueError('Quote total mismatch')
    return {'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'lines':lines}
def quote(batch):
    req=urllib.request.Request('https://gadda.store/api/quote',data=json.dumps({'items':batch}).encode(),headers={'Content-Type':'application/json','Origin':'https://gadda.store','User-Agent':'GADDA edge publisher'},method='POST')
    with urllib.request.urlopen(req,timeout=25) as r: return json.load(r)
if __name__=='__main__':
    data=fetch_snapshot(quote);tmp=ROOT/'price-snapshot.json.tmp';tmp.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n');os.replace(tmp,ROOT/'price-snapshot.json');print('Verified',len(data['lines']),'live prices. No orders or leads created.')
