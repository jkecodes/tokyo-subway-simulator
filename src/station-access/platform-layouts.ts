import type {TrackStop,Tracks} from '../course.ts'
import type {Dir,Line} from '../lines.ts'
import {wikiLayouts,type WikiStop} from './wiki-layouts.generated.ts'

/** Platform form per travel direction, from the ja.wikipedia survey (docs/stations/layouts/*.csv,
 * generated into wiki-layouts.generated.ts) plus the small hand-reviewed tables below.
 *
 * The station renderer has one form per travel direction: the course runs on the left-hand track,
 * the opposite track lies to its right (+gap), so `side:1` is a platform between the two tracks (an
 * island) and `side:-1` is a platform on the outside (a side platform). Anything the two-track
 * model cannot draw is reduced to the nearest of those two forms only where that is not wrong;
 * otherwise the course data is left as it is. See docs/stations/platform-layouts.md. */

/** Through routes (直通運転) join directional tracks of other routes; mirror of THROUGH in
 * scripts/lines/through.py: [route, that route's data index, first and last stop index]. */
export const THROUGH:Record<string,readonly [string,0|1,number,number][]>={
  FT:[['F',0,0,15],['TQ',0,0,20]], ZD:[['DT',1,0,26],['Z',0,0,13]],
  NM:[['MG',1,0,12],['N',0,0,18]], IM:[['MG',1,0,12],['I',0,0,26]],
  TB:[['JB',0,0,6],['T',0,0,22],['JB',0,29,32]], CJ:[['C',0,0,18],['JL',0,0,13]],
}

/** 島式2面4線 and shared 方向別 stations: which pair of tracks this route stops on, from the CSV note.
 * `inner`: the route's two tracks lie between the two islands, so each platform is on the outside
 * of the route's own pair (drawn as side platforms). `outer`: each island lies between the route's
 * track and the middle (drawn as an island). Not listed: the note does not say; a model-default
 * stop is drawn as an island (the nearest simple form), a hand- or source-matched stop is kept. */
export const pairs:Record<string,'inner'|'outer'>={
  'G:G02':'inner','Z:Z02':'outer',          // 表参道: 内側2線=銀座線・外側2線=半蔵門線
  'H:H01':'inner','TQ:TQ03':'outer',        // 中目黒: 日比谷線は内側2・3番線, 東横線は外側1・4番線
  'C:C01':'inner',                          // 代々木上原: 千代田線は内側2・3番線
  'Y:Y06':'inner','F:F06':'outer',          // 小竹向原: 副都心線=外側1・4番線, 有楽町線=内側2・3番線
  'I:I03':'outer',                          // 白金高輪: 外側2線=三田線・内側2線=南北線
  'DT:DT07':'outer','OM:OM15':'inner',      // 二子玉川: 外側1・4番線=田園都市線, 内側2・3番線=大井町線
  'DT:DT10':'outer','OM:OM16':'inner',      // 溝の口: same
  'DT:DT11':'inner',                        // 梶が谷: 1・4番線は通過線, so stopping trains use 2・3
  'OM:OM08':'inner','MG:MG06':'outer',      // 大岡山: 大井町線=内側2線・目黒線=外側2線
  'MG:MG08':'inner','TQ:TQ08':'outer',      // 田園調布: 外側=東横線・内側=目黒線
  'MG:MG10':'inner','TQ:TQ10':'outer',      // 新丸子
  'MG:MG11':'inner','TQ:TQ11':'outer',      // 武蔵小杉: 外側1・4番線=東横線・内側2・3番線=目黒線
  'TQ:TQ12':'outer',                        // 元住吉: 東横線各停は2・5番線 (outer faces of the two islands)
  'MG:MG13':'inner','TQ:TQ13':'outer',      // 日吉: 外側=東横線・内側2・3番線=目黒線
  'J:J01':'inner','JK:JK26':'outer',        // 東京: 山手線4・5番線, 京浜東北線3・6番線
  'J:J04':'inner','JK:JK29':'outer',        // 御徒町: 2・3 / 1・4
  'J:J05':'inner','JK:JK30':'outer',        // 上野: 2・3 / 1・4
  'J:J06':'inner','JK:JK31':'outer',        // 鶯谷: 2・3 / 1・4
  'J:J08':'inner','JK:JK33':'outer',        // 西日暮里: 2・3 / 1・4
  'J:J27':'inner','JK:JK22':'outer',        // 田町: 2・3 / 1・4
  'J:J28':'inner','JK:JK23':'outer',        // 浜松町: 1・2番線=京浜東北線北行・山手線内回り, 3・4=山手線外回り・京浜東北線南行
  'J:J29':'inner','JK:JK24':'outer',        // 新橋: 2・3番線が山手線 (CSV: 推定)
  'J:J30':'inner','JK:JK25':'outer',        // 有楽町: 山手線は内側2線・京浜東北線は外側
  'J:J17':'inner','JB:JB10':'outer',        // 新宿: 山手線14・15番線, 中央・総武線各停13・16番線
  'JS:JS21':'inner','JA:JA12':'outer',      // 池袋: 湘南新宿は2・3番線, 埼京線は1・4番線
  'JA:JA11':'outer',                        // 新宿: 埼京線 1番線南行・4番線北行
  'JC:JC03':'outer','JB:JB18':'inner',      // 御茶ノ水: 快速は外側1・4番線, 各停は内側2・3番線
  'JC:JC06':'inner',                        // 中野: 快速6・7番線 (each sharing an island with the outer track)
  'JH:JH13':'inner','JK:JK13':'outer',      // 東神奈川: 横浜線は内側2・3番線, 京浜東北線1・4番線
  'JK:JK20':'inner',                        // 品川: 4番線は山手線3番線と, 5番線は上野東京ライン6番線と同一島式
  'JK:JK42':'outer',                        // 南浦和: 1番線南行・4番線北行 (2・3番線は折返し線)
  'JW:JW06':'outer','JF:JF33':'inner',      // 佐倉: 総武本線は外側1・4番線, 成田線系は内側2・3番線
  'JT:JT05':'inner',                        // 横浜: 6・7番線が本線 (5・8番線は副本線)
  'JT:JT07':'inner',                        // 大船: 東海道線は2・3番が本線
  'JU:JU16':'inner',                        // 古河: 2下り主本線・3上り主本線
  'JA:JA26':'inner','JD:JD01':'inner',      // 大宮 (地下): 20・21番線が主本線
}

/** Stations whose two directions use different platform forms (単式+島式, or a rebuilt station),
 * with the stop code whose direction gets the side platform: a train heading toward that stop
 * stops at a side platform, the other direction at an island face. */
export const directional:Record<string,string>={
  'M:M15':'M25',    // 霞ケ関: 池袋方面は1976年増設の相対式ホーム, 荻窪方面は旧島式の片側
  'JC:JC14':'JC24', // 東小金井: 下り単式1面1線, 上り島式1面2線
  'JO:JO06':'JO19', // 逗子: 横浜方面行は通常1番線 (単式)
  'JU:JU10':'JU16', // 蓮田: 単式1番線は下り
  'JP:JP19':'JP01', // 深谷: 1番線上り (単式), 2番下り (島式)
}

/** Stations whose island+side survey row still has one form for both directions of this route:
 * the route's two tracks share neither the extra track nor the odd platform. */
export const uniform:Record<string,'island'|'side'>={
  'C:C19':'island',   // 綾瀬: 島式2面3線 for the main line; the 切欠き0番線 is the 北綾瀬 branch
  'S:S05':'side',     // 九段下: 新宿線新宿方面は中央の島式 (半蔵門線と対面), 本八幡方面は外側の相対式
  'J:J18':'side','JB:JB11':'side', // 代々木: 相対式2面+島式1面の3面4線, the island shared between the lines
  'J:J25':'side',     // 品川: 1番線単式, 3番線は京浜東北線4番線と島式 (both on the outside of the 山手線 pair)
  'JU:JU13':'island', // 久喜: 2・3番の主本線は島式, 単式1番線は待避線
}

/** Kept exactly as the course data has them (no survey form, no reverse-direction fix), though the
 * survey row differs or is ambiguous. Through routes still take the borrowed route's own stop. */
export const kept:Record<string,string>={
  'G:G08':'変則相対式: course data already gives the two directions different faces (former island kept by one direction)',
  'G:G11':'1984年に渋谷方面ホーム増設: course data already gives 浅草方面 the old island face and 渋谷方面 the new side platform',
  'C:C20':'単式1面1線 on one track of two: the single-platform drawing (other track walled off) is closer than a side pair',
  'F:F16':'渋谷: hand-built B5 interchange (src/shibuya); which face the through trains use is not in the survey',
  'TQ:TQ01':'渋谷: hand-built B5 interchange (src/shibuya); which face the through trains use is not in the survey',
  'J:J19':'原宿 split: reviewed 2020 rebuild (separate inner/outer platforms) is drawn as side platforms',
  'E:E28':'都庁前: 方面別島式2面4線 on the loop and the branch; course data already differs per visit',
  // 山手線 on the inner pair (side faces), but the course path has a sharp kink just past the platform
  // end in the reverse direction: a side face there would stand 2.7 m (有楽町) / 0.46 m (鶯谷) off the
  // doors. The course data, mirrored island included, stays until the path is fixed.
  'J:J30':'有楽町: reverse-direction path kink beyond the platform end',
  'J:J06':'鶯谷: reverse-direction path kink beyond the platform end',
  // 中央線快速 on the outer pair (island faces), but the measured track spacing (ochanomizu survey)
  // narrows inside the platform: the station shell uses the centre spacing, so an island would
  // stand in the opposite train's envelope at the platform end. Kept until the shell follows it.
  'JC:JC03':'御茶ノ水: measured spacing narrows inside the platform; island would clip',
}

/** Survey row for a stop, if it gives a layout with usable confidence. Through routes read the row
 * of the route they borrow the stop from. */
export function surveyRow(route:string,code:string,name:string):[key:string,row:WikiStop]|undefined{
  for(const r of THROUGH[route]?.map(p=>p[0])??[route]){
    const row=wikiLayouts[`${r}:${code}:${name}`]
    if(row)return row.confidence==='low'?undefined:[`${r}:${code}`,row]
  }
}

export type Form={side:Dir;layout:NonNullable<TrackStop['layout']>}|{layout:'stacked'}
/** The form the survey row asks for, for a train running toward `toward` (+1: increasing stop index). */
export function surveyForm(key:string,row:WikiStop,line:Line,index:number,toward:Dir,src:number):Form|undefined{
  if(key in kept)return
  const island={side:1 as Dir,layout:'island' as const},side={side:-1 as Dir,layout:'side' as const}
  if(key in uniform)return uniform[key]==='island'?island:side
  if(key in directional){
    const target=line.stops.findIndex(s=>s.code===directional[key])
    if(target<0||target===index)return
    return Math.sign(target-index)===toward?side:island
  }
  switch(row.layout){
    case 'side':return side
    case 'island':
      if(pairs[key])return pairs[key]==='inner'?side:island
      // Several islands, and the note does not say which faces this route uses: a model default
      // becomes the island; a hand- or source-matched stop is not contradicted, so it is kept.
      return (row.faces??1)>1&&src!==0?undefined:island
    case 'stacked':return {layout:'stacked'}
    case 'terminal':
      // 頭端式1面2線 is an island with buffer stops; 頭端式2面2線 is a side pair. Others are not drawn.
      if(row.faces===1&&row.tracks===2)return island
      if(row.faces===2&&row.tracks===2)return side
      return
    default:return  // island+side without a known direction, split, other
  }
}

/** Generated courses (scripts/lines/build_lines.py, add_yamanote.py, private-rail/import-routes.py)
 * wrote `side: 1 if reverse else -1`, an island for every reverse-direction stop against the
 * generator's own `layout:'side'`. Use the forward direction's form for a generated stop. */
function canonical(tracks:Tracks,route:string,index:0|1,s:TrackStop):TrackStop{
  if(index===0||s.src!==0)return s
  const forward=tracks[route]?.[0].stops.find(f=>f.i===s.i)
  return forward&&forward.src===0&&forward.side===-s.side?{...s,side:forward.side}:s
}
const FIELDS=['side','layout','width','level','platform'] as const
/** For a through route, the borrowed route's own stop for the same station and travel direction,
 * aligned with tracks[route][index].stops, or undefined when the route is not a through route or
 * the stop sequence does not line up with THROUGH (then nothing is changed). */
export function throughSources(tracks:Tracks,route:string,index:0|1){
  const parts=THROUGH[route]
  if(!parts)return
  const forward:{route:string;index:0|1;stop:TrackStop}[]=[]
  parts.forEach(([r,dataIndex,a,b],k)=>{
    const stops=tracks[r]?.[dataIndex]?.stops
    for(let j=a;j<=b;j++)if(stops?.[j]&&!(k>0&&j===a))forward.push({route:r,index:dataIndex,stop:stops[j]})
  })
  const own=tracks[route][index].stops
  if(forward.length!==own.length)return
  const ordered=index===0?forward:[...forward].reverse()
  const out:{route:string;index:0|1;stop:TrackStop}[]=[]
  for(const [n,f] of ordered.entries()){
    if(f.stop.ground!==own[n].ground)return
    if(index===0){out.push(f);continue}
    const back=(1-f.index) as 0|1,stop=tracks[f.route][back].stops.find(s=>s.i===f.stop.i)
    if(!stop)return
    out.push({route:f.route,index:back,stop})
  }
  return out
}
/** Course stops of one direction with the platform form decided. `relaid` marks a stop whose
 * platform side differs from the course data, so its measured width no longer applies. */
export function layoutStops(line:Line,dir:Dir,tracks:Tracks,stops:TrackStop[]):TrackStop[]{
  const index=(dir>0?0:1) as 0|1
  const sources=throughSources(tracks,line.code,index)
  return stops.map((s,n)=>{
    let base=s
    const from=sources?.[n]
    if(from){
      const own=surveyRow(from.route,line.stops[s.i]?.code??'',line.stops[s.i]?.name??'')
      const c=own&&own[0] in kept?from.stop:canonical(tracks,from.route,from.index,from.stop),copy:TrackStop={...s}
      for(const k of FIELDS)if(c[k]===undefined)delete copy[k];else (copy as any)[k]=c[k]
      base=copy
    }
    const stop=line.stops[s.i]
    const survey=stop&&surveyRow(line.code,stop.code,stop.name)
    if(!from&&!(survey&&survey[0] in kept))base=canonical(tracks,line.code,index,s)
    const form=survey&&surveyForm(survey[0],survey[1],line,s.i,dir,base.src)
    let out=base
    if(form&&'side' in form){
      const twin=base.layout==='twin'&&(survey[1].faces??1)>1
      out={...base,side:form.side,layout:twin?'twin':form.layout}
    }else if(form)out={...base,layout:'stacked'}
    // The width was measured for the source stop's platform side; a different side needs its own.
    if(out.side!==(from?.stop??s).side)out={...out,relaid:true}
    return out
  })
}
