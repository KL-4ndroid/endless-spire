# Skill gems and links
## Data
GemDefinition: stable id, kind(active/support), color(red/green/blue/purple/white), tags, level curve, level/attribute requirements, compatible tags/conditions, effects/modifiers. GemInstance: id, definitionId, level, XP, quality. Separate item and instance IDs. White socket fits all; white gem fits any (provisional). Match otherwise.
Socket graph: nodes with id/color/gemInstanceId, undirected edges; connected components define link groups. Each active receives only compatible supports in same group. Same support definition does not stack; highest level wins with stable tie break. Separate actives in a component both receive compatible supports. Trigger support targeting requires explicit target skill and cooldown; report invalid target; no implicit free casting.
## Initial content target
Actives: heavy strike, ground slam, piercing shot, poison darts, fire orb, frost nova, chain lightning, summon wisp (original working names).
Supports: added physical/fire/cold/lightning, rapid cast, rapid attack, extra projectile, pierce, chain, area, concentrated effect, crit chance, crit damage, ailment chance, life leech, on-crit trigger. 8+16 target; implementation may begin with 2+3.
## UI
Show socket color/link groups, compatibility errors, exact before/after stats and resource cost. Swap/remove free in safe phase; no loss on removal. Invalid socket request atomic/no mutation. Acquired gems persistent; no duplicate equip of same instance. Level gains and quality require documented rule.
## Acceptance
Disconnected supports do nothing; incompatible tag/color rejected or explicitly inactive; support duplicate rule and multi-active groups tested; weapon swap preserves gems by moving to inventory or refuses if full.
