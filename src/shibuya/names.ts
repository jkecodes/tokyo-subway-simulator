import {shibuyaFaces,type ShibuyaFace} from './plan.ts'
const en:Record<string,string>={'押上':'Oshiage','中央林間':'Chuo-rinkan','横浜':'Yokohama','和光市':'Wakoshi'}
/** Direction words are real place names (terminal stations), not line or operator identities. */
export function shibuyaFaceTowards(face:ShibuyaFace,english=false){const t=shibuyaFaces.find(f=>f.id===face)!.towards;return english?en[t]??t:t}
