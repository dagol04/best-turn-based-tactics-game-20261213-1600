// Sable Banner — the raider AI. Each enemy weighs every tile it can reach and
// every target it could strike from there, using the same forecast the player
// sees, then picks the best trade: damage dealt, kills, terrain held, and how
// much return fire the tile invites.

import { TERRAIN, terrainAt } from './data.js';
import { canHitFrom, forecast, manhattan, reachableTiles } from './board.js';

/** How dangerous a tile is: expected damage the player's living units could deal into it. */
function dangerAt(units, unit, x, y) {
  let danger = 0;
  for (const foe of units) {
    if (foe.team === unit.team || foe.hp <= 0) continue;
    // Can the foe reach a tile from which it hits (x,y) next turn? Cheap check:
    // distance within foe.move + foe.range[1] means the tile is inside the threat bubble.
    const d = manhattan(foe.x, foe.y, x, y);
    if (d <= foe.move + foe.range[1]) {
      danger += Math.max(1, foe.atk - unit.def) * 0.55;
    }
  }
  return danger;
}

/**
 * Decide one enemy's turn.
 * Returns { path, target|null } — path is the tile-by-tile route to walk
 * (first entry is the current tile), target the unit to attack afterwards.
 */
export function planEnemyTurn(units, unit, round) {
  const foes = units.filter((u) => u.team !== unit.team && u.hp > 0);
  if (foes.length === 0) return { path: [{ x: unit.x, y: unit.y }], target: null };
  const reach = reachableTiles(units, unit);
  const isWarlord = unit.cls === 'warlord';
  // Vex holds his fort ground until round 3 or until he is wounded — then he hunts.
  const warlordHolds = isWarlord && round < 3 && unit.hp >= unit.maxHp;

  let best = null;
  for (const tile of reach.values()) {
    const terrain = TERRAIN[terrainAt(tile.x, tile.y)];
    const groundBonus = terrain.defence * 1.6 + terrain.evade * 0.05 + (terrain.heal ? 2 : 0);
    const danger = dangerAt(units, unit, tile.x, tile.y);
    for (const foe of foes) {
      if (!canHitFrom(unit, tile.x, tile.y, foe)) continue;
      if (warlordHolds && manhattan(tile.x, tile.y, unit.homeX, unit.homeY) > 1) continue;
      const f = forecast(units, unit, foe, tile.x, tile.y);
      let score = f.expected * 2.2 + groundBonus - danger * 0.8;
      if (f.kills) score += 26;                       // finishing a unit is priceless
      if (foe.isHero) score += 7;                     // raiders smell the banner
      if (foe.hp <= foe.maxHp * 0.35) score += 5;     // press the wounded
      if (f.counter) score -= f.counter.damage * (f.counter.hitChance / 100) * 1.5;
      if (unit.range[1] >= 2) score += manhattan(tile.x, tile.y, foe.x, foe.y) * 0.7; // shooters keep distance
      score -= tile.cost * 0.15;
      if (!best || score > best.score) best = { score, path: tile.path, target: foe };
    }
  }
  if (best) return { path: best.path, target: best.target };

  // No attack available: advance on the nearest foe, preferring good ground
  // and (for shooters) a tile they can shoot from next turn.
  let advance = null;
  for (const tile of reach.values()) {
    if (warlordHolds && manhattan(tile.x, tile.y, unit.homeX, unit.homeY) > 1) continue;
    const nearest = Math.min(...foes.map((f) => manhattan(tile.x, tile.y, f.x, f.y)));
    const terrain = TERRAIN[terrainAt(tile.x, tile.y)];
    let score = -nearest * 3 + terrain.defence * 1.4 + terrain.evade * 0.04;
    if (unit.range[1] >= 2 && nearest >= unit.range[0] && nearest <= unit.range[1] + 1) score += 4;
    if (unit.hp <= unit.maxHp * 0.3) score -= dangerAt(units, unit, tile.x, tile.y) * 1.2; // wounded fall back
    if (!advance || score > advance.score) advance = { score, path: tile.path };
  }
  return { path: advance?.path ?? [{ x: unit.x, y: unit.y }], target: null };
}
