"""Run real model calls through the same local API as the studio. Not a unit test.

python scripts/acceptance-local.py --case all --steps 16
Outputs remain in ignored .local/acceptance-runs; no concept assets are loaded.
"""
import argparse,base64,json,time,urllib.request,urllib.error
from pathlib import Path

CASES={
 'sera':'Kızıl saçlı yetişkin kadın izci. Yeşil deri ceket, krem gömlek, dar koyu pantolon ve kahverengi botlar.',
 'aras':'Kısa kahverengi saçlı yetişkin erkek muhafız. Bordo deri yelek, bronz omuz zırhı, koyu pantolon, uzun botlar.',
 'veyra':'Siyah saçlı yetişkin kadın büyücü. Lacivert ve fildişi dar ceket, gümüş kemer, koyu pantolon, lacivert botlar.'}
def main():
    parser=argparse.ArgumentParser();parser.add_argument('--case',choices=[*CASES,'all'],default='all');parser.add_argument('--steps',type=int,choices=[16,24,32],default=16);parser.add_argument('--port',type=int,default=4317)
    args=parser.parse_args()
    if not 1024<=args.port<=65535:parser.error('port must be between 1024 and 65535')
    root=Path(__file__).resolve().parents[1]/'.local/acceptance-runs'/time.strftime('%Y%m%d-%H%M%S');root.mkdir(parents=True)
    report=[]
    for i,(name,description) in enumerate(CASES.items()):
        if args.case not in ('all',name):continue
        request={'name':name.title()+' Model Testi','description':description,'style':'painted','view':'front','palette':['#315b48','#bb7549','#e8dac4','#34353c'],'provider':'local','production':True,'generation':{'seed':20261205+i,'steps':args.steps,'strength':.35}}
        start=time.monotonic();entry={'case':name,'request':request,'visualAcceptance':'pending-manual-review'}
        try:
            req=urllib.request.Request(f'http://127.0.0.1:{args.port}/api/generate',data=json.dumps(request).encode(),headers={'Content-Type':'application/json'})
            with urllib.request.urlopen(req,timeout=920) as response:result=json.load(response)
            folder=root/name;folder.mkdir();(folder/'result.json').write_text(json.dumps(result),encoding='utf-8')
            for view in result['assetKit']['views']:(folder/(view['id']+'.png')).write_bytes(base64.b64decode(view['image'].split(',')[1],validate=True))
            entry.update(transportPassed=True,model=result['model'],seed=result['seed'],views=[{'id':v['id'],'layers':len(v['cutout']['layers']),'review':v['cutout']['review']} for v in result['assetKit']['views']])
        except urllib.error.HTTPError as e:
            entry.update(transportPassed=False,status=e.code,error=json.loads(e.read()).get('error','HTTP request failed'))
        except Exception as e:entry.update(transportPassed=False,error=str(e))
        entry['elapsedSeconds']=round(time.monotonic()-start,2);report.append(entry)
        (root/'report.json').write_text(json.dumps(report,ensure_ascii=True,indent=2),encoding='utf-8')
        print(json.dumps(entry,ensure_ascii=True),flush=True)
    print('Report:',root/'report.json')
if __name__=='__main__':main()
