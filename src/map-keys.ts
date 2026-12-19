type MapKey=Pick<KeyboardEvent,'key'|'altKey'|'ctrlKey'|'metaKey'|'isComposing'>
/** Shared viewport keymap; only a focused canvas installs the dispatcher. */
export function mapCommand(e:MapKey):
  {type:'pan',x:number,y:number}|{type:'zoom',inward:boolean}|{type:'cycle',step:-1|1}|{type:'fit'|'pick'|'clear'}|undefined{
  if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
  switch(e.key){
    case 'ArrowUp':return {type:'pan',x:0,y:-1}
    case 'ArrowDown':return {type:'pan',x:0,y:1}
    case 'ArrowLeft':return {type:'pan',x:-1,y:0}
    case 'ArrowRight':return {type:'pan',x:1,y:0}
    case '+':case '=':return {type:'zoom',inward:true}
    case '-':return {type:'zoom',inward:false}
    case '[':return {type:'cycle',step:-1}
    case ']':return {type:'cycle',step:1}
    case 'Home':return {type:'fit'}
    case 'Enter':return {type:'pick'}
    case 'Delete':return {type:'clear'}
  }
}
