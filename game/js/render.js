import { COLORS } from "./levels.js";
import { ease } from "./fx.js";

const art = { sky: null, splat: null };
const sprites = new Map();
let skyCache = null;

function knockOut(img) {
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = frame.data;
  const [keyR, keyG, keyB] = [data[0], data[1], data[2]];
  for (let i = 0; i < data.length; i += 4) {
    const dist = Math.hypot(data[i] - keyR, data[i + 1] - keyG, data[i + 2] - keyB);
    if (dist < 26) data[i + 3] = 0;
    else if (dist < 46) data[i + 3] = Math.round(((dist - 26) / 20) * data[i + 3]);
  }
  ctx.putImageData(frame, 0, 0);
  return canvas;
}

export function preloadArt(base = "assets/") {
  const sky = new Image();
  sky.src = `${base}bg-sky.jpg`;
  sky.onload = () => {
    art.sky = sky;
    skyCache = null;
  };
  const splat = new Image();
  splat.src = `${base}splatter.jpg`;
  splat.onload = () => {
    art.splat = knockOut(splat);
  };
}

function shade(hex, amount) {
  const value = parseInt(hex.slice(1), 16);
  const channel = (shift) => Math.max(0, Math.min(255, ((value >> shift) & 255) + amount));
  return `rgb(${channel(16)}, ${channel(8)}, ${channel(0)})`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function inkFor(id) {
  return id === "yellow" || id === "green" ? "rgba(48,26,6,.72)" : "rgba(255,255,255,.92)";
}

function drawShape(ctx, cx, cy, size, shape, ink) {
  ctx.save();
  ctx.fillStyle = ink;
  if (shape === "circle") {
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.17, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === "squircle") {
    roundRect(ctx, cx - size * 0.15, cy - size * 0.15, size * 0.3, size * 0.3, size * 0.08);
    ctx.fill();
  } else if (shape === "diamond") {
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    roundRect(ctx, -size * 0.13, -size * 0.13, size * 0.26, size * 0.26, 2);
    ctx.fill();
  } else if (shape === "hbar") {
    roundRect(ctx, cx - size * 0.27, cy - size * 0.07, size * 0.54, size * 0.14, size * 0.07);
    ctx.fill();
  } else if (shape === "vbar") {
    roundRect(ctx, cx - size * 0.07, cy - size * 0.27, size * 0.14, size * 0.54, size * 0.07);
    ctx.fill();
  } else if (shape === "dots") {
    for (let row = -1; row <= 1; row += 1) {
      for (let col = -1; col <= 1; col += 1) {
        ctx.beginPath();
        ctx.arc(cx + col * size * 0.15, cy + row * size * 0.15, size * 0.035, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function jellySprite(color, size) {
  const key = `${color}|${size}`;
  if (sprites.has(key)) return sprites.get(key);
  const pad = 6;
  const canvas = document.createElement("canvas");
  const dpr = Math.min(3, (globalThis.devicePixelRatio || 1) * 1.5);
  canvas.width = Math.ceil((size + pad * 2) * dpr);
  canvas.height = Math.ceil((size + pad * 2 + 4) * dpr);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  const hex = COLORS[color].hex;
  const x = pad;
  const y = pad;
  const r = size * 0.24;
  ctx.fillStyle = "rgba(0,0,0,.35)";
  roundRect(ctx, x + 1, y + 4, size - 2, size, r);
  ctx.fill();
  const body = ctx.createLinearGradient(0, y, 0, y + size);
  body.addColorStop(0, shade(hex, color === "black" ? 40 : 44));
  body.addColorStop(0.5, hex);
  body.addColorStop(1, shade(hex, -38));
  roundRect(ctx, x, y, size, size, r);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.save();
  roundRect(ctx, x, y, size, size, r);
  ctx.clip();
  const bottom = ctx.createLinearGradient(0, y + size * 0.72, 0, y + size);
  bottom.addColorStop(0, "rgba(0,0,0,0)");
  bottom.addColorStop(1, "rgba(0,0,0,.22)");
  ctx.fillStyle = bottom;
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = "rgba(255,255,255,.38)";
  ctx.beginPath();
  ctx.ellipse(x + size * 0.36, y + size * 0.2, size * 0.26, size * 0.1, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.55)";
  ctx.beginPath();
  ctx.arc(x + size * 0.18, y + size * 0.2, size * 0.04, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  roundRect(ctx, x + 0.5, y + 0.5, size - 1, size - 1, r);
  ctx.lineWidth = 1;
  ctx.strokeStyle = color === "black" ? "rgba(255,255,255,.34)" : "rgba(255,255,255,.22)";
  ctx.stroke();
  drawShape(ctx, x + size / 2, y + size / 2 + 1, size, COLORS[color].shape, inkFor(color));
  const sprite = { canvas, pad, w: size + pad * 2, h: size + pad * 2 + 4 };
  sprites.set(key, sprite);
  return sprite;
}

function drawCell(ctx, x, y, size, color, scale = 1) {
  const sprite = jellySprite(color, size);
  if (scale === 1) {
    ctx.drawImage(sprite.canvas, x - sprite.pad, y - sprite.pad, sprite.w, sprite.h);
    return;
  }
  const cx = x + size / 2;
  const cy = y + size / 2;
  ctx.drawImage(sprite.canvas, cx - (sprite.w / 2) * scale, cy - (size / 2 + sprite.pad) * scale, sprite.w * scale, sprite.h * scale);
}

function drawSky(ctx, w, h) {
  if (art.sky) {
    if (!skyCache || skyCache.w !== w || skyCache.h !== h) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(w * 2);
      canvas.height = Math.round(h * 2);
      const c = canvas.getContext("2d");
      const img = art.sky;
      const ratio = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
      const dw = img.naturalWidth * ratio;
      const dh = img.naturalHeight * ratio;
      c.drawImage(img, (canvas.width - dw) / 2, canvas.height - dh, dw, dh);
      c.fillStyle = "rgba(6,9,18,.38)";
      c.fillRect(0, 0, canvas.width, canvas.height);
      skyCache = { canvas, w, h };
    }
    ctx.drawImage(skyCache.canvas, 0, 0, w, h);
  } else {
    const background = ctx.createLinearGradient(0, 0, 0, h);
    background.addColorStop(0, "#121a2e");
    background.addColorStop(1, "#0a0f1b");
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, w, h);
  }
}

function drawLanes(ctx, layout) {
  const { barX, cell, gap, deathTop, barW } = layout;
  const count = Math.max(1, Math.round((barW + gap) / (cell + gap)));
  ctx.fillStyle = "rgba(255,255,255,.025)";
  for (let j = 0; j < count; j += 1) {
    roundRect(ctx, barX + j * (cell + gap), 0, cell, deathTop, 8);
    ctx.fill();
  }
}

function drawDeath(ctx, game, time) {
  const { w, h, deathTop } = game.layout;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, deathTop, w, h - deathTop);
  ctx.clip();
  ctx.fillStyle = "rgba(120,14,30,.55)";
  ctx.fillRect(0, deathTop, w, h - deathTop);
  ctx.strokeStyle = "rgba(255,59,78,.45)";
  ctx.lineWidth = 7;
  const shift = (time * 18) % 20;
  for (let x = -h; x < w + h; x += 20) {
    ctx.beginPath();
    ctx.moveTo(x + shift, h);
    ctx.lineTo(x + shift + (h - deathTop), deathTop);
    ctx.stroke();
  }
  ctx.restore();
  const pulse = game.danger ? 0.6 + 0.4 * Math.sin(time * 8) : 0.5;
  const glow = ctx.createLinearGradient(0, deathTop - 22, 0, deathTop);
  glow.addColorStop(0, "rgba(255,59,78,0)");
  glow.addColorStop(1, `rgba(255,59,78,${0.28 * pulse + 0.08})`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, deathTop - 22, w, 22);
  ctx.fillStyle = `rgba(255,120,130,${0.6 + 0.4 * pulse})`;
  ctx.fillRect(0, deathTop - 1, w, 2);
}

function drawTrail(ctx, layout, bar, alpha) {
  const { barX, cell, gap } = layout;
  bar.colors.forEach((color, j) => {
    const x = barX + j * (cell + gap);
    const g = ctx.createLinearGradient(0, bar.y - 46, 0, bar.y + 4);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, COLORS[color].hex);
    ctx.globalAlpha = 0.16 * alpha;
    ctx.fillStyle = g;
    ctx.fillRect(x + cell * 0.18, bar.y - 46, cell * 0.64, 50);
  });
  ctx.globalAlpha = 1;
}

function litIndexes(lock, board, bar) {
  if (!lock || lock.bar.id !== bar.id) return [];
  const filled = board.filter(Boolean).length;
  const last = bar.colors.length - 1;
  const list = [];
  for (let i = 0; i < filled; i += 1) list.push(lock.forward ? i : last - i);
  return list;
}

function drawBarsOnLayout(ctx, game, fx, time, layout, bars, lock, board) {
  const { barX, barW, cell, gap } = layout;
  const lockId = lock?.bar.id;
  const nearest = bars.reduce((best, bar) => (!best || bar.y > best.y ? bar : best), null);
  for (const bar of bars) {
    const born = fx.state.enter.get(bar.id);
    const t = born === undefined ? 1 : Math.min(1, (time - born) / 0.42);
    const scale = 0.55 + 0.45 * ease.outBack(t);
    const alpha = Math.min(1, t * 2.2);
    const dim = lockId && lockId !== bar.id ? 0.55 : 1;
    drawTrail(ctx, layout, bar, alpha * dim);
    ctx.globalAlpha = alpha * dim;
    const lit = litIndexes(lock, board, bar);
    if (lockId === bar.id) {
      ctx.save();
      ctx.shadowColor = "rgba(255,230,160,.85)";
      ctx.shadowBlur = 16;
      ctx.strokeStyle = "rgba(255,236,190,.95)";
      ctx.lineWidth = 2;
      roundRect(ctx, barX - 6, bar.y - 6, barW + 12, cell + 12, 18);
      ctx.stroke();
      ctx.restore();
    } else if (!lockId && bar === nearest && game.phase === "playing") {
      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = -time * 20;
      ctx.strokeStyle = "rgba(255,255,255,.32)";
      ctx.lineWidth = 1.5;
      roundRect(ctx, barX - 6, bar.y - 6, barW + 12, cell + 12, 18);
      ctx.stroke();
      ctx.restore();
    }
    bar.colors.forEach((color, j) => {
      const x = barX + j * (cell + gap);
      const at = fx.state.lit.get(`${bar.id}:${lit.indexOf(j) >= 0 ? lit.indexOf(j) : -1}`);
      let pop = 1;
      if (lit.includes(j) && at !== undefined) {
        const p = Math.min(1, (time - at) / 0.25);
        pop = 1 + 0.16 * Math.sin(p * Math.PI);
      }
      drawCell(ctx, x, bar.y, cell, color, scale * pop);
      if (game.lucky?.left > 0 && color === game.lucky.color) {
        ctx.strokeStyle = "rgba(255,194,51,.9)";
        ctx.lineWidth = 2;
        roundRect(ctx, x - 2, bar.y - 2, cell + 4, cell + 4, cell * 0.28);
        ctx.stroke();
      }
      if (lit.includes(j)) {
        ctx.save();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 3;
        ctx.shadowColor = "rgba(255,255,255,.9)";
        ctx.shadowBlur = 10;
        roundRect(ctx, x + 1, bar.y + 1, cell - 2, cell - 2, cell * 0.24);
        ctx.stroke();
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(x + cell - 7, bar.y + 7, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#1a7a46";
        ctx.lineWidth = 1.8;
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.moveTo(x + cell - 9.5, bar.y + 7);
        ctx.lineTo(x + cell - 7.5, bar.y + 9);
        ctx.lineTo(x + cell - 4.5, bar.y + 5);
        ctx.stroke();
        ctx.restore();
      }
    });
    ctx.globalAlpha = 1;
  }
}

function drawBars(ctx, game, fx, time) {
  if (game.mode === "rush" && game.bars.length) {
    const bar = game.bars[0];
    const mid = game.layout.w / 2;
    const next = game.rush.next;
    ctx.save();
    ctx.textAlign = "center";
    ctx.font = "bold 13px system-ui";
    ctx.fillStyle = "#c4c3ed";
    ctx.fillText(next.reverse ? "下一条  ←" : "下一条  →", mid, bar.y * .28);
    next.colors.forEach((id, i) => drawCell(ctx, mid + (i - 2) * 30 - 12, bar.y * .28 + 10, 24, id));
    const y = bar.y + game.layout.cell + 22;
    ctx.fillStyle = bar.reverse ? "#ffcd69" : "#68eed9";
    roundRect(ctx, mid - 109, y, 218, 40, 20);
    ctx.fill();
    ctx.fillStyle = "#211935";
    ctx.font = "900 17px system-ui";
    ctx.fillText(bar.reverse ? "←  从右往左  ×2" : "从左往右  ×2  →", mid, y + 26);
    ctx.restore();
  }
  drawBarsOnLayout(ctx, game, fx, time, game.layout, game.bars, game.lock, game.board);
}

function drawVersus(ctx, game, fx, time) {
  const layout = game.layout;
  const { deathTop, w, h, gutter } = layout;
  const out = layout.out || layout.a;
  const inn = layout.in || layout.b;
  const split = out.x0 + out.w;

  ctx.fillStyle = "rgba(91,140,255,.10)";
  ctx.fillRect(out.x0, 0, out.w, deathTop);
  ctx.fillStyle = "rgba(255,107,138,.12)";
  ctx.fillRect(inn.x0, 0, inn.w, deathTop);

  if (gutter > 0) {
    ctx.fillStyle = "rgba(8,10,18,.35)";
    ctx.fillRect(split, 0, gutter, deathTop);
  }

  drawLanes(ctx, { ...out, deathTop });
  drawLanes(ctx, { ...inn, deathTop });

  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,.16)";
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.moveTo(split + gutter / 2, 10);
  ctx.lineTo(split + gutter / 2, deathTop - 6);
  ctx.stroke();
  ctx.restore();

  const me = game.versus.me;
  drawBarsOnLayout(ctx, game, fx, time, out, game.versus.outbound || [], null, [null, null]);
  drawBarsOnLayout(ctx, game, fx, time, inn, me.bars, me.lock, me.board);

  // Death zone only under the inbound (right) lane.
  ctx.save();
  ctx.beginPath();
  ctx.rect(inn.x0, deathTop, inn.w, h - deathTop);
  ctx.clip();
  ctx.fillStyle = "rgba(120,14,30,.55)";
  ctx.fillRect(inn.x0, deathTop, inn.w, h - deathTop);
  const pulse = game.danger ? 0.6 + 0.4 * Math.sin(time * 8) : 0.5;
  const glow = ctx.createLinearGradient(0, deathTop - 22, 0, deathTop);
  glow.addColorStop(0, "rgba(255,59,78,0)");
  glow.addColorStop(1, `rgba(255,59,78,${0.28 * pulse + 0.08})`);
  ctx.fillStyle = glow;
  ctx.fillRect(inn.x0, deathTop - 22, inn.w, 22);
  ctx.fillStyle = `rgba(255,120,130,${0.6 + 0.4 * pulse})`;
  ctx.fillRect(inn.x0, deathTop - 1, inn.w, 2);
  ctx.restore();

  ctx.fillStyle = "rgba(180,210,255,.7)";
  ctx.font = '700 11px "PingFang SC", sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("我丢出 ↑", out.barX + out.barW / 2, 18);
  ctx.fillStyle = "rgba(255,180,190,.75)";
  ctx.fillText("砸过来 ↓", inn.barX + inn.barW / 2, 18);
}

function drawGhosts(ctx, game, fx) {
  const { barX, barW, cell, gap } = game.layout;
  for (const ghost of fx.state.ghosts) {
    if (ghost.t >= ghost.popAt) continue;
    const cx = barX + barW / 2;
    let colors = ghost.colors;
    let sx = 1;
    if (ghost.flip && ghost.t < ghost.flip) {
      const p = ghost.t / ghost.flip;
      sx = Math.abs(Math.cos(p * Math.PI));
      if (p > 0.5) colors = colors.slice().reverse();
    } else if (ghost.mirror) colors = colors.slice().reverse();
    const toPop = ghost.popAt - ghost.t;
    ctx.save();
    ctx.translate(cx, 0);
    ctx.scale(Math.max(0.04, sx), 1);
    ctx.translate(-cx, 0);
    if (ghost.kind === "erase") ctx.globalAlpha = Math.max(0, toPop / ghost.popAt);
    colors.forEach((color, j) => {
      const x = barX + j * (cell + gap);
      drawCell(ctx, x, ghost.y, cell, color);
      const landAt = (ghost.flip || 0) + 0.04 * j + 0.22;
      if (ghost.kind === "clear" && ghost.t >= landAt) {
        const p = Math.min(1, (ghost.t - landAt) / 0.12);
        ctx.fillStyle = `rgba(255,255,255,${0.55 * (1 - p) + 0.15})`;
        roundRect(ctx, x, ghost.y, cell, cell, cell * 0.24);
        ctx.fill();
      }
    });
    if (toPop < 0.08) {
      ctx.fillStyle = `rgba(255,255,255,${1 - toPop / 0.08})`;
      roundRect(ctx, barX - 2, ghost.y - 2, barW + 4, cell + 4, 16);
      ctx.fill();
    }
    if (ghost.kind === "erase") {
      const p = 1 - toPop / ghost.popAt;
      ctx.fillStyle = "rgba(255,255,255,.85)";
      ctx.fillRect(barX + barW * p - 3, ghost.y - 6, 6, cell + 12);
    }
    ctx.restore();
  }
}

function drawFxBits(ctx, fx) {
  const { shards, particles, splats, rings, titles } = fx.state;
  for (const splat of splats) {
    if (!art.splat) break;
    const p = 1 - splat.life / splat.max;
    ctx.save();
    ctx.globalAlpha = 0.55 * (1 - p);
    ctx.translate(splat.x, splat.y);
    ctx.rotate(splat.rot);
    const size = splat.size * (0.7 + 0.5 * ease.outCubic(p));
    ctx.drawImage(art.splat, -size / 2, -size / 2, size, size);
    ctx.restore();
  }
  for (const ring of rings) {
    const p = 1 - ring.life / ring.max;
    ctx.strokeStyle = `rgba(${ring.color},${(1 - p) * 0.8})`;
    ctx.lineWidth = 4 * (1 - p) + 1;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.r + ring.grow * ease.outCubic(p) * 0.4, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const shard of shards) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, (shard.life / shard.max) * 1.6);
    ctx.translate(shard.x, shard.y);
    ctx.rotate(shard.rot);
    ctx.fillStyle = shard.color;
    roundRect(ctx, -shard.size / 2, -shard.size / 2, shard.size, shard.size, shard.size * 0.28);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.35)";
    ctx.fillRect(-shard.size / 2 + 3, -shard.size / 2 + 3, shard.size * 0.4, shard.size * 0.16);
    ctx.restore();
  }
  for (const particle of particles) {
    ctx.globalAlpha = Math.max(0, particle.life / particle.max);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const title of titles) {
    const p = 1 - title.life / title.max;
    const scale = p < 0.2 ? ease.outBack(p / 0.2) : 1;
    ctx.save();
    ctx.globalAlpha = p > 0.75 ? (1 - p) / 0.25 : 1;
    ctx.translate(title.x, title.y);
    ctx.scale(scale, scale);
    ctx.font = "900 26px \"PingFang SC\", sans-serif";
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(20,10,30,.85)";
    ctx.strokeText(title.text, 0, 0);
    const g = ctx.createLinearGradient(0, -20, 0, 6);
    g.addColorStop(0, title.gold ? "#fff3bf" : "#ffffff");
    g.addColorStop(1, title.gold ? "#ffb02e" : "#9fe8ff");
    ctx.fillStyle = g;
    ctx.fillText(title.text, 0, 0);
    ctx.restore();
  }
}

export function draw(ctx, game, fx, time) {
  const layout = game.layout;
  const { w, h } = layout;
  ctx.save();
  drawSky(ctx, w, h);
  const shake = fx.state.shake;
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 22, (Math.random() - 0.5) * shake * 16);
  if (game.phase !== "home" && game.mode === "versus" && game.versus && (layout.out || layout.a)) {
    drawVersus(ctx, game, fx, time);
  } else if (game.phase !== "home") {
    drawLanes(ctx, layout);
    drawBars(ctx, game, fx, time);
    drawGhosts(ctx, game, fx);
    drawDeath(ctx, game, time);
  } else {
    drawDeath(ctx, game, time);
  }
  drawFxBits(ctx, fx);
  ctx.restore();
}

export { drawCell };
