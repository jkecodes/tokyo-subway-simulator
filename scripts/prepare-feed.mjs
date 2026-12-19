// Build-time only. No Node built-ins are imported by the Worker.
// Toei timetables: 東京都交通局・公共交通オープンデータ協議会, CC BY 4.0.
// https://ckan.odpt.org/dataset/r_train_timetable-toei
// Extract the same stop order used by the map, without bundling track geometry.
import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { privateCodes } from '../src/private-rail/catalog.ts'
import { jrCodes, tokyuCodes } from '../src/identity.ts'
import { isThrough } from '../src/through.ts'

const data = new URL('../server/data/', import.meta.url)

/** The routes the Worker serves: every route of rail.json that has an ODPT feed (Toei A I S E, Tokyo Metro and the Mb branch).
 *  JR, Tokyu, private-railway and through-service routes are in rail.json for the game but have no feed, and /api/live walks every
 *  route in stops.json, so they must not be listed here. A new route in rail.json is picked up automatically if it is none of those. */
export const feedStops = map => Object.fromEntries(Object.entries(map)
  .filter(([code]) => !privateCodes.includes(code) && !jrCodes.includes(code) && !tokyuCodes.includes(code) && !isThrough(code))
  .map(([code, line]) => [code, line.stops]))

/** Station-order checks that the Worker's own data depends on; each names the route it is about. */
export function checkFeed(stops, timetable) {
  for (const code of ['A', 'I', 'S', 'E', 'Mb']) if (!stops[code]?.length) throw Error('Route ' + code + ' is missing from rail.json')
  if (stops.E[0].code !== stops.E[28]?.code) throw Error('Oedo line (E) is no longer a loop: stops 0 and 28 must be the same station')
  if (stops.Mb.at(-1).code !== 'M06') throw Error('Marunouchi branch (Mb) must end at M06')
  for (const calendar of ['Weekday', 'SaturdayHoliday']) {
    for (const code of 'AISE') {
      const list = timetable[calendar][code]
      if (!list.length || list.some(t => t.indices.some(i => !stops[code][i]))) {
        throw Error('Timetable incompatible with the station order for ' + code)
      }
    }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fileURLToPath(new URL('file:///' + process.argv[1].replace(/\\/g, '/')))) {
  const map = JSON.parse(readFileSync(new URL('../public/data/rail.json', import.meta.url), 'utf8'))
  const stops = feedStops(map)
  const timetable = JSON.parse(gunzipSync(readFileSync(new URL('toei.json.gz', data))))
  checkFeed(stops, timetable)
  for (const [file, entry] of [['stops.json', stops], ['toei.json', timetable]]) {
    const json = JSON.stringify(entry) + '\n'
    writeFileSync(new URL(file, data), json)
    console.log(file, new TextEncoder().encode(json).byteLength, 'bytes')
  }
}
