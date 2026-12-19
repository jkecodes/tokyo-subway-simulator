import {makeMallScenery} from './hibiya-solamachi-art.ts'
import type {CommerceSite, CommerceEnd, Place} from './registry.ts'

// Model-space metres and deck rises are illustrative, not surveyed coordinates.
// Primary sources and the precise limits of the represented public areas are
// documented in docs/stations/hibiya-solamachi.md. Real plans are not assets.
type Pt=[number,number]
const portal=(code:string,line:string,name:string,en:string,gate:string,point:Pt,facing:number):CommerceEnd=>({code,line,name,en,gate,point,facing})
const sign=(at:Pt,ja:string,en:string,kind:Place['kind']):Place=>({at,ja,en,kind})
const clamp=(n:number)=>Math.max(0,Math.min(1,n))
export const fortGuide:Pt[]=[[0,0],[0,-13],[11,-13],[11,-62],[11,-94],[60,-94],[81,-94],[81,-108],[101,-108],[112,-108],[112,-135],[191,-135],[191,-147],[208,-147]]
export const fortSpur:Pt[]=[[101,-108],[101,-67],[101,-49],[119,-49],[141,-49]]
export const solaGuide:Pt[]=[[0,0],[0,-12],[0,-27],[9,-27],[9,-44],[1,-44],[1,-58],[1,-67],[9,-67],[9,-88],[9,-123],[4,-133],[4,-179],[8,-187],[8,-223],[1,-233],[1,-266],[1,-303],[-7,-313],[-7,-333]]
export const solaWestSpur:Pt[]=[[-7,-313],[-27,-313],[-45,-313]]
export const skyWest=sign(solaGuide.at(-1)!,'とうきょうスカイツリー駅 東改札方面・2F','Tokyo Skytree Station · east gate approach, 2F (no boarding)','hall')
export const fortWalk:CommerceSite={
 id:'hibiya-fort',title:'日比谷シティ・日比谷フォートタワー',en:'Hibiya City / Hibiya Fort Tower',source:'https://hibiya-fort-tower.com/access/',
 guide:fortGuide,floor:[[[[16.0,-91.5],[81.0,-91.5],[82.77,-92.23],[83.5,-94.0],[83.5,-105.5],[96.0,-105.5],[96.0,-103.0],[98.5,-103.0],[98.5,-69.0],[94.5,-69.0],[94.5,-51.0],[98.5,-51.0],[98.5,-49.0],[99.23,-47.23],[101.0,-46.5],[130.0,-46.5],[130.0,-44.0],[146.0,-44.0],[146.0,-54.0],[130.0,-54.0],[130.0,-51.5],[107.5,-51.5],[107.5,-69.0],[103.5,-69.0],[103.5,-103.0],[106.0,-103.0],[106.0,-105.5],[112.0,-105.5],[113.77,-106.23],[114.5,-108.0],[114.5,-132.5],[163.0,-132.5],[163.0,-129.0],[177.0,-129.0],[177.0,-132.5],[191.0,-132.5],[192.77,-133.23],[193.5,-135.0],[193.5,-144.5],[208.0,-144.5],[209.77,-145.23],[210.5,-147.0],[209.77,-148.77],[208.0,-149.5],[191.0,-149.5],[189.23,-148.77],[188.5,-147.0],[188.5,-137.5],[177.0,-137.5],[177.0,-141.0],[163.0,-141.0],[163.0,-137.5],[112.0,-137.5],[110.23,-136.77],[109.5,-135.0],[109.5,-110.5],[106.0,-110.5],[106.0,-113.0],[96.0,-113.0],[96.0,-110.5],[81.0,-110.5],[79.23,-109.77],[78.5,-108.0],[78.5,-96.5],[16.0,-96.5],[16.0,-97.0],[6.0,-97.0],[6.0,-83.0],[8.5,-83.0],[8.5,-15.5],[0.0,-15.5],[-1.77,-14.77],[-2.5,-13.0],[-2.5,0.0],[-1.77,1.77],[0.0,2.5],[1.77,1.77],[2.5,0.0],[2.5,-10.5],[11.0,-10.5],[12.77,-11.23],[13.5,-13.0],[13.5,-83.0],[16.0,-83.0],[16.0,-91.5]]]],ends:[
 portal('C08','C','霞ケ関','Kasumigaseki','C4・飯野ビル方面',fortGuide[0],0),
 portal('I07','I','内幸町','Uchisaiwaicho','A6・日比谷シティ方面',fortGuide.at(-1)!,Math.PI/2)],
 points:[sign([0,0],'霞ケ関 C4方面・B1','Kasumigaseki C4 side · B1','hall'),
 sign([11,-78],'飯野ビルディング側・B1','Iino Building side · B1','junction'),
 sign([83,-108],'B2へ・段差','Change of level · B2','stairs'),
 sign([101,-108],'日比谷国際ビル B2・タワー方面分岐','Hibiya Kokusai Building B2 · tower branch','junction'),
 sign([101,-61],'日比谷フォートタワー B2入口','Hibiya Fort Tower · B2 entrance','shop'),
 sign([119,-49],'タワー1F方面','Public ascent to 1F','stairs'),
 sign([141,-49],'日比谷フォートタワー 1F','Hibiya Fort Tower · 1F public landing','hall'),
 sign([191,-135],'富国生命ビル側・A6方面','Fukoku Seimei Building side · for A6','junction')],
 elevation:(x,z)=>x<81?0:x<99?-3.6*clamp((x-81)/18):z>-60?-3.6+7.2*clamp((x-116)/24):-3.6,
}
export const solaWalk:CommerceSite={
 id:'solamachi',title:'東京ソラマチ',en:'Tokyo Solamachi',source:'https://www.tokyo-solamachi.jp/access/train/',
 walkOnlySigns:[skyWest],jstHours:[600,1260],guide:solaGuide,floor:[[[[5.0,-48.0],[5.0,-63.0],[9.0,-63.0],[11.83,-64.17],[13.0,-67.0],[13.0,-113.0],[15.0,-113.0],[15.0,-133.0],[8.47,-133.0],[8.0,-133.94],[8.0,-178.06],[11.47,-185.0],[15.0,-185.0],[15.0,-207.0],[12.0,-207.0],[12.0,-223.0],[11.28,-225.29],[5.0,-234.26],[5.0,-255.0],[8.0,-255.0],[8.0,-277.0],[5.0,-277.0],[5.0,-303.0],[4.12,-305.5],[-3.0,-314.4],[-3.0,-325.5],[-1.5,-325.5],[-1.5,-336.5],[-5.79,-336.5],[-7.0,-337.0],[-8.21,-336.5],[-12.5,-336.5],[-12.5,-325.5],[-11.0,-325.5],[-11.0,-316.0],[-45.0,-316.0],[-47.12,-315.12],[-48.0,-313.0],[-47.12,-310.88],[-45.0,-310.0],[-9.72,-310.0],[-3.0,-301.6],[-3.0,-277.0],[-6.0,-277.0],[-6.0,-255.0],[-3.0,-255.0],[-3.0,-233.0],[-2.28,-230.71],[4.0,-221.74],[4.0,-207.0],[1.0,-207.0],[1.0,-185.0],[2.53,-185.0],[0.42,-180.79],[0.0,-179.0],[0.0,-133.0],[0.42,-131.21],[3.0,-126.06],[3.0,-113.0],[5.0,-113.0],[5.0,-71.0],[1.0,-71.0],[-1.83,-69.83],[-3.0,-67.0],[-3.0,-44.0],[-1.83,-41.17],[1.0,-40.0],[5.0,-40.0],[5.0,-31.0],[0.0,-31.0],[-2.83,-29.83],[-4.0,-27.0],[-4.0,-15.0],[-9.0,-15.0],[-9.0,1.0],[-3.59,1.0],[-2.83,2.83],[0.0,4.0],[2.83,2.83],[3.59,1.0],[4.81,1.0],[5.16,1.84],[7.0,2.6],[8.84,1.84],[9.6,0.0],[9.6,-10.0],[9.0,-11.45],[9.0,-15.0],[4.0,-15.0],[4.0,-23.0],[9.0,-23.0],[11.83,-24.17],[13.0,-27.0],[13.0,-44.0],[11.83,-46.83],[9.0,-48.0],[5.0,-48.0]]]],ends:[
 portal('Z14','Z','押上','Oshiage','B3・押上駅連絡フロア',solaGuide[0],0),
 portal('A20','A','押上','Oshiage','A2方面・押上駅連絡フロア',[7,0],0)],
 points:[sign([0,-8],'押上駅連絡フロア B3F','Oshiage Station connection · B3F','hall'),
 sign([0,-21],'イーストヤード方面','East Yard · up','stairs'),sign([9,-44],'東街区・中間踊り場','East Yard · intermediate landing','junction'),
 sign([1,-64],'イーストヤード 1F','East Yard · 1F','junction'),sign([9,-84],'2Fへ','Up to 2F','stairs'),
 sign([9,-123],'イーストヤード 2F','East Yard · 2F','shop'),sign([8,-190],'タワーヤード 2F','Tower Yard · 2F','junction'),
 sign([1,-266],'ウエストヤード・フードマルシェ','West Yard · Food Marché','shop'),skyWest,
 sign([-45,-313],'とうきょうスカイツリー駅 1F方面','Tokyo Skytree Station · 1F approach (no boarding)','hall')],
 elevation:(x,z)=>3.6*(clamp((-z-13)/13)+clamp((-z-28)/15)+clamp((-z-45)/13)+clamp((-z-68)/18))-3.6*clamp((-x-12)/23),
}

fortWalk.decorate=scene=>makeMallScenery(scene,fortWalk,false)
solaWalk.decorate=scene=>makeMallScenery(scene,solaWalk,true)
