"""Compile bounded public Kanto OSM riverbanks + representative railway ways.
OSM is ODbL; retain provenance. No map imagery, private datasets or operator maps.
Python 3.12, osmium, shapely >=2.1. Manual relation assembly preserves islands.
"""
import argparse,bisect,collections,gzip,hashlib,json,math,pathlib,sys
import osmium as osm
from shapely.geometry import LineString,Polygon,box,Point
from shapely.ops import polygonize,unary_union,linemerge
from shapely import STRtree,make_valid
from dem import ROOT,DATA,OUT,worldkeys,SIDE,R,ORX,ORY
def xy(lon,lat):return (round(R*math.radians(lon-139.75),1),round(R*(math.pi-math.asinh(math.tan(math.radians(lat))))-ORY,1))
def river(t):return t.get('water') in ('river','canal','oxbow') or t.get('waterway')=='riverbank'
def areas(g):
    if g.geom_type=='Polygon':yield g
    elif g.geom_type in ('GeometryCollection','MultiPolygon'):
        for v in g.geoms:yield from areas(v)
def lines(g):
    if g.geom_type=='LineString':yield g
    elif g.geom_type in ('GeometryCollection','MultiLineString'):
        for v in g.geoms:yield from lines(v)
def marks(coords):return [[round(x),round(z)] for x,z in coords]
def coords(p):return [marks(p.exterior.coords)]+[marks(g.coords) for g in p.interiors]
def coded(t):
    return {k:t[k] for k in ('name','name:ja','railway','railway:track_ref','railway:preferred_direction','ref','layer','bridge','bridge:structure','bridge:name','bridge:material','bridge:support','tunnel','incline','ele','service','oneway') if k in t}
BBOX={
 'futako':[139.6050,35.5965,139.6354,35.6165],
 'ochanomizu':[139.7508,35.6943,139.7748,35.7058],
 'ikusabata':[139.2045,35.7995,139.2190,35.8120],
}
def run(file):
    tr=json.loads((DATA/'courses.json').read_bytes()); grid=worldkeys(tr)
    rects=[box(i*SIDE,j*SIDE,(i+1)*SIDE,(j+1)*SIDE) for i,j in grid];tree=STRtree(rects)
    railzones={k:box(*((lambda p,q:(min(p[0],q[0]),min(p[1],q[1]),max(p[0],q[0]),max(p[1],q[1])))(xy(*b[:2]),xy(*b[2:])))) for k,b in BBOX.items()}
    rel=[];rw=set();ways={};single=[];railways=[];needed=set()
    for r in osm.FileProcessor(file,osm.osm.RELATION):
        if r.tags.get('type')!='multipolygon' or not river(r.tags):continue
        m=[(v.ref,v.role or 'outer') for v in r.members if v.type=='w'];rw.update(x for x,_ in m);rel.append((r.id,r.tags.get('name',''),m))
    for w in osm.FileProcessor(file,osm.osm.WAY):
        rr=w.tags.get('railway') in ('rail','light_rail','subway','tram')
        wat=w.id in rw or (river(w.tags) and w.is_closed())
        if not wat and not rr:continue
        ids=[n.ref for n in w.nodes]
        if len(ids)<2:continue
        needed.update(ids)
        if wat:
            ways[w.id]=ids
            if w.id not in rw and w.is_closed():single.append((w.id,w.tags.get('name','')))
        if rr:railways.append((w.id,coded(w.tags),ids))
    print('features',len(rel),len(ways),len(railways),len(needed),flush=True)
    nodes={n.id:xy(n.location.lon,n.location.lat) for n in osm.FileProcessor(file,osm.osm.NODE).with_filter(osm.filter.IdFilter(needed))}
    def full(ids):return [nodes[n] for n in ids] if all(n in nodes for n in ids) else []
    polys=[];names=[];ids=[];skipped=0
    def add(g,name,ref):
        for p in areas(make_valid(g)):
            if p.area<60 or not len(tree.query(p,predicate='intersects')):continue
            p=p.simplify(1.75,preserve_topology=True)
            polys.append(p);names.append(name);ids.append(ref)
    for i,name in single:
        c=full(ways[i])
        if len(c)>3:add(Polygon(c),name,'w'+str(i))
    for i,name,mem in rel:
        rings={'outer':[],'inner':[]}
        for j,r in mem:
            c=full(ways.get(j,[]))
            if len(c)>=2 and r in rings:rings[r].append(LineString(c))
        outer=list(polygonize(rings['outer']));inner=list(polygonize(rings['inner']))
        if len(outer)==0:skipped+=1;continue
        # Polygonize may already return holes. Difference proper filled inner
        # polygons prevents filling islands even where relation ordering varies.
        g=unary_union(outer);g=g.difference(unary_union(inner)) if inner else g
        add(g,name,'r'+str(i))
    index=STRtree(polys); tiles={}
    for n,rect in enumerate(rects):
        packed=[]
        for i in index.query(rect,predicate='intersects'):
            p=polys[i].intersection(rect)
            for t in areas(p):
                if t.area>5:packed.append([int(i),coords(t)])
        if packed:tiles[','.join(map(str,grid[n]))]=packed
    crosses={};
    for code,pair in tr.items():
        cp=[]
        for dr,t in enumerate(pair):
            pts=t['path']; line=LineString([p[:2] for p in pts]);lens=[0]
            for a,b in zip(pts,pts[1:]):lens.append(lens[-1]+math.hypot(b[0]-a[0],b[1]-a[1]))
            def chain(p):
                v=line.project(Point(p));j=max(0,min(len(lens)-2,bisect.bisect_right(lens,v)-1))
                return round(pts[j][2]+(pts[j+1][2]-pts[j][2])*(v-lens[j])/max(.0001,lens[j+1]-lens[j]),1)
            runs=[]
            for i in index.query(line,predicate='intersects'):
                for seg in lines(line.intersection(polys[i])):
                    if seg.length<2:continue
                    a,b=sorted([chain(seg.coords[0]),chain(seg.coords[-1])])
                    if b-a>2 and abs((b-a)-seg.length)<max(30,seg.length*.15):runs.append([a,b,int(i)])
            cp.append(sorted(runs))
        crosses[code]=cp
    out={'source':'OSM contributors, ODbL-1.0','snapshot':file.name,'features':list(zip(ids,names)),'tiles':tiles,'crossings':crosses}
    (OUT/'water.bin').write_bytes(gzip.compress(json.dumps(out,ensure_ascii=False,separators=(',',':')).encode(),compresslevel=9,mtime=0))
    clusters=collections.defaultdict(list);bridges=[]; taggedHeights=0
    for i,t,nds in railways:
        c=full(nds)
        if len(c)<2:continue
        ls=LineString(c)
        if not len(tree.query(ls)):continue
        if 'ele' in t:taggedHeights+=1
        if 'bridge' in t and t['bridge']!='no' and any(k in t for k in ('bridge:name','bridge:structure','bridge:material','bridge:support')):
            bridges.append([i,t,marks(ls.simplify(.75).coords)])
        for k,rect in railzones.items():
            if not ls.intersects(rect):continue
            for s in lines(ls.intersection(rect)):
                d=marks(s.simplify(.15).coords)
                if len(set(map(tuple,d)))>1:clusters[k].append([i,t,d])
    raw={'clusters':clusters,'typedBridgeWays':bridges,'namedWaterAreas':len(ids),'unassembledKantoRelations':skipped,'explicitWayEleInBounds':taggedHeights}
    (OUT/'rail-evidence.bin').write_bytes(gzip.compress(json.dumps(raw,ensure_ascii=False,separators=(',',':')).encode(),compresslevel=9,mtime=0))
    print('water',len(polys),len(tiles),'crossings',sum(len(v[0]) for v in crosses.values()),'typed bridge ways',len(bridges),'clusters', {k:len(v) for k,v in clusters.items()},'rail ele',taggedHeights)
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('file',type=pathlib.Path);run(p.parse_args().file)
