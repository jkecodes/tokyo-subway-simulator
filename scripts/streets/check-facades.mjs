// QA-only dev server: render the published parent's corridor and the new one
// against the SAME loaded scene, actual cameras, time, source rows and lighting.
import {createServer} from 'vite'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
// A downscaled material override would not be evidence of the actual shipped look.
if(process.env.LOW_TEXTURE_DIR)throw Error('Facade QA requires original project materials; unset LOW_TEXTURE_DIR')
const baseline=execFileSync('git',['show','c8a24a830f1060f4bae84efa14b67b3729f27c93:src/streets/corridor.ts'],{encoding:'utf8'})
const id=resolve('src/streets/qa-previous-corridor.ts'),port=Number(process.env.PORT||5521)
const server=await createServer({configFile:false,server:{host:'127.0.0.1',port,strictPort:true},
 plugins:[{name:'baseline-for-pixel-comparison',enforce:'pre',resolveId(s){if(s.endsWith('/qa-previous-corridor.ts'))return id},load(src){if(src===id)return baseline}}]})
await server.listen()
process.env.PORT=String(port);process.env.FACADE_COMPARE='1'
try{await import('./check-ride.mjs')}finally{await server.close()}
