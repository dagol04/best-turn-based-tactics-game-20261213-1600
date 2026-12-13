// Sable Banner — Ashes of the Riverford.
// A complete turn-based tactics battle: initiative order, terrain that changes
// the plan, five player classes with abilities, a raider AI, damage previews
// with counterattacks, and a map that ends in victory or defeat.

import {
  CLASSES, COLS, DIFFICULTIES, ENEMY_ROSTER, PLAYER_ROSTER, ROWS, TERRAIN, TILE, terrainAt,
} from './data.js';
import {
  canHitFrom, forecast, key, makeRng, manhattan, reachableTiles, ringTiles, unitAt,
} from './board.js';
import { planEnemyTurn } from './ai.js';
import { drawBoard, tileCenter } from './render.js';
import { isMuted, setMuted, sfx, wakeAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const canvas = $('board');
const ctx = canvas.getContext('2d');

const game = {
  units: [], queue: [], queueIndex: 0, active: null,
  phase: 'title', phaseBeforeAbility: 'act', round: 1,
  reach: null, targetTiles: [], targetKind: 'enemy',
  hover: null, cursor: { x: 2, y: 4 }, keyboardMode: false,
  floaters: [], particles: [], projectiles: [],
  movedTiles: 0, undoFrom: null, busy: false,
  difficulty: 'standard', battleId: 0, started: false,
  stats: { dealt: 0, taken: 0, kills: 0, fallen: 0 },
  rng: makeRng(20261214),
};
window.__sable = game; // lets a tester read the board state; the game needs no console

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const living = (team) => game.units.filter((u) => u.hp > 0 && (!team || u.team === team));
const hero = () => game.units.find((u) => u.isHero);

// ---------------------------------------------------------------- setup

function makeUnit([cls, name, x, y], team, id) {
  const base = CLASSES[cls];
  const diff = DIFFICULTIES[game.difficulty];
  const hpScale = team === 'enemy' ? diff.enemyHp : 1;
  const maxHp = Math.round(base.hp * hpScale);
  const c = tileCenter(x, y);
  return {
    id, cls, name, team, x, y, px: c.px, py: c.py, homeX: x, homeY: y,
    hp: maxHp, maxHp,
    atk: base.atk + (team === 'enemy' ? diff.enemyAtk : 0),
    def: base.def, move: base.move, speed: base.speed,
    range: base.range, accuracy: base.accuracy, ability: base.ability,
    cooldownLeft: 0, braced: false, acted: false,
    isHero: cls === 'bladewarden',
    facing: team === 'player' ? 1 : -1,
    bobSeed: id * 1.37, flashUntil: 0, deathAt: 0,
  };
}

function newBattle() {
  game.battleId++;
  game.units = [
    ...PLAYER_ROSTER.map((r, i) => makeUnit(r, 'player', i)),
    ...ENEMY_ROSTER.map((r, i) => makeUnit(r, 'enemy', 100 + i)),
  ];
  game.round = 1;
  game.queue = [];
  game.queueIndex = 0;
  game.active = null;
  game.phase = 'title';
  game.started = false;
  game.busy = false;
  game.floaters = [];
  game.particles = [];
  game.projectiles = [];
  game.stats = { dealt: 0, taken: 0, kills: 0, fallen: 0 };
  game.rng = makeRng(20261214);
  $('battle-log').innerHTML = '';
  log('Warlord Vex holds the far bank. Captain Sari raises the sable banner.');
  log('Objective: defeat every raider. If Sari falls, the banner falls with her.');
  $('end-screen').classList.add('hidden');
  updateHud();
  updateQueue();
  showUnitCard(hero());
  setBanner('Sable Banner');
  setHint('Choose a difficulty and raise the banner.');
}

function beginBattle() {
  wakeAudio();
  $('title-screen').classList.add('hidden');
  $('help-screen').classList.add('hidden');
  game.started = true;
  startRound(true);
}

function buildQueue() {
  game.queue = living().sort((a, b) =>
    b.speed - a.speed
    || (a.team === b.team ? a.name.localeCompare(b.name) : a.team === 'player' ? -1 : 1));
  game.queueIndex = 0;
}

function startRound(first = false) {
  if (!first) {
    for (const unit of living()) {
      const heal = TERRAIN[terrainAt(unit.x, unit.y)].heal;
      if (heal > 0 && unit.hp < unit.maxHp) {
        const amount = Math.min(heal, unit.maxHp - unit.hp);
        unit.hp += amount;
        addFloater(unit, `+${amount}`, '#2e9e6b');
        log(`${unit.name} rests in the ${TERRAIN[terrainAt(unit.x, unit.y)].name.toLowerCase()} and recovers ${amount} HP.`);
      }
      if (unit.cooldownLeft > 0) unit.cooldownLeft--;
    }
    log(`— Round ${game.round} —`);
  }
  for (const unit of game.units) unit.acted = false;
  buildQueue();
  updateHud();
  nextTurn();
}

// ---------------------------------------------------------------- turn flow

function nextTurn() {
  if (checkEnd()) return;
  while (game.queueIndex < game.queue.length) {
    const unit = game.queue[game.queueIndex];
    if (unit.hp > 0 && !unit.acted) break;
    game.queueIndex++;
  }
  if (game.queueIndex >= game.queue.length) {
    game.round++;
    startRound();
    return;
  }
  const unit = game.queue[game.queueIndex];
  game.active = unit;
  game.movedTiles = 0;
  game.undoFrom = null;
  game.targetTiles = [];
  unit.braced = false; // Brace Wall lasts until the unit acts again
  game.cursor = { x: unit.x, y: unit.y };
  showUnitCard(unit);
  clearPreview();
  updateQueue();
  updateHud();
  if (unit.team === 'enemy') {
    game.phase = 'enemy';
    setBanner(`Enemy turn — ${unit.name}`, true);
    setHint('The raiders are moving…');
    sfx.enemyTurn();
    const id = game.battleId;
    setTimeout(() => { if (id === game.battleId) runEnemyTurn(unit); }, 620);
  } else {
    game.phase = 'move';
    game.reach = reachableTiles(game.units, unit);
    setBanner(`Your move — ${unit.name} the ${CLASSES[unit.cls].label}`);
    setHint(`Click a blue tile to move ${unit.name} (move ${unit.move}), or click ${unit.name} to stay. Then attack, use an ability, or Wait.`);
    sfx.turn();
  }
  updateButtons();
}

function endActiveTurn() {
  if (game.active) game.active.acted = true;
  game.queueIndex++;
  game.reach = null;
  game.targetTiles = [];
  updateQueue();
  if (!checkEnd()) nextTurn();
}

function checkEnd() {
  if (!game.started || game.phase === 'over') return game.phase === 'over';
  const enemiesLeft = living('enemy').length;
  const playersLeft = living('player').length;
  if (enemiesLeft > 0 && playersLeft > 0 && hero().hp > 0) return false;
  game.phase = 'over';
  game.reach = null;
  game.targetTiles = [];
  const won = enemiesLeft === 0 && hero().hp > 0;
  setBanner(won ? 'Victory — the ford is free' : 'Defeat — the banner has fallen', !won);
  $('end-eyebrow').textContent = won ? 'VICTORY' : 'DEFEAT';
  $('end-title').textContent = won ? 'The ford is free' : 'The banner has fallen';
  $('end-text').textContent = won
    ? `In ${game.round} rounds, Sari's company broke Warlord Vex and his raiders. `
      + 'The villages rebuild, the bridge is held, and the sable banner flies over the Riverford again.'
    : hero().hp <= 0
      ? 'Sari fell on the field, and with her the banner. The raiders keep the ford — this time. '
        + 'Hold the bridge with spears, shoot from the hills, and keep Nara close enough to mend her.'
      : 'The company was beaten back from the river. Use the forest and hills for cover, '
        + 'focus fire to finish wounded raiders, and never let a rider charge alone.';
  $('end-stats').innerHTML = [
    [game.round, 'rounds'],
    [game.stats.kills, 'raiders defeated'],
    [game.stats.dealt, 'damage dealt'],
    [`${living('player').length} / ${PLAYER_ROSTER.length}`, 'companions standing'],
  ].map(([v, label]) => `<div><b>${v}</b><span>${label}</span></div>`).join('');
  setTimeout(() => $('end-screen').classList.remove('hidden'), 900);
  if (won) sfx.victory(); else sfx.defeat();
  updateButtons();
  return true;
}

// ---------------------------------------------------------------- movement

async function animatePath(unit, path, battleId) {
  if (path.length <= 1) return;
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = tileCenter(path[i - 1].x, path[i - 1].y);
    const to = tileCenter(path[i].x, path[i].y);
    if (to.px !== from.px) unit.facing = to.px > from.px ? 1 : -1;
    const t0 = performance.now();
    const dur = 135;
    await new Promise((resolve) => {
      const step = (now) => {
        if (battleId !== game.battleId) return resolve();
        const t = Math.min(1, (now - t0) / dur);
        unit.px = from.px + (to.px - from.px) * t;
        unit.py = from.py + (to.py - from.py) * t - Math.sin(t * Math.PI) * 5;
        if (t < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
    unit.x = path[i].x;
    unit.y = path[i].y;
    sfx.step();
  }
  const end = tileCenter(unit.x, unit.y);
  unit.px = end.px;
  unit.py = end.py;
}

async function playerMoveTo(tile) {
  const unit = game.active;
  game.busy = true;
  game.undoFrom = { x: unit.x, y: unit.y };
  game.movedTiles = tile.path.length - 1;
  game.phase = 'anim';
  game.reach = null;
  updateButtons();
  await animatePath(unit, tile.path, game.battleId);
  game.busy = false;
  game.phase = 'act';
  refreshTargets();
  const charge = chargeBonus(unit);
  setHint(game.targetTiles.length > 0
    ? `${unit.name} can strike ${game.targetTiles.length} ${game.targetTiles.length === 1 ? 'enemy' : 'enemies'}`
      + `${charge ? ` — charge bonus +${charge} damage!` : '.'} Click a red enemy, use an ability, or Wait.`
    : `No enemy in ${unit.name}'s range (${unit.range[0]}–${unit.range[1]}). Use an ability or Wait — or undo the move.`);
  showUnitCard(unit);
  updateButtons();
}

function refreshTargets() {
  const unit = game.active;
  game.targetKind = 'enemy';
  game.targetTiles = living('enemy')
    .filter((e) => canHitFrom(unit, unit.x, unit.y, e))
    .map((e) => ({ x: e.x, y: e.y }));
}

function chargeBonus(unit) {
  return unit.cls === 'rider' && game.movedTiles >= 3 ? 4 : 0;
}

// ---------------------------------------------------------------- combat

function addFloater(unit, text, color, big = false) {
  game.floaters.push({ x: unit.px, y: unit.py - 46, text, color, big, t0: performance.now() });
}

function burst(unit, colors, n = 16) {
  for (let i = 0; i < n; i++) {
    const angle = game.rng() * Math.PI * 2;
    const speed = 0.6 + game.rng() * 1.9;
    game.particles.push({
      x: unit.px, y: unit.py - 12,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 1.1,
      size: 2 + game.rng() * 3.4, color: colors[i % colors.length],
      t0: performance.now(), life: 480 + game.rng() * 420,
    });
  }
}

async function strikeAnimation(attacker, defender) {
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  attacker.facing = defender.px >= attacker.px ? 1 : -1;
  if (dist > 1 || attacker.range[1] >= 2) {
    const magic = attacker.cls === 'tidecaller' || attacker.cls === 'hexer';
    if (magic) sfx.magic(); else sfx.bow();
    const proj = {
      x0: attacker.px + attacker.facing * 14, y0: attacker.py - 22,
      x1: defender.px, y1: defender.py - 16,
      arc: magic ? 26 : 44, kind: magic ? 'magic' : 'arrow',
      color: attacker.team === 'player' ? '#35b6c9' : '#e67e22',
      t0: performance.now(), dur: 340,
    };
    game.projectiles.push(proj);
    await sleep(350);
    game.projectiles = game.projectiles.filter((p) => p !== proj);
  } else {
    sfx.sword();
    const ox = attacker.px;
    const oy = attacker.py;
    const dx = Math.sign(defender.px - attacker.px) * 17;
    const dy = Math.sign(defender.py - attacker.py) * 10;
    const t0 = performance.now();
    await new Promise((resolve) => {
      const step = (now) => {
        const t = Math.min(1, (now - t0) / 270);
        const k = Math.sin(t * Math.PI);
        attacker.px = ox + dx * k;
        attacker.py = oy + dy * k;
        if (t < 1) requestAnimationFrame(step);
        else { attacker.px = ox; attacker.py = oy; resolve(); }
      };
      requestAnimationFrame(step);
    });
  }
}

/**
 * Resolve one attack. opts: damageBonus, damageScale, noCounter, label.
 * Returns true if the defender died.
 */
async function resolveAttack(attacker, defender, opts = {}) {
  const f = forecast(game.units, attacker, defender, attacker.x, attacker.y, opts);
  await strikeAnimation(attacker, defender);
  const roll = game.rng() * 100;
  if (roll >= f.hitChance) {
    sfx.miss();
    addFloater(defender, 'MISS', '#e8e4d8');
    log(`${attacker.name} attacks ${defender.name} — <span class="miss">missed!</span> `
      + `(${f.hitChance}% to hit; ${f.defTerrainName.toLowerCase()} cover ${f.defTerrainEvade}%)`);
    return false;
  }
  const crit = game.rng() * 100 < f.critChance;
  const damage = crit ? Math.round(f.damage * 1.5) : f.damage;
  defender.hp = Math.max(0, defender.hp - damage);
  defender.flashUntil = performance.now() + 190;
  if (attacker.team === 'player') game.stats.dealt += damage;
  else game.stats.taken += damage;
  if (crit) sfx.crit(); else sfx.hit();
  addFloater(defender, crit ? `${damage} CRIT!` : `-${damage}`, crit ? '#ffd94d' : '#ff8a75', crit);
  burst(defender, crit ? ['#ffd94d', '#ff8a75', '#fff3cf'] : ['#e74c3c', '#f3cd6e'], crit ? 24 : 15);
  log(`${attacker.name} ${opts.label ?? 'hits'} ${defender.name} for <span class="hit">${damage}</span>`
    + `${crit ? ' — a critical blow!' : ''} (${defender.hp}/${defender.maxHp} HP left)`);
  if (defender.hp <= 0) {
    defender.deathAt = performance.now();
    sfx.death();
    burst(defender, ['#a62b25', '#5d1d17', '#f3cd6e'], 26);
    addFloater(defender, 'FALLEN', '#ffb3ab', true);
    if (defender.team === 'enemy') game.stats.kills++;
    else game.stats.fallen++;
    log(defender.isHero
      ? 'Sari has fallen! The sable banner drops into the mud…'
      : `${defender.name} is defeated.`);
    updateHud();
    updateQueue();
    return true;
  }
  // Counterattack, if the defender can reach the attacker.
  if (!opts.noCounter && f.counter) {
    await sleep(300);
    log(`${defender.name} counterattacks!`);
    await resolveAttack(defender, attacker, { noCounter: true, label: 'counters' });
  }
  return false;
}

async function playerAttack(defender) {
  const unit = game.active;
  game.busy = true;
  game.phase = 'anim';
  game.targetTiles = [];
  updateButtons();
  await resolveAttack(unit, defender, { damageBonus: chargeBonus(unit) });
  game.busy = false;
  showUnitCard(unit.hp > 0 ? unit : hero());
  endActiveTurn();
}

// ---------------------------------------------------------------- abilities

function abilityTargets(unit) {
  const ability = unit.ability;
  if (!ability) return [];
  if (ability.target === 'adjacent-enemies') {
    return living('enemy').filter((e) => manhattan(unit.x, unit.y, e.x, e.y) === 1)
      .map((e) => ({ x: e.x, y: e.y }));
  }
  if (ability.target === 'enemy') {
    return living('enemy').filter((e) => manhattan(unit.x, unit.y, e.x, e.y) === 1)
      .map((e) => ({ x: e.x, y: e.y }));
  }
  if (ability.target === 'ally') {
    return living('player')
      .filter((a) => manhattan(unit.x, unit.y, a.x, a.y) <= ability.range[1])
      .map((a) => ({ x: a.x, y: a.y }));
  }
  if (ability.target === 'tile') {
    return ringTiles(unit.x, unit.y, 2, 4)
      .filter((t) => terrainAt(t.x, t.y) !== 'river');
  }
  return [];
}

async function startAbility() {
  const unit = game.active;
  if (!unit?.ability || unit.cooldownLeft > 0 || game.busy) return;
  wakeAudio();
  if (unit.ability.target === 'self') {
    game.busy = true;
    unit.braced = true;
    unit.cooldownLeft = unit.ability.cooldown;
    sfx.brace();
    addFloater(unit, 'BRACED +4 DEF', '#ffeec2', true);
    burst(unit, ['#e8b64c', '#fff3cf'], 12);
    log(`${unit.name} braces behind the tower shield: +4 defence until Jaka acts again.`.replace('Jaka', unit.name));
    toast(`${unit.name} braces — +4 defence. Hold that bridge!`);
    await sleep(650);
    game.busy = false;
    endActiveTurn();
    return;
  }
  const targets = abilityTargets(unit);
  if (targets.length === 0) {
    toast(`${unit.ability.name}: no valid target from here. Move first, or Wait.`);
    sfx.miss();
    return;
  }
  game.phaseBeforeAbility = game.phase;
  game.phase = 'ability';
  game.targetTiles = targets;
  game.targetKind = unit.ability.target === 'ally' ? 'ally'
    : unit.ability.target === 'tile' ? 'ability' : 'enemy';
  setHint(`${unit.ability.name}: ${unit.ability.text} Click a highlighted target (Esc cancels).`);
  sfx.select();
  updateButtons();
}

async function useAbilityOn(tile) {
  const unit = game.active;
  const ability = unit.ability;
  game.busy = true;
  game.phase = 'anim';
  game.targetTiles = [];
  unit.cooldownLeft = ability.cooldown;
  updateButtons();
  if (ability.id === 'ember-arc') {
    const victims = living('enemy').filter((e) => manhattan(unit.x, unit.y, e.x, e.y) === 1);
    log(`${unit.name} sweeps the ember keris in a burning arc!`);
    for (const victim of victims) {
      if (victim.hp > 0) await resolveAttack(unit, victim, { damageScale: 0.7, noCounter: true, label: 'arcs into' });
      await sleep(140);
    }
  } else if (ability.id === 'shatter') {
    const victim = unitAt(game.units, tile.x, tile.y);
    log(`${unit.name} lowers the sable lance — Shatter Charge!`);
    if (victim) {
      await resolveAttack(unit, victim, {
        damageBonus: 6 + chargeBonus(unit), label: 'shatters into',
      });
    }
  } else if (ability.id === 'rain') {
    const centre = tileCenter(tile.x, tile.y);
    sfx.bow();
    for (let i = 0; i < 9; i++) {
      game.projectiles.push({
        x0: unit.px, y0: unit.py - 30,
        x1: centre.px + (game.rng() - 0.5) * TILE * 1.7,
        y1: centre.py + (game.rng() - 0.5) * TILE * 1.7,
        arc: 90, kind: 'arrow', color: '#e8b64c',
        t0: performance.now() + i * 55, dur: 420,
      });
    }
    await sleep(760);
    game.projectiles = [];
    const victims = living('enemy')
      .filter((e) => manhattan(tile.x, tile.y, e.x, e.y) <= 1);
    log(`${unit.name}'s volley rains down${victims.length ? '' : ' on empty ground'}.`);
    for (const victim of victims) {
      if (victim.hp > 0) await resolveAttack(unit, victim, { damageScale: 0.6, noCounter: true, label: 'volleys' });
    }
    if (victims.length === 0) toast('The volley found no one. Aim at a cluster next time.');
  } else if (ability.id === 'mend') {
    const ally = unitAt(game.units, tile.x, tile.y);
    if (ally) {
      const amount = Math.min(13, ally.maxHp - ally.hp);
      ally.hp += amount;
      sfx.heal();
      addFloater(ally, `+${amount} HP`, '#57c785', true);
      burst(ally, ['#57c785', '#c8fbff', '#fff3cf'], 18);
      log(`${unit.name} calls the mending tide: <span class="heal">${ally.name} recovers ${amount} HP</span>.`);
      await sleep(650);
    }
  }
  game.busy = false;
  showUnitCard(unit.hp > 0 ? unit : hero());
  endActiveTurn();
}

// ---------------------------------------------------------------- enemy AI turn

async function runEnemyTurn(unit) {
  const id = game.battleId;
  game.busy = true;
  const plan = planEnemyTurn(game.units, unit, game.round);
  if (plan.path.length > 1) {
    log(`${unit.name} advances.`);
    await animatePath(unit, plan.path, id);
  }
  if (id !== game.battleId) return;
  await sleep(240);
  if (plan.target && plan.target.hp > 0 && canHitFrom(unit, unit.x, unit.y, plan.target)) {
    showPreview(unit, plan.target);
    await sleep(420);
    await resolveAttack(unit, plan.target, {});
  } else {
    log(`${unit.name} holds position${terrainAt(unit.x, unit.y) !== 'plain'
      ? ` in the ${TERRAIN[terrainAt(unit.x, unit.y)].name.toLowerCase()}` : ''}.`);
    await sleep(320);
  }
  if (id !== game.battleId) return;
  game.busy = false;
  clearPreview();
  endActiveTurn();
}

// ---------------------------------------------------------------- input

function tileFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((event.clientX - rect.left) / rect.width * COLS);
  const y = Math.floor((event.clientY - rect.top) / rect.height * ROWS);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

async function handleTileClick(tile) {
  wakeAudio();
  if (!tile || game.busy || !game.started || game.phase === 'over') return;
  const unit = game.active;
  if (!unit || unit.team !== 'player') return;
  game.cursor = tile;
  if (game.phase === 'move') {
    const dest = game.reach?.get(key(tile.x, tile.y));
    if (dest) {
      sfx.select();
      await playerMoveTo(dest);
    } else {
      const occupant = unitAt(game.units, tile.x, tile.y);
      if (occupant) showUnitCard(occupant);
      toast(occupant && occupant.team === 'enemy'
        ? `${occupant.name} is out of reach this turn — move ${unit.name} closer first.`
        : `${unit.name} cannot move there (terrain, distance, or a unit in the way).`);
    }
  } else if (game.phase === 'act') {
    const target = unitAt(game.units, tile.x, tile.y);
    if (target && target.team === 'enemy' && canHitFrom(unit, unit.x, unit.y, target)) {
      await playerAttack(target);
    } else if (target) {
      showUnitCard(target);
      if (target.team === 'enemy') toast(`${target.name} is outside ${unit.name}'s range (${unit.range[0]}–${unit.range[1]}).`);
    }
  } else if (game.phase === 'ability') {
    if (game.targetTiles.some((t) => t.x === tile.x && t.y === tile.y)) {
      await useAbilityOn(tile);
    } else {
      toast('That is not a valid target for this ability. Esc cancels.');
    }
  }
}

canvas.addEventListener('click', (event) => {
  game.keyboardMode = false;
  handleTileClick(tileFromEvent(event));
});

canvas.addEventListener('mousemove', (event) => {
  const tile = tileFromEvent(event);
  game.hover = tile;
  if (!tile) return;
  const occupant = unitAt(game.units, tile.x, tile.y);
  const unit = game.active;
  if (occupant && game.started) showUnitCard(occupant);
  else if (unit) showUnitCard(unit);
  if (unit && unit.team === 'player' && occupant?.team === 'enemy'
      && (game.phase === 'act' || game.phase === 'ability')
      && canHitFrom(unit, unit.x, unit.y, occupant)) {
    const bonus = chargeBonus(unit) + (game.phase === 'ability' && unit.ability?.id === 'shatter' ? 6 : 0);
    showPreview(unit, occupant, bonus);
  } else if (game.phase !== 'enemy') {
    clearPreview();
    if (occupant) showTerrainPreview(occupant);
  }
});
canvas.addEventListener('mouseleave', () => {
  game.hover = null;
  if (game.active) showUnitCard(game.active);
  clearPreview();
});

document.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (k === 'h') { toggleHelp(); return; }
  if (k === 'm') { toggleSound(); return; }
  if (!game.started || game.busy) return;
  const arrows = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] };
  if (arrows[k]) {
    event.preventDefault();
    game.keyboardMode = true;
    const [dx, dy] = arrows[k];
    game.cursor = {
      x: Math.min(COLS - 1, Math.max(0, game.cursor.x + dx)),
      y: Math.min(ROWS - 1, Math.max(0, game.cursor.y + dy)),
    };
    game.hover = game.cursor;
    const occupant = unitAt(game.units, game.cursor.x, game.cursor.y);
    if (occupant) showUnitCard(occupant);
    return;
  }
  if (k === 'enter' || k === ' ') {
    event.preventDefault();
    handleTileClick(game.cursor);
  } else if (k === 'a') startAbility();
  else if (k === 'w') waitTurn();
  else if (k === 'escape') cancelOrUndo();
});

function waitTurn() {
  const unit = game.active;
  if (!unit || unit.team !== 'player' || game.busy) return;
  if (!['move', 'act'].includes(game.phase)) return;
  wakeAudio();
  log(`${unit.name} waits${game.movedTiles ? ' after moving' : ''}, watching the river.`);
  endActiveTurn();
}

function cancelOrUndo() {
  const unit = game.active;
  if (!unit || game.busy) return;
  if (game.phase === 'ability') {
    game.phase = game.phaseBeforeAbility;
    if (game.phase === 'act') refreshTargets();
    else game.targetTiles = [];
    setHint('Ability cancelled.');
    updateButtons();
  } else if (game.phase === 'act' && game.undoFrom) {
    unit.x = game.undoFrom.x;
    unit.y = game.undoFrom.y;
    const c = tileCenter(unit.x, unit.y);
    unit.px = c.px;
    unit.py = c.py;
    game.movedTiles = 0;
    game.undoFrom = null;
    game.phase = 'move';
    game.reach = reachableTiles(game.units, unit);
    game.targetTiles = [];
    setHint(`Move undone. Click a blue tile to move ${unit.name} again.`);
    sfx.select();
    updateButtons();
  }
}

// ---------------------------------------------------------------- HUD / panels

function setBanner(text, enemy = false) {
  const banner = $('phase-banner');
  banner.textContent = text;
  banner.classList.toggle('enemy', enemy);
}
function setHint(text) { $('hint-line').textContent = text; }
let toastTimer = 0;
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}
function log(html) {
  const list = $('battle-log');
  const li = document.createElement('li');
  li.innerHTML = html;
  list.appendChild(li);
  while (list.children.length > 42) list.removeChild(list.firstChild);
  list.scrollTop = list.scrollHeight;
}

function updateHud() {
  $('round-label').textContent = String(game.round);
  $('enemies-label').textContent = String(living('enemy').length);
  const h = hero();
  $('hero-label').textContent = h ? `Sari ${Math.max(0, h.hp)}/${h.maxHp} HP` : 'Sari must survive';
}

function updateQueue() {
  const list = $('turn-queue');
  list.innerHTML = '';
  for (const unit of game.queue) {
    if (unit.hp <= 0) continue;
    const li = document.createElement('li');
    li.className = `${unit.team}${unit === game.active ? ' active' : ''}${unit.acted ? ' done' : ''}`;
    li.innerHTML = `<span class="dot">${CLASSES[unit.cls].glyph.toUpperCase()}</span>`
      + `${unit.name.split(' ').pop()} <span class="qhp">${unit.hp}hp</span>`;
    li.title = `${unit.name}, ${CLASSES[unit.cls].label}, speed ${unit.speed}`;
    list.appendChild(li);
  }
}

function showUnitCard(unit) {
  if (!unit) return;
  const cls = CLASSES[unit.cls];
  const terrain = TERRAIN[terrainAt(unit.x, unit.y)];
  $('unit-name').textContent = unit.isHero ? `★ ${unit.name}` : unit.name;
  $('unit-class').textContent = `${cls.label} · ${cls.weapon} · on ${terrain.name}`
    + `${terrain.defence ? ` (+${terrain.defence} def)` : ''}${unit.braced ? ' · braced' : ''}`
    + ` · tile ${String.fromCharCode(65 + unit.x)}${unit.y + 1}`;
  const fill = $('unit-hpfill');
  const frac = Math.max(0, unit.hp / unit.maxHp);
  fill.style.width = `${frac * 100}%`;
  fill.classList.toggle('low', frac <= 0.35);
  $('unit-hptext').textContent = `${Math.max(0, unit.hp)} / ${unit.maxHp} HP`;
  $('unit-stats').innerHTML = [
    ['ATK', unit.atk], ['DEF', unit.def + terrain.defence + (unit.braced ? 4 : 0)],
    ['MOVE', unit.move], ['RANGE', `${unit.range[0]}–${unit.range[1]}`],
    ['SPEED', unit.speed], ['HIT', `${unit.accuracy}%`],
    ['TEAM', unit.team === 'player' ? 'Banner' : 'Raiders'],
    ['GROUND', terrain.name],
  ].map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');
  $('unit-ability').innerHTML = unit.ability
    ? `<strong>${unit.ability.name}</strong>${unit.cooldownLeft > 0 ? ` (ready in ${unit.cooldownLeft})` : ''} — ${unit.ability.text}`
    : `<em>${cls.blurb}</em>`;
}

function clearPreview() {
  $('preview-body').innerHTML = 'Hover or tap an enemy in range to see hit chance, damage and counterattack before you commit.';
}
function showTerrainPreview(unit) {
  const terrain = TERRAIN[terrainAt(unit.x, unit.y)];
  $('preview-body').innerHTML = `<div class="vs"><span>${unit.name}</span><span>${unit.hp}/${unit.maxHp} HP</span></div>`
    + `<div class="row"><span>Ground</span><span>${terrain.name}</span></div>`
    + `<div class="row"><span>Defence / evasion</span><span>+${terrain.defence} def · ${terrain.evade}% evade</span></div>`
    + `<p class="note">${CLASSES[unit.cls].blurb}</p>`;
}
function showPreview(attacker, defender, damageBonus = 0) {
  const f = forecast(game.units, attacker, defender, attacker.x, attacker.y, { damageBonus });
  const chargeNote = attacker.cls === 'rider' && chargeBonus(attacker)
    ? ` (includes +${chargeBonus(attacker)} charge)` : '';
  $('preview-body').innerHTML =
    `<div class="vs"><span>${attacker.name}</span><span>→ ${defender.name}</span></div>`
    + `<div class="row"><span>Hit chance</span><span class="${f.hitChance >= 75 ? 'good' : 'bad'}">${f.hitChance}%</span></div>`
    + `<div class="row"><span>Damage${chargeNote}</span><span><strong>${f.damage}</strong> (crit ${Math.round(f.damage * 1.5)}, ${f.critChance}%)</span></div>`
    + `<div class="row"><span>${defender.name} after hit</span><span class="${f.kills ? 'good' : ''}">${f.kills ? 'DEFEATED' : `${defender.hp - f.damage} HP left`}</span></div>`
    + (f.counter
      ? `<div class="row"><span>Counterattack</span><span class="bad">${f.counter.damage} dmg · ${f.counter.hitChance}%${f.counter.kills ? ' · LETHAL!' : ''}</span></div>`
      : `<div class="row"><span>Counterattack</span><span class="good">none — out of their range</span></div>`)
    + `<p class="note">Why: ${defender.name} stands on ${f.defTerrainName.toLowerCase()} `
    + `(+${f.defTerrainDefence} defence, ${f.defTerrainEvade}% evasion${f.braced ? ', braced +4' : ''}). `
    + `A miss still uses the turn.</p>`;
}

function updateButtons() {
  const unit = game.active;
  const mine = unit && unit.team === 'player' && !game.busy && game.started && game.phase !== 'over';
  const abilityBtn = $('ability-btn');
  if (unit?.ability) {
    abilityBtn.textContent = unit.cooldownLeft > 0
      ? `${unit.ability.name} (${unit.cooldownLeft})`
      : `${unit.ability.name} (A)`;
  } else {
    abilityBtn.textContent = 'Ability (A)';
  }
  abilityBtn.disabled = !(mine && unit.ability && unit.cooldownLeft === 0
    && ['move', 'act'].includes(game.phase));
  $('wait-btn').disabled = !(mine && ['move', 'act'].includes(game.phase));
  $('undo-btn').disabled = !(mine && game.phase === 'act' && game.undoFrom);
}

// ---------------------------------------------------------------- chrome buttons

function toggleHelp(force) {
  const help = $('help-screen');
  const show = force ?? help.classList.contains('hidden');
  help.classList.toggle('hidden', !show);
  wakeAudio();
  sfx.select();
}
function toggleSound() {
  wakeAudio();
  const muted = setMuted(!isMuted());
  $('sound-btn').textContent = muted ? 'Sound: off' : 'Sound: on';
  if (!muted) sfx.select();
}

$('begin-btn').addEventListener('click', beginBattle);
$('title-help-btn').addEventListener('click', () => toggleHelp(true));
$('help-btn').addEventListener('click', () => toggleHelp());
$('help-close-btn').addEventListener('click', () => toggleHelp(false));
$('sound-btn').addEventListener('click', toggleSound);
$('restart-btn').addEventListener('click', () => {
  wakeAudio();
  newBattle();
  beginBattle();
  toast('A fresh battle on the Riverford.');
});
$('again-btn').addEventListener('click', () => {
  newBattle();
  beginBattle();
});
$('ability-btn').addEventListener('click', startAbility);
$('wait-btn').addEventListener('click', waitTurn);
$('undo-btn').addEventListener('click', cancelOrUndo);
for (const btn of document.querySelectorAll('.diff-btn')) {
  btn.addEventListener('click', () => {
    game.difficulty = btn.dataset.diff;
    for (const b of document.querySelectorAll('.diff-btn')) {
      b.classList.toggle('selected', b === btn);
    }
    wakeAudio();
    sfx.select();
    newBattle();
  });
}

// Help-screen roster, built from the same class data the game fights with.
$('roster-list').innerHTML = PLAYER_ROSTER.map(([cls, name]) => {
  const c = CLASSES[cls];
  return `<li><strong>${name}, ${c.label}</strong> — move ${c.move}, range ${c.range[0]}–${c.range[1]}, `
    + `ATK ${c.atk}. <em>${c.ability.name}:</em> ${c.ability.text}</li>`;
}).join('');

// ---------------------------------------------------------------- render loop

function frame(now) {
  game.floaters = game.floaters.filter((f) => now - f.t0 < 1250);
  game.particles = game.particles.filter((p) => now - p.t0 < p.life);
  drawBoard(ctx, game, now);
  requestAnimationFrame(frame);
}

newBattle();
requestAnimationFrame(frame);
canvas.focus();
