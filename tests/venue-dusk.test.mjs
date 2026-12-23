// 夕方 must read as dusk in every walk scene: darker than noon, brighter than night, and warm (browser QA
// p53, busta-2f: day ≈102/102/97 but dusk ≈118/119/124, brighter and bluer than noon). No renderer runs
// here, so the test computes a luminance PROXY from the venue's own light state (Venue.lightOf) and the real
// sky panoramas the game ships (public/materials/*.hdr, parsed with three's HDRLoader).
//
// The proxy, per colour channel, in linear light before the film's curve:
//   surface = (sun·colour·g(elevation) + hemisphere·(sky+ground)/2)/π   — direct + hemisphere light on a
//             Lambert surface (three's BRDF_Lambert is albedo/π); g = (sin e + cos e / 2)/2 averages a
//             floor (sin e) and walls, half of them facing the sun (cos e / 2)
//           + environment·E                                             — image-based light: E is the
//             cosine-weighted mean radiance of the panorama's upper half (three's IBL irradiance is π·L,
//             times albedo/π)
//   lamps   = Σ pool intensity · lamp colour / π                         — the street-lamp pool near the eye
//   sky     = backdrop·H                                                 — the panorama seen: H is its mean
//             radiance from 3° below to 20° above the horizon, where a walk scene's sky mostly shows
//   pixel   = exposure·(A·surface + B·sky + C·lamps), then the film's own curve, tint, vignette and sRGB.
// A, B and C are view weights (how much of the screen is lit surface, sky, and lamp-lit ground, with albedo
// folded in). They were fitted once, offline, to the two QA measurements above with the lights as they were
// in p53 (day: exposure .66, sun 2.6, hemisphere .78, environment .55 of the day sky; dusk: exposure .86,
// sun 1.3, hemisphere .62, environment .5 of the ungraded dusk sky, lamps 6×26): A=.14, B=.03, C=.0006
// reproduce both within 2/255 per channel. The day prediction is checked against QA's day figure below, as
// the anchor that day did not change. The proxy ignores shadows, shop windows and fog; it is a ranking
// check, not a picture.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const ctx2d=()=>new Proxy({},{get(t,k){if(k in t)return t[k];if(k==='measureText')return s=>({width:String(s).length*10});return ()=>{}},set(t,k,v){t[k]=v;return true}})
globalThis.document??={createElement:()=>({width:256,height:256,style:{},getContext:ctx2d,toDataURL:()=>''}),documentElement:{lang:'ja'},fonts:{check:()=>true}}
const T=await import('three')
const {HDRLoader}=await import('three/examples/jsm/loaders/HDRLoader.js')
const {DECK,OUTDOOR,Venue,DUSK_SUN}=await import('../src/scene/venue.ts')
const {duskTint}=await import('../src/scene/dusk-sky.ts')

const panorama=name=>{
  const b=fs.readFileSync(new URL('../public/materials/'+name+'.hdr',import.meta.url))
  const r=new HDRLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))
  const t=new T.DataTexture(r.data,r.width,r.height,T.RGBAFormat,r.type);t.flipY=r.flipY;t.mapping=T.EquirectangularReflectionMapping;return t
}
const kit={sky:panorama('kloofendal_38d_partly_cloudy_puresky'),darkSky:panorama('qwantani_dusk_1_puresky'),facades:new T.Texture(),
  material:()=>new T.MeshStandardMaterial({map:new T.Texture(),normalMap:new T.Texture()})}
const stats=new Map()
/** E and H of a panorama (see the header), sampled every other pixel. */
const skyOf=tex=>{
  if(stats.has(tex))return stats.get(tex)
  const {width:w,height:h,data}=tex.image,f=data instanceof Uint16Array?T.DataUtils.fromHalfFloat:v=>v
  const E=[0,0,0],H=[0,0,0];let ew=0,hw=0
  for(let y=0;y<h;y+=2){
    const top=tex.flipY?y:h-1-y,el=Math.PI/2-(top+.5)/h*Math.PI,ring=Math.cos(el)
    for(let x=0;x<w;x+=2){
      const i=(y*w+x)*4,c=[f(data[i]),f(data[i+1]),f(data[i+2])]
      if(el>0){const k=Math.sin(el)*ring;for(let j=0;j<3;j++)E[j]+=c[j]*k;ew+=k}
      if(el>-.05&&el<.35){for(let j=0;j<3;j++)H[j]+=c[j]*ring;hw+=ring}
    }
  }
  const s={E:E.map(v=>v/ew),H:H.map(v=>v/hw)};stats.set(tex,s);return s
}
const lin=hex=>{const c=new T.Color(hex);return [c.r,c.g,c.b]}
const A=.14,B=.03,C=.0006,lampColour=lin(0xffe2b4),roofLamp=lin(0xfff4e6)
const curve=x=>Math.min(1,Math.max(0,(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14)))
const srgb=y=>Math.round(255*(y<=.0031308?y*12.92:1.055*y**(1/2.4)-.055))
const film=(x,k)=>srgb(curve(x*.913*[1,1.008,1.025][k])) // post.ts: mean vignette over the frame, tint, curve
const luma=([r,g,b])=>.2126*r+.7152*g+.0722*b
/** The proxy pixel (sRGB 0–255) of a scene under the sky (street or deck). */
function proxy(l,outdoor){
  const {E,H}=skyOf(l.panorama),sun=lin(l.sunColour),sky=lin(l.hemisphereSky),ground=lin(l.hemisphereGround),e=l.sunElevation
  const g=(Math.sin(e)+Math.cos(e)/2)/2,lamp=outdoor?lampColour:roofLamp
  return [0,1,2].map(k=>{
    const surface=(l.sun*sun[k]*g+l.hemisphere*(sky[k]+ground[k])/2)/Math.PI+l.environment*E[k]
    return film(l.exposure*(A*surface+B*l.backdrop*H[k]+C*l.lamps*lamp[k]/Math.PI),k)
  })
}
/** A street or deck scene like the commerce views build (hemisphere, sun at (2,7,4), fog), with seven lamp
 * fittings: six 3 m from the eye and one 30 m off, so the whole pool of six is lit. */
function scene(kind){
  const s=new T.Scene();s.userData.venue=kind;s.background=new T.Color(0xbcb6a7);s.fog=new T.FogExp2(0xb5aea0,.013)
  const sun=new T.DirectionalLight(0xffeed7,1.22);sun.position.set(2,7,4);s.add(new T.HemisphereLight(0xfff5df,0xaaa6a2,1.85),sun)
  const lamps=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({color:0xfffae2}),7)
  for(let i=0;i<6;i++)lamps.setMatrixAt(i,new T.Matrix4().makeTranslation(3*Math.cos(i),3,3*Math.sin(i)))
  lamps.setMatrixAt(6,new T.Matrix4().makeTranslation(30,3,0));s.add(lamps)
  const skyMat=new T.MeshBasicMaterial();skyMat.userData.sky=true;s.add(new T.Mesh(new T.BoxGeometry(),skyMat))
  return s
}
const modes=['day','dusk','night']
function lit(kind){
  let mode='day';const v=new Venue({exposure:0,render(){}},kit,()=>new T.Texture(),()=>mode,()=>false)
  const s=scene(kind),cam=new T.PerspectiveCamera();cam.position.set(0,1.6,0)
  return Object.fromEntries(modes.map(m=>{mode=m;v.painter.render(s,cam);return [m,v.lightOf(s)]}))
}

test('the dusk grade: an orange horizon, a darker blue zenith, the source panorama untouched',()=>{
  const [r,g,b]=duskTint(.04),[zr,zg,zb]=duskTint(1.2)
  assert.ok(r>g&&g>b,'horizon glow is orange');assert.ok(zb>zr&&r>zr*2.5,'zenith darker and bluer than the glow')
  const v=new Venue({exposure:0,render(){}},kit,()=>new T.Texture(),()=>'dusk',()=>false),s=scene(OUTDOOR)
  v.painter.render(s,new T.PerspectiveCamera())
  const graded=v.lightOf(s).panorama,raw=skyOf(kit.darkSky),warm=skyOf(graded)
  assert.notEqual(graded,kit.darkSky,'dusk is drawn with a graded copy');assert.equal(s.background,graded)
  assert.ok(warm.H[0]>warm.H[2],`dusk horizon warm: ${warm.H.map(x=>x.toFixed(2))}`)
  assert.ok(raw.H[2]>raw.H[0],'the file itself is a blue sky (why the old dusk came out blue)')
  assert.ok(luma(warm.E)<luma(skyOf(kit.sky).E)*.5,'graded dusk sky gives less light than the day sky')
})
test('the proxy reproduces QA\'s day measurement on busta-2f (day is unchanged)',()=>{
  const day=proxy(lit(OUTDOOR).day,true)
  for(const [k,want] of [102,102,97].entries())assert.ok(Math.abs(day[k]-want)<=6,`day ${day} vs QA 102/102/97`)
})
for(const [kind,outdoor,label] of [[OUTDOOR,true,'street (Busta 2F deck, 品川 1F plaza, exit streets)'],[DECK,false,'deck (品川 2F passage with its 港南口 deck)']])
  test(`${label}: day > dusk > night in brightness, dusk warm (R > B), lamps on, sun low and orange`,()=>{
    const l=lit(kind),p=Object.fromEntries(modes.map(m=>[m,proxy(l[m],outdoor)]))
    const [d,k,n]=modes.map(m=>luma(p[m]))
    if(process.env.SHOW)console.log(label,JSON.stringify(p),d.toFixed(1),k.toFixed(1),n.toFixed(1))
    assert.ok(d>k+6&&k>n+4,`luma day ${d.toFixed(1)} dusk ${k.toFixed(1)} night ${n.toFixed(1)} (${JSON.stringify(p)})`)
    assert.ok(p.dusk[0]>p.dusk[2]+15,`dusk warm: ${p.dusk}`)
    assert.ok(l.dusk.lamps>0,'lamps lit at dusk')
    assert.ok(Math.abs(l.dusk.sunElevation-DUSK_SUN)<1e-6&&l.day.sunElevation>.9,'dusk sun low, day sun back high')
    const [sr,sg,sb]=lin(l.dusk.sunColour);assert.ok(sr>sg*1.8&&sg>sb,'dusk sun orange')
    assert.ok(lin(l.dusk.fog)[0]>lin(l.dusk.fog)[2]&&luma(lin(l.dusk.fog))<luma(lin(l.day.fog)),'dusk haze warm and darker than by day')
  })
test('roofed passages: the sky over an exit stair and the street beyond it dim through dusk to night; dusk sky warm',()=>{
  const l=lit(undefined),seen=Object.fromEntries(modes.map(m=>[m,skyOf(l[m].panorama).H.map(h=>h*l[m].skyOverStair)]))
  const [d,k,n]=modes.map(m=>luma(seen[m]))
  assert.ok(d>k&&k>n,`exit sky day ${d.toFixed(3)} dusk ${k.toFixed(3)} night ${n.toFixed(3)}`)
  assert.ok(seen.dusk[0]>seen.dusk[2],'dusk sky over an exit stair is warm')
  assert.ok(l.day.beyond>l.dusk.beyond&&l.dusk.beyond>l.night.beyond)
  assert.ok(modes.every(m=>l[m].exposure===.70),'a passage\'s own lighting does not follow the hour')
})
