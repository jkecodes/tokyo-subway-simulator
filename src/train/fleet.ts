import {privateStock} from '../private-rail/catalog.ts'
import { baseCode } from '../through.ts'
/**
 * Metres. Pitch is the nominal space per car, width the bodyshell (excluding
 * marker lights), height the roof (excluding HVAC housings and pantographs).
 * See scripts/train/README.md for rolling stock references and approximations.
 */
export interface TrainSpec {
  code:string
  series:string
  count:number
  length:number
  width:number
  height:number
  floor:number
  gauge:number
  wire:number
  doors:number[]
  doorWidth:number
  /** Enamel, waist band, secondary stripe, seats, backrest, deck, grab handles. */
  body:number
  band:number
  accent:number
  seat:number
  back:number
  deck:number
  grip:number
  number:string
}

const fleet:Record<string,TrainSpec>={}
const silver=0xc8d0d4
/** Darker tone of a colour, for seats and secondary stripes of the newer series. */
const shade=(c:number,f:number)=>((c>>16&255)*f<<16)|((c>>8&255)*f<<8)|((c&255)*f)
function car(code:string, series:string, number:string, count:number, length:number, width:number,height:number,floor:number,gauge:number,
             doorCount:number,doorWidth:number,body:number,band:number,accent:number,seat:number,back:number,deck:number,grip:number){
  // The same door stations are used on every car, including the two end cars.
  const pitch=code==='SG'?6.18:code==='KD'?6.07:code==='E'?5.11:code==='S'?4.82:doorCount===4?4.72:length===18?6:5.18
  const doors=Array.from({length:doorCount},(_,i)=>(i-(doorCount-1)/2)*pitch)
  const wire=code==='M'||code==='G'?0:code==='E'?3.60:4.60
  fleet[code]={code,series,number,count,length,width,height,floor,gauge,wire,doors,doorWidth,body,band,accent,seat,back,deck,grip}
}

car('G','1000','1025',6,16,2.598,3.465,1.06,1.435,3,1.30,0xffbf17,0xb12828,0xfcf8e9,0xd99334,0xe5a341,0xd9bd97,0xf1ebe1)
car('M','2000','2026',6,18,2.78,3.48,1.065,1.435,3,1.40,0xe00d27,0xf3f3ed,0x61212a,0x343338,0xd72146,0xb16a74,0x282326)
car('H','13000','13111',7,20,2.78,3.585,1.14,1.067,4,1.30,silver,0xbccbd4,0x7b9aab,0x4c596e,0x617284,0x38476b,0xf0edeb)
car('T','15000','15001',10,20,2.80,3.635,1.14,1.067,4,1.80,silver,0x079edc,0x143c76,0x21448d,0x294fa5,0x827f76,0xece7db)
car('C','16000','16030',10,20,2.80,3.635,1.14,1.067,4,1.30,silver,0x00a582,0xb7df64,0x204886,0x254e96,0x465477,0xe1e3e3)
car('Y','17000','17105',10,20,2.80,3.585,1.14,1.067,4,1.30,silver,0xc95c2d,0xedd02d,0x35313a,0xffce12,0x4f5053,0x9d3b23)
car('F','17000','17188',8,20,2.80,3.585,1.14,1.067,4,1.30,silver,0xc95c2d,0xedd02d,0x35313a,0xffce12,0x4f5053,0x9d3b23)
car('Z','18000','18007',10,20,2.78,3.585,1.14,1.067,4,1.30,silver,0xb9a8e0,0x6d499b,0x623b87,0x92469a,0x67598b,0x5f4099)
car('N','9000','9803',8,20,2.78,3.635,1.14,1.067,4,1.30,silver,0x00acb2,0x008e7a,0x2d8987,0x389986,0x77847e,0xf2eee9)
car('A','5500','5503-8',8,18,2.76,3.62,1.13,1.435,3,1.30,0xf2efe5,0xe64a43,0xcfaa6a,0x9a3549,0xb13f53,0x757374,0xedece9)
car('I','6500','6510-8',8,20,2.78,3.63,1.13,1.067,4,1.30,silver,0x0068e8,0x124ea7,0x2858a0,0x3664aa,0x676d77,0xededeb)
car('S','10-300','10-450',10,20,2.77,3.64,1.13,1.372,4,1.30,silver,0x7ebc31,0x285d93,0x467e77,0x519171,0x777c77,0xe9e8dd)
car('J','E235','トウ01',11,20,2.95,3.62,1.13,1.067,4,1.30,silver,0x80c241,0x4d8f34,0x5d9b45,0x4f8a3b,0x74786f,0xefeeea)
car('JK','E233-1000','サイ101',10,20,2.95,3.62,1.13,1.067,4,1.3,silver,0x00b2e5,shade(0x00b2e5,.62),shade(0x00b2e5,.78),shade(0x00b2e5,.66),0x74786f,0xefeeea)
car('JC','E233-0','トタ-T1',12,20,2.95,3.62,1.13,1.067,4,1.3,silver,0xf15a22,shade(0xf15a22,.62),shade(0xf15a22,.78),shade(0xf15a22,.66),0x74786f,0xefeeea)
car('JB','E231-500','ミツ501',10,20,2.95,3.62,1.13,1.067,4,1.3,silver,0xffd400,shade(0xffd400,.62),shade(0xffd400,.78),shade(0xffd400,.66),0x74786f,0xefeeea)
car('JA','E233-7000','ハエ101',10,20,2.95,3.62,1.13,1.067,4,1.3,silver,0x00ac9a,shade(0x00ac9a,.62),shade(0x00ac9a,.78),shade(0x00ac9a,.66),0x74786f,0xefeeea)
car('JL','E233-2000','マト1',10,20,2.95,3.62,1.13,1.067,4,1.3,silver,0x808285,shade(0x808285,.62),shade(0x808285,.78),shade(0x808285,.66),0x74786f,0xefeeea)
car('JJ','E531','カツ401',10,20,2.95,3.62,1.13,1.067,4,1.3,silver,0x00b261,shade(0x00b261,.62),shade(0x00b261,.78),shade(0x00b261,.66),0x74786f,0xefeeea)
car('JE','E233-5000','ケヨ501',10,20,2.95,3.62,1.13,1.067,4,1.3,silver,0xc9242f,shade(0xc9242f,.62),shade(0xc9242f,.78),shade(0xc9242f,.66),0x74786f,0xefeeea)
car('JM','E231-0','ケヨ1',8,20,2.95,3.62,1.13,1.067,4,1.3,silver,0xf15a22,shade(0xf15a22,.62),shade(0xf15a22,.78),shade(0xf15a22,.66),0x74786f,0xefeeea)
car('JN','E233-8000','ナハ1',6,20,2.95,3.62,1.13,1.067,4,1.3,silver,0xffd400,shade(0xffd400,.62),shade(0xffd400,.78),shade(0xffd400,.66),0x74786f,0xefeeea)
car('JH','E233-6000','クラ1',8,20,2.95,3.62,1.13,1.067,4,1.3,silver,0x76b82a,shade(0x76b82a,.62),shade(0x76b82a,.78),shade(0x76b82a,.66),0x74786f,0xefeeea)
car('JO','E235-1000','クラ1',11,20,2.95,3.62,1.13,1.067,4,1.3,silver,0x0067c0,shade(0x0067c0,.62),shade(0x0067c0,.78),shade(0x0067c0,.66),0x74786f,0xefeeea)
car('JS','E233-3000','U501',10,20,2.95,3.62,1.13,1.067,4,1.3,silver,0xe31e26,shade(0xe31e26,.62),shade(0xe31e26,.78),shade(0xe31e26,.66),0x74786f,0xefeeea)
car('JT','E233-3000','E01',10,20,2.95,3.62,1.13,1.067,4,1.3,silver,0xf68b1e,shade(0xf68b1e,.62),shade(0xf68b1e,.78),shade(0xf68b1e,.66),0x74786f,0xefeeea)
car('JU','E233-3000','E11',10,20,2.95,3.62,1.13,1.067,4,1.3,silver,0xf68b1e,shade(0xf68b1e,.62),shade(0xf68b1e,.78),shade(0xf68b1e,.66),0x74786f,0xefeeea)
car('JI','E233-1000','サイ101',10,20,2.95,3.62,1.13,1.067,4,1.3,silver,0x00b2e5,shade(0x00b2e5,.62),shade(0x00b2e5,.78),shade(0x00b2e5,.66),0x74786f,0xefeeea)
car('JW','209-2100','幕張',4,20,2.8,3.62,1.13,1.067,4,1.3,silver,0xffd400,shade(0xffd400,.62),shade(0xffd400,.78),shade(0xffd400,.66),0x74786f,0xefeeea)
car('JV','E233-0','トタ-H1',6,20,2.95,3.62,1.13,1.067,4,1.3,silver,0xf15a22,shade(0xf15a22,.62),shade(0xf15a22,.78),shade(0xf15a22,.66),0x74786f,0xefeeea)
car('JQ','E131-1000','T1',3,20,2.778,3.62,1.13,1.067,4,1.3,silver,0xffd400,shade(0xffd400,.62),shade(0xffd400,.78),shade(0xffd400,.66),0x74786f,0xefeeea)
car('JG','E131-500','マリ1',4,20,2.95,3.62,1.13,1.067,4,1.3,silver,0x009944,shade(0x009944,.62),shade(0x009944,.78),shade(0x009944,.66),0x74786f,0xefeeea)
car('JY','E231-3000','川越',4,20,2.95,3.62,1.13,1.067,4,1.3,silver,0xa5a5a5,shade(0xa5a5a5,.62),shade(0xa5a5a5,.78),shade(0xa5a5a5,.66),0x74786f,0xefeeea)
car('JD','E233-7000','ハエ101',10,20,2.95,3.62,1.13,1.067,4,1.3,silver,0x00b261,shade(0x00b261,.62),shade(0x00b261,.78),shade(0x00b261,.66),0x74786f,0xefeeea)
car('JP','E233-3000','ヤマ1',10,20,2.95,3.62,1.13,1.067,4,1.3,silver,0xf68b1e,shade(0xf68b1e,.62),shade(0xf68b1e,.78),shade(0xf68b1e,.66),0x74786f,0xefeeea)
car('JX','209-2100','幕張',4,20,2.8,3.62,1.13,1.067,4,1.3,silver,0xe60012,shade(0xe60012,.62),shade(0xe60012,.78),shade(0xe60012,.66),0x74786f,0xefeeea)
car('JZ','209-2100','幕張',4,20,2.8,3.62,1.13,1.067,4,1.3,silver,0x00a0e9,shade(0x00a0e9,.62),shade(0x00a0e9,.78),shade(0x00a0e9,.66),0x74786f,0xefeeea)
car('JF','E235-1000','F-01',11,20,2.95,3.62,1.13,1.067,4,1.3,silver,0x00a63c,shade(0x00a63c,.62),shade(0x00a63c,.78),shade(0x00a63c,.66),0x74786f,0xefeeea)
car('JR','E233-0','トタ-A1',4,20,2.95,3.62,1.13,1.067,4,1.3,silver,0xf15a22,shade(0xf15a22,.62),shade(0xf15a22,.78),shade(0xf15a22,.66),0x74786f,0xefeeea)
car('TQ','5050-4000','4101',10,20,2.8,3.62,1.1,1.067,4,1.3,silver,0xda0442,shade(0xda0442,.62),shade(0xda0442,.78),shade(0xda0442,.66),0x74786f,0xefeeea)
car('DT','2020','2121',10,20,2.8,3.62,1.1,1.067,4,1.3,silver,0x20a288,shade(0x20a288,.62),shade(0x20a288,.78),shade(0x20a288,.66),0x74786f,0xefeeea)
car('OM','6020','6121',7,20,2.8,3.62,1.1,1.067,4,1.3,silver,0xf18c43,shade(0xf18c43,.62),shade(0xf18c43,.78),shade(0xf18c43,.66),0x74786f,0xefeeea)
car('IK','1000','1501',3,18,2.78,3.5,1.1,1.067,3,1.3,silver,0xee86a7,shade(0xee86a7,.62),shade(0xee86a7,.78),shade(0xee86a7,.66),0x74786f,0xefeeea)
car('TM','1000','1001',3,18,2.78,3.5,1.1,1.067,3,1.3,silver,0xae0378,shade(0xae0378,.62),shade(0xae0378,.78),shade(0xae0378,.66),0x74786f,0xefeeea)
car('SG','300','301',2,11.99,2.5,3.4,.815,1.372,2,1.1,0xf3f3e9,0x008859,shade(0xfcc800,.62),shade(0xfcc800,.78),shade(0xfcc800,.66),0x74786f,0xefeeea)
car('KD','Y000','Y001',2,20,2.8,3.62,1.1,1.067,3,1.3,silver,0x0071be,shade(0x0071be,.62),shade(0x0071be,.78),shade(0x0071be,.66),0x74786f,0xefeeea)
car('MG','3020','3121',8,20,2.8,3.62,1.1,1.067,4,1.3,silver,0x009cd2,shade(0x009cd2,.62),shade(0x009cd2,.78),shade(0x009cd2,.66),0x74786f,0xefeeea)
car('SH','3020','3122',8,20,2.8,3.62,1.1,1.067,4,1.3,silver,0x890d84,shade(0x890d84,.62),shade(0x890d84,.78),shade(0x890d84,.66),0x74786f,0xefeeea)
car('E','12-600','12-691',8,16.5,2.49,3.138,.80,1.435,3,1.30,silver,0xb82c61,0xd87192,0x972b53,0xb63968,0x444b60,0xefede2)

// Equal nominal pitch; end noses modelled inside that pitch. Door centres are
// representative (not a complete seat/door survey). Standard gauge throughout.
car('BX','N700S','N700S',16,25,3.36,3.60,1.28,1.435,2,1.0,0xf4f3e6,0x183e87,0x3559a0,0x445b88,0x394c73,0x75797a,0xe2dbc9)
car('NX','E5','E5',10,25,3.35,3.65,1.30,1.435,2,1.0,0xd6d9d9,0x078b79,0xc94775,0x5e485c,0x4a3649,0x797771,0xe4dace)
car('NXV','E7','E7',12,25,3.38,3.65,1.30,1.435,2,1.0,0xe8e4da,0x316b94,0xb87556,0x4c667f,0x354a63,0x777570,0xddd3bf)
for(const id of ['BX','NX','NXV']){fleet[id].doors=[-10,10];fleet[id].wire=5}
for(const [code,p] of Object.entries(privateStock)){
  const [series,number,count,length,width,height,floor,gauge,doors,body,band,accent,seat]=p.stock
  car(code,series,number,count,length,width,height,floor,gauge,doors,1.3,body,band,accent,seat,shade(seat,.85),0x676c74,0xe9e5d9)
}
export function getTrainSpec(code:string):TrainSpec {
  const spec=fleet[baseCode(code)]
  if(!spec) throw new RangeError('Unknown metro line '+code)
  return {...spec,doors:spec.doors.slice()}
}
