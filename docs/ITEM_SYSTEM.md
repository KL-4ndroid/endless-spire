# Equipment and loot
Nine slots: weapon, offhand, helmet, chest, gloves, boots, amulet, ring1, ring2. Two-hand weapon disables offhand; atomic unequip if inventory capacity sufficient. Base type, itemLevel, rarity, affix instances, sockets graph, unique effect, stable item instance ID. Sockets on weapons/armor; jewelry normally no sockets in V0. V0 max group 4, V1 max 6.
Rarity: normal (0 affix), magic (1–2), rare (3–6), legendary (fixed special effects + optional ranges); mythic reserved. Prefix/suffix tiers, ilvl eligibility, weights, exclusive groups and caps must be validated. Original names and effects.
## Loot
Seeded weighted tables keyed by floor/monster tier. Drop gems, equipment, currency, XP. Collect automatically at floor clear or on explicit pickup; committed rewards durable immediately and exactly once. Inventory overflow goes to persistent overflow stash, not silently destroyed. Uncollected drops on death may expire. No mandatory repeated low-floor farming: capped low-level XP and ilvl, first clear rewards once. Track per-floor reward IDs to prevent duplication after reload.
## Crafting proposal
Socket count, recolor, relink, affix reroll/add, quality and salvage. Costs displayed; random crafts seeded, deterministic guaranteed link option/pity after balance validation. Crafting only safe phase; costs+result atomic; socket changes preserve gem instances in stash. No real money.
## Tests
Weight boundaries, seeded distributions, item level gating, unique limits, slot constraints, link graph validity, conservation of gems/currency, inventory overflow.
