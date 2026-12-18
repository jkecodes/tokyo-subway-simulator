"""Offline: recover mapped wall colours dropped by the bare footprint schema.
No network. Requires the checksum-verified cache used by dense.py, and Pillow.
Only accept exact exterior + inner ring matches on the source integer grid;
ignore disagreements, unparseable colours, or absent tags.
"""
from collections import defaultdict
from pathlib import Path
import argparse, gzip, hashlib, json
from PIL import ImageColor
import mapbox_vector_tile
from dense import source_ring
from compile import ROOT
from shapely.geometry import Polygon
from shapely.strtree import STRtree
def canonical(rings):
    outer,*holes=rings
    return outer,tuple(sorted(holes))
def main(cache):
    data=ROOT/'public/data'
    index=json.loads((data/'urban/index.json').read_text())
    tags=defaultdict(set);zones={};uses=defaultdict(dict)
    options={"residential":1,"commercial":2,"retail":3,"industrial":4}
    for key,sha in index['sourceTiles'].items():
        raw=(cache/(key.replace('/','_')+'.pbf')).read_bytes()
        if hashlib.sha256(raw).hexdigest()!=sha: raise ValueError('different source tile: '+key)
        _,a,b=map(int,key.split('/'))
        decoded=mapbox_vector_tile.decode(raw,default_options={'y_coord_down':True})
        layer=decoded['building'];terrain=decoded.get('landuse',{});bounds=[];kinds=[]
        for f in terrain.get('features',[]):
            kind=options.get(f['properties'].get('class'))
            if not kind:continue
            g=f['geometry'];scale=4096/terrain['extent']
            for rings in ([g['coordinates']] if g['type']=='Polygon' else g['coordinates'] if g['type']=='MultiPolygon' else []):
                rings=[[(a*4096+x*scale,b*4096+y*scale) for x,y in ring] for ring in rings]
                poly=Polygon(rings[0],rings[1:])
                if poly.is_valid and not poly.is_empty:bounds.append(poly);kinds.append(kind)
        if bounds:zones[a,b]=(STRtree(bounds),kinds)
        assert layer['extent']==4096
        for f in layer['features']:
            p=f['properties'];col=p.get('colour')
            if not col or p.get('render_min_height',0) or p.get('hide_3d'):continue
            try: rgb=ImageColor.getrgb(col)
            except (ValueError,TypeError):continue
            if len(rgb)!=3:continue
            g=f['geometry']
            for polygon in ([g['coordinates']] if g['type']=='Polygon' else g['coordinates'] if g['type']=='MultiPolygon' else []):
                from dense import normring
                sig=canonical([normring([coord for x,y in path for coord in (a*4096+x,b*4096+y)]) for path in polygon])
                tags[sig].add(rgb[0]*65536+rgb[1]*256+rgb[2])
    result=defaultdict(dict);counts=defaultdict(int)
    def scan(k,row,scale):
        cell=tuple(map(int,k.split(',')))
        for i,(_, *rings) in enumerate(row['b']):
            sig=canonical([source_ring(cell,r,scale) for r in rings]);match=tags.get(sig)
            outer,holes=sig;local=zones.get((outer[0][0]//4096,outer[0][1]//4096))
            if local:
                poly=Polygon(outer,holes)
                if poly.is_valid:
                    tree,kinds=local
                    known={kinds[j] for j in tree.query(poly,predicate='covered_by')}
                    if len(known)==1:uses[k][counts[k]+i]=next(iter(known))
            if match and len(match)==1:result[k][counts[k]+i]=next(iter(match))
        counts[k]+=len(row['b'])
    for k in json.loads((data/'streets/index.json').read_text())['tiles']:
        scan(k,json.loads((data/'streets'/(k.replace(',','_')+'.json')).read_text()),1)
    for pack in index['packs']:
        for k,row in json.load(gzip.open(data/'urban'/(pack+'.bin'))).items():scan(k,row,.1)
    doc={'version':1,'cells':result,'zones':uses,'withinMappedZone':sum(map(len,uses.values())),'matched':sum(map(len,result.values())),'surveyedFacades':False,'attribution':index['attribution'],'license':index['license']}
    (data/'urban/facade-colours.json').write_text(json.dumps(doc,separators=(',',':'),sort_keys=True)+'\n')
    print('Matched colour',doc['matched'],'within mapped land use',doc['withinMappedZone'],'of',sum(counts.values()),'buildings')
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--cache',type=Path,required=True);main(p.parse_args().cache)
