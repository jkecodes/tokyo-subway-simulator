"""Build offline pedestrian geography; standard library only. See docs/kamata-street.md."""
import argparse, collections, gzip, hashlib, json, math, pathlib, struct, xml.etree.ElementTree as ET
BASE=pathlib.Path(__file__).resolve().parents[2]
R=6378137*math.cos(math.radians(35.68))
def merc(p):
    lon,lat=p
    return (R*math.radians(lon-139.75), R*(math.asinh(math.tan(math.radians(35.68)))-math.asinh(math.tan(math.radians(lat)))))
def d(a,b):
    return math.dist(merc(a),merc(b))
def line_dist(a,b,p):
    dx=b[0]-a[0]; dz=b[1]-a[1]; f=max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz or 1)))
    return math.hypot(p[0]-a[0]-f*dx,p[1]-a[1]-f*dz)
def mix(a,b,f):
    return tuple(round(x+(y-x)*f,7) for x,y in zip(a,b))
def inside(p,ring):
    n=0
    for a,b in zip(ring,ring[1:]+ring[:1]):
        if (a[1]>p[1])!=(b[1]>p[1]) and p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0]: n+=1
    return n%2==1
def ground():
    rec=struct.Struct('<291h');data=gzip.decompress((BASE/'public/data/infrastructure/ground.bin').read_bytes())
    assert data[:4]==b'JDEM'
    tiles={(i,j):hs for i,j,*hs in rec.iter_unpack(data[10:])}
    def at(p):
        x,z=merc(p);u,v=x/64,z/64; i,j=math.floor(u/16),math.floor(v/16);ix,iz=math.floor(u)%16,math.floor(v)%16
        f,g=u-math.floor(u),v-math.floor(v);h=tiles[(i,j)];k=iz*17+ix
        a,b,c,d=h[k],h[k+1],h[k+17],h[k+18];assert min(a,b,c,d)>-32768
        return round(((1-g)*((1-f)*a+f*b)+g*((1-f)*c+f*d))/10,2)
    return at
def generate(file):
    root=ET.parse(file); tags=lambda n:{x.get('k'):x.get('v') for x in n.findall('tag')}
    N={int(n.get('id')):((float(n.get('lon')),float(n.get('lat'))),tags(n)) for n in root.findall('node')}
    W={int(w.get('id')):([int(n.get('ref')) for n in w.findall('nd')],tags(w),int(w.get('version'))) for w in root.findall('way')}
    pt=lambda k:N[k][0]
    s=6443380838;end=6415181896;pts=[pt(s)];ids=[s];edges=[]
    def add(p,kind,way,node=None):
        if p!=pts[-1]:pts.append(p);ids.append(node);edges.append([kind,way])
    def along(w,start,end,kind):
        ns,t,_=W[w];a,b=ns.index(start),ns.index(end);assert pts[-1]==pt(start)
        for k in (ns[a+1:b+1] if a<b else ns[b:a][::-1]):add(pt(k),kind,w,k)
    # No 'snap to nearest road': both the exit and zebra kerb occur on this pedestrian polygon.
    # Interior guide points derived from opposite boundary vertices; all legs tested for containment.
    plaza=630053551
    ring=[pt(k) for k in W[plaza][0][:-1]]
    for p in [mix(pt(s),pt(12063253955),.29),mix(pt(4312827793),pt(5950065447),.56),mix(pt(8349191363),pt(12063286869),.57),pt(9954223263)]:
        assert all(inside(mix(pts[-1],p,f/21),ring) for f in range(1,21)), 'JR plaza leaves mapped walkable area'
        add(p,'plaza',plaza,9954223263 if p==pt(9954223263) else None)
    for way,a,b,kind in [
        (1086373723,9954223263,9954223265,'crossing'),(898467200,9954223265,10007524189,'sidewalk'),
        (1092739629,10007524189,10007524186,'sidewalk'),(1092739630,10007524186,10007524188,'sidewalk'),
        (1092739628,10007524188,10007524180,'crossing'),(1092739633,10007524180,10007524205,'sidewalk'),
        (1092739634,10007524205,10007524207,'crossing'),(1092739635,10007524207,10007524210,'sidewalk'),
        (1092739635,10007524210,2398927369,'crossing')]:along(way,a,b,kind)
    # OSM stops its crossing at the carriageway's centre. Continue *across* the zebra to the opposite
    # sidewalk, not along the 40km/h road to the junction. Approximate far kerb from its mapped
    # west kerb and zebra centre, then turn left on the sidewalk to the arcade's zebra node.
    kerb=mix(pt(10007524210),pt(2398927369),1.90)
    add(kerb,'crossing-kerb-estimate',161916788)
    add(pt(2398927351),'sidewalk-kerb-estimate',161916788,2398927351)
    for way,a,b,kind in [
        (445132008,2398927351,1980679670,'arcade'),(27509911,1980679670,6415181899,'sidewalk'),
        (684672071,6415181899,4426093438,'plaza'),(445136201,4426093438,4426093435,'escalator'),
        (445136200,4426093435,4426093437,'deck'),(1086373701,4426093437,end,'deck')]:along(way,a,b,kind)
    # Node-only marked crossings: delimit approach on either side of node where OSM has no full
    # crossing way. Never infer signals, kerb dimensions or an additional crossing from a street name.
    lens=[d(a,b) for a,b in zip(pts,pts[1:])];at=ground();gs=[at(p) for p in pts]
    top=ids.index(4426093435);offset=[0. if i<top else round(gs[top]+5.-g,2) for i,g in enumerate(gs)]
    # Deck is level; +5m is representative, not a building or railway survey.
    y=[round(g+o-gs[0],2) for g,o in zip(gs,offset)]
    route={'points':pts,'nodeIds':ids,'segments':edges,'groundM':gs,'surfaceOffsetM':offset,'surfaceY':y,
           'lengthM':round(sum(lens),1),'groundDatum':'GSI existing 64 m game grid; metres relative to sea level',
           'osmNodeCrossings':[i for i,k in enumerate(ids) if k and N[k][1].get('highway')=='crossing'],
           'osmWayVersions':{str(w):W[w][2] for w in sorted({w for _,w in edges})}}
    # Verified branches start/end at shared nodes; the elevator is the *only* vertical edge.
    # OSM node has two connected ways at different heights, not a diagonal line through the lift shaft.
    lnodes=[6415181899,12063303770,9954223226,12063303769,4426316767,4426316767,
            12063266868,4426093440,4426093439]
    lkinds=['sidewalk','sidewalk','sidewalk','sidewalk','lift','deck','deck','deck']
    lways=[27509911,27509911,1086373706,1086373706,0,445159850,445159850,445136202]
    for idx,w in enumerate(lways):
        if w:assert abs(W[w][0].index(lnodes[idx])-W[w][0].index(lnodes[idx+1]))==1
    lp=[pt(k) for k in lnodes];lg=[at(p) for p in lp]
    ly=[round((g if i<5 else gs[top]+5.)-gs[0],2) for i,g in enumerate(lg)]
    lift={'points':lp,'nodeIds':lnodes,'segments':list(zip(lkinds,lways)),'surfaceY':ly,'groundM':lg}
    # Companion material: only local frontage/streets. Never cut through rings or paste aerial photos.
    path=[merc(p) for p in pts];xs,zs=zip(*path); box=(min(xs)-90,min(zs)-90,max(xs)+90,max(zs)+90)
    def near(p):
        x,z=merc(p)
        return box[0]<=x<=box[2] and box[1]<=z<=box[3] and min(line_dist(a,b,(x,z)) for a,b in zip(path,path[1:]))<50
    buildings=[];roads=[]
    for w,(ns,t,_) in sorted(W.items()):
        if not all(k in N for k in ns) or len(ns)<2:continue
        ps=[pt(k) for k in ns]; typ=t.get('highway');bld=t.get('building')
        if not bld and typ not in ('residential','trunk','primary','secondary','tertiary','service','unclassified','living_street'):continue
        if not any(near(p) for p in ps) and not any(near(mix(a,b,.5)) for a,b in zip(ps,ps[1:])):continue
        if bld and len(ns)>=4 and ns[0]==ns[-1]:
            # Roofs can be suspended; solid wall geometry must not close station entrances or arcades.
            footprint=ps[:-1]
            intersects=any(inside(mix(a,b,i/10),footprint) for line in (pts,lp) for a,b in zip(line,line[1:]) for i in range(1,10))
            h=t.get('height','').lower().strip().removesuffix('m').strip();lvl=t.get('building:levels','')
            ht=float(h) if h.replace('.','',1).isdigit() else None
            levels=float(lvl) if lvl.replace('.','',1).isdigit() else None
            buildings.append({'osm':w,'ring':footprint,'groundM':[at(p) for p in footprint],'type':bld,'heightM':ht,'levels':levels,'omitSolid':intersects or bld=='roof' or s in ns or end in ns})
        elif typ and t.get('area')!='yes' and t.get('bridge','no')=='no' and t.get('tunnel','no')=='no':
            # Distant ends on long ways serve no streetscape; preserve only contiguous neighbouring pairs.
            run=[]
            for a,b in zip(ps,ps[1:]):
                if (near(a) or near(b) or near(mix(a,b,.5))) and d(a,b)<230:
                    if not run:run.append(a)
                    run.append(b)
                elif run:roads.append({'osm':w,'type':typ,'path':run,'groundM':[at(p) for p in run]});run=[]
            if run:roads.append({'osm':w,'type':typ,'path':run,'groundM':[at(p) for p in run]})
    # 64m terrain grid (runtime game source, not street-survey heights); extend well beyond both doors.
    gminx=math.floor((min(xs)-140)/64);gmaxx=math.ceil((max(xs)+140)/64)
    gminz=math.floor((min(zs)-140)/64);gmaxz=math.ceil((max(zs)+140)/64)
    inv=lambda x,z:(round(139.75+math.degrees(x/R),8),round(math.degrees(math.atan(math.sinh(math.asinh(math.tan(math.radians(35.68)))-z/R))),8))
    grid=[]
    for z in range(gminz,gmaxz+1):
        row=[]
        for x in range(gminx,gmaxx+1):
            p=inv(64*x,64*z);row.append([*p,at(p)])
        grid.append(row)
    return route,lift,{'attribution':'© OpenStreetMap contributors · ODbL 1.0; elevations from the game GSI DEM grid','buildings':buildings,'roads':roads,'terrain':grid}
def main():
    ap=argparse.ArgumentParser();ap.add_argument('osm',type=pathlib.Path);a=ap.parse_args()
    route,lift,context=generate(a.osm)
    js=lambda s:json.dumps(s,ensure_ascii=False,separators=(',',':'))
    (BASE/'src/surface/kamata-street.ts').write_text('// Generated by scripts/surface/import-kamata.py · © OpenStreetMap contributors (ODbL).\n// Ordered JR East ground threshold → Keikyu west 2F deck. Every array index denotes the same node.\nexport const KAMATA_STREET = '+js(route)+' as const\nexport const KAMATA_LIFT = '+js(lift)+' as const\n')
    (BASE/'public/data/surface-transfer/kamata-context.json').write_text(js(context)+'\n')
    print(len(route['points']),route['lengthM'],len(context['roads']),len(context['buildings']),round(min(route['groundM']),2),round(max(route['groundM']),2),route['surfaceY'][-1],hashlib.sha256(a.osm.read_bytes()).hexdigest())
if __name__=='__main__':main()
