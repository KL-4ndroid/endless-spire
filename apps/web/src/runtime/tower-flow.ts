import { generateTowerFloor,encounterSeed,TOWER_FLOORS } from '../../../../packages/core/src/tower.ts';
import type { CoreAdapter,TowerView } from '../core/adapter.ts';
export { TOWER_FLOORS };
export type TowerAction='advance'|'restart';
export function towerActions(s:TowerView){
  return {start:s.phase==='preparation',advance:s.phase==='floor-cleared',restart:s.phase==='defeated'||s.phase==='completed'};
}
/** Core alone validates phase and determines destination and retained records. */
export function transition(adapter:CoreAdapter,action:TowerAction):TowerView|null{
  const s=adapter.snapshot(),allowed=towerActions(s);
  if(action==='advance')return allowed.advance?adapter.advance():null;
  return allowed.restart?adapter.restart(s.runSeed):null;
}
export function floorInfo(s:Pick<TowerView,'runSeed'|'floor'|'replay'|'replaySerial'>){
  const f=generateTowerFloor(encounterSeed(s.runSeed,s.replay?s.replaySerial:0),s.floor);
  return {kind:f.kind,total:f.total};
}
export function towerSummary(s:TowerView){
  const progress=s.arena?.waveProgress;
  return {floor:s.floor,runNumber:s.runNumber,highest:s.highestCleared,ownedKills:s.ownedKills,defeated:progress?.defeated??0,total:progress?.total??null,tick:s.arena?.tick??0,phase:s.phase};
}
