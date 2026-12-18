// Follow the public grouped station picker, not the retired one-click test locator.
// Use an actual route/stop ID to disambiguate separately gated complexes with the
// same station name. No internal game state, synthetic clicks or teleports.
import {readFileSync} from 'node:fs'
const rail=JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url)))
export async function boardTestStation(page,code,index,dir=1){
 const stop=rail[code].stops[index]
 if(!stop)throw Error('Unknown test station '+code+','+index)
 const heading=rail[code].stops[index+dir]?dir:-dir
 await page.locator('#query').fill(stop.code)
 await page.locator('#matches button[data-board-stop]').first().click()
 await page.locator('#modal button[data-board-line="'+code+'"]').click()
 await page.locator('#modal button[data-board-route="'+code+'"][data-board-dir="'+heading+'"][data-board-service="local"]').click()
}
