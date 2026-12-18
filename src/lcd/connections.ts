import { baseCode, isThrough, throughRoutes } from '../through.ts';
import type { Network } from '../lines.ts';

export type Connection = { code:string; color:string };
type Place = { name:string; x?:number; y?:number };
// A documented interchange with three different station names. Keep unrelated namesakes isolated.
// https://www.kotsu.metro.tokyo.jp/subway/stations/ogawamachi.html
const ogawamachi = new Set(['M:淡路町','C:新御茶ノ水','S:小川町']);
const placeKey = (code:string,name:string) => ogawamachi.has(baseCode(code)+':'+name) ? '@ogawamachi' : name;
// Reuse the station chooser's linked lines, but do not present two distant namesakes as an interchange.
const byNetwork = new WeakMap<Network, Map<string, (Connection & { x:number; y:number })[]>>();
export function connectionsAt(net:Network | undefined, line:string, stop:Place): Connection[] {
  if (!net || stop.x === undefined || stop.y === undefined) return [];
  let index = byNetwork.get(net);
  if (!index) {
    index = new Map();
    for (const l of Object.values(net)) {
      if (l.code === 'Mb' || isThrough(l.code)) continue;
      for (const s of l.stops) {
        const key = placeKey(l.code,s.name), list = index.get(key) ?? [];
        list.push({code:l.code,color:l.color,x:s.x,y:s.y}); index.set(key,list);
      }
    }
    byNetwork.set(net,index);
  }
  const own = throughRoutes[line] ?? [baseCode(line)];
  const matches = new Map<string, Connection>();
  for (const candidate of index.get(placeKey(line,stop.name)) ?? []) {
    if (!own.includes(candidate.code) && Math.hypot(candidate.x-stop.x,candidate.y-stop.y)<=500)
      matches.set(candidate.code,{code:candidate.code,color:candidate.color});
  }
  return [...matches.values()];
}
