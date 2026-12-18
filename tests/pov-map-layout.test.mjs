import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PerspectiveCamera} from 'three'
import {Course} from '../src/course.ts'
import {networkFrom} from '../src/lines.ts'
import {currentMap,project} from '../src/pov/location.ts'
import {layoutMap,overlaps,DOT_R} from '../src/pov/map-layout.ts'

// QA #7: the inset's "Platform stairs" label touched the heading arrow and the 20 m scale.
// Canvas sizes come from map.css: desktop 1180×800 → 177×80 (15vw, 10vh); 800×500 and 390×844 both
// hit the small media query → 114×49; plus the clamp limits 142×64 and 210×96.
const sizes=[[177,80],[114,49],[142,64],[210,96]]
const stairs=[['ホーム階段','階段'],['Platform stairs','Stairs'],['月台樓梯','樓梯']]
const cjk=c=>c.codePointAt(0)>=0x2e80
// Two text metrics bracketing bold 10px system-ui, so the guarantee does not hang on one font.
const measures=[
  t=>[...t].reduce((a,c)=>a+(cjk(c)?10:c===' '?2.8:5.1),0),
  t=>[...t].reduce((a,c)=>a+(cjk(c)?10.6:c===' '?3.5:6.6),0)
]
const json=f=>JSON.parse(readFileSync(new URL('../public/data/'+f+'.json',import.meta.url),'utf8'))
const network=networkFrom(json('rail')),tracks=json('courses')

function check(m,width,height,measure,where){
  const k=width/m.span,p=q=>project(q,m.center,k,width,height)
  const L=layoutMap(m,width,height,k,measure,p)
  const boxes=[...(L.north?[['north',L.north]]:[]),['scale',L.scale],...L.arrows.map(a=>['arrow',a]),...L.labels.map(l=>['label '+l.name,l])]
  // The two heading arrows share the centre by design; everything else must stay apart.
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++)if(boxes[i][0]!=='arrow'||boxes[j][0]!=='arrow')
    assert.ok(!overlaps(boxes[i][1],boxes[j][1]),`${where} ${width}×${height}: ${boxes[i][0]} overlaps ${boxes[j][0]}`)
  for(const l of L.labels){
    assert.ok(l.x>=0&&l.y>=0&&l.x+l.w<=width&&l.y+l.h<=height,`${where}: label ${l.name} leaves the canvas`)
    assert.ok(l.w>=measure(l.name)+4,`${where}: label box narrower than its text`)
    for(const d of L.dots)assert.ok(!overlaps(l,{x:d.x-DOT_R,y:d.y-DOT_R,w:2*DOT_R,h:2*DOT_R}),`${where}: label ${l.name} covers a dot`)
  }
  // The scale text and bar fit inside the canvas too.
  assert.ok(L.scale.x>=0&&L.scale.y>=0&&L.scale.x+L.scale.w<=width&&L.scale.y+L.scale.h<=height+1)
  return L
}

test('inset: stair label, heading arrow, N and 20 m scale never overlap (all lines, 3 languages, 4 sizes)',()=>{
  const stats={};let layouts=0
  for(const code of Object.keys(network))for(const dir of [1,-1]){
    const course=new Course(network[code],dir,tracks)
    for(const st of course.stations)for(const off of [0,4,-9,18,-30,47]){
      const camera=new PerspectiveCamera(),wd=st.d+off*.6,stair={d:st.d+off,x:(off%3)*1.5}
      const q=course.place(wd,1.2,1.6);camera.position.set(q.x,q.y,q.z);camera.rotation.y=off*.37
      const walker={d:wd,x:1.2,upper:false,paid:true,positionName:off%2?'platform-stairs':'platform',stair}
      const base=currentMap({course,viewDistance:st.d,mode:'platform',camera,footStation:st,walker})
      assert.equal(base.span,110)
      for(const [name,short] of stairs){
        const m={...base,marks:base.marks.map(v=>({...v,name,short}))}
        for(const [w,h] of sizes)for(const measure of measures){
          const L=check(m,w,h,measure,`${code}${dir} ${st.stop.code} ${off} ${name}`);layouts++
          if(!L.dots.length)continue
          const key=w+'x'+h+' m'+measures.indexOf(measure)+' '+name,c=(stats[key]??={on:0,shown:0,full:0})
          c.on++;if(L.labels.length)c.shown++;if(L.labels[0]?.name===name)c.full++
        }
      }
    }
  }
  assert.ok(layouts>10000)
  // Avoiding overlap must not be achieved by dropping the label: with the short form ("Stairs")
  // as the fallback it is always shown, and on the desktop inset the full name nearly always fits.
  for(const [key,c] of Object.entries(stats)){
    assert.equal(c.shown,c.on,`${key}: stair label dropped ${c.on-c.shown}/${c.on}`)
    if(key.startsWith('177x80 m0'))assert.ok(c.full/c.on>.95,`${key}: full name only ${c.full}/${c.on}`)
  }
})

test('inset in the cab: station codes, rail + heading arrows and 200 m scale never overlap',()=>{
  for(const code of Object.keys(network))for(const dir of [1,-1]){
    const course=new Course(network[code],dir,tracks)
    for(let i=0;i<course.stations.length;i++){
      const st=course.stations[i],next=course.stations[i+1]
      for(const d of [st.d,next?(st.d+next.d)/2:st.d]){
        const camera=new PerspectiveCamera(),q=course.place(d,0,1.6);camera.position.set(q.x,q.y,q.z)
        const m=currentMap({course,viewDistance:d,mode:'cab',camera})
        for(const [w,h] of sizes)for(const measure of measures)check(m,w,h,measure,`cab ${code}${dir} ${st.stop.code}`)
      }
    }
  }
})

test('the label moves away from the arrow when the stair foot is right under the walker',()=>{
  const m={span:110,geographic:true,marks:[{x:0,z:0,name:'Platform stairs',short:'Stairs'}],center:{x:0,z:0}}
  for(const [w,h] of sizes){
    const k=w/110,L=layoutMap(m,w,h,k,measures[1],q=>project(q,m.center,k,w,h))
    assert.equal(L.labels.length,1,`${w}×${h}`)
    assert.ok(!overlaps(L.labels[0],L.arrows[0])&&!overlaps(L.labels[0],L.scale)&&!overlaps(L.labels[0],L.north))
  }
})
