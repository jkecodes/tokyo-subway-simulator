"""Match direction-tagged Jōban rapid truss ways; reject nearby parallel railways.
The stricter name+oneway+length+offset gates are intentional. The result is a
simulated mileage range, not a complete N02 engineering-asset inventory."""
import json,math
import numpy as np
from profiles import read,dump,DATA
def main():
    cat=read('routes.json');courses=json.loads((DATA/'courses.json').read_bytes());ways=read('rail-evidence.bin')['typedBridgeWays']
    for i,t in enumerate(courses['JJ']):
        p=np.array(t['path']);a=p[:-1,:2];v=p[1:,:2]-a;l=np.maximum(.001,np.sum(v*v,axis=1));matches=[]
        for way,tags,coords in ways:
            if tags.get('name')!='常磐線' or tags.get('oneway')!='yes' or tags.get('bridge:structure')!='truss':continue
            pts=np.array(coords);length=float(np.linalg.norm(np.diff(pts,axis=0),axis=1).sum());dist=[];err=[]
            for pt in pts:
                w=np.clip(np.sum((pt-a)*v,axis=1)/l,0,1);off=np.linalg.norm(pt-a-w[:,None]*v,axis=1);j=np.argmin(off)
                err.append(float(off[j]));dist.append(float(p[j,2]+(p[j+1,2]-p[j,2])*w[j]))
            span=dist[-1]-dist[0]
            if max(err)>16 or span<=0 or not .96<=span/length<=1.04 or min(np.diff(dist))<-.5:continue
            matches.append([round(dist[0],1),round(dist[-1],1),way])
        out=[]
        for a,b,way in sorted(matches):
            if out and a-out[-1][1]<4:
                out[-1][1]=b;out[-1][2].append(way)
            else:out.append([a,b,[way]])
        cat['routes']['JJ'][i]['truss']=out
    dump('routes.json',cat)
if __name__=='__main__':main()
