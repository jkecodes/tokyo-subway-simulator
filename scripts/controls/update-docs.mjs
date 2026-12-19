import {readFileSync,writeFileSync} from 'node:fs'
import {setLanguage} from '../../src/i18n.ts'
import {directRows,contextName} from '../../src/controls/labels.ts'
import {helpKeys,paletteKey,ticketButtonKeys,fieldKeys,ticketNavKeys} from '../../src/controls/scopes.ts'

const path=new URL('../../docs/controls.md',import.meta.url)
const start='<!-- generated-controls:start -->',end='<!-- generated-controls:end -->'
const escape=x=>String(x).replaceAll('|','\\|')
const langs=['ja','en','zh-Hant']
const rows=['| 按鍵 | 日本語 | English | 繁體中文 | 情境（繁中） |','| --- | --- | --- | --- | --- |']
for(const r of directRows('down')){
  const names=langs.map(lang=>{setLanguage(lang);return directRows('down').find(x=>x.id===r.id).label})
  setLanguage('zh-Hant')
  const alternate=directRows('up').find(x=>x.id===r.id).display
  const context=r.contexts.map(contextName).join('、')
  const key=r.display===alternate?r.display:r.display+'（預設）／'+alternate+'（反轉設定）'
  rows.push('| '+[key,...names,context].map(escape).join(' | ')+' |')
}
const extras=[
  '- 快捷鍵總覽：'+helpKeys.join(' / '),
  '- 可見控制編號：'+paletteKey+' → 編號 → Enter',
  '- 原生控制：'+fieldKeys.join(' / '),
  '- 售票機畫面直接鍵：'+ticketButtonKeys.split('').join(' ')+'（依畫面標籤）',
  '- 售票機焦點移動：'+ticketNavKeys.join(' / '),
]
const old=readFileSync(path,'utf8'),before=old.indexOf(start),after=old.indexOf(end)
if(before<0||after<before)throw new Error('docs/controls.md 缺少按鍵表標記')
const result=old.slice(0,before)+[start,...rows,'',...extras,end].join('\n')+old.slice(after+end.length)
if(process.argv.includes('--check')){
  if(result!==old){console.error('操作表需要更新：node scripts/controls/update-docs.mjs');process.exitCode=1}
}else writeFileSync(path,result)
