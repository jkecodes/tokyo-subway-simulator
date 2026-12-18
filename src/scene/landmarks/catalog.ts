// Coordinates: Wikidata P625 (CC0). See /licenses/landmarks.md for record URLs,
// approximate dimensions, asset authorship, projection and known limitations.
type Row = readonly [id:string, name:string, lat:number, lon:number, model:string,
  height:number, heightSource:'P2048'|'approx', width:number, depth:number, yawDeg:number, color:number]
const rows = [
  ["183536", "Tokyo Tower", 35.658611, 139.745556, "lattice", 332.6, "P2048", 88, 88, 12, 0xd05130],
  ["57965", "Tokyo Skytree", 35.710056, 139.810722, "skytree", 634.0, "P2048", 71, 71, 0, 0xcbd4d8],
  ["733748", "Tokyo Dome", 35.705556, 139.751944, "dome", 56, "approx", 180, 180, -18, 0xd5d8da],
  ["1359892", "Tokyo International Forum", 35.676944, 139.764167, "forum", 58.0, "P2048", 39, 170, -26, 0x79969f],
  ["1030463", "Mode Gakuen Cocoon Tower", 35.691667, 139.696944, "cocoon", 204.0, "P2048", 50, 47, -28, 0x8dabb4],
  ["111973", "Tokyo Metropolitan Government Building", 35.68951, 139.69171, "twin", 243.3, "P2048", 109, 64, -25, 0x979fa4],
  ["2090752", "NTT Docomo Yoyogi Building", 35.684361, 139.70325, "docomo", 240, "approx", 40, 43, -17, 0xb7afa1],
  ["386246", "Nippon Budōkan", 35.693333, 139.75, "octagon", 42.0, "P2048", 113, 113, 22, 0x81958b],
  ["1359125", "Tokyo Big Sight", 35.630158, 139.793742, "inverted", 58.0, "P2048", 125, 125, -46, 0xa7aeb2],
  ["11561670", "Shibuya Hikarie", 35.6589, 139.703, "terraces", 182, "approx", 64, 52, -12, 0x9eb1b7],
  ["64026922", "Shibuya Scramble Square", 35.658278, 139.701611, "scramble", 229.71, "P2048", 49, 70, -16, 0x99b1b7],
  ["2928236", "Bunkyo Civic Center", 35.707872, 139.752424, "civic", 141.7, "P2048", 55, 54, -7, 0xaab9b7],
  ["176821", "Ryōgoku Kokugikan", 35.696944, 139.793333, "octagon", 40, "approx", 105, 105, -5, 0x91a49b],
  ["1338856", "National Diet Building", 35.675711, 139.744811, "diet", 65.45, "P2048", 195, 71, -18, 0xc8c4b9],
  ["602942", "Sunshine 60", 35.729583, 139.717778, "grid", 239.7, "P2048", 88, 49, -31, 0xb8bbb7],
  ["1771772", "Roppongi Hills Mori Tower", 35.660556, 139.729167, "mori", 238.0, "P2048", 91, 86, -22, 0x879da7],
  ["1150357", "Midtown Tower", 35.666389, 139.731667, "tier", 248.1, "P2048", 77, 55, -37, 0x97a5ab],
  ["944559", "Meiji Jingu Stadium", 35.674572, 139.717136, "ballpark", 24, "approx", 173, 176, -23, 0x7c9295],
  ["901219", "Diamond and Flower Ferris Wheel", 35.643905, 139.857226, "wheel", 117, "approx", 111, 33, 0, 0xda9871],
  ["4925165", "Tokyo Sea Life Park", 35.640083, 139.862167, "aquarium", 30, "approx", 62, 64, 8, 0x9cbdc4],
  ["5153794", "Meiji Memorial Picture Gallery", 35.678778, 139.717639, "gallery", 32.1, "P2048", 109, 35, 0, 0xb4a798],
  ["1066903", "Tokyo Metropolitan Gymnasium", 35.679722, 139.7125, "sportsroof", 28, "approx", 127, 103, -33, 0xa7afab],
  ["1348023", "Shinjuku Park Tower", 35.685639, 139.69095, "triplet", 235, "approx", 91, 57, -29, 0x9daeb4],
  ["2413330", "Shinjuku Mitsui Building", 35.691898, 139.693903, "crossbrace", 225, "approx", 71, 53, -29, 0x555e67],
  ["863588", "Shinjuku Sumitomo Building", 35.691265, 139.692605, "triangle", 210, "approx", 69, 69, -30, 0xa4afb1],
  ["1134395", "Shinjuku Center Building", 35.691667, 139.695556, "grid", 223, "approx", 70, 53, -28, 0x9d816f],
  ["1956181", "Tokyo Metropolitan Theatre", 35.7297, 139.708, "theatre", 49, "approx", 90, 64, 14, 0xa3b1b3],
  ["1193480", "St. Mary's Cathedral", 35.714167, 139.726667, "cathedral", 39.4, "P2048", 44, 55, -30, 0xbec5c4],
  ["65038183", "Tokyo Aquatics Centre", 35.6511, 139.8151, "pool", 37, "approx", 145, 104, -23, 0xb7c2c2],
  ["1069457", "Yoyogi National Gymnasium", 35.6675, 139.700278, "suspension", 40, "approx", 180, 102, -27, 0x9eaaad],
  ["5065298", "Cerulean Tower", 35.65647, 139.69947, "tier", 184, "approx", 65, 49, -18, 0xbdc6c2],
  ["653433", "Tokyo National Museum", 35.718889, 139.776389, "museum", 26, "approx", 98, 67, 17, 0xc9b8a2],
  ["1710283", "Tokyo Mosque", 35.668139, 139.6765, "mosque", 36, "approx", 29, 35, -27, 0xc7beb1],
  ["48752023", "Tokyo Midtown Hibiya", 35.673722, 139.75925, "terraces", 192.0, "P2048", 93, 72, -27, 0xa0afb8],
  ["717682", "Kanda-myōjin", 35.701944, 139.767778, "shrine", 18, "approx", 32, 40, 15, 0xac5040],
  ["287165", "Meiji Jingū", 35.676111, 139.699167, "shrine", 18, "approx", 41, 39, -6, 0x927b61],
  ["10856007", "Nakano Broadway", 35.709167, 139.665556, "arcade", 31.0, "P2048", 54, 151, 0, 0xa4a199],
  ["615183", "Sensō-ji Temple", 35.714556, 139.796639, "temple", 29, "approx", 49, 42, -13, 0xa4513f],
  ["1048673", "Shinjuku Nomura Building", 35.692778, 139.695278, "grid", 210, "approx", 70, 48, -28, 0xbbc0c0],
  ["20025054", "Tokyo Garden Terrace Kioicho", 35.679592, 139.737006, "tier", 180, "approx", 80, 55, -31, 0x9dabb0],
] as const satisfies readonly Row[]
export type Silhouette = typeof rows[number][4]
const rad=Math.PI/180, scale=6378137*Math.cos(35.68*rad)
const merc=(lat:number)=>Math.asinh(Math.tan(lat*rad))
/** Same local Mercator metre system as scripts/lines/n02.py; east +X and south +Z. */
export function projectLandmark(lat:number,lon:number):[number,number] {
  return [(lon-139.75)*rad*scale,(merc(35.68)-merc(lat))*scale]
}
export const landmarks=rows.map(([id,name,lat,lon,model,height,heightSource,width,depth,yawDeg,color])=>{
  const [x,z]=projectLandmark(lat,lon)
  return {id:'Q'+id,name,lat,lon,x,z,model,height,heightSource,width,depth,yaw:yawDeg*rad,color}
})
export type Landmark = typeof landmarks[number]
/** Far clip is 2410 m; reserve a whole skyline cache-cell diagonal for movement. */
export const nearbyLandmarks=(x:number,z:number)=>landmarks.filter(l=>(l.x-x)**2+(l.z-z)**2<3350**2)

// Only suppress placeholder boxes with centres inside a landmark, never a whole
// neighbourhood. Spatial lookup keeps the existing building-tile loop inexpensive.
const bins=new Map<string,Landmark[]>(), step=256
const bucket=(x:number,z:number)=>Math.floor(x/step)+','+Math.floor(z/step)
for(const l of landmarks){
  const r=Math.hypot(l.width,l.depth)/2
  for(let i=Math.floor((l.x-r)/step);i<=Math.floor((l.x+r)/step);i++)
    for(let j=Math.floor((l.z-r)/step);j<=Math.floor((l.z+r)/step);j++){
      const key=i+','+j, items=bins.get(key)??[];items.push(l);bins.set(key,items)
    }
}
export function isLandmarkBlock(x:number,z:number,w:number,d:number){
  return bins.get(bucket(x,z))?.some(l=>{
    if(w*d>1.6*l.width*l.depth)return false
    const dx=x-l.x,dz=z-l.z,c=Math.cos(l.yaw),s=Math.sin(l.yaw)
    return Math.abs(dx*c-dz*s)<l.width*.47 && Math.abs(dx*s+dz*c)<l.depth*.47
  })??false
}
