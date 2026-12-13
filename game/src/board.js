// Sable Banner — board maths: movement reach (Dijkstra over terrain costs),
// attack ranges, and the combat forecast both sides fight by.

import { COLS, ROWS, TERRAIN, terrainAt } from './data.js';

export const key = (x, y) => `${x},${y}`;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Living unit standing on a tile, or null. */
export function unitAt(units, x, y) {
  return units.find((u) => u.hp > 0 && u.x === x && u.y === y) ?? null;
}

/**
 * Every tile `unit` can end its move on this turn.
 * Dijkstra over terrain costs; enemies block passage, allies may be passed
 * through but not stopped on. Returns a Map key -> {x, y, cost, path:[{x,y}...]}.
 */
export function reachableTiles(units, unit) {
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(key(unit.x, unit.y), start);
  const frontier = [start];
  while (frontier.length > 0) {
    frontier.sort((a, b) => a.cost - b.cost);
    const node = frontier.shift();
    if (node.cost > (best.get(key(node.x, node.y))?.cost ?? Infinity)) continue;
    for (const [dx, dy] of DIRS) {
      const nx = node.x + dx;
      const ny = node.y + dy;
      if (!inBoard(nx, ny)) continue;
      const step = TERRAIN[terrainAt(nx, ny)].moveCost;
      if (!Number.isFinite(step)) continue;
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant.team !== unit.team) continue; // cannot pass an enemy
      const cost = node.cost + step;
      if (cost > unit.move) continue;
      const known = best.get(key(nx, ny));
      if (known && known.cost <= cost) continue;
      const entry = { x: nx, y: ny, cost, path: [...node.path, { x: nx, y: ny }] };
      best.set(key(nx, ny), entry);
      frontier.push(entry);
    }
  }
  // Tiles occupied by allies are pass-through only; the unit's own tile stays (stay put).
  for (const [k, tile] of [...best]) {
    const occupant = unitAt(units, tile.x, tile.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

/** Effective [min, max] attack range from a tile — hills extend bows and magic. */
export function rangeFrom(unit, x, y) {
  const [min, max] = unit.range;
  const bonus = max >= 2 ? (TERRAIN[terrainAt(x, y)].rangeBonus ?? 0) : 0;
  return [min, max + bonus];
}

export function canHitFrom(unit, fromX, fromY, target) {
  const [min, max] = rangeFrom(unit, fromX, fromY);
  const d = manhattan(fromX, fromY, target.x, target.y);
  return d >= min && d <= max;
}

/** Tiles inside a [min,max] Manhattan ring around a point (for overlays). */
export function ringTiles(cx, cy, min, max) {
  const tiles = [];
  for (let x = cx - max; x <= cx + max; x++) {
    for (let y = cy - max; y <= cy + max; y++) {
      if (!inBoard(x, y)) continue;
      const d = manhattan(cx, cy, x, y);
      if (d >= min && d <= max) tiles.push({ x, y });
    }
  }
  return tiles;
}

/**
 * The combat forecast for `attacker` striking `defender` from (fromX, fromY).
 * One source of truth: the preview panel, the AI and the actual dice all read this.
 * opts: damageBonus (charge / ability), damageScale (arc / volley), movedTiles.
 */
export function forecast(units, attacker, defender, fromX, fromY, opts = {}) {
  const atkTerrain = TERRAIN[terrainAt(fromX, fromY)];
  const defTerrain = TERRAIN[terrainAt(defender.x, defender.y)];
  const brace = defender.braced ? 4 : 0;
  let damage = attacker.atk + (opts.damageBonus ?? 0)
    - defender.def - defTerrain.defence - brace;
  if (opts.damageScale) damage = Math.round(damage * opts.damageScale);
  damage = Math.max(1, damage);
  const hitChance = clamp(
    attacker.accuracy + (atkTerrain.accuracyBonus ?? 0) - defTerrain.evade,
    35, 99,
  );
  const critChance = 10;
  const expected = (hitChance / 100) * damage * (1 + critChance / 200);
  const kills = damage >= defender.hp;
  // Counterattack: defender survives the expected blow and attacker is in its range.
  let counter = null;
  if (!opts.noCounter && defender.hp > damage && canHitFrom(defender, defender.x, defender.y, { x: fromX, y: fromY })) {
    const back = forecast(units, defender, attacker, defender.x, defender.y, { noCounter: true });
    counter = { damage: back.damage, hitChance: back.hitChance, kills: back.damage >= attacker.hp };
  }
  return {
    damage, hitChance, critChance, expected, kills, counter,
    defTerrainName: defTerrain.name,
    defTerrainDefence: defTerrain.defence,
    defTerrainEvade: defTerrain.evade,
    braced: brace > 0,
  };
}

export function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

/** Deterministic seeded RNG so a battle replays the same way from the same seed. */
export function makeRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
