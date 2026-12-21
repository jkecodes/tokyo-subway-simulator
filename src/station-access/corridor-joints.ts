/**
 * Corridor joints of a guided walk (guided-view.ts). Each level corridor segment is drawn as its own
 * floor, ceiling and two side walls, ending 0.06–0.1 m past its nodes. Where the walk turns, the outer
 * side of the turn then had no wall, floor or ceiling at all, and where a 4.4 m corridor meets a 2.6 m
 * stair (or a corridor simply ends) its end face was open: the view looked out of the station into the
 * scene background and the exit's sky dome — the "black and light-blue block" a play-tester saw at the
 * corner before 銀座 A9 / A10 (p38 QA). Here every node where a corridor meets something gets:
 *  - on each outer side (the gap between two neighbouring directions is ≥ 180°): a wall around the
 *    corner (facets of at most 15°) from the one side wall to the next, with floor and ceiling under it;
 *  - where the widths differ (corridor → stair): the end-face strip between the two side walls;
 *  - at a dead end or a hairpin: a rounded end wall (the gap is ~360°).
 * Inner corners (gap < 180°) are left as they are. Nodes on a platform slab get nothing (open floor).
 * Schematic finishes, like the corridors themselves; the walk and its clearance are unchanged.
 */
type P={x:number;y:number;z:number}
export type JointSeg={a:P;b:P;kind:'corridor'|'stair'|'platform'}
export type JointBox={x:number;y:number;z:number;w:number;h:number;d:number;yaw:number;part:'wall'|'floor'|'ceiling'}
/** Wall centre lines, metres off the walk line: guided-view.ts lays corridor walls at 4.4/2+0.07 (0.13 thick)
 * and stair walls at 2.6/2+0.1 (0.12 thick). Joints sit 4 mm further out so no face is coplanar with them. */
export const JOINT={corridor:2.27,stair:1.4,lift:.004,thick:.13,facet:Math.PI/12,wallHeight:3.1,
  /** Corridor ceiling and floor boxes (guided-view.ts): ceiling centre y + 3.1, 0.16 thick; floor y − 0.1, 0.2 thick. */
  ceiling:3.1,ceilingThick:.16,floor:-.1,floorThick:.2} as const

const TAU=Math.PI*2
/** Inner corners of a corridor meeting a narrower stair up to this turn (radians) get the step between their side
 * walls closed; at larger turns the corridor's side wall runs across the stair mouth and closes it already. */
export const INNER_STEP=Math.PI/3
export function corridorJoints(segs:readonly JointSeg[]):JointBox[]{
  const out:JointBox[]=[]
  for(let j=0;j<=segs.length;j++){
    const inc:{seg:JointSeg;to:P}[]=[]
    if(j>0)inc.push({seg:segs[j-1],to:segs[j-1].a})
    if(j<segs.length)inc.push({seg:segs[j],to:segs[j].b})
    if(!inc.some(s=>s.seg.kind==='corridor')||inc.some(s=>s.seg.kind==='platform'))continue
    const n=j<segs.length?segs[j].a:segs[j-1].b
    const dirs=inc.map(({seg,to})=>{const dx=to.x-n.x,dz=to.z-n.z;return {ang:Math.atan2(dz,dx),r:(seg.kind==='corridor'?JOINT.corridor:JOINT.stair)+JOINT.lift,len:Math.hypot(dx,dz)}})
      .filter(d=>d.len>.05).sort((a,b)=>a.ang-b.ang)
    if(!dirs.length)continue
    for(let k=0;k<dirs.length;k++){
      const d1=dirs[k],d2=dirs[(k+1)%dirs.length]
      // Sorted by angle: the last pair wraps round (a single direction, a dead end, is the full circle).
      const gap=d2.ang-d1.ang+(k===dirs.length-1?TAU:0)
      // The wall runs from d1's side wall (at d1 + 90°) round to d2's (at d2 − 90°): `turn` radians.
      const turn=gap-Math.PI,a0=d1.ang+Math.PI/2
      if(turn< -.02&&Math.abs(d1.r-d2.r)>=.05&&turn>-INNER_STEP){
        // An inner corner where a corridor meets a narrower stair at a small angle: the corridor's side wall ends at
        // the node, the stair's starts at the node 0.87 m further in, and nothing closed the step between them (a
        // view out past the stair's side wall). One wall from the one side-wall end to the other, with floor and
        // ceiling over the wedge behind it.
        const [px,pz]=[n.x+Math.cos(a0)*d1.r,n.z+Math.sin(a0)*d1.r],b=d2.ang-Math.PI/2,[qx,qz]=[n.x+Math.cos(b)*d2.r,n.z+Math.sin(b)*d2.r]
        const l=Math.hypot(qx-px,qz-pz),yaw=Math.atan2(qx-px,qz-pz)
        out.push({x:(px+qx)/2,y:n.y+JOINT.wallHeight/2,z:(pz+qz)/2,w:JOINT.thick,h:JOINT.wallHeight,d:l+JOINT.thick,yaw,part:'wall'})
        // Wedge n–p–q: a rectangle on the wall's line reaching back to the node.
        const ox=(px+qx)/2-n.x,oz=(pz+qz)/2-n.z,h=Math.abs(ox*Math.cos(yaw)-oz*Math.sin(yaw)),cx=Math.cos(yaw),cz=-Math.sin(yaw)
        const sgn=Math.sign(ox*cx+oz*cz)||1,mx=(px+qx)/2-cx*sgn*h/2,mz=(pz+qz)/2-cz*sgn*h/2
        out.push({x:mx,y:n.y+JOINT.floor-.002,z:mz,w:h+JOINT.thick,h:JOINT.floorThick,d:l+JOINT.thick,yaw,part:'floor'})
        out.push({x:mx,y:n.y+JOINT.ceiling+.002,z:mz,w:h+JOINT.thick,h:JOINT.ceilingThick,d:l+JOINT.thick,yaw,part:'ceiling'})
        continue
      }
      if(turn< -.35)continue // an inner corner: the two side walls already meet
      if(turn<.02&&Math.abs(d1.r-d2.r)<.05)continue // straight on, same width
      const steps=turn<.02?1:Math.ceil(turn/JOINT.facet),pts:[number,number][]=[]
      for(let s=0;s<=steps;s++){
        const t=s/steps,ang=turn<.02?(s?d2.ang-Math.PI/2:a0):a0+turn*t,r=d1.r+(d2.r-d1.r)*t
        pts.push([n.x+Math.cos(ang)*r,n.z+Math.sin(ang)*r])
      }
      for(let s=1;s<pts.length;s++){
        const [px,pz]=pts[s-1],[qx,qz]=pts[s],l=Math.hypot(qx-px,qz-pz);if(l<.03)continue
        out.push({x:(px+qx)/2,y:n.y+JOINT.wallHeight/2,z:(pz+qz)/2,w:JOINT.thick,h:JOINT.wallHeight,d:l+JOINT.thick,yaw:Math.atan2(qx-px,qz-pz),part:'wall'})
      }
      if(turn<.02)continue
      // Floor and ceiling under the corner: one rectangle per facet, on the facet's first radius and
      // reaching toward the next, so none crosses back over the side it starts from (a stair there).
      for(let s=0;s<steps;s++){
        const ang=a0+turn*s/steps,da=turn/steps,R=Math.max(d1.r,d2.r)+JOINT.thick,W=R*Math.sin(da)+.05
        const cx=Math.cos(ang),cz=Math.sin(ang),sx=Math.cos(ang+Math.PI/2),sz=Math.sin(ang+Math.PI/2)
        const x=n.x+cx*R/2+sx*W/2,z=n.z+cz*R/2+sz*W/2,yaw=Math.atan2(cx,cz)
        out.push({x,y:n.y+JOINT.floor-.002,z,w:W,h:JOINT.floorThick,d:R,yaw,part:'floor'})
        out.push({x,y:n.y+JOINT.ceiling+.002,z,w:W,h:JOINT.ceilingThick,d:R,yaw,part:'ceiling'})
      }
    }
  }
  return out
}
