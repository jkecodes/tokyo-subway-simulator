"""Render companions from connected, physically distinct OSM ways in two complexes.
A projected single-line offset is never used to invent three further tracks."""
import collections,gzip,math,json
import numpy as np
from scipy.spatial import cKDTree
from profiles import NAMES,read,dump,DATA,OUT
def main():
    cat=read('routes.json');routes=cat['routes'];raw=read('rail-evidence.bin');stops=json.loads((DATA/'rail.json').read_bytes())
    locations={};points=collections.defaultdict(list);by_way=collections.defaultdict(list)
    for code in NAMES:
        for di,t in enumerate(routes[code]):
            seq=[];p=t['profile'];ds,ys,hw=np.array(p).T
            for run in t.get('alignment',[]):
                for d,x,z,i in run['samples']:
                    h=round(float(np.interp(d,ds,ys)),2);seq.append([x,z,d,h,i]);points[code].append((x,z,h));by_way[i].append((x,z,h))
            loc=np.array(seq);locations[code,di]=(cKDTree(loc[:,:2]),loc)
    def make(v):a=np.array(v);return cKDTree(a[:,:2]),a
    sources={k:make(v) for k,v in by_way.items()};service={k:make(v) for k,v in points.items()}
    def height(x,z,i,code):
        for kd,arr in ([sources[i]] if i in sources else [])+([service[code]] if code in service else []):
            d,j=kd.query([x,z]);p=arr[j]
            if d<=105:return round(p[2],2)
        return None
    for area,codes in [('futako',['DT','OM']),('ochanomizu',['JC','JB'])]:
        rows=raw['clusters'][area];waypoints=set(tuple(p) for _,t,cs in rows if any(t.get('name') in NAMES[k] for k in codes) for p in cs)
        for code in codes:
            for di,record in enumerate(routes[code]):
                kd,arr=locations[code,di];okd,oarr=locations[code,1-di]
                # Width between the two outer stopping tracks; used by the station
                # shell only where positive/locally parallel. Also include platforms
                # with independently confirmed geometry in both travel directions.
                gaps=[]
                for run in record.get('alignment',[]):
                    samples=np.array(run['samples'])
                    for j,p in enumerate(samples):
                        d,x,z,i=p;dist,k=okd.query([x,z]);o=oarr[k]
                        tang=samples[min(len(samples)-1,j+1),1:3]-samples[max(0,j-1),1:3];n=np.linalg.norm(tang)
                        if n==0:continue
                        off=(o[0]-x)*(-tang[1]/n)+(o[1]-z)*(tang[0]/n)
                        if 2.7<off<34 and abs(dist-off)<2.4:gaps.append([round(d),round(off,2)])
                record['gaps']=gaps
                if code=='DT':record['outerPlatforms']=[s['code'] for s in stops['DT']['stops'] if s['name'] in ('二子新地','高津')]
                adj=[]
                for i,t,cs in rows:
                    route=next((k for k in codes if t.get('name') in NAMES[k]),None)
                    switch=t.get('service')=='crossover' and tuple(cs[0]) in waypoints and tuple(cs[-1]) in waypoints
                    if not((route and not t.get('service')) or switch):continue
                    for a,b in zip(cs,cs[1:]):
                        n=max(1,math.ceil(math.dist(a,b)/9))
                        for j in range(n):
                            p=np.array(a)+(np.array(b)-a)*j/n;q=np.array(a)+(np.array(b)-a)*(j+1)/n
                            mid=(p+q)/2
                            delta,k=kd.query(mid); near=arr[k]
                            if delta>85:continue
                            if i==int(near[4]) and delta<7.5:continue
                            tang=q-p
                            if np.linalg.norm(tang)<.3:continue
                            # Skip tiny rounded seams on the running track, but not
                            # legitimate ways on a separate layer at a flyover.
                            if route==code and delta<2.0:continue
                            h=height(*p,i,route or code);z=height(*q,i,route or code)
                            if h is None or z is None:continue
                            adj.append([int(near[2]),round(float(p[0]),1),round(float(p[1]),1),h,round(float(q[0]),1),round(float(q[1]),1),z,i,'switch' if switch else route])
                record['neighbors']=sorted(adj)
    dump('routes.json',cat)
if __name__=='__main__':main()
