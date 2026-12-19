import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {bindingsFor,shortcutConflicts} from '../src/controls/bindings.ts'
import {mapCommand} from '../src/map-keys.ts'
import {helpKeys,paletteKey,ticketButtonKeys,ticketNavKeys,fieldKeys,numberForIndex} from '../src/controls/scopes.ts'
const set=(keys,label)=>assert.equal(new Set(keys).size,keys.length,label+' has duplicate keys')
const labelFile=readFileSync(new URL('../src/controls/labels.ts',import.meta.url),'utf8')
test('complete game, modal, ticket and map scopes have distinct active shortcuts',()=>{
 const global=[...helpKeys,paletteKey]
 for(const preset of ['down','up']){
   const rows=bindingsFor(preset);assert.deepEqual(shortcutConflicts(rows),[])
   for(const c of new Set(rows.flatMap(r=>r.contexts)))
     set([...global,...rows.filter(r=>r.contexts.includes(c)).flatMap(r=>r.keys)], c)
   for(const {id} of rows)assert.ok(labelFile.includes("'"+id+"':")||labelFile.includes(id+":"),'missing localized help for '+id)
 }
 set([...global,...fieldKeys,...ticketButtonKeys,...ticketNavKeys,'Escape'],'ticket')
 set([...global,...Array.from({length:1000},(_,i)=>'F2 '+numberForIndex(i)+' Enter')],'dynamic screen')
 assert.deepEqual(global.filter(key=>mapCommand({key})),[],'focused map cannot consume guide keys')
 set([...global,...fieldKeys,'Escape'],'dialog')
})

