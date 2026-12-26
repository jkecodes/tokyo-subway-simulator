"""Add coverage.json rows for playable routes that dense.py has not sampled yet, from committed data only.
No download: building centres come from public/data/streets (prior) and public/data/urban packs, exactly as
dense.py's near() test. Existing rows are kept byte for byte. Usage: python scripts/streets/coverage-rows.py [--check CODE]
"""
import collections,gzip,json,math,subprocess,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
CELL=256  # compile.py CELL (importing compile.py needs its tile libraries)
def pointkey(x,z):return math.floor(x/CELL),math.floor(z/CELL)
def add_center(dest,k,r):
    x=r[::2];z=r[1::2];cx=k[0]*CELL+(min(x)+max(x))*.05;cz=k[1]*CELL+(min(z)+max(z))*.05;dest[pointkey(cx,cz)].append((cx,cz))
def main():
    s=json.loads(subprocess.check_output(['node',str(ROOT/'scripts/streets/urban-samples.mjs')]))
    prior=collections.defaultdict(list);centers=collections.defaultdict(list)
    index=json.loads((ROOT/'public/data/streets/index.json').read_text())
    for key in index['tiles']:
        k=tuple(map(int,key.split(',')));t=json.loads((ROOT/'public/data/streets'/f'{k[0]}_{k[1]}.json').read_text())
        for _,r,*_ in t['b']:
            row=[round(v*10) for v in r];add_center(prior,k,row);add_center(centers,k,row)
    for f in sorted((ROOT/'public/data/urban').glob('*.bin')):
        for key,cell in json.loads(gzip.decompress(f.read_bytes())).items():
            k=tuple(map(int,key.split(',')))
            for row in cell['b']:add_center(centers,k,row[1])
    def near(x,z,lookup):
        a,b=pointkey(x-200,z-200);c,d=pointkey(x+200,z+200)
        return any((u-x)**2+(v-z)**2<=200**2 for i in range(a,c+1) for j in range(b,d+1) for u,v in lookup.get((i,j),()))
    row=lambda road:{'outdoorM':sum(p[3] for p in road),'priorFootprintWithin200mM':sum(w for x,z,d,w in road if near(x,z,prior)),'footprintWithin200mM':sum(w for x,z,d,w in road if near(x,z,centers))}
    file=ROOT/'public/data/urban/coverage.json';cov=json.loads(file.read_text())
    if '--check' in sys.argv:
        code=sys.argv[sys.argv.index('--check')+1];print(code,'stored',cov['routes'][code],'recomputed',row(s[code]));return
    added=[c for c in s if c not in cov['routes']]
    for c in added:cov['routes'][c]=row(s[c])
    file.write_text(json.dumps(cov,indent=2)+'\n');print('added',{c:cov['routes'][c] for c in added})
if __name__=='__main__':main()
