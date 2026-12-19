import assert from 'node:assert/strict'
/** Browser QA only: observe each real wallet crossing without changing its result. */
export async function followFares(page){
 await page.route(/\/src\/fares\/adapter\.ts(\?|$)/,async r=>{const res=await r.fetch();await r.fulfill({response:res,body:await res.text()+`
 const probeCross=virtualWallet.cross.bind(virtualWallet);
 window.__gateLog=[];
 virtualWallet.cross=function(enter,at,medium){const before=this.ic,result=probeCross(enter,at,medium);window.__gateLog.push({enter,station:at.station,line:at.line,ok:result.ok,delta:this.ic-before});return result};
 `})})
}
export async function checkFares(page,expected){const actual=await page.evaluate(()=>window.__gateLog);assert.deepEqual(actual,expected.map(([enter,line,station])=>({enter,line,station,ok:true,delta:0})));console.log('verified actual crossing / balances',actual)}
