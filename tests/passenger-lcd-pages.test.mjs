import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {networkFrom} from '../src/lines.ts';
import {Course} from '../src/course.ts';
import {Simulation} from '../src/simulation.ts';
import {connectionsAt} from '../src/lcd/connections.ts';
import {chooseSlot, displayFamily} from '../src/lcd/presentation.ts';
import {simulationToDualPanel,dualPanelCells} from '../src/lcd/dualPanel.ts';
const data = n => JSON.parse(readFileSync(new URL('../public/data/'+n+'.json',import.meta.url)));
const net=networkFrom(data('rail')), tracks=data('courses');

test('use the actual consist of branches and through services; never relabel an unsupported series',()=>{
  for (const [line,f] of Object.entries({M:'m2000',Mb:'m2000',J:'e235',JK:'e233',JB:'e231',JG:'e131',TB:'e231',ZD:'tokyu',TQ:'tokyu',JJ:'baseline',G:'baseline'}))
    assert.equal(displayFamily(line,net[line].train.series),f,line);
});
test('Marunouchi pair replaces strip during approach; transfers are conditional; 7-second body slots',()=>{
  let pages=t=>chooseSlot('m2000','RUNNING',t,t,true);
  assert.deepEqual([0,6.999,7,14,21].map(t=>[pages(t).left,pages(t).en]),[['strip',false],['strip',false],['strip',true],['transfer',false],['strip',false]]);
  assert.equal(chooseSlot('m2000','RUNNING',14,14,false).left,'strip');
  assert.deepEqual(chooseSlot('m2000','APPROACHING',2,82,true),{left:'platform',right:'door',en:false});
});
for(const dir of [1,-1])test('Marunouchi window starts near current station and reads left to right, direction '+dir,()=>{
  const course=new Course(net.M,dir,tracks), sim=new Simulation(course,{line:net.M,start:course.stations[4].i,dir},'ride');
  const view=simulationToDualPanel(sim,{network:net}),cells=dualPanelCells(view);
  assert.deepEqual(cells.map(c=>c.index),Array.from({length:16},(_,i)=>3+i));
  assert.deepEqual(cells.map(c=>c.left),Array.from({length:16},(_,i)=>i<8));
  assert.ok(view.cars===6);assert.equal(view.doorOpening,sim.doors);
  assert.notEqual(view.stations[3].nameJa,view.stations[4].nameJa);
});
test('short turn does not draw unserved tail and a pass names the actual pass platform',()=>{
  const course=new Course(net.JC,1,tracks),st=course.stations;
  const raw={current:st[0],passing:st[1],target:st[3],final:st[4],calls:[st[0],st[3],st[4]],speed:9,remaining:900,phase:'driving',course};
  const v=simulationToDualPanel(raw);
  assert.equal(v.phase,'PASSING');assert.equal(v.stations[v.focus].code,st[1].stop.code);
  assert.equal(v.stations.at(-1).code,st[4].stop.code);assert.equal(v.doorSide,null);
});
test('displayed network links use nearby namesakes only and never self through services',()=>{
  const line=net.M, ginza=line.stops.find(s=>s.name==='銀座');
  const result=connectionsAt(net,line.code,ginza).map(c=>c.code);
  assert.ok(result.includes('G'));assert.ok(result.includes('H'));assert.ok(!result.includes('M'));
  assert.deepEqual(connectionsAt(net,line.code,{...ginza,x:ginza.x+80000}),[]);
  assert.deepEqual(connectionsAt(net,'M',net.M.stops.find(s=>s.name==='淡路町')).map(c=>c.code).sort(),['C','S']);
});
test('JR screens do not freeze during a static simulation frame',()=>{
  assert.deepEqual([0,11,22,33,44].map(t=>chooseSlot('e235','RUNNING',0,t,false).right),['near','full','door','notice','near']);
  assert.equal(chooseSlot('e235','RUNNING',0,5.5,false).en,true);
  assert.equal(chooseSlot('e233','APPROACHING',0,0,true).right,'door');assert.equal(chooseSlot('e233','APPROACHING',7,7,true).right,'platform');
  assert.equal(chooseSlot('e231','APPROACHING',7,7,false).right,'door');
  assert.equal(chooseSlot('e131','APPROACHING',1,1,true).right,'transfer');
});
test('Tokyu 10.15 s body cuts and near/full/notice sequence honour transfers and independent approach clock',()=>{
  const at=(p,t,transfers)=>chooseSlot('tokyu',p,t,t+1000,transfers);
  assert.deepEqual([0,10.16,20.31,30.46,40.61,50.76].map(t=>at('RUNNING',t,true).right),['near','near','transfer','full','full','notice']);
  assert.equal(at('RUNNING',20.31,false).right,'full');assert.equal(at('APPROACHING',10.14,false).right,'platform');assert.equal(at('APPROACHING',10.15,false).right,'door');
});
