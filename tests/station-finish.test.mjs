import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {stationFinish,groupFinish,operatorOf,finishKeys,kelvinTint,detailedStations} from '../src/station-realism/operator-finish.ts'
import {stationFinishes,isStationSurface} from '../src/scene/station-surfaces.ts'

const rail=JSON.parse(await readFile(new URL('../public/data/rail.json',import.meta.url),'utf8'))
const faces=[]
for(const [line,l] of Object.entries(rail))for(const s of l.stops)faces.push({line,stop:{name:s.name,code:s.code}})
const generic=new Set(['tile','porcelain','cement','granite','liner','bed','stone','grime'])
const look=p=>JSON.stringify([p.wall,p.column,p.ceiling,p.light,p.sign])

test('every platform face in the line data resolves to an original procedural finish, never a generic material',()=>{
 assert.ok(faces.length>1000)
 for(const {line,stop} of faces){
  const p=stationFinish(stop,line)
  assert.ok(p&&p.id&&p.note,stop.name+'/'+stop.code)
  assert.notEqual(p.id,'generic')
  for(const key of finishKeys(p)){
   assert.ok(isStationSurface(key),key+' at '+stop.name+'/'+stop.code)
   assert.ok(!generic.has(key))
  }
  assert.ok(['station','group'].includes(p.scope))
  assert.ok(p.light.spacing>=2.2&&p.light.spacing<=4,'fixture pitch stays within the existing lamp layout')
  assert.ok(p.light.length<p.light.spacing)
  assert.ok(p.light.intensity>.9&&p.light.intensity<1.1)
 }
})

test('銀座, 新橋 and 渋谷 have their own profile on every platform face present in the data',()=>{
 const byStation=new Map()
 for(const {line,stop} of faces)if(detailedStations.includes(stop.name)){
  const p=stationFinish(stop,line)
  assert.equal(p.scope,'station',stop.name+'/'+stop.code+' on '+line)
  byStation.set(stop.name,(byStation.get(stop.name)??new Set()).add(p.id))
 }
 assert.deepEqual([...byStation.keys()].sort(),[...detailedStations].sort())
 // Ginza: three Metro lines, three different looks; Shimbashi and Shibuya span several operators.
 assert.deepEqual([...byStation.get('銀座')].sort(),['ginza-g09','ginza-h09','ginza-m16'])
 assert.ok(byStation.get('新橋').size>=4)
 assert.ok(byStation.get('渋谷').size>=5)
 const p=(name,code,line)=>stationFinish({name,code},line)
 for(const [a,b] of [['G09','M16'],['M16','H09'],['G09','H09']])assert.notEqual(look(p('銀座',a)),look(p('銀座',b)))
 // Gate motifs carry onto each Ginza platform ceiling.
 assert.deepEqual(['M16','H09'].map(c=>p('銀座',c).ceiling.pattern),['lattice','coffer'])
 // A shared physical platform shares one profile, whichever through route reaches it.
 assert.equal(p('渋谷','F16','FT').id,p('渋谷','TQ01','TQ').id)
 assert.equal(p('渋谷','DT01','ZD').id,p('渋谷','Z01','Z').id)
 assert.equal(p('新橋','J29','J').id,p('新橋','JK24','JK').id)
 assert.notEqual(p('新橋','JO18','JO').id,p('新橋','J29','J').id)
 // Detailed profiles do not leak to another station of the same operator.
 assert.equal(p('京橋','G10','G').scope,'group');assert.equal(p('表参道','G02','G').id,'group-metro')
})

test('operator groups come from the platform code, differ from each other and are complete',()=>{
 assert.deepEqual(operatorOf('G09'),{group:'metro',operator:'metro'})
 assert.deepEqual(operatorOf('Mb03'),{group:'metro',operator:'metro'})
 assert.deepEqual(operatorOf('A10'),{group:'toei',operator:'toei'})
 assert.deepEqual(operatorOf('JK24'),{group:'jr',operator:'jr'})
 assert.deepEqual(operatorOf('TQ01'),{group:'tokyu',operator:'tokyu'})
 assert.deepEqual(operatorOf('IN01'),{group:'private',operator:'IN'})
 assert.equal(operatorOf('F16').group,'metro');assert.equal(operatorOf('IK05').group,'tokyu');assert.equal(operatorOf('I05').group,'toei')
 assert.equal(operatorOf('???','FT').group,'metro','unprefixed code falls back to the route base')
 const groups=['metro','toei','jr','tokyu','private'].map(groupFinish)
 for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++){
  const a=groups[i],b=groups[j]
  assert.notEqual(a.wall.key,b.wall.key,a.group+' vs '+b.group+' wall')
  assert.notEqual(a.column.form+a.column.key,b.column.form+b.column.key,a.group+' vs '+b.group+' column')
  assert.notEqual(a.ceiling.pattern,b.ceiling.pattern,a.group+' vs '+b.group+' ceiling')
  assert.notEqual(a.light.kelvin,b.light.kelvin);assert.notEqual(a.light.tint,b.light.tint)
  assert.notEqual(a.sign.backing,b.sign.backing)
 }
 // Each private operator is distinguishable inside the private group.
 const privates=new Set(faces.filter(f=>operatorOf(f.stop.code,f.line).group==='private').map(f=>stationFinish(f.stop,f.line).wall.tint))
 assert.ok(privates.size>=6)
 // Every group present in the data is used.
 const used=new Set(faces.map(f=>stationFinish(f.stop,f.line).group))
 assert.deepEqual([...used].sort(),['jr','metro','private','toei','tokyu'])
})

test('profiles are deterministic, frozen and lamp colour follows colour temperature',()=>{
 const a=stationFinish({name:'渋谷',code:'G01'},'G'),b=stationFinish({name:'渋谷',code:'G01'},'G')
 assert.equal(a,b);assert.ok(Object.isFrozen(a)&&Object.isFrozen(a.wall)&&Object.isFrozen(a.light))
 assert.deepEqual(JSON.parse(JSON.stringify(groupFinish('jr'))),JSON.parse(JSON.stringify(groupFinish('jr'))))
 assert.equal(kelvinTint(4000),kelvinTint(4000))
 const blue=c=>c&255,red=c=>c>>16&255
 assert.ok(blue(kelvinTint(3300))<blue(kelvinTint(5600)),'warmer light carries less blue')
 assert.ok(red(kelvinTint(3300))>=red(kelvinTint(5600)))
 assert.equal(stationFinish({name:'銀座',code:'G09'},'G').light.tint,0xffebcf,'reviewed warm Ginza lamps keep their colour')
 for(const k of Object.keys(stationFinishes))assert.ok(isStationSurface(k))
})

test('station.ts draws walls, columns, ceilings and end walls from the finish profile',async()=>{
 const src=await readFile(new URL('../src/scene/station.ts',import.meta.url),'utf8')
 assert.ok(src.includes('stationFinish(st.stop,c.line.code)'))
 assert.ok(!/wallFinish\(/.test(src),'the generic tile/cement/porcelain wall selector is gone')
 assert.ok(!src.includes("sweep('porcelain'"),'the Shibuya arch uses the profile finish')
 assert.ok(!/sweep\('cement',a,z,\[\[roofMin/.test(src),'the soffit uses the profile finish')
 for(const part of ['body.wall','body.column','body.ceiling','body.light','body.sign'])assert.ok(src.includes(part)||src.includes(part.replace('body.','this.body.')),part)
 // Collision/walk reservations are untouched.
 assert.ok(src.includes("this.placement.reserve('column',boxAt(d,x,.57,.57))"))
})
