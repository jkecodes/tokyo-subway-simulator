import type {CommerceSite,Place,SiteLook} from '../commerce/registry.ts'
import type {Name3,PublicLink,Threshold} from '../commerce/public-links.ts'
import {ctx as C,streetY,stairPlan,stairById,bandRing,escPlan,esc,th,type Stair} from './geometry.ts'
import {drawShinagawaEnds} from './scenery.ts'
/** 品川 2F 東西自由通路: its two ends down to the street (p48). The 2F floors (the roofed passage with the
 * 高輪口 2F hall and branch, and the open 港南口 deck) are the passage site itself (station-passages/
 * public-corridors.ts). Here: the street floors, the stairs and the escalator as walkable sites, and the
 * public links (stairs, escalator up only, two lifts) between them. No site here has a railway end: the
 * only ways into a paid area stay the passage's two JR gate ends. */
export const PASSAGE='shinagawa-east-west-2f'
const n3=(ja:string,en:string,zh:string):Name3=>({ja,en,zh})
const mark=(at:readonly number[],name:Name3):Place=>({at:[at[0],at[1]],...name,kind:'junction'})
const osm=(id:string)=>'https://www.openstreetmap.org/'+(id.startsWith('n')?'node/':'way/')+id.slice(1)
// Street finishes: grey granite-sett sidewalks on the 高輪口 side, warmer interlocking pavers in the 港南口 plaza;
// the stairs in a darker stone with contrasting nosings (scenery.ts). Original colours, not product finishes.
const street:SiteLook={floor:0xb7b4ad,wall:0xc9c7c0,ceiling:0xd6d6d0,base:0x6e6c66,rail:0x8e9294,height:3.1}
const plaza:SiteLook={floor:0xc7b9a6,wall:0xd0c7b8,ceiling:0xdad5cb,base:0x75695a,rail:0x8f8a80,height:3.1}
const steps:SiteLook={floor:0x9d9a93,wall:0xc2c0ba,ceiling:0xd0d0ca,base:0x55524c,rail:0x7d8284,height:3.1}
const escLook:SiteLook={floor:0x6d777b,wall:0xb9c0c2,ceiling:0xcfd3d3,base:0x4d5456,rail:0x9ea6a8,height:3.1}

export const names={
 takanawaStreet:n3('高輪口　国道15号（第一京浜）歩道','Takanawa Exit · Route 15 (Daiichi-Keihin) sidewalk','高輪口・國道15號（第一京濱）人行道'),
 konanStreet:n3('港南口　駅前広場・バスのりば','Konan Exit · station plaza / bus stops','港南口・站前廣場、公車站'),
 passageWest:n3('2F 東西自由通路（高輪口）','2F East–West Free Passage · Takanawa side','2F 東西自由通道（高輪口）'),
 passageDeck:n3('2F 港南口デッキ','2F Konan Exit deck','2F 港南口天橋'),
 stairWest:n3('高輪口 階段（国道15号側）','Takanawa Exit stairs · Route 15 side','高輪口樓梯（國道15號側）'),
 stairEast:n3('高輪口 階段（京急側）','Takanawa Exit stairs · Keikyu side','高輪口樓梯（京急側）'),
 stairKonan:n3('港南口 階段','Konan Exit stairs','港南口樓梯'),
 escalator:n3('港南口 エスカレーター（上り）','Konan Exit escalator (up)','港南口手扶梯（上行）'),
}
/** `to` without a leading floor (「2F 東西自由通路」 → 「東西自由通路」) when the label already names that floor: the
 * 高輪口 lift read 「エレベーター ↑ 2F 2F 東西自由通路（高輪口）」 (Gemini QA, p52). */
export const dropFloor=(floor:string,to:string)=>{const f=floor.replace(/^[↑↓]\s*/,'');return to.startsWith(f+' ')?to.slice(f.length+1):to}
const down=(to:Name3)=>n3('階段 ↓ 1F '+dropFloor('1F',to.ja),'Stairs down · 1F '+dropFloor('1F',to.en),'樓梯 ↓ 1F '+dropFloor('1F',to.zh))
const up=(to:Name3)=>n3('階段 ↑ '+to.ja,'Stairs up · '+to.en,'樓梯 ↑ '+to.zh)
const liftTo=(floor:string,to:Name3)=>n3('エレベーター '+floor+' '+dropFloor(floor,to.ja),'Lift · '+floor+' '+dropFloor(floor,to.en),'電梯 '+floor+' '+dropFloor(floor,to.zh))

function stairSite(s:Stair,id:string,name:Name3,look:SiteLook,side:'takanawa'|'konan',topName:Name3,footName:Name3):CommerceSite{
 const p=stairPlan(s),half=s.width/2
 return {id,title:name.ja,en:name.en,zh:name.zh,source:osm(s.id),openAir:true,viewFar:420,look,
  floor:[[bandRing(s.top,s.bottom,half,1.5,1.5)]],guide:[th[s.id].top as unknown as number[],th[s.id].bottom as unknown as number[]].map(q=>[q[0],q[1]]),ends:[],
  points:[mark(th[s.id].top,topName),mark(th[s.id].bottom,footName)],
  elevation:(x,z)=>p.y(p.along(x,z)),decorate:scene=>drawShinagawaEnds(scene,{view:'stair',side,site:id})}
}
const w955=stairById('w686575955'),w951=stairById('w686575951'),w779=stairById('w686588779')
const ep=escPlan()
export const takanawaStreet:CommerceSite={id:'shinagawa-takanawa-street',title:names.takanawaStreet.ja,en:names.takanawaStreet.en,zh:names.takanawaStreet.zh,
 source:'https://www.openstreetmap.org/way/522821290',openAir:true,viewFar:420,look:street,floor:[C.takanawa as unknown as number[][][]],
 guide:[[-128.47,-5.59],[-127.6,-28],[-138.6,-21.6],[-139.9,6]],ends:[],
 points:[mark(th.w686575955.bottom,n3('高輪口 階段（2F 自由通路へ）','Takanawa stairs up to the 2F passage','高輪口樓梯（往 2F 自由通道）')),
  mark(th.w686575951.bottom,n3('京急側 階段（2F 自由通路へ）','Keikyu-side stairs up to the 2F passage','京急側樓梯（往 2F 自由通道）')),
  mark(th.n6435373301.ground,n3('エレベーター（2F 自由通路）','Lift to the 2F passage','電梯（往 2F 自由通道）')),
  mark(th.n6435373302.ground,n3('エレベーター（2F 京急側）','Lift to 2F · Keikyu side','電梯（往 2F 京急側）')),
  mark([-128.5,-50],n3('高輪口 駅前','Takanawa Exit forecourt','高輪口站前')),
  ...C.bus.takanawa.map(b=>mark(b.at,n3('バス停　'+b.name,'Bus stop · '+b.name,'公車站　'+b.name)))],
 elevation:(x,z)=>streetY('takanawa',x,z),decorate:scene=>drawShinagawaEnds(scene,{view:'street',side:'takanawa',site:'shinagawa-takanawa-street'})}
export const konanStreet:CommerceSite={id:'shinagawa-konan-street',title:names.konanStreet.ja,en:names.konanStreet.en,zh:names.konanStreet.zh,
 source:'https://www.openstreetmap.org/way/680899286',openAir:true,viewFar:420,look:plaza,floor:[C.konan as unknown as number[][][]],
 guide:[[162.1,-71.99],[163.5,-64],[177.8,-63.6],[179.5,-90],[178.6,-69],[206.1,-69],[206.1,-61.2]],ends:[],
 points:[mark(th.w1503807250.bottom,n3('エスカレーター（2F 自由通路へ・上り）','Escalator up to the 2F passage','手扶梯（上行往 2F 自由通道）')),
  mark(th.w686588779.bottom,n3('港南口 階段（2F デッキへ）','Konan stairs up to the 2F deck','港南口樓梯（往 2F 天橋）')),
  ...C.bus.konan.map(b=>mark(b.at,n3('バス停　'+b.name+(b.routes?'（'+b.routes+'）':''),'Bus stop · '+b.name,'公車站　'+b.name)))],
 elevation:(x,z)=>streetY('konan',x,z),decorate:scene=>drawShinagawaEnds(scene,{view:'street',side:'konan',site:'shinagawa-konan-street'})}
const stairW=stairSite(w955,'shinagawa-takanawa-stair-west',names.stairWest,steps,'takanawa',names.passageWest,names.takanawaStreet)
const stairE=stairSite(w951,'shinagawa-takanawa-stair-east',names.stairEast,steps,'takanawa',names.passageWest,names.takanawaStreet)
const stairK=stairSite(w779,'shinagawa-konan-stair',names.stairKonan,steps,'konan',names.passageDeck,names.konanStreet)
const escalator:CommerceSite={id:'shinagawa-konan-escalator',title:names.escalator.ja,en:names.escalator.en,zh:names.escalator.zh,source:osm(esc.id),openAir:true,viewFar:420,look:escLook,
 // The step band (1.0 m) and its landings; the top landing reaches through the passage wall opening.
 floor:[[bandRing(esc.top,esc.bottom,.5,.5,1.9)],[C.escApron as unknown as number[][]]],
 guide:[th.w1503807250.bottom as unknown as number[],th.w1503807250.top as unknown as number[]].map(q=>[q[0],q[1]]),ends:[],
 points:[mark(th.w1503807250.bottom,names.konanStreet),mark(th.w1503807250.top,names.passageDeck)],
 elevation:(x,z)=>{const d=ep.along(x,z);return ep.y(d)},decorate:scene=>drawShinagawaEnds(scene,{view:'escalator',side:'konan',site:'shinagawa-konan-escalator'})}
export const shinagawaEndSites:CommerceSite[]=[takanawaStreet,stairW,stairE,konanStreet,stairK,escalator]

const at=(site:string,p:readonly number[])=>({site,at:[p[0],p[1]]})
/** A stair head or foot threshold across the whole flight (p52): the F zone covers the stair's width, not only
 * its centre line (the 港南口 stair is 8 m wide; a 1.65 m disc on its axis left both side lanes without F). */
const STAIR_SPAN_INSET=.3
const across=(site:string,p:readonly number[],s:Stair)=>({...at(site,p),span:{axis:stairPlan(s).a as number[],half:s.width/2-STAIR_SPAN_INSET}})
const link=(id:string,from:Threshold,to:Threshold,label:Name3,reverseLabel:Name3|undefined,o:{both?:boolean;liftSeconds?:number}={}):PublicLink=>
 ({id,from,to,both:o.both??true,label,...reverseLabel?{reverseLabel}:{},...o.liftSeconds?{liftSeconds:o.liftSeconds}:{}})
/** Lift travel: 2F ↔ 1F, about 6.5 m (Busta lift D takes 4 s a 4.5 m floor). */
export const LIFT_SECONDS=6
export const shinagawaLinks:PublicLink[]=[
 link('shinagawa-takanawa-stair-west-top',across(PASSAGE,th.w686575955.top,w955),across(stairW.id,th.w686575955.top,w955),down(names.takanawaStreet),names.passageWest),
 link('shinagawa-takanawa-stair-west-foot',across(stairW.id,th.w686575955.bottom,w955),across(takanawaStreet.id,th.w686575955.bottom,w955),names.takanawaStreet,up(n3('2F 自由通路・JR線・京急線','2F free passage · JR / Keikyu','2F 自由通道、JR 線、京急線'))),
 link('shinagawa-takanawa-stair-east-top',across(PASSAGE,th.w686575951.top,w951),across(stairE.id,th.w686575951.top,w951),down(n3('高輪口 バスのりば・タクシー','Takanawa buses / taxis','高輪口公車站、計程車')),names.passageWest),
 link('shinagawa-takanawa-stair-east-foot',across(stairE.id,th.w686575951.bottom,w951),across(takanawaStreet.id,th.w686575951.bottom,w951),names.takanawaStreet,up(n3('2F 京急線・JR線','2F · Keikyu / JR','2F 京急線、JR 線'))),
 link('shinagawa-takanawa-lift-west',at(PASSAGE,th.n6435373301['2f']),at(takanawaStreet.id,th.n6435373301.ground),liftTo('↓ 1F',names.takanawaStreet),liftTo('↑ 2F',names.passageWest),{liftSeconds:LIFT_SECONDS}),
 link('shinagawa-takanawa-lift-east',at(PASSAGE,th.n6435373302['2f']),at(takanawaStreet.id,th.n6435373302.ground),liftTo('↓ 1F',names.takanawaStreet),liftTo('↑ 2F',n3('京急線・JR線（自由通路）','Keikyu / JR · free passage','京急線、JR 線（自由通道）')),{liftSeconds:LIFT_SECONDS}),
 link('shinagawa-konan-stair-top',across(PASSAGE,th.w686588779.top,w779),across(stairK.id,th.w686588779.top,w779),down(names.konanStreet),names.passageDeck),
 link('shinagawa-konan-stair-foot',across(stairK.id,th.w686588779.bottom,w779),across(konanStreet.id,th.w686588779.bottom,w779),names.konanStreet,up(names.passageDeck)),
 // Up only (OSM w1503807250 has no direction; the passage's walking route down is the stairs).
 link('shinagawa-konan-escalator-foot',at(konanStreet.id,th.w1503807250.bottom),at(escalator.id,th.w1503807250.bottom),n3('エスカレーター ↑ 2F 自由通路・JR線（上り専用）','Escalator up · 2F passage / JR gates (up only)','手扶梯 ↑ 2F 自由通道、JR 線（僅上行）'),undefined,{both:false}),
 link('shinagawa-konan-escalator-top',at(escalator.id,th.w1503807250.top),at(PASSAGE,th.w1503807250.top),n3('2F 東西自由通路','2F East–West Free Passage','2F 東西自由通道'),undefined,{both:false}),
]
