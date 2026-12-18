import * as T from 'three'
import {lowerBound, mappedFormation,terrain} from './ground.ts'
import type {Batch} from '../scene/geometry.ts'

/** Neighbouring running rails and mapped crossovers. Unlike the legacy track
 * beside the train, these endpoints are in world coordinates and can diverge
 * or pass above/below the ridden track. Heights are visual, not surveyed. */
export function adjacentWays(b:Batch,a:number,z:number){
 const extra=b.course.track.infra,rows=extra?.neighbors
 if(!rows?.length)return
 const gauge=b.course.line.train.gauge
 for(let i=lowerBound(rows,a);i<rows.length&&rows[i][0]<z;i++){
   const [d,x0,z0,h0,x1,z1,h1,,service]=rows[i]
   if(!mappedFormation(extra,d))continue
   const dx=x1-x0,dz=z1-z0,n=Math.hypot(dx,dz)
   if(n<.35)continue
   const sx=-dz/n,sz=dx/n
   const at=(f:number,s:number,h:number)=>new T.Vector3(x0+dx*f+sx*s,h0+(h1-h0)*f+h,z0+dz*f+sz*s)
   // Crossovers share their ballast with the running ways: do not hide
   // intersecting rails under an extra slab or cast sleepers through them.
   if(service!=='switch'){
     // The top of each slab must face upwards, irrespective of compass
     // heading (a generic Y-axis rod's roll is undefined for this purpose).
     const yaw=Math.atan2(dx,dz),mid=at(.5,0,-.32)
     b.block('stone',mid.x,mid.y,mid.z,3.06,.17,n+.03,0x706d68,yaw)
     const cover=b.course.structure(d)
     if(cover==='elevated'||cover==='viaduct')b.block('cement',mid.x,mid.y-.41,mid.z,3.45,.66,n+.06,0x8a8c87,yaw)
     const count=Math.max(1,Math.round(n/.83))
     for(let j=0;j<count;j++){
       const p=at((j+.5)/count,0,-.17)
       b.block('sleeper',p.x,p.y,p.z,2.14,.12,.19,0x564d47,yaw)
     }
   }
   for(const s of [-gauge/2,gauge/2])b.rod('chrome',at(0,s,-.047),at(1,s,-.047),.041,0xc4beb7,.069)
 }
}

/** Ōme's Okusawa bridge. JSCE reports 105.50 m, a single track, concrete end
 * piers and two trestles. The steel members and dimensions of the bents are
 * our own illustrative geometry; the municipal 25 m is an approximate height. */
export function trestle(b:Batch,a:number,z:number,span:[number,number]){
 const [lo,hi]=span
 for(const x of [-1.12,1.12]){
   b.sweep('paint',a,z,[[x-.16,-.24],[x-.16,-.39],[x-.04,-.39],[x-.04,-1.64],[x-.15,-1.64],[x-.15,-1.78],[x+.15,-1.78],[x+.15,-1.64],[x+.04,-1.64],[x+.04,-.39],[x+.16,-.39],[x+.16,-.24]],0x933c32,1)
 }
 for(const f of [.13,.87]){
   const d=lo+(hi-lo)*f
   if(d<a||d>=z)continue
   const h=Math.max(1.8,b.course.frame(d).y-b.course.surfaceLevel(d)-1.7)
   b.box('cement',d,0,-1.7-h/2,3.75,h,1.9,0xa5a298)
 }
 for(const f of [.36,.64]){
   const d=lo+(hi-lo)*f
   if(d<a||d>=z)continue
   const ht=Math.max(2,Math.min(32,b.course.frame(d).y-b.course.surfaceLevel(d)-1.7))
   const v=(s:number,k:number,u:number)=>b.coord(d+k*(2.3+1.9*u),s*(1.35+1.75*u),-1.7-ht*u)
   for(const s of [-1,1])for(const k of [-1,1]){
     b.rod('paint',v(s,k,0),v(s,k,1),.16,0x883730,.26)
     for(let j=0;j<3;j++){
       const u=j/3,w=(j+1)/3
       b.rod('paint',v(s,k,u),v(-s,k,w),.062,0x963e33,.10)
       b.rod('paint',v(s,k,u),v(s,-k,w),.062,0x963e33,.10)
     }
   }
 }
}

/** Generic elevated sections are not all concrete decks. Draw actual mapped
 * surface/embankment/girder grades separately. No type inferred for unknown. */
export function subduedFormation(b:Batch,a:number,z:number,kind:string){
 if(kind==='embankment'){
   const n=Math.max(1,Math.ceil((z-a)/8))
   for(let i=0;i<n;i++){
     const d=a+(z-a)*(i+.5)/n,dh=Math.max(.3,b.course.frame(d).y-b.course.surfaceLevel(d))
     b.sweep('stone',a+(z-a)*i/n,a+(z-a)*(i+1)/n,[[-2.4-dh*1.4,-dh],[-2.2,-.43],[6.2,-.43],[6.5+dh*1.4,-dh]],0x646857,2)
   }
 }
}

/** Representative lattice members over an OSM-tagged Jōban truss. One model
 * for the two nearby running rails; the 11 m module is not a measured span. */
export function riverTruss(b:Batch,a:number,z:number,span:[number,number,number[]]){
 const pitch=(span[1]-span[0])/Math.max(1,Math.round((span[1]-span[0])/11))
 for(const x of [-2.55,6.4]){
   for(const y of [-.48,6.55])b.rod('paint',b.coord(a,x,y),b.coord(z,x,y),.14,0x66847e,.25)
   // Clip members at section boundaries by interpolation; no duplicate
   // posts where the 60 m streaming grid cuts through a truss panel.
   for(let k=Math.max(0,Math.floor((a-span[0])/pitch));span[0]+k*pitch<z-1e-6;k++){
     const d=span[0]+k*pitch,e=Math.min(d+pitch,span[1]),l=Math.max(d,a),r=Math.min(e,z)
     const top=k%2===0?-.48:6.55,end=k%2===0?6.55:-.48
     if(r>l)b.rod('paint',b.coord(l,x,top+(end-top)*(l-d)/pitch),b.coord(r,x,top+(end-top)*(r-d)/pitch),.105,0x6b8980,.17)
     if(d>=a){b.rod('paint',b.coord(d,x,-.48),b.coord(d,x,6.55),.11,0x65827a,.19);if(x<0)b.rod('paint',b.coord(d,x,6.55),b.coord(d,6.4,6.55),.115,0x66847e,.2)}
   }
 }
}

/** Schematic dry-land pier spacing, with height to sampled bare earth. Skip
 * waterways (no assumed river pier or navigation-clearance location). */
export function landSupports(b:Batch,a:number,z:number){
 const c=b.course
 for(let d=Math.ceil(a/32)*32;d<z;d+=32){
   if(c.track.water?.some(([x,y])=>x-8<=d&&d<=y+8))continue
   const p=c.frame(d),g=terrain?.at(p.x,p.z)
   if(g==null)continue
   const h=p.y-g-1.05
   if(h<1.6||h>35)continue
   b.box('cement',d,0,-1.05-h/2,1.35,h,1.85,0x949690)
   b.box('cement',d,0,-1.17,4.35,.65,1.85,0xa1a29a)
 }
}
