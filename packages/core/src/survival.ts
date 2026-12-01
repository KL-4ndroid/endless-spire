import { safeInt } from './checkpoint.ts';
export type SurvivalState=Readonly<{cycle:number;frontier:number}>;
const thresholds=[5,10,20,35,50] as const;
/** Tier is derived, not persisted. Economic bonuses are provisional and NOT paid here. */
export function survivalMomentum(state:SurvivalState){
  if(!safeInt(state.cycle,1,Number.MAX_SAFE_INTEGER)||!safeInt(state.frontier,0,50))throw new RangeError('Survival: invalid state');
  const tier=thresholds.filter(n=>state.frontier>=n).length;
  return {count:state.frontier,tier,nextThreshold:thresholds[tier]??null};
}
export function qualifySurvivalClear(state:SurvivalState,floor:number):SurvivalState{
  survivalMomentum(state);
  if(!safeInt(floor,1,50)||floor>state.frontier+1)throw new RangeError('Survival: nonsequential clear');
  return floor>state.frontier?{...state,frontier:floor}:state;
}
