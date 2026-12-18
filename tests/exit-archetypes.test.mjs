import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Matrix4,MeshStandardMaterial,Vector3} from 'three'
import {ARCHETYPES,archetypeSpecs,entranceArchetype,exitPalette,exitRef,lineArchetypes,operatorFamily,primaryExit,stationArchetype} from '../src/station-access/exit-archetypes.ts'
import {apronParts,emitCourse,emitWorld,housingParts,slab,slope} from '../src/station-access/exit-housing.ts'
import {nosingAt,templateExitPlan,templateExitRef,walkHalf} from '../src/station-access/exit-shaft.ts'
import {stairwellCover} from '../src/station-access/canopy.ts'
import {placeStreetMarkers} from '../src/station-access/street.ts'
import {stationSurvey} from '../src/station-access/atlas.ts'
import {stairOpening,stationCeiling,stationStairSpec} from '../src/station-access/geometry.ts'
import {endOfExit,flight} from '../src/station-access/walker.ts'
import {Ground} from '../src/infrastructure/ground.ts'
import {networkFrom} from '../src/lines.ts'
import {Course} from '../src/course.ts'
import {Batch} from '../src/scene/geometry.ts'

const read=x=>JSON.parse(readFileSync(new URL('../public/data/'+x,import.meta.url)))
const db=read('stations/passenger-atlas.json'),rail=read('rail.json'),tracks=read('courses.json'),net=networkFrom(rail)
const buf=gunzipSync(readFileSync(new URL('../public/data/infrastructure/ground.bin',import.meta.url)))
const dem=new Ground(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength)),surface=(x,z)=>dem.at(x,z)
const courses=new Map()
const course=code=>{if(!courses.has(code))courses.set(code,new Course(net[code],1,tracks));return courses.get(code)}

/** Is a world-ish local point inside a (possibly pitched) part? */
function inside(p,[u,v,y],pad=0){
  const a=p.pitch??0,du=u-p.u,dy=y-p.y,c=Math.cos(a),s=Math.sin(a)
  const along=du*c+dy*s,up=-du*s+dy*c
  return Math.abs(along)<=p.l/2+pad&&Math.abs(v-p.v)<=p.w/2+pad&&Math.abs(up)<=p.h/2+pad
}
function corners(p,n=4){
  const a=p.pitch??0,c=Math.cos(a),s=Math.sin(a),out=[]
  for(let i=0;i<=n;i++)for(let j=0;j<=n;j++)for(let k=0;k<=n;k++){
    const al=(i/n-.5)*p.l,lat=(j/n-.5)*p.w,up=(k/n-.5)*p.h
    out.push([p.u+al*c-up*s,p.v+lat,p.y+al*s+up*c])
  }
  return out
}

test('archetype choice is deterministic, named hubs are distinct and operator families map correctly',()=>{
  const G=rail.G.stops
  assert.deepEqual(lineArchetypes('G',G),lineArchetypes('G',G.map(s=>({...s}))))
  const at=name=>stationArchetype('G',G,G.find(s=>s.name===name))
  assert.equal(at('銀座'),'glass');assert.equal(at('新橋'),'canopy');assert.equal(at('渋谷'),'building')
  assert.equal(operatorFamily('G'),'metro');assert.equal(operatorFamily('E'),'toei');assert.equal(operatorFamily('JY'),'jr');assert.equal(operatorFamily('DT'),'private')
  const a=exitPalette('glass','metro','銀座','#ff9500'),b=exitPalette('glass','toei','銀座','#ff9500')
  assert.notDeepEqual(a,b,'operator family changes the palette')
  assert.deepEqual(a,exitPalette('glass','metro','銀座','#ff9500'))
})

test('exits vary: no archetype is used by every station, neighbours never match, every form appears',()=>{
  const used=new Map()
  for(const [code,line] of Object.entries(rail)){
    const list=lineArchetypes(code,line.stops)
    assert.equal(list.length,line.stops.length)
    for(let i=1;i<list.length;i++)assert.notEqual(list[i],list[i-1],`${code} ${line.stops[i].name} repeats its neighbour`)
    if(list.length>=6)assert.ok(new Set(list).size>=3,code+' uses fewer than three exit forms')
    list.forEach(a=>used.set(a,(used.get(a)??0)+1))
  }
  const total=[...used.values()].reduce((a,b)=>a+b)
  for(const a of ARCHETYPES){assert.ok(used.get(a)>0,a+' never used');assert.ok(used.get(a)<total*.5,a+' dominates')}
  // Specs and palettes also differ per archetype, not one template with a recolour.
  assert.equal(new Set(ARCHETYPES.map(a=>JSON.stringify(archetypeSpecs[a]))).size,ARCHETYPES.length)
  assert.equal(new Set(ARCHETYPES.map(a=>exitPalette(a,'metro','x','#888888').wall)).size,ARCHETYPES.length)
  const keys=a=>new Set(housingParts(a,exitPalette(a,'metro','x','#888888'),{lane:1,seed:3}).parts.map(p=>p.key))
  for(const a of ARCHETYPES)for(const b of ARCHETYPES)if(a<b)assert.notDeepEqual(keys(a),keys(b),a+' and '+b+' share materials')
})

test('surveyed entrances of one complex differ, lifts become lift towers, ids come from the survey',()=>{
  const ginza=stationSurvey(rail.G.stops.find(s=>s.name==='銀座'),db)
  const forms=new Set(ginza.exits.map(e=>entranceArchetype('銀座','glass',e)))
  assert.ok(forms.size>=2,'all Ginza street entrances share one housing')
  assert.equal(entranceArchetype('銀座','glass',{node:1,lift:true}),'lift')
  assert.equal(exitRef({ref:'1;2'}),'1・2');assert.equal(exitRef({}),'')
  const st=rail.G.stops.find(s=>s.name==='銀座'),e=primaryExit(ginza,[st.x,st.y])
  assert.ok(e&&ginza.exits.some(x=>x.ref===e.ref))
  assert.equal(primaryExit(undefined,[0,0]),undefined)
  const c=course('G'),g=c.stations.find(s=>s.stop.name==='銀座')
  assert.equal(templateExitRef(c,g,ginza),exitRef(e.ref?primaryExit(ginza,(()=>{const s=stationStairSpec(c,g),p=c.frame(s.d+s.run+endOfExit);return [p.x-p.dz*s.x,p.z+p.dx*s.x]})()):undefined))
})

test('every housing covers its stair opening with walls and a roof',()=>{
  for(const a of ARCHETYPES){
    const pal=exitPalette(a,'metro','x','#33aa66'),lane=1.1,h=housingParts(a,pal,{lane,steps:true,seed:7})
    const f=h.footprint
    assert.ok(f.u0<=-h.cover&&f.u1>=h.front&&f.v0<=-lane&&f.v1>=lane,a+' footprint smaller than the stair opening')
    for(let u=-h.cover+.15;u<h.front-.15;u+=.4){
      for(const v of [-lane+.05,0,lane-.05]){
        let roofed=false
        for(let y=h.clear-.1;y<h.clear+.7&&!roofed;y+=.04)roofed=h.parts.some(p=>p.key!=='lamp'&&p.key!=='light'&&p.plane===undefined&&inside(p,[u,v,y]))
        assert.ok(roofed,`${a}: no roof over u=${u.toFixed(2)} v=${v}`)
      }
      for(const s of [-1,1])assert.ok(h.parts.some(p=>inside(p,[u,s*(h.inner+.06),.6],.02)),`${a}: open side at u=${u.toFixed(2)}`)
    }
    // Rear closed from below the stair up to the roof, so nothing beyond shows.
    for(let y=h.wallBottom+.1;y<h.clear;y+=.3)assert.ok(h.parts.some(p=>inside(p,[-h.cover-.02,0,y],.06)),`${a}: open rear at y=${y.toFixed(2)}`)
    for(const p of h.parts)for(const k of ['u','v','y','w','h','l'])assert.ok(Number.isFinite(p[k]),a+' non-finite '+k)
  }
})

test('ground apron reaches the terrain under it and closes around the housing footprint',()=>{
  const pal=exitPalette('kiosk','toei','x','#33aa66'),f={u0:-5,u1:1.5,v0:-1.6,v1:1.6}
  const parts=apronParts(f,{level:12.03,low:9.4,side:3,back:2,front:4,road:6,pal,seed:2,mouth:{v0:-1,v1:1}})
  const pave=parts.filter(p=>p.key==='exit-paving'||p.key==='sf-granite')
  for(const p of pave){assert.ok(p.abs);assert.ok(Math.abs(p.y+p.h/2-12.03)<1e-9,'paving top at street level');assert.ok(p.y-p.h/2<=9.4,'skirt reaches lowest terrain')}
  const area=pave.reduce((t,p)=>t+p.w*p.l,0),outer=(f.u1+4-(f.u0-2))*(f.v1+3-(f.v0-3)),hole=(f.u1-f.u0)*(f.v1-f.v0)
  assert.ok(Math.abs(area-(outer-hole))<1e-6,'apron + footprint tile the plot with no gap')
  const road=parts.find(p=>p.key==='exit-asphalt');assert.ok(road&&road.y-road.h/2<=9.4&&road.y+road.h/2<12.03)
})

test('stairwell cover stays outside the platform stair and above its headroom',()=>{
  const c=course('G')
  for(const st of c.stations.filter(s=>!s.outside)){
    const s=stationStairSpec(c,st),o=stairOpening(s),y=stationCeiling(c,st),h=s.floor+s.rise+.36
    const boxes=stairwellCover(s,o,y,h)
    assert.ok(boxes.some(b=>b.role==='soffit')&&boxes.some(b=>b.role==='header'),st.stop.name)
    for(const b of boxes){
      const p={u:b.d,v:b.x,y:b.y,w:b.w,h:b.h,l:b.l,pitch:b.pitch}
      for(const [d,x,yy] of corners(p,3)){
        if(d<s.d||d>s.d+s.run||Math.abs(x-s.x)>s.width/2)continue
        const line=s.floor+s.rise*(d-s.d)/s.run
        assert.ok(yy<line-.05||yy>line+2.3,`${st.stop.name} ${b.role} intrudes on the stair at d=${d.toFixed(2)}`)
      }
    }
  }
  assert.deepEqual(stairwellCover({d:0,x:0,width:2,floor:1,rise:-4,run:8},{a:0,z:9,left:-1,right:1},5,1),[])
})

test('template exit keeps the whole walk clear and joins it to street level',()=>{
  let modes=new Set()
  for(const code of ['G','F','E','A','N']){
    const c=course(code)
    for(const st of c.stations){
      const plan=templateExitPlan(c,st,stationSurvey(st.stop,db),surface)
      if(st.outside){assert.equal(plan,undefined);continue}
      assert.ok(plan,st.stop.name);modes.add(plan.mode)
      const s=stationStairSpec(c,st),top=s.d+s.run,h=s.floor+s.rise+.36
      const floorAt=d=>{
        const u=d-top
        if(u<0)return s.floor+s.rise*Math.max(0,(d-s.d)/s.run)
        if(u<flight.exit)return s.floor+s.rise+.36*Math.min(1,u/1.2) // as Walker.height
        return h+flight.riser*Math.min(flight.steps,(u-flight.exit)/flight.tread)
      }
      const parts=plan.parts.concat(plan.apron).filter(p=>p.plane===undefined)
      for(const p of parts)for(const [u,v,y] of corners(p,4)){
        const d=plan.d0+u,x=plan.x0+v,yy=p.abs?y-c.frame(d).y:plan.y0+y
        if(d<s.d-.01||d>top+endOfExit+.3)continue
        const lane=d<=top+1e-6?s.width/2:walkHalf
        if(Math.abs(x-s.x)>=lane-.01)continue
        const f=floorAt(d)
        assert.ok(yy<f+.01||yy>f+2.25,`${code} ${st.stop.name} ${p.key} blocks the walk at u=${(d-top).toFixed(2)} y=${(yy-f).toFixed(2)}`)
      }
      if(plan.mode==='closed')continue
      assert.ok(Math.abs(plan.line.at(-1)[1])<1e-6&&Math.abs(plan.line.at(-1)[0])<1e-6,'climb ends at the housing floor')
      if(plan.mode==='street'){
        assert.ok(Math.abs(plan.y0+c.frame(plan.d0).y-plan.street)<1e-6,'housing floor = drawn street level')
        assert.ok(plan.climb>.3)
        // Visual climb only starts beyond the walk's end barrier.
        const first=plan.line.findIndex(([u])=>plan.d0+u>plan.end+.4)
        assert.ok(first>0&&nosingAt(plan.line,plan.end+.45-plan.d0)<=1e-6+plan.line[first][1])
      }
      const railAt=c.frame(plan.d0).y,paving=plan.apron.filter(p=>p.key==='exit-paving'||p.key==='sf-granite')
      for(const p of paving){
        assert.ok(p.abs);assert.ok(Math.abs(p.y+p.h/2-plan.street)<1e-9,'apron top at street')
        // Front/side skirts drop to the terrain unless that would reach toward the tunnel box.
        if(p.u>plan.housing.footprint.u0)assert.ok(p.y-p.h/2<=Math.max(plan.low-.3,railAt+6.5)+1e-9,'apron drops to terrain')
      }
      const H=plan.housing
      assert.ok(H.footprint.u0<=-H.cover&&H.footprint.v1>=walkHalf)
    }
  }
  assert.ok(modes.has('street')&&modes.has('shallow'),[...modes].join())
})

test('pitched parts follow their slope in both emitters',()=>{
  const p=slab('steel',0xffffff,0,0,4,4*slope,-1,1,.1),m=new MeshStandardMaterial()
  const straight={frame:d=>({x:0,y:5,z:-d,dx:0,dz:-1,yaw:Math.atan2(0,1),pitch:0})}
  const capture=(fn)=>{const out=[];const b=new Batch(straight,{material:()=>m});b.add=(s,k,mat)=>out.push(mat.clone());fn(b);return out[0]}
  const top=(mat,end)=>new Vector3(0,.5,end*.5).applyMatrix4(mat)
  // Course: +u is distance along the track (world -z here), rail datum y=5.
  const mc=capture(b=>emitCourse(b,[p],10,0,0))
  const ends=[top(mc,-1),top(mc,1)].sort((a,b)=>a.y-b.y)
  assert.ok(Math.abs(ends[0].y-5)<1e-6&&Math.abs(ends[0].z+10)<1e-6,'course slab starts at the low end')
  assert.ok(Math.abs(ends[1].y-5-4*slope)<1e-6&&Math.abs(ends[1].z+14)<1e-6,'and rises toward +u')
  // World: yaw 0 faces +Z.
  const mw=capture(b=>emitWorld(b,[p],0,0,0,2))
  const w=[top(mw,-1),top(mw,1)].sort((a,b)=>a.y-b.y)
  assert.ok(Math.abs(w[0].y-2)<1e-6&&Math.abs(w[0].z)<1e-6&&Math.abs(w[1].z-4)<1e-6&&Math.abs(w[1].y-2-4*slope)<1e-6)
  m.dispose()
})

test('street side builds finite instanced geometry for underground and surface stations',()=>{
  const m=new MeshStandardMaterial(),kit={material:()=>m,has:()=>true,set:()=>'',ownSign(){},dropSign(){}}
  for(const [code,name] of [['G','銀座'],['G','渋谷'],['E','都庁前'],['JY','東京']]){
    const c=course(code),st=c.stations.find(s=>s.stop.name===name)
    if(!st)continue
    const b=new Batch(c,kit)
    placeStreetMarkers(b,st,stationSurvey(st.stop,db),surface)
    b.finish()
    assert.ok(b.group.children.length>0,name)
    for(const mesh of b.group.children)assert.ok(mesh.instanceMatrix.array.every(Number.isFinite),name)
    b.dispose()
  }
  m.dispose()
})
