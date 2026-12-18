/** Accept explicit Traditional Chinese language tags, not an unrelated script/locale. */
export function normalizeLocale(tag:string|null|undefined):'ja'|'en'|'zh-Hant'|undefined{
  const [base,...subtags]=(tag??'').replaceAll('_','-').toLowerCase().split('-')
  if(base==='ja'||base==='en')return base
  if(base==='zh'&&!subtags.includes('hans')&&subtags.some(s=>['hant','tw','hk','mo'].includes(s)))return 'zh-Hant'
}
