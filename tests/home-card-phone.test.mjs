import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
// QA (390x844, English): "Toshin Rapid Railway" was cut to "Toshin Rapic" and the line status
// showed only its dot. Text-level check only; no browser rendering is claimed here.
const css=readFileSync(new URL('../src/language.css',import.meta.url),'utf8')
const block=q=>{const i=css.indexOf('@media (max-width:'+q+'px){');assert.ok(i>=0,q);return css.slice(i,css.indexOf('\n}',i))}
test('phone English card wraps the operator name and keeps a short status word',()=>{
 const phone=block(435)
 assert.match(phone,/\.operator-text\{white-space:normal;[^}]*-webkit-line-clamp:2/)
 assert.match(phone,/#line-status \.status[^{]*\{font-size:9px/)
 assert.doesNotMatch(phone,/#line-status \.status\{font-size:0/)
 assert.match(block(352),/#line-status \.status[^{]*\{font-size:0/,'only the narrowest phones fall back to the dot')
 assert.match(readFileSync(new URL('../src/ui.ts',import.meta.url),'utf8'),/<span class=\\?"operator-text\\?">/)
})
