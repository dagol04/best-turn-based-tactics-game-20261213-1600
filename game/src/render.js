// Sable Banner — canvas rendering: the Riverford map, terrain, unit silhouettes,
// range overlays and combat effects. All art is drawn shapes; no image files.

import { COLS, ROWS, TILE, terrainAt } from './data.js';
import { key } from './board.js';

export const tileCenter = (x, y) => ({ px: x * TILE + TILE / 2, py: y * TILE + TILE / 2 });

/** Stable per-tile pseudo-random in [0,1) so decoration never flickers. */
function hash(x, y, n) {
  let h = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

const TEAM = {
  player: { main: '#14635d', dark: '#0c423e', trim: '#e8b64c', cloak: '#1b7a71' },
  enemy: { main: '#8e2f26', dark: '#5d1d17', trim: '#3a3a42', cloak: '#6e2a22' },
};

function drawTerrain(ctx, x, y, now) {
  const px = x * TILE;
  const py = y * TILE;
  const kind = terrainAt(x, y);
  const checker = (x + y) % 2 === 0;
  // Base meadow with a soft checker so the grid reads at a glance.
  const grass = ctx.createLinearGradient(px, py, px, py + TILE);
  grass.addColorStop(0, checker ? '#93c168' : '#86b75e');
  grass.addColorStop(1, checker ? '#7cab52' : '#74a24b');
  ctx.fillStyle = grass;
  ctx.fillRect(px, py, TILE, TILE);
  // Grass tufts.
  ctx.strokeStyle = 'rgba(58, 96, 38, .55)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 5; i++) {
    const gx = px + 8 + hash(x, y, i) * (TILE - 16);
    const gy = py + 10 + hash(x, y, i + 9) * (TILE - 18);
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx - 3, gy - 6);
    ctx.moveTo(gx + 3, gy);
    ctx.lineTo(gx + 4, gy - 7);
    ctx.stroke();
  }
  if (kind === 'river' || kind === 'bridge') {
    const water = ctx.createLinearGradient(px, py, px + TILE, py + TILE);
    water.addColorStop(0, '#3d8fa8');
    water.addColorStop(1, '#2a6d8c');
    ctx.fillStyle = water;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(220, 245, 255, .65)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 22 + Math.sin(now / 700 + x + i * 2) * 2;
      const wx = px + 8 + ((hash(x, y, i + 20) * 22 + now / 60) % 26);
      ctx.beginPath();
      ctx.arc(wx, wy, 9, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
    if (kind === 'bridge') {
      ctx.fillStyle = '#9a6b3f';
      ctx.fillRect(px, py + 10, TILE, TILE - 20);
      ctx.fillStyle = '#b07f4a';
      for (let i = 0; i < 5; i++) ctx.fillRect(px + 3 + i * 14, py + 12, 11, TILE - 24);
      ctx.fillStyle = '#7a5327';
      ctx.fillRect(px, py + 8, TILE, 5);
      ctx.fillRect(px, py + TILE - 13, TILE, 5);
      for (const rx of [6, TILE - 10]) {
        ctx.fillRect(px + rx, py + 4, 5, 12);
        ctx.fillRect(px + rx, py + TILE - 16, 5, 12);
      }
    }
  }
  if (kind === 'forest') {
    const trees = [[20, 24, 17], [46, 18, 14], [34, 44, 19], [56, 48, 13], [14, 52, 12]];
    for (const [tx, ty, r] of trees) {
      ctx.fillStyle = 'rgba(40, 70, 30, .35)';
      ctx.beginPath();
      ctx.ellipse(px + tx + 3, py + ty + r * 0.72, r * 0.8, r * 0.32, 0, 0, 7);
      ctx.fill();
      ctx.fillStyle = '#6b4a2a';
      ctx.fillRect(px + tx - 2.5, py + ty + r * 0.35, 5, r * 0.55);
      for (const [ox, oy, rr, col] of [
        [0, 0, r, '#2f6b35'], [-r * 0.42, r * 0.3, r * 0.66, '#357a3c'],
        [r * 0.42, r * 0.3, r * 0.66, '#2a6130'], [0, -r * 0.42, r * 0.6, '#3f8a45'],
      ]) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(px + tx + ox, py + ty + oy, rr, 0, 7);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(190, 230, 150, .5)';
      ctx.beginPath();
      ctx.arc(px + tx - r * 0.3, py + ty - r * 0.45, r * 0.28, 0, 7);
      ctx.fill();
    }
  }
  if (kind === 'hill') {
    ctx.fillStyle = '#a8894e';
    ctx.beginPath();
    ctx.ellipse(px + TILE / 2, py + TILE * 0.72, 32, 20, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#c2a55f';
    ctx.beginPath();
    ctx.ellipse(px + TILE / 2 - 4, py + TILE * 0.66, 24, 15, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#d9c07c';
    ctx.beginPath();
    ctx.ellipse(px + TILE / 2 - 6, py + TILE * 0.58, 14, 8, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#8f7c46';
    for (const [rx, ry, r] of [[20, 52, 5], [52, 56, 6], [38, 46, 4]]) {
      ctx.beginPath();
      ctx.arc(px + rx, py + ry, r, 0, 7);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(90, 74, 40, .8)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(px + 24, py + 34);
    ctx.lineTo(px + 36, py + 22);
    ctx.lineTo(px + 48, py + 34);
    ctx.stroke();
  }
  if (kind === 'village' || kind === 'fort') {
    const fort = kind === 'fort';
    ctx.fillStyle = fort ? '#8d8578' : '#c9b489';
    ctx.fillRect(px + 8, py + 30, TILE - 16, TILE - 36);
    ctx.fillStyle = fort ? '#6f675a' : '#a68d5f';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 10 + i * 15, py + 24, 9, 9);
    // Roof / keep top.
    ctx.fillStyle = fort ? '#54483a' : '#b0552f';
    ctx.beginPath();
    ctx.moveTo(px + 4, py + 32);
    ctx.lineTo(px + TILE / 2, py + 10);
    ctx.lineTo(px + TILE - 4, py + 32);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4a3826';
    ctx.fillRect(px + TILE / 2 - 7, py + TILE - 24, 14, 18);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(px + 16, py + 40, 8, 8);
    ctx.fillRect(px + TILE - 24, py + 40, 8, 8);
    // Banner pole.
    ctx.strokeStyle = '#4a3826';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(px + TILE / 2, py + 12);
    ctx.lineTo(px + TILE / 2, py - 2);
    ctx.stroke();
    ctx.fillStyle = fort ? '#a62b25' : '#14635d';
    const wave = Math.sin(now / 380 + x) * 2;
    ctx.beginPath();
    ctx.moveTo(px + TILE / 2, py - 2);
    ctx.lineTo(px + TILE / 2 + 15, py + 2 + wave);
    ctx.lineTo(px + TILE / 2, py + 8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(46, 74, 36, .28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

function drawOverlays(ctx, game, now) {
  const pulse = 0.5 + Math.sin(now / 260) * 0.14;
  const fillTile = (x, y, style) => {
    ctx.fillStyle = style;
    ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
  };
  if (game.phase === 'move' && game.reach) {
    for (const tile of game.reach.values()) {
      if (tile.x === game.active.x && tile.y === game.active.y) continue;
      fillTile(tile.x, tile.y, `rgba(46, 134, 222, ${0.26 * pulse + 0.12})`);
      ctx.strokeStyle = 'rgba(190, 225, 255, .9)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(tile.x * TILE + 3, tile.y * TILE + 3, TILE - 6, TILE - 6);
    }
    // Path preview to the hovered destination.
    const hoverTile = game.hover && game.reach.get(key(game.hover.x, game.hover.y));
    if (hoverTile && hoverTile.path.length > 1) {
      ctx.fillStyle = '#fff3cf';
      for (const step of hoverTile.path.slice(1)) {
        const c = tileCenter(step.x, step.y);
        ctx.beginPath();
        ctx.arc(c.px, c.py, step === hoverTile.path[hoverTile.path.length - 1] ? 7 : 4.5, 0, 7);
        ctx.fill();
        ctx.strokeStyle = '#b98a2e';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
  }
  if (game.phase === 'act' || game.phase === 'ability') {
    for (const t of game.targetTiles ?? []) {
      const isEnemy = game.targetKind === 'enemy';
      fillTile(t.x, t.y, isEnemy
        ? `rgba(214, 48, 49, ${0.3 * pulse + 0.14})`
        : `rgba(155, 89, 182, ${0.42 * pulse + 0.22})`);
      ctx.strokeStyle = isEnemy ? '#ffb3ab' : '#f3d9ff';
      ctx.lineWidth = 2.2;
      const px = t.x * TILE;
      const py = t.y * TILE;
      const c = 13;
      for (const [cx, cy, dx, dy] of [[px + 4, py + 4, 1, 1], [px + TILE - 4, py + 4, -1, 1],
        [px + 4, py + TILE - 4, 1, -1], [px + TILE - 4, py + TILE - 4, -1, -1]]) {
        ctx.beginPath();
        ctx.moveTo(cx + dx * c, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + dy * c);
        ctx.stroke();
      }
    }
  }
  if (game.hover) {
    ctx.strokeStyle = 'rgba(255, 255, 255, .95)';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(game.hover.x * TILE + 2, game.hover.y * TILE + 2, TILE - 4, TILE - 4);
  }
  if (game.cursor && game.keyboardMode) {
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([7, 5]);
    ctx.strokeRect(game.cursor.x * TILE + 4, game.cursor.y * TILE + 4, TILE - 8, TILE - 8);
    ctx.setLineDash([]);
  }
}

function drawUnit(ctx, unit, game, now) {
  const team = TEAM[unit.team];
  const cx = unit.px;
  const bob = unit.hp > 0 ? Math.sin(now / 420 + unit.bobSeed) * 1.6 : 0;
  const cy = unit.py + bob;
  const s = unit.cls === 'brute' ? 1.22 : unit.cls === 'warlord' ? 1.12 : 1;
  const dim = unit.acted && game.active !== unit && unit.hp > 0;

  // Ground shadow + team ring.
  ctx.fillStyle = 'rgba(30, 50, 25, .35)';
  ctx.beginPath();
  ctx.ellipse(cx, unit.py + 24 * s, 20 * s, 7 * s, 0, 0, 7);
  ctx.fill();
  ctx.strokeStyle = unit.team === 'player' ? 'rgba(20, 99, 93, .9)' : 'rgba(166, 43, 37, .9)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(cx, unit.py + 24 * s, 21 * s, 8 * s, 0, 0, 7);
  ctx.stroke();
  if (game.active === unit && unit.hp > 0) {
    const r = 26 + Math.sin(now / 200) * 3;
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.ellipse(cx, unit.py + 24 * s, r, r * 0.38, 0, 0, 7);
    ctx.stroke();
    // Bouncing order marker.
    const my = cy - 52 * s + Math.sin(now / 220) * 3;
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.moveTo(cx - 8, my);
    ctx.lineTo(cx + 8, my);
    ctx.lineTo(cx, my + 11);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#8a6a1a';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(unit.facing * s, s);
  if (dim) ctx.globalAlpha = 0.62;
  if (unit.flashUntil > now) ctx.filter = 'brightness(2.1) saturate(.4)';

  if (unit.cls === 'rider') drawRider(ctx, team, now);
  else drawFootUnit(ctx, unit, team, now);
  ctx.restore();
  ctx.filter = 'none';
  ctx.globalAlpha = 1;

  // HP bar + pips.
  if (unit.hp > 0) {
    const w = 44;
    const bx = cx - w / 2;
    const by = unit.py - 40 * s;
    ctx.fillStyle = 'rgba(20, 28, 18, .78)';
    ctx.fillRect(bx - 1.5, by - 1.5, w + 3, 9);
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = frac > 0.5 ? '#57c785' : frac > 0.25 ? '#f3cd6e' : '#e74c3c';
    ctx.fillRect(bx, by, w * frac, 6);
    ctx.fillStyle = '#fff8e6';
    ctx.font = 'bold 10px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${unit.hp}`, cx, by - 4);
    if (unit.isHero || unit.cls === 'warlord') {
      ctx.font = 'bold 11px Georgia, serif';
      ctx.fillStyle = 'rgba(20, 28, 18, .72)';
      const label = unit.isHero ? '★ SARI' : '☠ VEX';
      const tw = ctx.measureText(label).width + 10;
      ctx.fillRect(cx - tw / 2, unit.py + 27, tw, 15);
      ctx.fillStyle = '#ffeec2';
      ctx.fillText(label, cx, unit.py + 38.5);
    }
    if (unit.braced) {
      ctx.font = '13px Georgia, serif';
      ctx.fillText('🛡', cx + 26, by + 6);
    }
  }
}

function drawFootUnit(ctx, unit, team, now) {
  const cls = unit.cls;
  // Cloak / robe body — a trapezoid silhouette, wider for brutes and casters.
  const wide = cls === 'brute' ? 19 : cls === 'tidecaller' || cls === 'hexer' ? 16 : 14;
  const body = ctx.createLinearGradient(0, -26, 0, 24);
  body.addColorStop(0, team.cloak);
  body.addColorStop(1, team.dark);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-wide * 0.55, -18);
  ctx.lineTo(wide * 0.55, -18);
  ctx.lineTo(wide, 24);
  ctx.lineTo(-wide, 24);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.35)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Sash in team trim + chest emblem, so classes read as soldiers, not pawns.
  ctx.fillStyle = team.trim;
  ctx.fillRect(-wide * 0.72, 2, wide * 1.44, 5);
  ctx.save();
  ctx.translate(0, -9);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-3.4, -3.4, 6.8, 6.8);
  ctx.restore();
  // Shoulder pads.
  ctx.fillStyle = team.dark;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(dir * wide * 0.62, -15, 5.2, 0, 7);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  // Head.
  ctx.fillStyle = '#eec39a';
  ctx.beginPath();
  ctx.arc(0, -26, 9.5, 0, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.3)';
  ctx.stroke();
  // Eyes.
  ctx.fillStyle = '#26301f';
  ctx.fillRect(2.5, -28, 2.2, 2.6);

  const steel = '#cfd6dd';
  const wood = '#7a5327';
  ctx.lineCap = 'round';
  if (cls === 'bladewarden') {
    // Gold circlet + wavy keris + round shield.
    ctx.strokeStyle = '#e8b64c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -28, 9.5, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    ctx.fillStyle = '#14635d';
    ctx.beginPath();
    ctx.arc(-13, 2, 11, 0, 7);
    ctx.fill();
    ctx.strokeStyle = '#e8b64c';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = '#e8b64c';
    ctx.beginPath();
    ctx.arc(-13, 2, 3.4, 0, 7);
    ctx.fill();
    ctx.strokeStyle = steel;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.quadraticCurveTo(20, -8, 17, -16);
    ctx.quadraticCurveTo(23, -22, 21, -30);
    ctx.stroke();
    ctx.strokeStyle = wood;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(8, 4);
    ctx.lineTo(11, 0);
    ctx.stroke();
  } else if (cls === 'spear') {
    ctx.fillStyle = '#5d6b73';
    ctx.beginPath();
    ctx.arc(0, -29, 10, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(-10, -29, 20, 3.5);
    // Tower shield.
    ctx.fillStyle = '#14635d';
    ctx.beginPath();
    ctx.moveTo(-19, -12);
    ctx.lineTo(-5, -12);
    ctx.lineTo(-5, 12);
    ctx.lineTo(-12, 22);
    ctx.lineTo(-19, 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#e8b64c';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Long spear.
    ctx.strokeStyle = wood;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(13, 22);
    ctx.lineTo(17, -34);
    ctx.stroke();
    ctx.fillStyle = steel;
    ctx.beginPath();
    ctx.moveTo(17, -44);
    ctx.lineTo(21.5, -32);
    ctx.lineTo(12.5, -32);
    ctx.closePath();
    ctx.fill();
  } else if (cls === 'archer') {
    ctx.fillStyle = '#3f6b35';
    ctx.beginPath();
    ctx.arc(0, -28, 10.5, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineTo(0, -24);
    ctx.closePath();
    ctx.fill();
    // Longbow, held out to the side with an arrow nocked.
    ctx.strokeStyle = wood;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(9, -8, 17, -Math.PI * 0.44, Math.PI * 0.44);
    ctx.stroke();
    const bowTopX = 9 + 17 * Math.cos(-Math.PI * 0.44);
    const bowTopY = -8 + 17 * Math.sin(-Math.PI * 0.44);
    const bowBotY = -8 + 17 * Math.sin(Math.PI * 0.44);
    ctx.strokeStyle = 'rgba(255,255,255,.9)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(bowTopX, bowTopY);
    ctx.lineTo(bowTopX, bowBotY);
    ctx.stroke();
    ctx.strokeStyle = '#6b4a2a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(4, -8);
    ctx.lineTo(27, -8);
    ctx.stroke();
    ctx.fillStyle = steel;
    ctx.beginPath();
    ctx.moveTo(32, -8);
    ctx.lineTo(26, -11);
    ctx.lineTo(26, -5);
    ctx.closePath();
    ctx.fill();
    // Quiver.
    ctx.fillStyle = '#7a5327';
    ctx.save();
    ctx.translate(-11, -6);
    ctx.rotate(0.5);
    ctx.fillRect(-3, -12, 6, 20);
    ctx.restore();
  } else if (cls === 'tidecaller' || cls === 'hexer') {
    const tide = cls === 'tidecaller';
    // Hood.
    ctx.fillStyle = tide ? '#1b7a71' : '#3a2a3f';
    ctx.beginPath();
    ctx.arc(0, -27, 12, Math.PI * 0.9, Math.PI * 2.1);
    ctx.lineTo(8, -14);
    ctx.lineTo(-8, -14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#eec39a';
    ctx.beginPath();
    ctx.arc(1, -25, 7.5, 0, 7);
    ctx.fill();
    // Staff with glowing orb.
    ctx.strokeStyle = wood;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(15, 24);
    ctx.lineTo(17, -30);
    ctx.stroke();
    const glow = 6.5 + Math.sin(now / 300) * 1.2;
    const orb = ctx.createRadialGradient(17, -36, 1, 17, -36, glow + 5);
    orb.addColorStop(0, tide ? '#c8fbff' : '#ffd9a8');
    orb.addColorStop(0.55, tide ? '#35b6c9' : '#e67e22');
    orb.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = orb;
    ctx.beginPath();
    ctx.arc(17, -36, glow + 5, 0, 7);
    ctx.fill();
  } else if (cls === 'raider') {
    ctx.fillStyle = '#4a4a52';
    ctx.beginPath();
    ctx.arc(0, -29, 10, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#8e2f26';
    ctx.fillRect(-2, -40, 4, 8); // crest
    // Axe.
    ctx.strokeStyle = wood;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(10, 10);
    ctx.lineTo(19, -18);
    ctx.stroke();
    ctx.fillStyle = steel;
    ctx.beginPath();
    ctx.moveTo(19, -26);
    ctx.quadraticCurveTo(30, -20, 27, -8);
    ctx.quadraticCurveTo(21, -13, 16, -12);
    ctx.closePath();
    ctx.fill();
  } else if (cls === 'crossbow') {
    ctx.fillStyle = '#5d4a2a';
    ctx.beginPath();
    ctx.arc(0, -29, 10, Math.PI, 0);
    ctx.fill();
    // Crossbow held level.
    ctx.strokeStyle = wood;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(2, -8);
    ctx.lineTo(26, -10);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(24, -9, 11, Math.PI * 0.55, Math.PI * 1.45, true);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.8)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(24, -20);
    ctx.lineTo(24, 2);
    ctx.stroke();
  } else if (cls === 'brute') {
    ctx.fillStyle = '#3a3a42';
    ctx.beginPath();
    ctx.arc(0, -29, 11, Math.PI, 0);
    ctx.fill();
    // Horns.
    ctx.strokeStyle = '#d8cbb0';
    ctx.lineWidth = 4;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 9, -32);
      ctx.quadraticCurveTo(dir * 18, -36, dir * 17, -45);
      ctx.stroke();
    }
    // Slag maul.
    ctx.strokeStyle = wood;
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(12, 16);
    ctx.lineTo(22, -20);
    ctx.stroke();
    ctx.fillStyle = '#5d5d66';
    ctx.save();
    ctx.translate(23, -26);
    ctx.rotate(0.4);
    ctx.fillRect(-8, -8, 16, 16);
    ctx.fillStyle = '#e67e22';
    ctx.fillRect(-8, -2, 16, 3);
    ctx.restore();
  } else if (cls === 'warlord') {
    // Black cape + horned crown + greatsword.
    ctx.fillStyle = '#241d26';
    ctx.beginPath();
    ctx.moveTo(-13, -20);
    ctx.lineTo(-24, 26);
    ctx.lineTo(-8, 26);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2e2a33';
    ctx.beginPath();
    ctx.arc(0, -29, 10.5, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = '#d8cbb0';
    ctx.lineWidth = 3.6;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 9, -33);
      ctx.quadraticCurveTo(dir * 17, -40, dir * 14, -48);
      ctx.stroke();
    }
    ctx.strokeStyle = steel;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(13, 8);
    ctx.lineTo(24, -30);
    ctx.stroke();
    ctx.strokeStyle = '#e8b64c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(8, 2);
    ctx.lineTo(18, 12);
    ctx.stroke();
  }
}

function drawRider(ctx, team, now) {
  const gallop = Math.sin(now / 160) * 2;
  // Horse legs.
  ctx.strokeStyle = '#5d4030';
  ctx.lineWidth = 4.4;
  ctx.lineCap = 'round';
  for (const [lx, phase] of [[-14, 0], [-8, 1.6], [12, 3.1], [17, 4.7]]) {
    ctx.beginPath();
    ctx.moveTo(lx, 12);
    ctx.lineTo(lx + Math.sin(now / 200 + phase) * 2.5, 25);
    ctx.stroke();
  }
  // Horse body + neck + head + tail.
  ctx.fillStyle = '#7a5540';
  ctx.beginPath();
  ctx.ellipse(0, 4, 21, 11, 0, 0, 7);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(14, -2);
  ctx.lineTo(24, -16);
  ctx.lineTo(30, -12);
  ctx.lineTo(20, 4);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(29, -13, 8, 4.6, 0.5, 0, 7);
  ctx.fill();
  ctx.strokeStyle = '#3f2c20';
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(-20, -2);
  ctx.quadraticCurveTo(-27, 6 + gallop, -24, 16);
  ctx.stroke();
  ctx.fillStyle = '#26301f';
  ctx.beginPath();
  ctx.arc(31, -15, 1.7, 0, 7);
  ctx.fill();
  // Saddle blanket in team colours.
  ctx.fillStyle = team.main;
  ctx.fillRect(-11, -4, 20, 13);
  ctx.fillStyle = team.trim;
  ctx.fillRect(-11, 6, 20, 3);
  // Rider torso + head + helm plume.
  const torso = ctx.createLinearGradient(0, -30, 0, -4);
  torso.addColorStop(0, team.cloak);
  torso.addColorStop(1, team.dark);
  ctx.fillStyle = torso;
  ctx.beginPath();
  ctx.moveTo(-7, -6);
  ctx.lineTo(-5, -26);
  ctx.lineTo(6, -26);
  ctx.lineTo(8, -6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#eec39a';
  ctx.beginPath();
  ctx.arc(0, -32, 8.6, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#5d6b73';
  ctx.beginPath();
  ctx.arc(0, -34, 9, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#e8b64c';
  ctx.beginPath();
  ctx.moveTo(-2, -43);
  ctx.quadraticCurveTo(-12, -40, -13, -32);
  ctx.quadraticCurveTo(-6, -36, -2, -36);
  ctx.closePath();
  ctx.fill();
  // Lance + sable banner.
  ctx.strokeStyle = '#7a5327';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-4, 2);
  ctx.lineTo(30, -26);
  ctx.stroke();
  ctx.fillStyle = '#cfd6dd';
  ctx.beginPath();
  ctx.moveTo(38, -32);
  ctx.lineTo(28, -28);
  ctx.lineTo(31, -21);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = team.main;
  const wave = Math.sin(now / 300) * 2;
  ctx.beginPath();
  ctx.moveTo(24, -21);
  ctx.lineTo(8, -16 + wave);
  ctx.lineTo(19, -10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = team.trim;
  ctx.beginPath();
  ctx.arc(19, -15.5 + wave * 0.4, 2.4, 0, 7);
  ctx.fill();
}

function drawEffects(ctx, game, now) {
  for (const p of game.projectiles) {
    const t = Math.min(1, (now - p.t0) / p.dur);
    const x = p.x0 + (p.x1 - p.x0) * t;
    const y = p.y0 + (p.y1 - p.y0) * t - Math.sin(t * Math.PI) * p.arc;
    if (p.kind === 'magic') {
      const glow = ctx.createRadialGradient(x, y, 1, x, y, 15);
      glow.addColorStop(0, '#eaffff');
      glow.addColorStop(0.4, p.color);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, 15, 0, 7);
      ctx.fill();
    } else {
      const angle = Math.atan2(
        (p.y1 - p.y0) - Math.cos(t * Math.PI) * p.arc * Math.PI * 0.4,
        p.x1 - p.x0,
      );
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.strokeStyle = '#6b4a2a';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-11, 0);
      ctx.lineTo(9, 0);
      ctx.stroke();
      ctx.fillStyle = '#cfd6dd';
      ctx.beginPath();
      ctx.moveTo(15, 0);
      ctx.lineTo(8, -3.4);
      ctx.lineTo(8, 3.4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e8b64c';
      ctx.fillRect(-13, -3, 5, 6);
      ctx.restore();
    }
  }
  for (const p of game.particles) {
    const age = (now - p.t0) / p.life;
    if (age >= 1) continue;
    ctx.globalAlpha = 1 - age;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x + p.vx * age * 60, p.y + p.vy * age * 60 + age * age * 46, p.size * (1 - age * 0.5), 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const f of game.floaters) {
    const age = (now - f.t0) / 1250;
    if (age >= 1) continue;
    const y = f.y - age * 44;
    ctx.globalAlpha = age < 0.75 ? 1 : 1 - (age - 0.75) / 0.25;
    ctx.font = `bold ${f.big ? 27 : 20}px Georgia, serif`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(24, 32, 20, .85)';
    ctx.strokeText(f.text, f.x, y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, y);
  }
  ctx.globalAlpha = 1;
}

/** Draw the whole board for one frame. `game` carries units, overlays and effects. */
export function drawBoard(ctx, game, now) {
  ctx.clearRect(0, 0, COLS * TILE, ROWS * TILE);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTerrain(ctx, x, y, now);
  }
  drawOverlays(ctx, game, now);
  // Units sorted by row so southern units overlap northern ones naturally.
  const sorted = [...game.units].filter((u) => u.hp > 0 || u.deathAt > now - 700)
    .sort((a, b) => a.py - b.py);
  for (const unit of sorted) {
    if (unit.hp <= 0) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - (now - unit.deathAt) / 700);
      drawUnit(ctx, unit, game, now);
      ctx.restore();
    } else {
      drawUnit(ctx, unit, game, now);
    }
  }
  drawEffects(ctx, game, now);
  // Coordinate labels, like a war-table map.
  ctx.font = 'bold 10px Georgia, serif';
  ctx.fillStyle = 'rgba(255, 248, 230, .75)';
  ctx.textAlign = 'left';
  for (let x = 0; x < COLS; x++) ctx.fillText(String.fromCharCode(65 + x), x * TILE + 4, 13);
  for (let y = 0; y < ROWS; y++) ctx.fillText(String(y + 1), 4, y * TILE + 25);
  // Soft vignette.
  const v = ctx.createRadialGradient(
    COLS * TILE / 2, ROWS * TILE / 2, ROWS * TILE * 0.42,
    COLS * TILE / 2, ROWS * TILE / 2, COLS * TILE * 0.72,
  );
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(30, 42, 24, .22)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, COLS * TILE, ROWS * TILE);
}
