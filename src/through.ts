/** Through-service (直通運転) routes: one train, one route, several railway lines joined end to end.
 *  Each code lists the base lines in running order. Geometry is built by scripts/lines/through.py. */
export const throughRoutes:Record<string,string[]> = {
  FT:['F','TQ'],        // 副都心線 + 東横線 at 渋谷
  ZD:['DT','Z'],        // 田園都市線 + 半蔵門線 at 渋谷
  NM:['MG','N'],        // 目黒線 + 南北線 at 目黒
  IM:['MG','I'],        // 目黒線 + 三田線 at 目黒
  TB:['JB','T','JB'],   // 中央・総武線 + 東西線 at 中野 and 西船橋
  CJ:['C','JL']         // 千代田線 + 常磐線各駅停車 at 綾瀬
}
export const throughCodes = Object.keys(throughRoutes)
export const isThrough = (code:string) => code in throughRoutes
/** The line whose rolling stock, operator and feed a route uses: a branch or through route maps to its first line. */
export const baseCode = (code:string) => code==='Mb' ? 'M' : throughRoutes[code]?.[0] ?? code
