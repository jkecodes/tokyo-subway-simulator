/** An explicitly modeled concourse path. Numeric floor 0 is 1F; negative floors are basement levels.
 * The profile fixes which named gate this walk represents, not exact stair dimensions or materials.
 * A station fact alone must not create a route. Change allowlists only alongside an implemented model. */
export type GateWords={ja:string;en:string;zh:string}
export type GateProfile={platform:number;gate:number|null;name:GateWords;source:string;street?:'kuramae';modelRise?:number;geometry:'roof-flight'|'floor-delta'|'jr-descent'}
const words=(ja:string,en:string,zh:string):GateWords=>({ja,en,zh})
const metro=(id:string)=>'https://www.tokyometro.jp/station/'+id+'/index.html'
const kosugi={platform:1,gate:0,name:words('新南改札（横須賀線口）','New South Gate','新南改札（橫須賀線口）'),source:'https://www.jreast.co.jp/estation/stations/1527.html',geometry:'jr-descent'} as const
const kanda={platform:1,gate:0,name:words('北口改札','North Gate','北口閘門'),source:'https://www.jreast.co.jp/estation/stations/538.html',geometry:'jr-descent'} as const
const profiles:Readonly<Record<string,GateProfile>>={
  '武蔵小杉:JO15':kosugi,'武蔵小杉:JS15':kosugi,
  '神田:J02':kanda,'神田:JK27':kanda,'神田:JC02':kanda,
  '新橋:G08':{platform:-2,gate:-1,name:words('新橋交差点方面改札','Shimbashi Crossing Gate','新橋路口方向閘門'),source:metro('shimbashi'),geometry:'roof-flight'},
  '銀座:G09':{platform:-2,gate:-1,name:words('銀座四丁目交差点改札','Ginza 4-chome Crossing Gate','銀座四丁目路口閘門'),source:metro('ginza'),geometry:'roof-flight'},
  '京橋:G10':{platform:-2,gate:-1,name:words('明治屋方面改札','Meidi-Ya Gate','明治屋方向閘門'),source:metro('kyobashi'),geometry:'roof-flight'},
  '神谷町:H05':{platform:-2,gate:-1,name:words('飯倉方面改札','Iigura Gate','飯倉方向閘門'),source:metro('kamiyacho'),geometry:'roof-flight'},
  '六本木一丁目:N05':{platform:-4,gate:null,name:words('南改札','South Gate','南閘門'),source:'https://www.tokyometro.jp/safety/barrierfree/pdf/barrierfree.pdf#page=35',modelRise:6.6,geometry:'floor-delta'},
  '東京:JC01':{platform:2,gate:0,name:words('丸の内中央口','Marunouchi Central Gate','丸之內中央口'),source:'https://www.jreast.co.jp/estation/stations/1039.html',geometry:'jr-descent'},
  '蔵前:A17':{platform:-1,gate:-1,name:words('都営大江戸線方面改札','Toei Oedo Line Gate','都營大江戶線方向閘門'),source:'https://www.kotsu.metro.tokyo.jp/subway/stations/kuramae.html',street:'kuramae',geometry:'roof-flight'},
  '蔵前:E11':{platform:-3,gate:-1,name:words('春日通り方面改札','Kasuga-dori Gate','春日通方向閘門'),source:'https://www.kotsu.metro.tokyo.jp/subway/stations/kuramae.html',street:'kuramae',geometry:'roof-flight'},
}
export const gateProfile=(stop:{name:string;code:string})=>profiles[stop.name+':'+stop.code]
export const floorName=(n:number)=>n<0?'B'+(-n):(n+1)+'F'
/** This is the one reviewed live configuration of the shared corridor engine. All other atlas
 * and survey rows remain reference only until their passage is also built and verified. */
export const hasKosugiGuidedAccess=(stop:{name:string;code:string})=>stop.name==='武蔵小杉'&&['JO15','JS15'].includes(stop.code)
export const kosugiExitNode=9903823696
export const kosugiTransferLines=['JO','JS','JN','TQ','MG'] as const
