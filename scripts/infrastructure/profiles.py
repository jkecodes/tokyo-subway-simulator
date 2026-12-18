"""Bind the two physical junction examples, bridge anchor and terrain profiles.
No OSM layer number is converted to a height. Relative over/under is factual;
metre separation is deliberately a documented visual envelope."""
import bisect,collections,gzip,json,math,struct
import numpy as np

from dem import DATA,OUT,STEP,N,SIDE,NODATA
def read(name):return json.loads((gzip.open if name.endswith('.bin') else open)(OUT/name,'rb').read())
def dump(name,obj): (OUT/name).write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':'))+'\n')
def smooth(x):x=max(0,min(1,x));return x*x*(3-2*x)
def geom(points,d):
    ds,x,z=points;return np.array([np.interp(d,ds,x),np.interp(d,ds,z)])
def station_d(name,station,tr,rail):return next(s['d'] for s in tr['stops'] if rail[name]['stops'][s['i']]['name']==station)
def terrain():
    data=gzip.open(OUT/'ground.bin','rb').read();weight=2+17**2; vals=np.frombuffer(data,dtype='<i2',offset=10).reshape(-1,weight);tiles={(int(k[0]),int(k[1])):k[2:].reshape(17,17) for k in vals}
    def at(x,z):
        i,j=math.floor(x/SIDE),math.floor(z/SIDE);tile=tiles.get((i,j))
        if tile is None:return None
        u,v=x/STEP-i*N,z/STEP-j*N; p,q=min(N-1,int(u)),min(N-1,int(v));f,g=u-p,v-q
        a,b,c,d=(int(tile[q][p]),int(tile[q][p+1]),int(tile[q+1][p]),int(tile[q+1][p+1]))
        if NODATA in (a,b,c,d):return None
        return ((1-g)*(a*(1-f)+b*f)+g*(c*(1-f)+d*f))/10
    return at
NAMES={'JC':['中央本線'],'JB':['中央緩行線','総武緩行線'],'DT':['東急田園都市線'],'OM':['東急大井町線'],'JV':['JR青梅線']}
ORIGINAL=set('GMHTCYZNFAISE')|{'Mb'}
def project_way(p,t,ways):
    best=None; left=np.array([-t[1],t[0]])
    for i,tags,coords in ways:
        for a,b in zip(coords,coords[1:]):
            a=np.array(a);v=np.array(b)-a;n=np.linalg.norm(v)
            if n<.5:continue
            u=v/n;dot=np.dot(u,t)
            if abs(dot)<.82 or dot<0 and tags.get('oneway')=='yes':continue
            # Sample exactly where the source segment crosses the perpendicular
            # to the source route; not a nearest-endpoint staircase.
            along=np.dot(t,p-a)/dot
            if not -.3<=along<=n+.3:continue
            q=a+u*max(0,min(n,along));off=np.dot(q-p,left)
            if abs(off)>95:continue
            cost=abs(off)+8*(1-abs(dot))
            if best is None or cost<best[0]:best=(cost,q,i)
    return best
def groups(code,di,t,geo,src,rail,allcourses):
    if code not in NAMES:return [],None
    area='ikusabata' if code=='JV' else 'futako' if code in ('OM','DT') else 'ochanomizu'
    lo,hi=(station_d(code,'軍畑',t,rail)-650,station_d(code,'軍畑',t,rail)+650) if code=='JV' else (max(0,station_d(code,'二子玉川',t,rail)-1100),min(t['stops'][-1]['d'],station_d(code,'溝の口',t,rail)+280)) if area=='futako' else (max(0,station_d(code,'御茶ノ水',t,rail)-1250),min(t['stops'][-1]['d'],station_d(code,'御茶ノ水',t,rail)+1250))
    if area=='futako' and lo>hi:lo,hi=max(0,station_d(code,'溝の口',t,rail)-280),min(t['stops'][-1]['d'],station_d(code,'二子玉川',t,rail)+1100)
    ways=[r for r in src['clusters'][area] if r[1].get('name') in NAMES[code] and not r[1].get('service') and (r[1].get('oneway')=='yes' or code=='JV')]
    seg=[];pending=[]
    def flush():
        if len(pending)>=8:seg.append({'range':[pending[0][0],pending[-1][0]],'samples':pending.copy(),'service':code})
        pending.clear()
    def guide(d):
        if code=='OM':
            # The old OM polyline cuts across a bend; the adjacent DT corridor
            # is a search window ONLY. Always use the distinct OM-tagged ways.
            a=station_d('OM','二子玉川',t,rail);b=station_d('OM','溝の口',t,rail)
            if min(a,b)<=d<=max(a,b):
                dt=allcourses['DT'][di];da=station_d('DT','二子玉川',dt,rail);db=station_d('DT','溝の口',dt,rail)
                P=np.array(dt['path']);return geom((P[:,2],P[:,0],P[:,1]),da+(d-a)/(b-a)*(db-da))
        return geom(geo,d)
    for d in range(math.ceil(lo/8)*8,math.floor(hi/8)*8+1,8):
        p=guide(d);T=guide(d+3)-guide(d-3);n=np.linalg.norm(T)
        m=project_way(p,T/n,ways) if n else None
        if m:
            pp=m[1];i=m[2]
            if pending and math.hypot(pp[0]-pending[-1][1],pp[1]-pending[-1][2])>16:flush()
            pending.append([d,round(pp[0],1),round(pp[1],1),i])
        else:flush()
    flush()
    # A previous N02 station-to-station chord can leave the real formation
    # by >100m (notably OM). Bridge gaps only using connected physical ways
    # of this service and the correct direction, with two matched endpoints.
    import heapq
    nav=collections.defaultdict(list)
    for i,tags,cs in src['clusters'][area]:
        if tags.get('name') not in NAMES[code] or tags.get('service'):continue
        for aa,bb in zip(cs,cs[1:]):
            a,b=tuple(aa),tuple(bb);length=math.dist(a,b)
            if length<.1:continue
            nav[a].append((b,length,i))
            if tags.get('oneway')!='yes':nav[b].append((a,length,i))
    merged=[]
    for v in seg:
        if not merged:merged.append(v);continue
        prev=merged[-1];u=prev['samples'][-1];w=v['samples'][0]
        start=min(nav,key=lambda p:math.dist(p,u[1:3]));end=min(nav,key=lambda p:math.dist(p,w[1:3]))
        q=[(0,start)];dist={start:0};parent={}
        while q:
            d,x=heapq.heappop(q)
            if x==end:break
            if d!=dist[x] or d>max(180,(w[0]-u[0])*1.85):continue
            for y,cost,key in nav[x]:
                td=d+cost
                if td<dist.get(y,math.inf):dist[y]=td;parent[y]=(x,key);heapq.heappush(q,(td,y))
        if end==start or end not in parent or max(math.dist(start,u[1:3]),math.dist(end,w[1:3]))>45 or not .62<(dist[end]/(w[0]-u[0]))<1.7:
            merged.append(v);continue
        path=[];y=end
        while y!=start:
            x,key=parent[y];path.append((x,y,key));y=x
        path.reverse()
        pp=np.array([u[1:3]]+[list(a) for a,b,i in path]+[list(end),w[1:3]])
        cc=[0]+list(np.cumsum(np.linalg.norm(np.diff(pp,axis=0),axis=1)))
        wayids=[u[3]]+[i for a,b,i in path]+[w[3]]
        for d in range(u[0]+8,w[0],8):
            s=(d-u[0])/(w[0]-u[0])*cc[-1];i=max(0,min(len(wayids)-1,bisect.bisect_right(cc,s)-1))
            prev['samples'].append([d,round(float(np.interp(s,cc,pp[:,0])),1),round(float(np.interp(s,cc,pp[:,1])),1),wayids[i]])
        prev['samples']+=v['samples'];prev['range'][1]=v['range'][1]
    return merged,area
def above_below(src):
    from shapely.geometry import LineString,Point
    out=[]
    for area,first,second in [('futako','DT','OM'),('ochanomizu','JC','JB')]:
        a=[r for r in src['clusters'][area] if r[1].get('name') in NAMES[first] and not r[1].get('service')]
        b=[r for r in src['clusters'][area] if r[1].get('name') in NAMES[second] and not r[1].get('service')]
        for i,p,c in a:
            for j,q,d in b:
                A,B=LineString(c),LineString(d);pt=A.intersection(B)
                if pt.geom_type!='Point' or pt.is_empty or min(pt.distance(A.boundary),pt.distance(B.boundary))<=1:continue
                lv=int(p.get('layer',0));rv=int(q.get('layer',0))
                if lv==rv:continue
                low,top=(i,j) if lv<rv else (j,i)
                out.append({'area':area,'xy':[round(pt.x,1),round(pt.y,1)],'lower':low,'upper':top,'lowerTunnel':('tunnel' in (p if lv<rv else q))})
    return out
def main():
    import argparse
    ap=argparse.ArgumentParser();ap.add_argument('--reuse-horizontal',action='store_true',help='Reuse the committed same-source alignment and junctions when revising the height model only');opts=ap.parse_args()
    cache=read('routes.json') if opts.reuse_horizontal else None
    network=json.loads((DATA/'courses.json').read_bytes());rail=json.loads((DATA/'rail.json').read_bytes());source=read('rail-evidence.bin');water=read('water.bin');structure=json.loads((DATA/'track-structures.json').read_bytes())['routes']
    ground=terrain();junctions=cache['junctions'] if cache else above_below(source);result={}; baselines={}
    for code,dirs in network.items():
        result[code]=[]
        for di,t in enumerate(dirs):
            P=np.array(t['path']); geo=(P[:,2],P[:,0],P[:,1]);length=t['stops'][-1]['d'];r={}
            result[code].append(r);r['water']=water['crossings'][code][di]
            paths,area=(cache['routes'][code][di].get('alignment',[]),cache['routes'][code][di].get('scene')) if cache else groups(code,di,t,geo,source,rail,network)
            if paths:r['alignment']=paths
            if area:r['scene']=area
            if code in ORIGINAL or any(s.get('elevationSource') in ('toei','shared','published') for s in t['stops']):continue
            old=t['profile'];ds=[s[0] for s in old];ss=structure[code][di];ds_s=[s[0] for s in ss];stops=t['stops']
            codes={round(s['d'],2):s for s in stops};targets={d: min(125,max(0,(s.get('span') or 0)/2)) for d,s in codes.items()}
            for d in range(0,math.floor(length),180):
                if all(abs(s['d']-d)>targets[round(s['d'],2)]+68 for s in stops):targets[d]=0
            anchors=[]
            def align(d):return min(paths,key=lambda s:max(s['range'][0]-d,d-s['range'][1],0)) if paths else None
            def pos(d):
                s=align(d)
                if s and s['range'][0]<=d<=s['range'][1]:
                    d0,dx,dz,_=np.array(s['samples']).T;return np.array([np.interp(d,d0,dx),np.interp(d,d0,dz)])
                return geom(geo,d)
            # At physical flyovers preserve known stacking, NOT a made-up
            # conversion from OSM layer to a rail elevation.
            for j in junctions:
                if j['area']!=area:continue
                pt=np.array(j['xy'])
                for s in paths:
                    for k in ('lower','upper'):
                        matches=[u for u in s['samples'] if u[3]==j[k]]
                        if not matches:continue
                        u=min(matches,key=lambda u:np.linalg.norm(pt-u[1:3]))
                        if np.linalg.norm(pt-u[1:3])>40:continue
                        gy=ground(*pt)
                        if gy is None:continue
                        lower=gy+(-5 if j['lowerTunnel'] else (6 if area=='futako' else 2))
                        anchors.append((u[0],lower+(6.5 if k=='upper' else 0),'relative-junction'))
            if code=='JV':
                # Match the named bridge way rather than snapping the old MLIT
                # centreline, which runs 35–38 m off the bridge.
                bway=next((i for i,tag,coords in source['clusters'].get('ikusabata',[]) if tag.get('bridge:name') in ('奥澤橋梁','奥沢橋梁')),None)
                bds=[u[0] for s in paths for u in s['samples'] if u[3]==bway]
                if bds:
                    mid=(min(bds)+max(bds))/2;r['bridge']=[mid-52.75,mid+52.75]
                    heights=[ground(*pos(d)) for d in range(int(mid)-50,int(mid)+51,5)]
                    g=[h for h in heights if h is not None]
                    if g:anchors.append((mid,min(g)+25,'published-relative-height'))
            for d,y,k in anchors:
                if all(abs(s-d)>h+42 for s,h in list(targets.items()) if h):targets[d]=0
            # Remove synthetic interpolation knots near stronger anchored knots,
            # leaving enough room for level station platforms and grade easing.
            for d,y,k in anchors:
                for other,h in list(targets.items()):
                    if other!=d and not h and abs(other-d)<40 and all(abs(other-a[0])>.1 for a in anchors):targets.pop(other,None)
            out=[]
            for d,half in sorted(targets.items()):
                x,z=pos(d);g=ground(x,z);kind=ss[max(0,bisect.bisect_right(ds_s,d)-1)][1];default=float(np.interp(d,ds,[s[1] for s in old]))
                s=codes.get(d)
                if s and s.get('elevationSource') in ('toei','shared','published'):y=s['railZ']
                elif g is None:y=float('nan')
                else:
                    # Bridges and subway depths are not sampled rail measurements.
                    add={'elevated':6.0,'viaduct':6.0,'tunnel':-9,'underground':-12,'surface':.45,'cutting':0,'embankment':.6}.get(kind)
                    # Never insert the old IDW *absolute* Tokyo elevation into a
                    # mountain profile at unknown cover. Use the legacy light/dark
                    # indication as a rendering fallback, without classifying it.
                    if add is None:
                        zones=t['zones'];zi=max(0,bisect.bisect_right([z[0] for z in zones],d)-1)
                        add=-9 if zones[zi][1] else .45
                    y=g+add
                for ad,ay,cat in sorted(anchors,key=lambda a:-abs(a[0]-d)):
                    gain=smooth(1-abs(d-ad)/(350 if cat=='relative-junction' else 420));y+=(ay-y)*gain
                out.append([float(d),float(y),float(half)])
            # A constrained two-pass envelope avoids steep transients from DEM at
            # a cliff, water edge or an old station-only IDW estimate. Preserve
            # genuine subway profiles above; new grade is ALWAYS an estimate.
            # Centre both upward/downward Lipschitz envelopes (symmetric in direction).
            hi=np.array([s[1] for s in out]);ds_out=np.array([s[0] for s in out]);valid=np.isfinite(hi)
            if not valid.any():continue
            hi=np.interp(ds_out,ds_out[valid],hi[valid]);lo=hi.copy()
            for order in (list(range(1,len(out))),list(range(len(out)-2,-1,-1))):
                for j in order:
                    k=j-1 if order[0]==1 else j+1
                    run=max(.01,abs(out[j][0]-out[k][0])-out[k][2]-out[j][2]);step=run*.043
                    hi[j]=min(hi[j],hi[k]+step);lo[j]=max(lo[j],lo[k]-step)
            for j,row in enumerate(out):row[1]=round((hi[j]+lo[j])/2,2)
            r['profile']=out
    dump('routes.json',{'routes':result,'junctions':junctions})
    print('profiles',sum('profile'in t for pair in result.values() for t in pair),'alignments',[(c,[sum(len(z['samples']) for z in t.get('alignment',[])) for t in pair]) for c,pair in result.items() if c in NAMES], 'all mapped intersections',len(junctions),'Oku', [t.get('bridge') for t in result['JV']])
if __name__=='__main__':main()
