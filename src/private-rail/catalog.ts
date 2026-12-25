/** New all-stop services. Internal IDs are independent from operator numbers/fictional marks.
 * This is a representative consist, not an assignment to a particular dated departure.
 * All insignia are original; dimensions, equipment and performance are approximate.
 */
type Entry={
  actual:[string,string]; company:[string,string]; display:[string,string,string]; brand:[string,string];
  color:string; cap:number; badge:string; emblem:string; suffix:string;
  stock:[series:string,unit:string,count:number,length:number,width:number,height:number,floor:number,gauge:number,doors:number,body:number,band:number,accent:number,seat:number];
  face:[width:number,curve:number,rake:number,doorLeft:number,doorRight:number]
}
export const privateRail:Record<string,Entry>={
  IN:{actual:['京王井の頭線','Keio Inokashira Line'],company:['京王電鉄','Keio Corporation'],
    display:['IH','井の杜線','Inomori Line'],brand:['桜丘電鉄','Sakuragaoka Railway'],color:'#329ea2',cap:75,badge:'petal',emblem:'M18 60Q22 35 50 21Q79 34 82 60Q64 55 54 61V79H46V61Q33 54 18 60Z',suffix:'系',
    stock:['1000','17-01',5,20,2.86,3.65,1.13,1.067,4,0xbfc8cb,0x68b9ba,0x284b54,0x516776],face:[.965,.21,.055,-.11,.46]},
  SW:{actual:['西武多摩川線','Seibu Tamagawa Line'],company:['西武鉄道','Seibu Railway'],
    display:['KR','是政線','Koremasa Line'],brand:['武蔵野丘陵鉄道','Musashino Hills Railway'],color:'#deb647',cap:75,badge:'crest',emblem:'M12 69L35 34L45 47L59 24L89 69H76L59 43L46 64L36 52L25 69Z',suffix:'系',
    stock:['101','10-01',4,20,2.8,3.65,1.15,1.067,3,0xf0e1be,0xb44a40,0x6b2b30,0x927454],face:[.975,.06,.025,-.06,.14]},
  KA:{actual:['東武亀戸線','Tobu Kameido Line'],company:['東武鉄道','Tobu Railway'],
    display:['AZ','吾嬬線','Azuma Line'],brand:['隅東鉄道','Sumito Railway'],color:'#2888bb',cap:55,badge:'weave',emblem:'M15 36H73L84 47H27ZM14 54H72L84 65H26Z M30 74L65 24H78L43 74Z',suffix:'型',
    stock:['8000','80-01',2,20,2.85,3.67,1.14,1.067,4,0xeceae0,0x317aaa,0x77b7d8,0x82584d],face:[.982,.055,.01,-.22,.22]},
  OT:{actual:['小田急多摩線','Odakyu Tama Line'],company:['小田急電鉄','Odakyu Electric Railway'],
    display:['YR','百合丘線','Yurigaoka Line'],brand:['丘の手急行','Okanote Express'],color:'#268bc1',cap:80,badge:'ridges',emblem:'M9 67Q34 23 65 30L60 40Q34 40 22 67ZM33 67Q54 35 87 45L82 56Q60 49 47 67Z',suffix:'形',
    stock:['3000','30-01',6,20,2.79,3.66,1.16,1.067,4,0xc1c9cb,0x267fb7,0x384d63,0x59629f],face:[.94,.085,.045,-.075,.37]},
  KM:{actual:['京成金町線','Keisei Kanamachi Line'],company:['京成電鉄','Keisei Electric Railway'],
    display:['SY','柴又線','Shibamata Line'],brand:['葛東電鉄','Katto Railway'],color:'#608caa',cap:55,badge:'river',emblem:'M12 60Q29 38 49 49T87 40V53Q67 74 48 62T12 73Z M21 38L51 21L77 32L69 40L52 33L31 45Z',suffix:'形',
    stock:['3500','35-01',4,18,2.77,3.6,1.14,1.435,3,0xc8c9c4,0xbe3547,0x344e87,0x845e61],face:[.982,.04,.015,-.19,.19]},
  AP:{actual:['京急空港線','Keikyu Airport Line'],company:['京浜急行電鉄','Keikyu Corporation'],
    display:['HB','羽田湾岸線','Haneda Bay Line'],brand:['湾南急行','Wannan Express'],color:'#bd454c',cap:80,badge:'wing',emblem:'M12 35L88 28L66 45L42 48L30 65L16 69L24 48ZM49 57L80 49L59 65L38 72Z',suffix:'形',
    stock:['1000','16-01',6,18,2.8,3.63,1.15,1.435,3,0xc13443,0xf3e9d4,0x80232b,0x8a5750],face:[.91,.20,.10,.22,.82]},
  // Main lines (p61). Same fictional company and emblem as the operator's branch line above; a representative
  // ten- or eight-car local, not every series or a dated assignment. All-stop only: no express pattern is modelled.
  OH:{actual:['小田急小田原線','Odakyu Odawara Line'],company:['小田急電鉄','Odakyu Electric Railway'],
    display:['SE','西湘本線','Seisho Main Line'],brand:['丘の手急行','Okanote Express'],color:'#2a6fb0',cap:110,badge:'ridges',emblem:'M9 67Q34 23 65 30L60 40Q34 40 22 67ZM33 67Q54 35 87 45L82 56Q60 49 47 67Z',suffix:'形',
    stock:['3000','30-51',10,20,2.79,3.66,1.16,1.067,4,0xc1c9cb,0x267fb7,0x384d63,0x59629f],face:[.94,.085,.045,-.075,.37]},
  KO:{actual:['京王線','Keio Line'],company:['京王電鉄','Keio Corporation'],
    display:['FU','府中本線','Fuchu Main Line'],brand:['桜丘電鉄','Sakuragaoka Railway'],color:'#b8396f',cap:110,badge:'petal',emblem:'M18 60Q22 35 50 21Q79 34 82 60Q64 55 54 61V79H46V61Q33 54 18 60Z',suffix:'系',
    stock:['9000','90-01',10,20,2.84,3.65,1.13,1.372,4,0xc5cacd,0xc8407e,0x31578f,0x6a5f86],face:[.95,.16,.06,-.1,.42]},
  KS:{actual:['京成本線','Keisei Main Line'],company:['京成電鉄','Keisei Electric Railway'],
    display:['IA','印旛本線','Inba Main Line'],brand:['葛東電鉄','Katto Railway'],color:'#2f5ea8',cap:105,badge:'river',emblem:'M12 60Q29 38 49 49T87 40V53Q67 74 48 62T12 73Z M21 38L51 21L77 32L69 40L52 33L31 45Z',suffix:'形',
    stock:['3000','30-01',8,18,2.77,3.6,1.14,1.435,3,0xc8c9c4,0xbe3547,0x344e87,0x845e61],face:[.975,.06,.03,-.2,.2]},
}
// Fleet identifiers and line identifiers are separate. APV must never create a map route.
export const stockRoute:Record<string,string>={APV:'AP'}
export const privateStock:Record<string,Entry>={...privateRail,APV:{...privateRail.AP,
  stock:['1500','15-01',6,18,2.8,3.63,1.15,1.435,3,0xb82d37,0xf3ebdb,0x6b2529,0x99585f],
  face:[.986,.053,.018,-.225,.225]}}
export const privateCodes=Object.keys(privateRail)
/** Codes whose card image has not been rendered yet (needs a browser: scripts/private-rail/render-cards.mjs).
 * They show no card rather than another line's picture. Remove a code once its webp is committed. */
export const cardPending=new Set(['OH','KO','KS'])
export function privateCard(code:string){return privateStock[code]&&!cardPending.has(code)?'/art/train-cards/'+code+'.webp':''}
