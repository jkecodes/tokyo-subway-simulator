// Original low-poly skyline silhouettes. No surveyed meshes, imagery or logos.
// All recipe coordinates are fractions of the catalogue's width, height and
// depth; the same small set of geometries is instanced across an entire skyline.
import {BoxGeometry,CylinderGeometry,SphereGeometry,BufferGeometry,Float32BufferAttribute,Vector3,Matrix4,Quaternion} from 'three'
import {point,type Plot} from '../building-ground.ts'
import type {Batch} from '../geometry.ts'
import type {Landmark} from './catalog.ts'

const box=new BoxGeometry(), ball=new SphereGeometry(.5,16,10)
const domeCap=new SphereGeometry(.5,20,10,0,Math.PI*2,0,Math.PI/2)
// Eaves overhang the ends and rise slightly there. The ridge is parallel to X.
const roofMesh=new BufferGeometry()
const roofVertices:number[]=[]
for(let i=0;i<6;i++){
  const x1=i/6-.5,x2=(i+1)/6-.5
  for(const sign of [-1,1]){
    const a=[x1,Math.pow(2*x1,4)*.15,sign*.5],z=[x2,Math.pow(2*x2,4)*.15,sign*.5]
    const c=[x2,.98-Math.abs(x2)*.23,0],d=[x1,.98-Math.abs(x1)*.23,0]
    roofVertices.push(...a,...z,...c,...a,...c,...d)
  }
}
roofMesh.setAttribute('position',new Float32BufferAttribute(roofVertices,3));roofMesh.computeVertexNormals()
// A folded cathedral roof and a suspended stadium canopy are surfaces rather
// than solid blocks: preserve the dipping edge in silhouette from both sides.
function canopy(f:(t:number,z:number)=>number, taper:(t:number)=>number){
  const points:number[]=[]
  const v=(t:number,z:number)=>[t-.5,f(t,z),z*taper(t)]
  for(let i=0;i<20;i++)for(let j=0;j<10;j++){
    const a=i/20,b=(i+1)/20,c=j/10-.5,d=(j+1)/10-.5
    points.push(...v(a,c),...v(a,d),...v(b,d),...v(a,c),...v(b,d),...v(b,c))
  }
  const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(points,3));g.computeVertexNormals();return g
}
const suspended=canopy((t,z)=>.16+(1-2*Math.abs(z))*(.32+.5*(2*t-1)**2),t=>.30+.67*Math.sin(Math.PI*t))
const cathedral=canopy((t,z)=>.09+(1-2*Math.abs(z))*(.45+.46*(2*t-1)**2)+.25*Math.abs(z)*Math.sin(2*Math.PI*t),()=>1)
// Pointed longitudinal ends, vertical glazed walls and shallow curved roof:
 // the Forum glass hall is a lens in plan rather than an ellipsoid.
const lens=new BufferGeometry(),lensVertices:number[]=[]
for(let i=0;i<16;i++){
  const a=i/16-.5,b=(i+1)/16-.5,wa=(1-4*a*a)*.50,wb=(1-4*b*b)*.50
  for(const direction of [-1,1]){
    const l=[wa*direction,.18,a],f=[wb*direction,.18,b],u=[wa*direction,.77,a],v=[wb*direction,.77,b]
    const ridgeA=[0,.84+wa*.30,a],ridgeB=[0,.84+wb*.30,b]
    lensVertices.push(...l,...f,...v,...l,...v,...u,...u,...v,...ridgeB,...u,...ridgeB,...ridgeA)
  }
}
lens.setAttribute('position',new Float32BufferAttribute(lensVertices,3));lens.computeVertexNormals()
const shells=new Map<string,CylinderGeometry>()
function shell(top:number,bottom:number,sides:number){
  const key=[top,bottom,sides].join(':')
  let g=shells.get(key)
  if(!g){g=new CylinderGeometry(top*.5,bottom*.5,1,sides);shells.set(key,g)}
  return g
}
const pale=0xd8ddd8,glass=0x71909c,stone=0xc6bbaa,roof=0x536468,red=0xb94d35,steel=0x748389
const up=new Vector3(0,1,0)
type Pt=[number,number,number]
/** minBase is the track clearance under this footprint (e.g. Shibuya).
 * Preserve the surveyed/estimated summit rather than raising the whole building. */
export function drawLandmark(b:Pick<Batch,'add'>,l:Landmark,ground:number,minBase=-Infinity,support?:(p:Plot,base:number)=>void){
  const base=Math.max(ground,minBase),h=l.height-(base-ground)
  if(h<=0)return
  const w=l.width,d=l.depth,ink=l.color
  const root=new Matrix4().makeRotationY(l.yaw).setPosition(l.x,base,l.z)
  const mat=new Matrix4(),rot=new Quaternion(),unit=new Quaternion()
  const part=(g:BufferGeometry,x:number,y:number,z:number,sw:number,sh:number,sd:number,c:number)=>{
    mat.compose(new Vector3(x*w,y*h,z*d),unit,new Vector3(sw*w,sh*h,sd*d)).premultiply(root)
    b.add(g,'base',mat,c)
  }
  const pad=(x:number,z:number,sw:number,sd:number)=>{
    if(!support)return
    const plot={x:l.x,z:l.z,w,l:d,yaw:l.yaw}
    const [cx,cz]=point(plot,x*w,z*d)
    support({...plot,x:cx,z:cz,w:sw*w,l:sd*d},base)
  }
  const cub=(x:number,lo:number,z:number,sw:number,hi:number,sd:number,c:number=ink)=>{part(box,x,(lo+hi)/2,z,sw,hi-lo,sd,c);if(lo===0)pad(x,z,sw,sd)}
  const cyl=(x:number,lo:number,z:number,sw:number,hi:number,sd:number,c:number,top=1,bot=1,n=16)=>{part(shell(top,bot,n),x,(lo+hi)/2,z,sw,hi-lo,sd,c);if(lo===0){const inner=Math.cos(Math.PI/n)*Math.SQRT1_2*bot;pad(x,z,sw*inner,sd*inner)}}
  const oval=(x:number,y:number,z:number,sw:number,sh:number,sd:number,c:number)=>part(ball,x,y,z,sw,sh,sd,c)
  const rod=(a:Pt,z:Pt,r:number,c:number)=>{
    const from=new Vector3(a[0]*w,a[1]*h,a[2]*d),to=new Vector3(z[0]*w,z[1]*h,z[2]*d)
    const axis=to.clone().sub(from),len=axis.length()
    if(!len)return
    const diameter=r*2*Math.min(w,d)
    rot.setFromUnitVectors(up,axis.normalize())
    mat.compose(from.lerp(to,.5),rot,new Vector3(diameter,len,diameter)).premultiply(root)
    b.add(shell(1,1,6),'base',mat,c)
    for(const p of [a,z])if(p[1]===0)pad(p[0],p[2],diameter*.7/w,diameter*.7/d)
  }
  const sash=(sw:number,sd:number,lo:number,hi:number,levels:number,c=steel)=>{
    for(let i=0;i<levels;i++){const y=lo+(hi-lo)*i/levels;cub(0,y,0,sw,y+.006,sd,c)}
  }
  const gable=(x:number,lo:number,z:number,sw:number,hi:number,sd:number,c:number)=>{
    // Four-sided frustum with axes aligned to the footprint.
    cyl(x,lo,z,sw,hi,sd,c,.38,1,4)
  }
  const tower=(model:'lattice'|'skytree')=>{
    const sky=model==='skytree',sides=sky?3:4
    const ys=sky?[0,.13,.28,.43,.54,.71,.80]:[0,.11,.23,.44,.60,.74,.82]
    const radii=sky?[.47,.39,.29,.23,.22,.17,.09]:[.48,.31,.20,.14,.09,.055,.03]
    const point=(i:number,r:number,y:number):Pt=>[Math.cos((i/sides+.125)*2*Math.PI)*r,y,Math.sin((i/sides+.125)*2*Math.PI)*r]
    if(sky)cyl(0,0,0,.19,.82,.19,0xb0bbc1)
    for(let j=0;j<ys.length-1;j++)for(let i=0;i<sides;i++){
      const a=point(i,radii[j],ys[j]),z=point(i,radii[j+1],ys[j+1])
      const aa=point(i+1,radii[j],ys[j]),zz=point(i+1,radii[j+1],ys[j+1])
      const color=sky?ink:([ink,ink,pale,ink,pale,ink][j])
      rod(a,z,sky?.025:.019,color);rod(a,zz,.009,color);rod(aa,z,.009,color);rod(z,zz,.011,color)
    }
    const deck=(lo:number,hi:number,wd:number)=>{
      cyl(0,lo,0,wd,hi,wd,sky?glass:ink,1,.68,sky?16:4)
      cyl(0,hi-.009,0,wd,hi+.009,wd,pale,1,1,sky?16:4)
    }
    if(sky){deck(.525,.555,.68);deck(.693,.713,.50);cyl(0,.79,0,.12,1,.12,pale,.28,1)}
    else{deck(.42,.454,.50);deck(.724,.755,.24)
      for(let i=0;i<6;i++)cyl(0,.80+i/30,0,.068-i*.008,.80+(i+1)/30,.068-i*.008,i%2?ink:pale,.88,1)}
  }
  switch(l.model){
    case 'lattice':case 'skytree':tower(l.model);break
    case 'wheel':{
      const n=32, rim=(i:number,z:number):Pt=>[.48*Math.cos(2*Math.PI*i/n),.52+.47*Math.sin(2*Math.PI*i/n),z]
      for(const z of [-.12,.12])for(let i=0;i<n;i++){
        rod(rim(i,z),rim(i+1,z),.021,pale);if(i%2===0)rod([0,.52,z],rim(i,z),.012,pale)
      }
      for(let i=0;i<n;i++){const [x,y]=rim(i,0);cub(x,y-.026,0,.025,y,.16,[red,0xe3a13d,glass][i%3])}
      for(const s of [-1,1])for(const k of [-1,1])rod([s*.19,0,k*.43],[0,.52,k*.12],.043,steel)
      break
    }
    case 'cocoon':{
      oval(0,.47,0,1,.94,.93,ink)
      for(const twist of [-1,1])for(let n=0;n<7;n++){
        let prev:Pt|undefined
        for(let j=0;j<=12;j++){
          const a=(n/7+twist*j/20)*Math.PI*2,y=j/12,rx=Math.max(.045,Math.sqrt(1-(2*y-1)**2)*.50)
          const p:Pt=[rx*Math.cos(a),y,rx*.93*Math.sin(a)]
          if(prev)rod(prev,p,.013,pale);prev=p
        }
      }break
    }
    case 'dome':
      cyl(0,0,0,.97,.43,1,0xb9afa3);part(domeCap,0,.42,0,1,1.16,1,ink)
      for(let n=0;n<10;n++){
        const a=n*Math.PI/5
        for(let i=0;i<8;i++){
          const v=(j:number):Pt=>[.502*Math.cos(a)*Math.cos(j*Math.PI/16),.425+.58*Math.sin(j*Math.PI/16),.502*Math.sin(a)*Math.cos(j*Math.PI/16)]
          rod(v(i),v(i+1),.0019,0xc1c6c4)
        }
      }
      break
    case 'forum':
      cub(0,0,0,.54,.18,.93,stone);part(lens,0,0,0,1,1,1,ink)
      for(let j=-5;j<=5;j++){
        const z=j*.087,dx=.50*(1-4*z*z)
        for(const s of [-1,1]){
          rod([s*dx,.18,z],[s*dx,.77,z],.016,steel)
          rod([s*dx,.78,z],[0,.85+dx*.30,z+.024],.022,pale)
        }
      }
      break
    case 'twin':
      cub(0,0,0,1,.56,.75);sash(1.01,.76,.06,.55,10)
      for(const x of [-.283,.283]){
        cub(x,.52,0,.40,.80,.63);cyl(x,.8,0,.43,.97,.67,ink,.78,1,8);cub(x,.97,0,.26,1,.37,steel)
        for(const s of [-1,1])cub(x+.14*s,.10,-.34,.027,.94,.045,pale)
      }break
    case 'docomo':
      cub(0,0,0,1,.45,.88);cub(0,.45,0,.76,.65,.72);cub(0,.65,0,.53,.82,.55)
      cub(0,.82,0,.34,.89,.33);cyl(0,.89,0,.10,1,.1,pale,.32)
      for(const s of [-1,1])oval(0,.68,s*.279,.28,.053,.025,pale)
      break
    case 'octagon':
      cyl(0,0,0,.88,.45,.88,stone,1,1,8);cyl(0,.42,0,1,.88,1,ink,.35,1,8)
      cyl(0,.87,0,.29,.96,.29,roof,.20,1,8);cyl(0,.95,0,.035,1,.035,0xc0a36a,.45);break
    case 'inverted':
      cub(0,0,0,.86,.15,.86,stone)
      for(const x of [-.25,.25])for(const z of [-.25,.25]){
        cub(x,.14,z,.13,.60,.13,steel);cyl(x,.46,z,.65,1,.65,ink,1,.34,4)
      }break
    case 'scramble':
      cub(0,0,0,1,.17,1,glass);cub(0,.17,0,.96,.91,.92);cub(.035,.91,-.035,.86,.966,.80,steel);
      cub(.035,.963,-.035,.87,.978,.81,pale)
      for(const x of [-.38,.44])for(const z of [-.39,.32])cub(x,.973,z,.018,1,.018,pale)
      for(let i=-3;i<=3;i++)cub(i*.12,.175,.462,.012,.91,.015,glass)
      break
    case 'terraces':case 'tier':{
      const split=l.model==='tier'?.35:.30
      cub(0,0,0,1,split,1);cub(.03,split,-.03,.79,.70,.84);cub(.09,.70,-.06,.65,.96,.73)
      cub(.09,.96,-.06,.62,1,.69,steel)
      for(const s of [-1,1])cub(.09+.32*s,.71,-.06,.035,.985,.74,pale)
      sash(1.01,1.01,.025,split,4);break
    }
    case 'civic':
      cub(0,0,0,1,.20,1,stone);cub(0,.20,0,.69,.87,.84)
      cyl(0,.85,0,.93,.97,.97,glass,1,.80,12);cyl(0,.97,0,.81,1,.82,pale);break
    case 'diet':
      cub(0,0,0,1,.29,.83);cub(0,.29,0,.39,.47,.87)
      for(let j=0;j<7;j++){const a=.32-j*.036;cub(0,.46+j*.073,0,a,.54+j*.073,a*1.9)}
      cub(0,.96,0,.045,1,.09);break
    case 'grid':case 'crossbrace':{
      cub(0,0,0,.97,.975,.96);sash(1,1,.025,.96,21,l.model==='grid'?steel:0x333c45)
      cub(0,.975,0,.86,1,.87,steel)
      if(l.model==='crossbrace')for(const s of [-1,1])for(let i=0;i<6;i++)for(const hand of [-1,1])
        rod([-.48*hand,i*.16,s*.49],[.48*hand,(i+1)*.16,s*.49],.014,pale)
      break
    }
    case 'mori':
      cyl(0,0,0,.99,.84,1,ink,1,.92,12);cyl(0,.84,0,1,.99,1,ink,.82,1,12)
      for(let i=0;i<9;i++)cyl(0,.08+i*.09,0,.98,.087+i*.09,.99,glass,1,1,12)
      cyl(0,.99,0,.77,1,.77,steel);break
    case 'ballpark':
      cyl(0,0,0,1,.27,.95,ink);cyl(0,.26,0,1,.33,.95,0x47855c)
      for(let i=0;i<26;i++){
        const a=i/36*Math.PI*2; cub(.42*Math.cos(a),.28,.41*Math.sin(a),.08,.50,.075,ink)
        if(i%5===0){const x=.45*Math.cos(a),z=.43*Math.sin(a);rod([x,.28,z],[x,1,z],.006,pale);cub(x,.87,z,.10,1,.018,pale)}
      } cyl(0,.329,.065,.38,.345,.38,0xb99770,1,1,4);break
    case 'aquarium':
      cub(0,0,0,.91,.2,.92,stone);part(domeCap,0,.20,0,1,1.60,1,ink)
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;rod([.47*Math.cos(a),.4,.47*Math.sin(a)],[0,.99,0],.009,pale)
      }break
    case 'gallery':
      cub(0,0,0,1,.50,.80);cub(0,.50,0,.26,.72,.9)
      oval(0,.72,0,.23,.53,.65,roof);cyl(0,.94,0,.03,1,.07,stone);break
    case 'sportsroof':case 'pool':
      cub(0,0,0,.89,.43,.86,stone);oval(0,.45,0,1,.96,1,ink)
      if(l.model==='pool')cub(0,.83,0,1,1,.96,ink)
      else for(const s of [-1,1])rod([s*.45,.50,0],[0,1,0],.012,steel)
      break
    case 'triplet':
      for(let i=0;i<3;i++){const x=(i-1)*.315,top=.73+.135*i;cub(x,0,0,.32,top-.045,.90);gable(x,top-.05,0,.42,top,1,steel)}
      break
    case 'triangle':
      cyl(0,0,0,1,.98,1,ink,1,1,3);cyl(0,.98,0,.80,1,.80,steel,1,1,3);break
    case 'theatre':
      cub(.1,0,0,.7,.88,.86);gable(-.19,.09,0,.64,1,1,glass);break
    case 'cathedral':
      cub(0,0,0,.78,.20,.8);part(cathedral,0,.04,0,1,.96,1,ink);break
    case 'suspension':{
      for(const s of [-1,1])rod([s*.40,0,0],[s*.37,1,0],.018,pale)
      for(let i=-8;i<=8;i++){
        const x=i*.046,mid=.46+.52*(i/8)**2,span=.44*Math.sqrt(1-(i/9)**2)
        for(const s of [-1,1])rod([x,mid,0],[x,.20,s*span],.038,ink)
      }
      part(suspended,0,0,0,.76,1,1,ink);cub(0,0,0,.78,.22,.82);break
    }
    case 'museum':case 'shrine':case 'temple':
      cub(0,0,0,.91,.15,.90,stone);cub(0,.15,0,.78,.58,.71,ink)
      for(const x of [-.35,-.18,0,.18,.35])cub(x,.14,.397,.04,.57,.046,ink)
      part(roofMesh,0,.54,0,1,.46,1,roof);break
    case 'mosque':
      cub(0,0,0,.73,.30,.79);oval(0,.32,0,.75,.52,.73,0x879397)
      cyl(-.40,0,.31,.11,.86,.11,stone);cyl(-.40,.86,.31,.12,1,.12,steel,0,1);break
    case 'arcade':
      cub(0,0,0,1,.85,.99);cub(0,.84,-.03,.92,1,.91,stone);sash(1.01,1,.10,.85,8);break
    default:{const unsupported:never=l.model;throw new Error('Unknown silhouette '+unsupported)}
  }
}
