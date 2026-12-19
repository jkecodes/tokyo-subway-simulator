import type { Batch } from '../scene/geometry.ts'
import type { GateForm } from './visual-profile.ts'
// Ginza gate halls, NOT platform ceilings: silver aluminium panels, with the seams specific
// to each line. Length/height fit the walker's existing schematic model; leave side exits open.
export function ginzaGate(b:Batch,d:number,x:number,h:number,form:GateForm,accent:number){
 const L=5.1,W=2.60,y=h+2.67,mid=d+.2
 b.sweep('sf-ginza-facet',mid-L/2,mid+L/2,[[x-W/2,y],[x+W/2,y]],0xebebec,2)
 const seam=(d0:number,x0:number,d1:number,x1:number)=>
   b.rod('rubber',b.coord(d0,x0,y-.017),b.coord(d1,x1,y-.017),.008,0x343d44,.013)
 if(form==='radial'){
   // Fan splays out from the axis of the gate, cropped at the walls rather than scaled decals.
   for(const side of [-1,1])for(let i=-3;i<=3;i++)seam(mid,x,mid+L*i/6,x+side*W/2)
   for(const side of [-1,1])for(let i=-1;i<=1;i++)seam(mid,x,mid+side*L/2,x+W*i/3)
 }else{
   for(let i=0;i<=4;i++)seam(mid-L/2+i*L/4,x-W/2,mid-L/2+i*L/4,x+W/2)
   seam(mid-L/2,x,mid+L/2,x)
   if(form==='triangular')for(let i=0;i<4;i++)for(const side of [-1,1])seam(mid-L/2+i*L/4,x+(i%2?0:side*W/2),mid-L/2+(i+1)*L/4,x+(i%2?side*W/2:0))
 }
 for(const side of [-1,1]){
   // Pilasters half set into the side walls (1.28 m): the walker may stand 0.99 m off the axis.
   const xx=x+1.25*side
   b.sweep('sf-granite',mid-L/2,mid+L/2,[[xx,h],[xx,h+.30]],0x3d4043)
   for(const dd of [mid-1.55,mid+1.55]){
     b.pole('sf-brushed-steel',dd,xx,h+1.31,.113,2.62,0x9fa8ad)
     b.pole('light',dd,xx,h+2.08,.12,.92,accent)
     b.pole('glass',dd,xx,h+1.4,.126,2.50,0xc9dce2)
     b.pole('sf-granite',dd,xx,h+.19,.134,.38,0x555a5d)
   }
   b.sweep('strip',mid-L/2,mid+L/2,[[xx-.023,y-.039],[xx+.023,y-.039]],0xffebca)
 }
}
