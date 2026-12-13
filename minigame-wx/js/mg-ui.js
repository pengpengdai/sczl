import { COLORS, LEVEL_SELECT_COUNT } from "./levels.js";
import { ITEM_KEYS, ITEMS } from "./shop.js";

/** Lightweight canvas UI for WeChat / Douyin mini-games (no DOM). */

function hit(box, x, y) {
  return box && x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, w, h, radius);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function btn(x, y, w, h, label, id) {
  return { x, y, w, h, label, id };
}

export function createMgUI(game, canvas) {
  const hits = [];
  let toast = "";
  let toastT = 0;

  function pushHit(box) {
    if (box) hits.push(box);
  }

  function clearHits() {
    hits.length = 0;
  }

  function drawRound(ctx, x, y, w, h, r, fill, stroke) {
    roundRectPath(ctx, x, y, w, h, r);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  function drawLabel(ctx, text, x, y, opts = {}) {
    ctx.fillStyle = opts.color || "#f5f5f7";
    ctx.font = opts.font || '600 14px "PingFang SC", sans-serif';
    ctx.textAlign = opts.align || "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
  }

  function drawButton(ctx, box, fill = "rgba(255,255,255,.12)") {
    drawRound(ctx, box.x, box.y, box.w, box.h, 14, fill, "rgba(255,255,255,.16)");
    drawLabel(ctx, box.label, box.x + box.w / 2, box.y + box.h / 2, { font: '700 15px "PingFang SC", sans-serif' });
    pushHit(box);
  }

  function layout() {
    const w = canvas.width / (canvas._dpr || 1);
    const h = canvas.height / (canvas._dpr || 1);
    return { w, h, trayH: Math.min(210, h * 0.34), hudH: 56 };
  }

  function drawHome(ctx, L) {
    drawLabel(ctx, "色彩坠落", L.w / 2, L.h * 0.28, { font: '900 36px "PingFang SC", sans-serif' });
    drawLabel(ctx, "点色 · 调色 · 抢在落地前", L.w / 2, L.h * 0.28 + 36, { color: "#9a9aaa", font: "14px sans-serif" });
    const bw = Math.min(260, L.w - 48);
    const bx = (L.w - bw) / 2;
    let y = L.h * 0.42;
    drawButton(ctx, btn(bx, y, bw, 48, `继续第 ${game.meta.level || 1} 关`, "play"), "rgba(255,120,90,.85)");
    y += 60;
    const gap = 10;
    const tw = (bw - gap) / 2;
    drawButton(ctx, btn(bx, y, tw, 44, "关卡", "levels"));
    drawButton(ctx, btn(bx + tw + gap, y, tw, 44, "道具店", "shop"));
    y += 54;
    drawButton(ctx, btn(bx, y, bw, 44, "每日挑战", "daily"));
  }

  function drawLevels(ctx, L) {
    drawLabel(ctx, "关卡解锁", L.w / 2, 48, { font: '800 24px "PingFang SC", sans-serif' });
    const unlocked = game.unlockedLevel();
    const cols = 5;
    const size = Math.min(52, (L.w - 40) / cols - 8);
    const total = Math.min(LEVEL_SELECT_COUNT, unlocked + 2);
    for (let n = 1; n <= total; n += 1) {
      const col = (n - 1) % cols;
      const row = Math.floor((n - 1) / cols);
      const x = 20 + col * (size + 8);
      const y = 80 + row * (size + 10);
      const open = n <= unlocked;
      const box = btn(x, y, size, size, String(n), open ? `level:${n}` : "noop");
      drawRound(ctx, x, y, size, size, 12, open ? "rgba(255,255,255,.12)" : "rgba(0,0,0,.35)", "rgba(255,255,255,.12)");
      drawLabel(ctx, String(n), x + size / 2, y + size / 2, { color: open ? "#fff" : "#666" });
      if (open) pushHit(box);
    }
    drawButton(ctx, btn((L.w - 160) / 2, L.h - 70, 160, 44, "返回", "home"));
  }

  function drawShop(ctx, L) {
    drawLabel(ctx, `道具店 · ${game.meta.coins || 0} 金币`, L.w / 2, 42, { font: '800 20px "PingFang SC", sans-serif' });
    let y = 70;
    for (const key of ITEM_KEYS.slice(0, 6)) {
      const item = ITEMS[key];
      const stock = game.meta[key] || 0;
      drawRound(ctx, 16, y, L.w - 32, 52, 12, "rgba(0,0,0,.28)", "rgba(255,255,255,.08)");
      drawLabel(ctx, `${item.name}  ×${stock}`, 28, y + 26, { align: "left", font: "600 14px sans-serif" });
      const buy = btn(L.w - 110, y + 10, 86, 32, `${item.price}`, `buy:${key}`);
      drawButton(ctx, buy, "rgba(255,194,51,.25)");
      y += 60;
    }
    drawButton(ctx, btn((L.w - 160) / 2, L.h - 70, 160, 44, "返回", "home"));
  }

  function drawSheet(ctx, L, title, sub, primary, primaryId, secondary = "返回主页", secondaryId = "home") {
    drawRound(ctx, 24, L.h * 0.28, L.w - 48, 220, 18, "rgba(12,14,22,.92)", "rgba(255,255,255,.12)");
    drawLabel(ctx, title, L.w / 2, L.h * 0.28 + 48, { font: '800 26px "PingFang SC", sans-serif' });
    if (sub) drawLabel(ctx, sub, L.w / 2, L.h * 0.28 + 84, { color: "#9a9aaa", font: "13px sans-serif" });
    const bw = Math.min(220, L.w - 80);
    drawButton(ctx, btn((L.w - bw) / 2, L.h * 0.28 + 120, bw, 44, primary, primaryId), "rgba(255,120,90,.9)");
    drawButton(ctx, btn((L.w - bw) / 2, L.h * 0.28 + 172, bw, 40, secondary, secondaryId));
  }

  function drawHud(ctx, L) {
    drawRound(ctx, 0, 0, L.w, L.hudH, 0, "rgba(0,0,0,.35)");
    const level = game.mode === "daily" ? "每日" : `第 ${game.level || 1} 关`;
    drawLabel(ctx, level, 16, L.hudH / 2, { align: "left", font: "700 14px sans-serif" });
    drawLabel(ctx, `♥${game.lives}  ${game.progress || 0}/${game.config?.target || 0}`, L.w / 2, L.hudH / 2);
    const pause = btn(L.w - 52, 10, 40, 36, "Ⅱ", "pause");
    drawButton(ctx, pause, "rgba(255,255,255,.1)");
  }

  function drawTray(ctx, L) {
    const top = L.h - L.trayH;
    drawRound(ctx, 0, top, L.w, L.trayH, 0, "rgba(20,14,10,.92)");
    const boardY = top + 18;
    const cell = 44;
    const gap = 8;
    const boardW = cell * 5 + gap * 4;
    let x = (L.w - boardW) / 2;
    for (let i = 0; i < 5; i += 1) {
      const box = btn(x, boardY, cell, cell, "", `cell:${i}`);
      const fill = game.board[i];
      drawRound(ctx, x, boardY, cell, cell, 12, fill ? COLORS[fill.rainbow ? "red" : fill.color]?.hex || "#888" : "rgba(255,255,255,.06)", "rgba(255,255,255,.14)");
      if (fill?.rainbow) drawLabel(ctx, "彩", x + cell / 2, boardY + cell / 2, { font: "12px sans-serif" });
      pushHit(box);
      x += cell + gap;
    }
    const clear = btn(L.w - 54, boardY, 40, cell, "清", "clear");
    drawButton(ctx, clear, "rgba(255,255,255,.08)");

    const sw = 36;
    const palette = game.palette || [];
    const totalW = palette.length * (sw + 6);
    let px = Math.max(12, (L.w - totalW) / 2);
    const py = boardY + cell + 16;
    palette.forEach((slot, index) => {
      const box = btn(px, py, sw, sw, "", `slot:${index}`);
      drawRound(ctx, px, py, sw, sw, 10, COLORS[slot.id].hex, "rgba(0,0,0,.25)");
      if (!slot.primary) drawLabel(ctx, String(slot.count), px + sw - 8, py + 10, { font: "10px sans-serif", align: "right" });
      pushHit(box);
      px += sw + 6;
    });

    let sx = 12;
    const sy = py + sw + 12;
    for (const key of ["lightning", "magnet", "slow", "heart", "blast"]) {
      const stock = game.meta[key] || 0;
      const box = btn(sx, sy, 42, 28, ITEMS[key].name[0], `act:${key}`);
      drawButton(ctx, box, stock ? "rgba(255,255,255,.1)" : "rgba(0,0,0,.25)");
      drawLabel(ctx, String(stock), sx + 34, sy + 8, { font: "10px sans-serif", align: "right", color: "#ffc233" });
      sx += 48;
    }
  }

  function paint(ctx) {
    clearHits();
    const L = layout();
    const phase = game.phase;
    if (phase === "home") drawHome(ctx, L);
    else if (phase === "levels") drawLevels(ctx, L);
    else if (phase === "shop") drawShop(ctx, L);
    else if (phase === "intro") {
      drawSheet(ctx, L, game.mode === "daily" ? game.config.title : `第 ${game.level} 关`, `目标 ${game.config.target} 条`, "开始", "start");
    } else if (phase === "countdown") {
      drawLabel(ctx, String(Math.max(1, Math.ceil(game.countT))), L.w / 2, L.h / 2, { font: '900 72px "PingFang SC", sans-serif' });
    } else if (phase === "paused") {
      drawSheet(ctx, L, "暂停", "色带停在原地", "继续", "resume");
    } else if (phase === "clear") {
      drawSheet(ctx, L, game.mode === "daily" ? "挑战完成" : "过关", `★${game.stars || 0}  +${game.coinGain || 0}金币`, game.mode === "daily" ? "返回主页" : "下一关", game.mode === "daily" ? "home" : "next");
    } else if (phase === "fail") {
      drawSheet(ctx, L, game.failReason || "失败", `进度 ${game.progress}/${game.config?.target || 0}`, "重新挑战", "retry");
    } else if (phase === "playing" || phase === "burst" || phase === "dying") {
      drawHud(ctx, L);
      drawTray(ctx, L);
      if (game.toastMsg && game.toastT > 0) {
        drawRound(ctx, L.w * 0.1, L.h * 0.18, L.w * 0.8, 36, 12, "rgba(0,0,0,.55)");
        drawLabel(ctx, game.toastMsg, L.w / 2, L.h * 0.18 + 18, { font: "13px sans-serif" });
      }
    }
  }

  function onTap(x, y) {
    const target = [...hits].reverse().find((box) => hit(box, x, y));
    if (!target || target.id === "noop") return;
    const id = target.id;
    if (id === "play") game.startLevel(game.meta.level || 1);
    else if (id === "levels") game.openLevels();
    else if (id === "shop") game.openShop();
    else if (id === "daily") game.startDaily();
    else if (id === "home") game.goHome();
    else if (id === "start") game.beginFromIntro();
    else if (id === "resume") game.resume();
    else if (id === "pause") game.pause(false);
    else if (id === "retry") {
      if (game.mode === "daily") game.startDaily();
      else game.startLevel(game.level);
    } else if (id === "next") game.startLevel(game.level + 1);
    else if (id === "clear") game.use("clear");
    else if (id.startsWith("level:")) game.startLevel(Number(id.slice(6)));
    else if (id.startsWith("buy:")) game.buyItem(id.slice(4));
    else if (id.startsWith("slot:")) game.tap(Number(id.slice(5)));
    else if (id.startsWith("cell:")) game.retrieve(Number(id.slice(5)));
    else if (id.startsWith("act:")) game.use(id.slice(4));
  }

  return { paint, onTap, layout };
}
