"""Per-station size (against the p27 base fb39525) of the cells station-urban.py added (gzip bytes of each cell on its own, a cell shared by
several stations is counted for the first one in rank order). Writes docs/stations/urban-extension.csv."""
import csv,gzip,json,importlib.util,sys
from pathlib import Path
here=Path(__file__).parent
spec=importlib.util.spec_from_file_location('su',here/'station-urban.py');su=importlib.util.module_from_spec(spec);spec.loader.exec_module(su)
ROOT=su.ROOT;pts=su.exit_points()
idx=json.loads((ROOT/'public/data/urban/index.json').read_text(encoding='utf8'))
import subprocess
old=json.loads(subprocess.check_output(['git','show','fb395258696fe0eeb986f9b90b8307ecfda38fb7:public/data/urban/index.json'],cwd=ROOT).decode('utf8'))
had={k for v in old['packs'].values() for k in v}
packs={}
def pack(name):
    if name not in packs:packs[name]=json.loads(gzip.decompress((ROOT/f'public/data/urban/{name}.bin').read_bytes()))
    return packs[name]
owner={}
for name in su.stations():
    for k in sorted(su.cells_for(pts[name])):
        owner.setdefault(f'{k[0]},{k[1]}',name)
rows={n:{'cells':0,'buildings':0,'roads':0,'bytes':0} for n in su.stations()}
for pname,keys in idx['packs'].items():
    for k in keys:
        if k in had or k not in owner:continue
        c=pack(pname)[k];r=rows[owner[k]];r['cells']+=1;r['buildings']+=len(c['b']);r['roads']+=len(c['r'])
        r['bytes']+=len(gzip.compress(su.dump(c).encode(),compresslevel=6,mtime=0))
out=ROOT/'docs/stations/urban-extension.csv'
with open(out,'w',encoding='utf8',newline='') as f:
    w=csv.writer(f);w.writerow(['station','new_cells','buildings','roads','gzip_bytes'])
    for n,r in rows.items():w.writerow([n,r['cells'],r['buildings'],r['roads'],r['bytes']])
    w.writerow(['TOTAL',*[sum(r[k] for r in rows.values()) for k in('cells','buildings','roads','bytes')]])
print(out.read_text(encoding='utf8'))
