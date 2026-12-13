// Sable Banner — static game data: terrain, unit classes, the Riverford map and both rosters.
// Everything here is original to this game: names, numbers and the map were invented for it.

export const COLS = 12;
export const ROWS = 9;
export const TILE = 72;

// Terrain: moveCost = movement points to enter (Infinity = impassable),
// defence = flat damage reduction, evade = hit-chance penalty for attackers,
// heal = HP restored at the start of a round, rangeBonus for bows/magic on high ground.
export const TERRAIN = {
  plain:   { name: 'Meadow',  glyph: '.', moveCost: 1,        defence: 0, evade: 0,  heal: 0 },
  forest:  { name: 'Forest',  glyph: 'F', moveCost: 2,        defence: 2, evade: 15, heal: 0 },
  hill:    { name: 'Hill',    glyph: 'H', moveCost: 2,        defence: 1, evade: 10, heal: 0, rangeBonus: 1, accuracyBonus: 10 },
  river:   { name: 'River',   glyph: '~', moveCost: Infinity, defence: 0, evade: 0,  heal: 0 },
  bridge:  { name: 'Bridge',  glyph: '=', moveCost: 1,        defence: 0, evade: 0,  heal: 0 },
  village: { name: 'Village', glyph: 'V', moveCost: 1,        defence: 2, evade: 10, heal: 4 },
  fort:    { name: 'Fort',    glyph: 'K', moveCost: 1,        defence: 3, evade: 20, heal: 4 },
};

const GLYPH_TO_TERRAIN = Object.fromEntries(
  Object.entries(TERRAIN).map(([key, t]) => [t.glyph, key]),
);

// The Riverford: a river splits the map, one bridge crosses it. Villages west, Vex's fort east.
export const MAP_ROWS = [
  '..F....~..H.',
  '.F...H.~.F..',
  '....F..~...F',
  '..V....~.H..',
  '.....F.=.F.K',
  '.H.....~..V.',
  '...F.F.~.F..',
  '..F....~...H',
  '.V..H..~.F..',
];

export function terrainAt(x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return 'river';
  return GLYPH_TO_TERRAIN[MAP_ROWS[y][x]] ?? 'plain';
}

// Unit classes. range = [min, max] Manhattan distance for the basic attack.
// ability describes the special order each class can give instead of attacking.
export const CLASSES = {
  bladewarden: {
    label: 'Bladewarden', glyph: 'B', hp: 30, atk: 11, def: 4, move: 5, speed: 7,
    range: [1, 1], accuracy: 92, weapon: 'ember keris',
    ability: {
      id: 'ember-arc', name: 'Ember Arc', cooldown: 3, target: 'adjacent-enemies',
      text: 'Strike every adjacent enemy for 70% damage.',
    },
    blurb: 'Captain of the banner. Balanced, brave, and the one who must not fall.',
  },
  spear: {
    label: 'Spearbearer', glyph: 'S', hp: 34, atk: 10, def: 6, move: 4, speed: 5,
    range: [1, 1], accuracy: 90, weapon: 'long tombak spear',
    ability: {
      id: 'brace', name: 'Brace Wall', cooldown: 2, target: 'self',
      text: '+4 defence until this unit acts again. Hold the bridge with it.',
    },
    blurb: 'A wall with a spear. Slow, nearly immovable, made to hold chokepoints.',
  },
  archer: {
    label: 'Longbow', glyph: 'A', hp: 22, atk: 10, def: 2, move: 5, speed: 8,
    range: [2, 3], accuracy: 88, weapon: 'riverwood longbow',
    ability: {
      id: 'rain', name: 'Rain of Arrows', cooldown: 3, target: 'tile',
      text: 'Volley a tile 2–4 away: that tile and its neighbours take 60% damage.',
    },
    blurb: 'Kills from three tiles away — but cannot counterattack up close.',
  },
  tidecaller: {
    label: 'Tidecaller', glyph: 'T', hp: 24, atk: 9, def: 3, move: 5, speed: 6,
    range: [1, 2], accuracy: 90, weapon: 'tideglass staff',
    ability: {
      id: 'mend', name: 'Mending Tide', cooldown: 2, target: 'ally', range: [0, 3],
      text: 'Restore 13 HP to an ally within 3 tiles (or herself).',
    },
    blurb: 'River-magic that mends wounds — or boils the water under a raider.',
  },
  rider: {
    label: 'Banner Rider', glyph: 'R', hp: 28, atk: 10, def: 3, move: 7, speed: 9,
    range: [1, 1], accuracy: 90, weapon: 'sable lance',
    ability: {
      id: 'shatter', name: 'Shatter Charge', cooldown: 3, target: 'enemy',
      text: 'A lance strike at +6 damage. Stacks with the charge bonus.',
    },
    blurb: 'Fastest on the field. +4 damage after moving 3+ tiles in one turn.',
  },
  raider: {
    label: 'Ash Raider', glyph: 'r', hp: 24, atk: 8, def: 3, move: 5, speed: 7,
    range: [1, 1], accuracy: 86, weapon: 'notched axe',
    ability: null, blurb: 'Vex\'s foot-soldiers. They rush the bridge in a mob.',
  },
  crossbow: {
    label: 'Crossbowman', glyph: 'c', hp: 20, atk: 9, def: 2, move: 4, speed: 6,
    range: [2, 3], accuracy: 85, weapon: 'heavy crossbow',
    ability: null, blurb: 'Shoots over the river from the far bank.',
  },
  brute: {
    label: 'Cinder Brute', glyph: 'u', hp: 36, atk: 11, def: 5, move: 4, speed: 4,
    range: [1, 1], accuracy: 82, weapon: 'slag maul',
    ability: null, blurb: 'Slow as a landslide and nearly as hard to stop.',
  },
  hexer: {
    label: 'Ash Hexer', glyph: 'h', hp: 21, atk: 10, def: 2, move: 5, speed: 5,
    range: [1, 2], accuracy: 87, weapon: 'cinder hex',
    ability: null, blurb: 'Burns banners and the people carrying them.',
  },
  warlord: {
    label: 'Warlord', glyph: 'W', hp: 34, atk: 12, def: 5, move: 5, speed: 6,
    range: [1, 1], accuracy: 90, weapon: 'blackened greatsword',
    ability: null, blurb: 'Vex himself. He holds the fort until the fight comes to him.',
  },
};

// Starting rosters: [class, name, x, y]. Sari the bladewarden is the hero.
export const PLAYER_ROSTER = [
  ['rider', 'Bima', 3, 5],
  ['archer', 'Laras', 1, 5],
  ['bladewarden', 'Sari', 2, 4],
  ['tidecaller', 'Nara', 1, 3],
  ['spear', 'Jaka', 2, 3],
  ['spear', 'Wulan', 2, 6],
];

export const ENEMY_ROSTER = [
  ['raider', 'Raider Kett', 8, 4],
  ['raider', 'Raider Moss', 8, 5],
  ['crossbow', 'Crossbow Ivo', 10, 2],
  ['warlord', 'Warlord Vex', 10, 4],
  ['hexer', 'Hexer Sable', 10, 6],
  ['brute', 'Brute Gor', 9, 3],
  ['raider', 'Raider Fen', 9, 6],
];

// Difficulty scales the enemy company only; the player's numbers never change.
export const DIFFICULTIES = {
  story:    { label: 'Story',    enemyHp: 0.8,  enemyAtk: -2 },
  standard: { label: 'Standard', enemyHp: 1.0,  enemyAtk: 0 },
  hard:     { label: 'Hard',     enemyHp: 1.2,  enemyAtk: 2 },
};
