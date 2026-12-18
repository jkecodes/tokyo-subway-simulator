import * as T from 'three'
import type {Batch} from '../scene/geometry.ts'
import {canvasMap,font} from '../scene/materials.ts'
import {relief,type Surface} from '../scene/building-ground.ts'
import {streetFeature} from './visual-profile.ts'
const box=new T.BoxGeometry(),plane=new T.PlaneGeometry()
/** Named architectural vignettes at observed geographic entrance nodes, not a second usable
 * staircase or collision geometry. Kept out of template stairs; no extra transfer shortcuts. */
export function namedEntrance(b:Batch,station:string,node:number,X:number,Z:number,H:number,groundAt?:Surface){
 const kind=streetFeature(station,node);if(!kind)return false
 const ginza=kind==='ginza-a3',yaw=ginza?2.435:-.41,s=Math.sin(yaw),c=Math.cos(yaw),o=new T.Object3D()
 const terrain=groundAt&&relief({x:X,z:Z,yaw,w:ginza?3.1:9.1,l:ginza?8.3:5.0},groundAt)
 const low=terrain?.low??H;H=terrain?.high??H
 function part(x:number,y:number,z:number,w:number,h:number,l:number,key:string,col:number,shape:T.BufferGeometry=box,extraYaw=0){
   o.position.set(X+c*x+s*z,H+y,Z-s*x+c*z);o.rotation.set(0,yaw+extraYaw,0);o.scale.set(w,h,l);o.updateMatrix();b.add(shape,key,o.matrix,col)
 }
 // Foundation spans the rendered terrain relief instead of floating at nominal station height.
 const depth=H-low+.14
 part(0,-depth/2,ginza?1.10:.20,ginza?3.0:8.94,depth,ginza?5.40:4.60,'sf-cast-concrete',0x777d79)
 if(ginza){
   // Freestanding glazed street surround: dark portal frame, inset side glazing, line-colour light.
   for(const x of [-1.30,1.30]){
     part(x,.26,1.78,.14,.52,4.08,'sf-granite',0x474d56)
     part(x,1.58,1.78,.043,2.12,4,'glass',0xb3d9e7)
     for(const z of [-.23,1.78,3.79])part(x,1.51,z,.12,3.02,.12,'steel',0x383f4b)
     part(x,2.89,1.78,.15,.13,4.15,'light',0xffb449)
   }
   part(0,3.03,1.78,2.72,.078,4.15,'glass',0xa6c0cc)
   part(0,2.84,-.25,2.74,.36,.15,'paint',0x29323b)
 }else{
   // North-face green riveted plate girder and gray trackside noise screen above the portal;
   // a narrow facade only, not an invented free-standing station building.
   for(const x of [-4.15,4.15]){
     part(x,1.93,.15,.62,3.86,1.12,'sf-cast-concrete',0x747975)
     part(x-.14,1.60,-.43,.06,3.20,.11,'sf-brushed-steel',0x737e80)
   }
   part(0,3.59,0,8.91,.78,.26,'paint',0x668471)
   for(const y of [3.19,3.96])part(0,y,-.07,8.97,.10,.41,'steel',0x6e8a78)
   for(let x=-4.35;x<4.49;x+=.92){
     part(x,3.6,-.22,.08,.68,.14,'steel',0x617f71)
     part(x,4.82,.13,.092,1.62,.17,'steel',0x838b89)
   }
   part(0,4.82,.27,8.91,1.61,.13,'sf-ribbed-metal',0xb4babc)
   part(-1.35,2.83,-.38,4.9,.58,.18,'paint',0x515967)
   for(const x of [-3.1,-.9,1.1,3.1])part(x,2.98,.5,.68,.06,.3,'light',0xffedd0)
 }
 const key='field-front-'+kind
 if(!b.kit.has(key))b.kit.sign(key,canvasMap(768,88,(ctx,w,h)=>{
   ctx.fillStyle=ginza?'#222c3c':'#535968';ctx.fillRect(0,0,w,h)
   ctx.fillStyle=ginza?'#f6a543':'#88a784';ctx.fillRect(0,0,16,h)
   ctx.fillStyle='#fff';ctx.font='bold 53px '+font;ctx.textBaseline='middle'
   ctx.fillText(ginza?'A3　銀座駅　Ginza Sta.':'神田駅　北口　 Kanda Station',28,44,w-50)
 },true))
 b.ownSign(key)
 // Paved entrance threshold and covered vestibule. The ground plane is not
 // punched to invent a walkable stair under the OSM marker.
 if(ginza){
   part(0,.021,-.76,3.0,.10,1.16,'sf-granite',0xaaa8a6)
   part(0,.012,1.74,2.45,.10,3.94,'sf-granite',0x585e61)
   for(let j=0;j<3;j++)part(0,.088,-.34-j*.13,2.44,.036,.081,'sf-terracotta',0xffcc60)
   for(const side of [-1,1])part(side*1.17,.83,1.77,.045,.046,3.65,'steel',0xbfc6c6)
 }else{
   part(0,.015,.2,8.94,.12,4.6,'sf-granite',0xb4b4ae)
   part(0,3.06,1.02,8.78,.12,2.60,'sf-ribbed-metal',0xb6bdb9)
   for(const side of [-1,1]){part(side*4.0,1.44,1.65,.25,2.86,2.68,'sf-cast-concrete',0xadb3ac)
     for(let j=0;j<4;j++)part(side*3.865,.43+j*.46,1.7,.027,.018,2.55,'paint',0x757e7a)}
 }
 // Point text towards street/outside (-local Z).
 part(ginza?0:-1.35,ginza?2.84:2.83,ginza?-.34:-.48,ginza?2.48:4.63,ginza?.285:.51,1,key,0xffffff,plane,Math.PI)
 return true
}
