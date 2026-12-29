import {stationPublicCorridors} from '../station-passages/public-corridors.ts'
import {publicSites} from '../shinjuku-commerce/network.ts'
import {oazoFloor,oazoGuide} from './oazo-footprint.ts'
import {shinagawaEndSites} from '../shinagawa-ends/index.ts'
export interface CommerceEnd{zh?:string;gateZh?:string;gateEn?:string;code:string;line:string;name:string;en:string;gate:string;point:number[];facing:number}
export interface Place{zh?:string;at:number[];ja:string;en:string;kind:'shop'|'junction'|'stairs'|'hall'}
/** A site's own finishes (material colours, ceiling height) and colours of the generated plaques. */
export interface SiteLook{floor?:number;wall?:number;ceiling?:number;base?:number;rail?:number;height?:number;plaque?:{bg:string;bar:string;ja:string;en:string}}
export interface CommerceSite{/** Indexes of floor polygons that are open air (an outdoor deck joined to a roofed passage): no ceiling, no walls. */openAirFloors?:readonly number[];/** Rings where a roofed floor's edge is open (a stair head, a doorway onto a deck): no wall piece is drawn there. */openings?:readonly (readonly (readonly number[])[])[];look?:SiteLook;zh?:string;jstHours?:readonly [number,number];openAir?:boolean;/** Camera far plane (default 135 m): open decks that show the city around them. */viewFar?:number;decorate?:(scene:import('three').Scene)=>()=>void;id:string;title:string;en:string;source:string;floor:number[][][][];guide:number[][];ends:CommerceEnd[];points:Place[];elevation:(x:number,z:number)=>number}
export type CommerceLanding={commerce:string;site?:string;at:number}
const pin=(at:number[],ja:string,en:string,kind:Place['kind']):Place=>({at,ja,en,kind})
const portal=(code:string,line:string,name:string,en:string,gate:string,point:number[],facing:number):CommerceEnd=>({code,line,name,en,gate,point,facing})
const clip=(n:number)=>Math.max(0,Math.min(1,n))
const oazo:CommerceSite={id:'oazo',title:'丸の内オアゾ',en:'Marunouchi OAZO',source:'https://visit-chiyoda.tokyo/app/spot/detail/323',
 floor:oazoFloor,guide:oazoGuide,ends:[
 portal('M17','M','東京','Tokyo','丸の内北口方面',oazoGuide[0],-.24),
 portal('T09','T','大手町','Otemachi','中央東改札',oazoGuide.at(-1)!,1.91)],
 points:[pin([90,228],'丸の内地下北口方面','Marunouchi north side','junction'),pin([131,209],'丸の内オアゾ B1','OAZO · B1','shop'),
 pin([195,220],'地下店舗街','OAZO gallery','shop'),pin([225,147],'丸の内オアゾ','Marunouchi OAZO','shop'),
 pin([242,76],'大手町駅方面 B2b・B2c','For Otemachi · B2b / B2c','stairs'),pin([253,46],'東西線　中央東改札方面','Tozai line · central east gate','hall')],
 // The Tozai east central gate is on B2, OAZO's retail floor B1. The actual
 // stair/escalator projection is mapped, but this rise is illustrative, not a survey.
 elevation:(_x,z)=>-3.3*clip((76-z)/15)}
// Local, diagram-derived reconstruction: northbound main public passage, eastward
// bend to JR and a *side* public-road recess at A6. None of these are GIS endpoints.
const coredoGuide=[[0,0],[0,-35],[0,-137],[0,-202],[0,-244],[0,-281],[0,-312],[65,-312],[83,-312]]
const coredo:CommerceSite={id:'coredo',title:'コレド室町1',en:'COREDO Muromachi 1',source:'https://mitsui-shopping-park.com/urban/muromachi/',
 guide:coredoGuide,floor:[[[[-3.8,4],[3.8,4],[3.8,-132],[29,-132],[29,-142],[3.8,-142],[3.8,-306],[87,-306],[87,-318],[-5.5,-318],[-5.5,-258],[-3.8,-258],[-3.8,4]]]],
 ends:[portal('Z09','Z','三越前','Mitsukoshimae','日本橋方面改札',coredoGuide[0],0),
 // Side gate frame stands clear of the main passage (clearance test: tests/shinjuku-west-clearance).
 portal('G12','G','三越前','Mitsukoshimae','室町三丁目方面改札',[-2.6,-202],0),
 portal('JF20','JF','新日本橋','Shin-Nihombashi','JR 改札（JO20）',coredoGuide.at(-1)!,Math.PI/2)],
 points:[pin([0,-35],'三越本店方面','Mitsukoshi side','junction'),pin([0,-137],'A6　江戸桜通り地下歩道 →','Edo Sakura-dori public walkway','junction'),
 pin([24,-137],'コレド室町1　B1入口','COREDO Muromachi 1 · B1 entrance','shop'),pin([0,-202],'室町三丁目方面改札','Muromachi 3-chome gate','hall'),
 pin([0,-252],'室町テラス方面','For COREDO Muromachi Terrace','junction'),pin([0,-311],'JR新日本橋駅 →','JR Shin-Nihombashi','junction')],
 elevation:()=>0}
// Order matters: entrance(code) returns the first site that lists the code (M08 → Subnade).
// shinagawaEndSites (p48): the street floors, stairs and escalator at the two ends of the Shinagawa 2F passage; no railway ends.
export const sites:readonly CommerceSite[]=[oazo,coredo,...publicSites,...stationPublicCorridors,...shinagawaEndSites]
// `prefer` names the site the player last arrived from at this stop: walking back up from a
// platform reached through the west plaza's JR gate returns there, not to Subnade (also listed
// for JC05 / J17 / M08), which would move the player some 300 m across Shinjuku.
export function entrance(code:string|undefined,prefer?:string){
 if(!code)return
 const own=prefer&&sites.find(s=>s.id===prefer),end=own&&own.ends.find(e=>e.code===code)
 if(own&&end)return {site:own,end}
 for(const site of sites){const end=site.ends.find(e=>e.code===code);if(end)return {site,end}}
}
/** Stations whose free-walk area opens for the lines that reach a commerce site too, through a doorway off the arriving
 * line's unpaid concourse into that site (p68, JKE 2026-12-29: 新宿's JR, 中央・総武, 丸ノ内, 新宿線 and 大江戸線 arrivals;
 * RailWorld.areaReady). Elsewhere those arrivals keep the platform walk's commerce entrance. */
export const areaCommerceStations:ReadonlySet<string>=new Set(['新宿'])
export const entranceOffset=8.2
export const atEntrance=(w?:{paid:boolean;positionName:string;u:number;lateral:number})=>!!w&&!w.paid&&w.positionName==='unpaid-concourse'&&Math.abs(w.u-entranceOffset)<1.4&&Math.abs(w.lateral)<1.06

/** Facility-specific admission only. Never prevent departure from a space already
 * entered. Real-life exceptional closures are not live service information. */
export function isSiteOpen(site:CommerceSite,clock:number){
 if(!site.jstHours)return true
 const [a,b]=site.jstHours,minute=((clock%86400)+86400)%86400/60
 return a<=b?minute>=a&&minute<b:minute>=a||minute<b
}
