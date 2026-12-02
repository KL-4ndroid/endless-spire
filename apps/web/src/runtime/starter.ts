import { compileBuild } from '../../../../packages/core/src/build.ts';
import { createStarterTalentTree } from '../../../../packages/core/src/talent-content.ts';
import { starterEquipmentCatalog } from '../../../../packages/core/src/equipment.ts';
import { expandedGems } from '../../../../packages/core/src/gems.ts';
import type { EquipmentState } from '../../../../packages/core/src/equipment.ts';
/** Provisional, non-persistent starter; never override compiled combat outputs. */
export function starterBuild() {
  const tree = createStarterTalentTree();
  const gems = [{id:'g0',definitionId:'piercing-shot',level:1,xp:0,quality:0}];
  const equipment: EquipmentState = {items:[{id:'w',baseId:'storm-wand',itemLevel:1,rarity:'normal',affixes:[],graph:{itemId:'w',sockets:[{id:'s0',color:'white',gemId:'g0'}],links:[]}}],bag:[],equipped:{weapon:'w'}};
  return compileBuild({tree,talents:tree.empty(),budget:{level:1,earned:0},catalog:starterEquipmentCatalog(),definitions:expandedGems(),gems,equipment,bagCapacity:4,base:{maxLife:100,maxMana:100,armor:0,maxShield:0,lifeRegen:1,manaRegen:3,moveSpeed:100,critChance:0,critMultiplier:1.5}});
}
