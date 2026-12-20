/** Shinjuku's two local frames, both x east / z south in metres:
 *  - TMG frame (Subnade, Busta, the Koshu stair and sidewalk): origin lon 139.700, lat 35.692,
 *    x=(lon-139.7)*90486, z=(35.692-lat)*110956 (scripts/shinjuku-commerce/import-geometry.py);
 *  - west plaza frame (src/shinjuku-commerce/west.ts): passenger-atlas.json minus (-4600,-1250).
 * The map between them is a least-squares fit over the 140 atlas exits within 0.01° of
 * lon 139.70 / lat 35.69 (each exit has both lon/lat and atlas xy; rms 0.03 m). */
export const tmgToWest=([x,z]:number[])=>[
 Math.round((.999314*x+.000009*z+78.828303)*100)/100,
 Math.round((-.000009*x+1.003398*z-85.936324)*100)/100]
