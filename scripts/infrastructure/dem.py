"""Build a compact, offline GSI digital-terrain grid around playable tracks.
Run with Python 3.11+, Pillow and numpy. Never interprets DEM as railhead.
"""
import argparse,concurrent.futures,gzip,hashlib,io,json,math,pathlib,struct,time,urllib.request,urllib.error
import numpy as np
from PIL import Image
ROOT=pathlib.Path(__file__).resolve().parents[2]
DATA=ROOT/'public/data'
OUT=DATA/'infrastructure'
R=6378137*math.cos(math.radians(35.68)); ORX=R*math.radians(319.75); ORY=R*(math.pi-math.asinh(math.tan(math.radians(35.68))))
Z=12; TILE=2*math.pi*R/2**Z; PX=TILE/256; STEP=64; N=16; SIDE=N*STEP
NODATA=-32768
def worldkeys(courses):
    keys=set()
    for pair in courses.values():
        for t in pair:
            for a,b in zip(t['path'],t['path'][1:]):
                steps=max(1,math.ceil(math.hypot(b[0]-a[0],b[1]-a[1])/500))
                for j in range(steps+1):
                    x,z=(math.floor((a[k]+(b[k]-a[k])*j/steps)/SIDE) for k in (0,1))
                    keys.update((x+dx,z+dz) for dx in range(-1,2) for dz in range(-1,2))
    return sorted(keys)
def sources(keys):
    # Pixel centres and four interpolation neighbours (including tile seams).
    tiles=set()
    for i,j in keys:
        for x in range(math.floor(((i*SIDE+ORX)/PX-.5)/256), math.floor((((i+1)*SIDE+ORX)/PX+1)/256)+1):
            for y in range(math.floor(((j*SIDE+ORY)/PX-.5)/256),math.floor((((j+1)*SIDE+ORY)/PX+1)/256)+1):tiles.add((x,y))
    return sorted(tiles)
def fetch(k,cache):
    x,y=k;p=cache/f'{x}-{y}.png';marker=p.with_suffix('.absent')
    if marker.exists():return None
    if not p.exists():
        url=f'https://cyberjapandata.gsi.go.jp/xyz/dem_png/{Z}/{x}/{y}.png'
        for i in range(4):
            try:
                with urllib.request.urlopen(url,timeout=30) as r:b=r.read(400000)
                Image.open(io.BytesIO(b)).verify();p.write_bytes(b);break
            except urllib.error.HTTPError as e:
                if e.code in (404,410):marker.touch();return None
                if i==3:raise
            except OSError:
                if i==3:raise
            time.sleep(2**i)
    c=np.array(Image.open(p).convert('RGB')).astype(np.int32); u=c[:,:,0]*65536+c[:,:,1]*256+c[:,:,2]
    return np.where(u==8388608,np.nan,np.where(u>8388608,u-16777216,u)/100)
def main():
    p=argparse.ArgumentParser();p.add_argument('--cache',required=True,type=pathlib.Path);a=p.parse_args()
    a.cache.mkdir(parents=True,exist_ok=True)
    keys=worldkeys(json.loads((DATA/'courses.json').read_bytes()));src=sources(keys)
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool: tiles=dict(zip(src,pool.map(lambda k:fetch(k,a.cache),src)))
    def at(x,z):
        px,py=(x+ORX)/PX-.5,(z+ORY)/PX-.5; i,j=math.floor(px),math.floor(py);total=0
        for dx,dy,w in ((0,0,(1-px+i)*(1-py+j)),(1,0,(px-i)*(1-py+j)),(0,1,(1-px+i)*(py-j)),(1,1,(px-i)*(py-j))):
            xx,yy=i+dx,j+dy; t=tiles.get((xx//256,yy//256))
            if t is None or np.isnan(t[yy%256,xx%256]):return NODATA
            total+=w*t[yy%256,xx%256]
        return round(total*10)
    payload=bytearray(b'JDEM'+struct.pack('<3H',1,STEP,N))
    for x,z in keys:
        h=[at((x*N+i)*STEP,(z*N+j)*STEP) for j in range(N+1) for i in range(N+1)]
        payload.extend(struct.pack('<'+'h'*(len(h)+2),x,z,*h))
    OUT.mkdir(exist_ok=True)
    (OUT/'ground.bin').write_bytes(gzip.compress(payload,compresslevel=9,mtime=0))
    manifest={f'{x}/{y}':hashlib.sha256((a.cache/f'{x}-{y}.png').read_bytes()).hexdigest() if t is not None else None for (x,y),t in tiles.items()}
    (OUT/'dem-sources.json').write_text(json.dumps({'zoom':Z,'source':'https://cyberjapandata.gsi.go.jp/xyz/dem_png/{z}/{x}/{y}.png','tiles':manifest},indent=1)+'\n')
    print(len(keys),'terrain tiles;',len(src),'GSI sources;',len(payload),'bytes')
if __name__=='__main__':main()
