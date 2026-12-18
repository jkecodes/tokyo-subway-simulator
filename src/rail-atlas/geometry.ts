// Display coordinates use exactly the local, ground-scaled Mercator frame of src/city.ts.
// No code here is responsible for choosing train tracks, stop order or gameplay.
export type RawStation = [id:string,group:string,name:string,lon:number,lat:number,tokyo:0|1]
export type RawLine = {operator:string;name:string;railClass:string;operatorClass:string;
  paths:number[][];tokyo:(number|number[])[];stations:RawStation[]}
export type RawAtlas = {schema:number;asOf:string;scale:number;lines:RawLine[]}
export type Pt = [number,number]
export type Bounds = [number,number,number,number]
const rad = Math.PI/180, radius = 6378137*Math.cos(35.68*rad)
export function project(lon:number,lat:number):Pt {
  return [(lon-139.75)*rad*radius,(Math.asinh(Math.tan(35.68*rad))-Math.asinh(Math.tan(lat*rad)))*radius]
}
export function decodePath(input:number[],scale:number):Pt[] {
  const points:Pt[]=[]
  let lon=0,lat=0
  for(let i=0;i<input.length;i+=2){
    lon+=input[i];lat+=input[i+1];points.push(project(lon/scale,lat/scale))
  }
  return points
}
export const emptyBounds=():Bounds=>[Infinity,Infinity,-Infinity,-Infinity]
export function extend(b:Bounds,[x,y]:Pt){
  b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],y)
}
export function pathLayer(parts:Pt[][]) {
  const path=new Path2D(),bounds=emptyBounds()
  for(const pts of parts){
    pts.forEach((pt,i)=>{extend(bounds,pt);if(i===0)path.moveTo(...pt);else path.lineTo(...pt)})
  }
  return {path,bounds}
}
export function prepare(raw:RawAtlas){
  if(raw.schema!==1||raw.scale!==1e6||!raw.lines.length)throw Error('Unsupported atlas schema')
  return raw.lines.map(line=>{
    const full=line.paths.map(p=>decodePath(p,raw.scale))
    const local=line.tokyo.map(p=>typeof p==='number'?full[p]:decodePath(p,raw.scale))
    return {label:line.operator+' / '+line.name,operator:line.operator,whole:pathLayer(full),local:pathLayer(local),
      stations:line.stations.map(([id,group,name,lon,lat,tokyo])=>({id,group,name,tokyo,
        lon:lon/raw.scale,lat:lat/raw.scale,xy:project(lon/raw.scale,lat/raw.scale)}))}
  })
}
