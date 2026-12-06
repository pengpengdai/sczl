import { Game } from "../js/game.js";
import { COLORS, makeRng } from "../js/levels.js";
import { draw, drawCell, preloadArt } from "../js/render.js";
import { overlayMarkup, paintCell, paintPalette, paletteMarkup } from "../js/ui.js";

const A = "../assets/";
preloadArt(A);

const cellsHTML = [0, 1, 2, 3, 4].map((i) => `<button class="cell" type="button" data-cell="${i}"><i class="shape"></i></button>`).join("");

function shell() {
  return `
    <header class="hud">
      <div class="who"><img class="avatar" src="${A}avatar-idle.jpg" alt=""><b class="level">第 1 关</b></div>
      <div class="hearts"><img src="${A}heart.svg" alt=""><img src="${A}heart.svg" alt=""><img src="${A}heart.svg" alt=""></div>
      <div class="progress-box"><div class="progress-num"><b class="done">0</b><span class="goal">/5</span></div><div class="track"><i class="fill"></i></div></div>
      <button class="icon-btn" type="button"><img src="${A}icon-pause.svg" alt=""></button>
    </header>
    <div class="stage"><canvas></canvas><div class="vignette"></div><div class="hurt"></div><div class="ice" hidden></div><div class="bolt" hidden></div><div class="banner" hidden></div><div class="toast" hidden></div></div>
    <section class="tray">
      <div class="row board-row">
        <button class="tool" type="button" data-act="lightning"><img src="${A}icon-lightning.svg" alt=""><em>1</em></button>
        <button class="tool" type="button" data-act="freeze"><img src="${A}icon-freeze.svg" alt=""><em>2</em></button>
        <div class="board">${cellsHTML}</div>
        <button class="tool" type="button" data-act="clear"><img src="${A}icon-clear.svg" alt=""></button>
      </div>
      <div class="row paint-row"></div>
    </section>
    <div class="fx-layer"></div>
    <div class="overlay" hidden></div>`;
}

function fakeFx() {
  return { state: { ghosts: [], shards: [], particles: [], splats: [], rings: [], titles: [], enter: new Map(), lit: new Map(), shake: 0, time: 0 } };
}

function makeGame(level, seed = 3) {
  const game = new Game({ rng: makeRng(seed) });
  game.setViewport(363, 616);
  game.startLevel(level);
  game.phase = "playing";
  game.tutorialDone = true;
  game.tutorialPlaced = true;
  game.mixedOnce = true;
  game.toastMsg = "";
  game.bars = [];
  game.events = [];
  return game;
}

function addBar(game, colors, y) {
  const bar = { id: ++game.uid, colors, y, hold: false };
  game.bars.push(bar);
  return bar;
}

function slot(game, id) {
  return game.palette.findIndex((item) => item.id === id);
}

function setMix(game, id, count) {
  const index = slot(game, id);
  if (index >= 0) game.palette[index].count = count;
}

function burstAt(fx, game, bar, spread = 1) {
  const { barX, cell, gap, barW } = game.layout;
  const rng = makeRng(bar.y | 0);
  bar.colors.forEach((color, j) => {
    const cx = barX + j * (cell + gap) + cell / 2;
    const cy = bar.y + cell / 2;
    for (let q = 0; q < 4; q += 1) {
      const ox = (q % 2 ? 1 : -1) * (10 + rng() * 26) * spread;
      const oy = (q < 2 ? -1 : 1) * (8 + rng() * 30) * spread + 18 * spread;
      fx.state.shards.push({ x: cx + ox, y: cy + oy, size: cell * 0.44, color: COLORS[color].hex, rot: rng() * 3, life: 0.7, max: 0.95 });
    }
    for (let n = 0; n < 9; n += 1) {
      const angle = rng() * Math.PI * 2;
      const dist = (20 + rng() * 70) * spread;
      fx.state.particles.push({ x: cx + Math.cos(angle) * dist, y: cy + Math.sin(angle) * dist, size: 2 + rng() * 3, color: COLORS[color].hex, life: 0.5, max: 0.75 });
    }
  });
  fx.state.splats.push({ x: barX + barW / 2, y: bar.y + cell / 2, size: barW * 0.9, life: 0.45, max: 0.7, rot: 1.2 });
  fx.state.rings.push({ x: barX + barW / 2, y: bar.y + cell / 2, r: 20, grow: 420, life: 0.22, max: 0.4, color: "255,255,255" });
}

function paintHud(phone, game, { mood = "idle", done, lives = game.lives } = {}) {
  const target = game.config.target;
  const count = done ?? game.progress;
  phone.querySelector(".level").textContent = `第 ${game.level} 关`;
  phone.querySelector(".done").textContent = String(count);
  phone.querySelector(".goal").textContent = `/${target}`;
  const ratio = count / target;
  const fill = phone.querySelector(".fill");
  fill.style.width = `${ratio * 100}%`;
  fill.style.background = ratio < 0.5 ? "linear-gradient(90deg,#33d1c2,#5ee6d6)" : ratio < 0.85 ? "linear-gradient(90deg,#ff9a3d,#ffc233)" : "linear-gradient(90deg,#ff3b4e,#ff7a5a)";
  phone.querySelectorAll(".hearts img").forEach((img, index) => {
    img.src = `${A}${index < lives ? "heart" : "heart-broken"}.svg`;
    img.classList.toggle("lost", index >= lives);
  });
  phone.querySelector(".hearts").classList.toggle("last", lives === 1);
  phone.querySelector(".avatar").src = `${A}avatar-${mood}.jpg`;
}

function paintTray(phone, game) {
  const row = phone.querySelector(".paint-row");
  row.innerHTML = paletteMarkup(game, A);
  paintPalette(row, game);
  phone.querySelectorAll("[data-cell]").forEach((node, index) => paintCell(node, game.board[index]));
  const next = game.nextCell();
  phone.querySelectorAll("[data-cell]").forEach((node, index) => node.classList.toggle("next", game.phase === "playing" && index === next));
  const freeze = phone.querySelector('[data-act="freeze"]');
  freeze.classList.toggle("gone", game.config.items.freeze <= 0);
  freeze.querySelector("em").textContent = String(game.items.freeze);
  phone.querySelector('[data-act="clear"]').classList.toggle("off", !game.board[0]);
}

function pin(phone, selector, text, side = "right") {
  const target = phone.querySelector(selector);
  if (!target) return;
  const tag = document.createElement("span");
  tag.className = `pin ${side}`;
  tag.textContent = text;
  target.style.position ||= "relative";
  target.appendChild(tag);
}

const SCENES = [
  {
    title: "01 主页",
    notes: [
      "主视觉 <code>assets/key-art.jpg</code> 圆形遮罩，上浮 70，3 秒轻飘。",
      "主按钮高 52、圆角 18，橙色渐变加 3px 底影。按下时下沉 2px。",
      "背后的对局压到 30% 透明度，不和主页抢视线。",
    ],
    level: 1,
    setup(game) {
      game.phase = "home";
    },
    overlay: true,
    decorate(phone) {
      phone.classList.add("is-home");
    },
  },
  {
    title: "02 开场",
    notes: [
      "只给一行提示：第 2 关教绿色，第 3 关教紫色和冻结，第 5 关教黑色。",
      "色库用和游戏里相同的软糖块，形状也一致。",
      "2.5 秒自动开始。只有第 1 关有 3-2-1 倒数。",
    ],
    level: 2,
    setup(game) {
      game.phase = "intro";
    },
    overlay: true,
  },
  {
    title: "03 对局",
    notes: [
      "托盘两行铺满宽度。第一行：冻结、5 格画板、清空。第二行：原色 | 间色 | 万能色。",
      "原色没有角标，表示不限量。间色右下角是剩余次数，最多 4。",
      "间色为 0 时变成空心槽，中间直接画出配方（紫 = 红 + 蓝），不用记。",
      "画板为空时，最靠近死亡线的色带画虚线框，提示下一条打它。",
      "下一个要填的格子是暖色虚线并呼吸，玩家不用找。",
    ],
    level: 3,
    setup(game) {
      addBar(game, ["yellow", "purple", "red", "green", "blue"], 70);
      addBar(game, ["blue", "green", "red", "yellow", "red"], 300);
      setMix(game, "green", 2);
      game.progress = 12;
    },
    pins: [["[data-slot='3'] ", "间色 ×2"], ["[data-slot='4']", "空槽画配方"], ["[data-cell='0']", "下一格", "left"]],
  },
  {
    title: "04 锁定前缀",
    notes: [
      "点颜色直接进最左边的空格。拖拽只用来调色。",
      "每填一格，找当前顺序能对上的色带（正着、倒着都算），多条都对上时锁最靠近死亡线的那条。",
      "锁定的色带描一圈暖白光，对上的格子加白框和对勾，其他色带压暗到 55%。",
      "填错的那一格不会落下：红框弹回颜料槽，颜料不扣。",
    ],
    level: 3,
    setup(game) {
      addBar(game, ["yellow", "purple", "red", "green", "blue"], 120);
      addBar(game, ["blue", "green", "red", "yellow", "red"], 330);
      setMix(game, "green", 2);
      game.tap(slot(game, "blue"));
      game.tap(slot(game, "green"));
      game.tap(slot(game, "red"));
      game.progress = 13;
    },
  },
  {
    title: "05 拖拽调色",
    notes: [
      "按住原色移动超过 8px 就进入拖拽。原槽变淡到 45%，影子跟手上浮 6px。",
      "影子进入目标槽半径 +17px，就被吸过去 55%，变成果冻形状。目标槽放大 1.16 加白圈。",
      "能调出来时，结果所在的间色槽跟着跳；调不出来时，目标槽是红圈。",
      "松手成功：影子缩进去，间色槽转一圈墨水旋涡，并飘出 +2。",
    ],
    level: 3,
    setup(game) {
      addBar(game, ["purple", "red", "blue", "purple", "yellow"], 260);
      setMix(game, "green", 1);
      game.hover = { kind: "slot", index: slot(game, "blue"), ...game.previewMix(slot(game, "red"), slot(game, "blue")) };
    },
    decorate(phone, game) {
      const red = phone.querySelector(`[data-slot="${slot(game, "red")}"]`);
      const blue = phone.querySelector(`[data-slot="${slot(game, "blue")}"]`);
      const purple = phone.querySelector(`[data-slot="${slot(game, "purple")}"]`);
      red.classList.add("lifted");
      blue.classList.add("magnet");
      purple.classList.add("incoming");
      requestAnimationFrame(() => {
        const ghost = document.createElement("div");
        ghost.className = "ghost magnet design-ghost";
        ghost.style.setProperty("--c", COLORS.red.hex);
        ghost.dataset.pigment = "red";
        ghost.innerHTML = '<i class="shape circle"></i>';
        const a = phone.getBoundingClientRect();
        const b = blue.getBoundingClientRect();
        const scale = a.width / 375;
        ghost.style.left = `${(b.left - a.left + b.width / 2) / scale + 10}px`;
        ghost.style.top = `${(b.top - a.top + b.height / 2) / scale - 14}px`;
        phone.appendChild(ghost);
      });
    },
  },
  {
    title: "06 危险",
    notes: [
      "色带进入死亡线前 80px、进度过 90%，或只剩 1 颗心时，四边红光呼吸 1.1s。",
      "死亡线上方 22px 渐变红光跟着变亮。最后一颗心按心跳节奏跳。",
      "头像换成担心的表情。底边在 40px 内击落记「千钧一发」，慢放 0.25s 并额外加分。",
    ],
    level: 5,
    setup(game) {
      addBar(game, ["red", "black", "yellow", "blue", "green"], game.layout.deathTop - game.layout.cell - 42);
      addBar(game, ["blue", "yellow", "purple", "red", "red"], 190);
      setMix(game, "green", 1);
      setMix(game, "black", 1);
      game.lives = 1;
      game.danger = true;
      game.progress = 46;
    },
    hud: { mood: "worry" },
    decorate(phone) {
      phone.querySelector(".vignette").classList.add("on");
    },
  },
  {
    title: "07 扣命",
    notes: [
      "底边越过死亡线 12px：色带在线上炸开，扣 1 颗心，连击清零。",
      "游戏区红闪 520ms，画面抖 0.4s。HUD 上那颗心放大 1.8 后换成碎心。",
      "锁着这条色带时，画板自动退回，间色和万能色还给槽位。",
      "第 1 关不扣心：色带弹回顶部，提示一次。",
    ],
    level: 5,
    setup(game, fx) {
      addBar(game, ["blue", "yellow", "purple", "red", "red"], 230);
      const lost = { colors: ["red", "black", "yellow", "blue", "green"], y: game.layout.deathTop - game.layout.cell + 8 };
      burstAt(fx, game, lost, 0.8);
      fx.state.rings[0].color = "255,59,78";
      game.lives = 2;
      game.progress = 31;
    },
    hud: { mood: "fail" },
    decorate(phone) {
      phone.querySelector(".hurt").style.opacity = ".55";
      phone.querySelectorAll(".hearts img")[2].style.transform = "scale(1.5) rotate(-14deg)";
    },
  },
  {
    title: "08 击落瞬间",
    notes: [
      "画板 5 格依次飞上色带：每格间隔 40ms、用时 220ms，向上带 30px 弧线，加速进入。",
      "全部落定后整条闪白 80ms，再碎成 20 块带重力的碎片，加 45 粒颜料、溅墨和一圈白环。",
      "分数先在色带上方弹出，再飞进 HUD 进度数字。进度条鼓 1.08，数字放大 1.5 变金。",
      "称号在原位升起：连色 / 调色师 / 色彩风暴，千钧一发和镜像用金色。",
    ],
    level: 4,
    setup(game, fx) {
      addBar(game, ["purple", "yellow", "blue", "green", "red"], 90);
      const hit = { colors: ["green", "red", "blue", "yellow", "red"], y: 300 };
      burstAt(fx, game, hit);
      fx.state.titles.push({ text: "调色师", x: game.layout.w / 2, y: 280, life: 1, max: 1.1, gold: false });
      game.progress = 18;
    },
    hud: { mood: "cheer" },
    decorate(phone) {
      const fly = document.createElement("div");
      fly.className = "score-fly";
      fly.textContent = "+140";
      Object.assign(fly.style, { left: "246px", top: "190px", transform: "translate(-50%,-50%) scale(1.1)" });
      phone.querySelector(".fx-layer").appendChild(fly);
    },
  },
  {
    title: "09 过关",
    notes: [
      "最后一条击落后，场上剩下的色带每 140ms 连锁爆开一条，不计进度。",
      "结算卡带弹性升起 450ms，头像跳出来。三颗星依次盖章：2.6 倍缩回、转 30°、各 420ms。",
      "分数 300ms 后开始滚动 600ms。奖励 = 剩余道具 × 50 + 剩余心 × 30 + 残留色带 × 20 + 剩余间色 × 5。",
    ],
    level: 4,
    setup(game) {
      game.phase = "clear";
      game.stars = 3;
      game.elapsed = 212;
      game.bestCombo = 4;
      game.lives = 2;
      game.score = 4860;
      game.coinGain = 270;
      game.progress = 40;
    },
    overlay: true,
    decorate(phone, game) {
      phone.querySelector("[data-score]").textContent = String(game.score);
      phone.querySelectorAll(".star").forEach((star) => { star.style.animation = "none"; });
      phone.querySelectorAll(".coins i").forEach((coin) => { coin.style.animation = "none"; });
    },
  },
  {
    title: "10 失败",
    notes: [
      "第三颗心碎掉时进入 0.9s 慢放（0.3 倍），游戏区去色到 15% 饱和度。",
      "随后结算卡升起。重新挑战一步回到同一关开场，心回满 3 颗。",
    ],
    level: 3,
    setup(game) {
      addBar(game, ["yellow", "purple", "red", "green", "blue"], 160);
      game.phase = "fail";
      game.lives = 0;
      game.progress = 19;
      game.failReason = "三条色带越线";
    },
    hud: { mood: "fail" },
    overlay: true,
    decorate(phone) {
      phone.querySelector(".stage").classList.add("dying");
    },
  },
  {
    title: "11 随机事件",
    notes: [
      "第 4 关起，进度到 60% 触发一次。横幅从顶部弹入，2.6 秒后收起，不挡操作。",
      "幸运色 45%：含该色的色带进度 +2（最多 3 条），色带格和颜料槽都描金。",
      "橡皮擦 35%：直接擦掉最靠近死亡线的那条色带。狂暴 20%：场上叠满三条时得分 ×2。",
    ],
    level: 4,
    setup(game) {
      addBar(game, ["blue", "purple", "red", "blue", "yellow"], 120);
      addBar(game, ["green", "blue", "yellow", "red", "purple"], 320);
      setMix(game, "purple", 3);
      game.lucky = { color: "blue", left: 3 };
      game.progress = 24;
    },
    decorate(phone, game) {
      const banner = phone.querySelector(".banner");
      banner.hidden = false;
      banner.style.animation = "none";
      banner.innerHTML = "<b>幸运色</b><span>蓝 · 含这个颜色的色带进度 +2</span>";
      phone.querySelector(`[data-slot="${slot(game, "blue")}"]`).classList.add("gold");
    },
  },
  {
    title: "12 冻结",
    notes: [
      "雪花按钮：色带停 3 秒，不生成新色带。调色、填格照常进行。",
      "游戏区罩一层冰蓝，按钮亮成蓝色直到解冻。用完的道具变暗到 38%。",
    ],
    level: 6,
    setup(game) {
      addBar(game, ["black", "red", "yellow", "purple", "blue"], 200);
      addBar(game, ["yellow", "green", "blue", "red", "black"], 400);
      setMix(game, "green", 1);
      setMix(game, "black", 2);
      setMix(game, "purple", 4);
      game.items.freeze = 1;
      game.freezeLeft = 2.4;
      game.tap(slot(game, "yellow"));
      game.progress = 33;
    },
    decorate(phone) {
      phone.querySelector(".ice").hidden = false;
      phone.querySelector('[data-act="freeze"]').classList.add("active");
    },
  },
];

const live = [];

function buildScene(scene) {
  const game = makeGame(scene.level);
  const fx = fakeFx();
  scene.setup(game, fx);
  game.events = [];
  game.danger ||= false;
  const article = document.createElement("article");
  article.className = "shot";
  article.innerHTML = `<div class="frame"><div class="phone">${shell()}</div></div>
    <div class="notes"><h2>${scene.title}</h2><ul>${scene.notes.map((note) => `<li>${note}</li>`).join("")}</ul></div>`;
  const phone = article.querySelector(".phone");
  document.getElementById("gallery").appendChild(article);
  paintHud(phone, game, scene.hud);
  paintTray(phone, game);
  if (scene.overlay) {
    const overlay = phone.querySelector(".overlay");
    overlay.hidden = false;
    overlay.style.animation = "none";
    overlay.classList.toggle("dim", game.phase === "fail" || game.phase === "clear");
    overlay.innerHTML = overlayMarkup(game, A);
    overlay.querySelectorAll(".sheet").forEach((sheet) => { sheet.style.animation = "none"; });
  }
  for (const [selector, text, side] of scene.pins || []) pin(phone, selector, text, side);
  scene.decorate?.(phone, game);
  const canvas = phone.querySelector("canvas");
  live.push({ game, fx, canvas, ctx: canvas.getContext("2d") });
}

SCENES.forEach(buildScene);

function frame(now) {
  for (const item of live) {
    const w = item.canvas.clientWidth || 363;
    const h = item.canvas.clientHeight || 616;
    if (item.canvas.width !== w * 2) {
      item.canvas.width = w * 2;
      item.canvas.height = h * 2;
    }
    item.ctx.setTransform(2, 0, 0, 2, 0, 0);
    item.game.setViewport(w, h);
    draw(item.ctx, item.game, item.fx, now / 1000);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* storyboards */

const images = {};
function load(name) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve((images[name] = img));
    img.onerror = () => resolve(null);
    img.src = `${A}${name}`;
  });
}

const W = 168;
const H = 236;
const BAR = { x: 14, y: 34, size: 24, gap: 4 };
const BOARD = { x: 16, y: 160, size: 23, gap: 4 };
const PAL_Y = 206;

const barX = (j) => BAR.x + j * (BAR.size + BAR.gap);
const boardX = (i) => BOARD.x + i * (BOARD.size + BOARD.gap);

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function base(ctx, { tray = true } = {}) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#131b30");
  g.addColorStop(1, "#0a0f1b");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  if (!tray) return;
  ctx.fillStyle = "#1e1610";
  rr(ctx, 4, 146, W - 8, H - 150, 12);
  ctx.fill();
}

function bar(ctx, colors, { y = BAR.y, lit = [], pop = -1, lock = false, hint = false, white = 0, alpha = 1, sx = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const width = 5 * BAR.size + 4 * BAR.gap;
  const cx = BAR.x + width / 2;
  ctx.translate(cx, 0);
  ctx.scale(sx, 1);
  ctx.translate(-cx, 0);
  if (lock || hint) {
    ctx.strokeStyle = lock ? "rgba(255,236,190,.95)" : "rgba(255,255,255,.4)";
    ctx.setLineDash(hint ? [4, 4] : []);
    ctx.lineWidth = lock ? 2 : 1;
    rr(ctx, BAR.x - 4, y - 4, width + 8, BAR.size + 8, 10);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  colors.forEach((color, j) => {
    drawCell(ctx, barX(j), y, BAR.size, color, j === pop ? 1.16 : 1);
    if (lit.includes(j)) {
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      rr(ctx, barX(j) + 1, y + 1, BAR.size - 2, BAR.size - 2, 6);
      ctx.stroke();
    }
  });
  if (white > 0) {
    ctx.fillStyle = `rgba(255,255,255,${white})`;
    rr(ctx, BAR.x - 2, y - 2, width + 4, BAR.size + 4, 8);
    ctx.fill();
  }
  ctx.restore();
}

function board(ctx, cells, { next = -1, squash = -1 } = {}) {
  cells.forEach((color, i) => {
    const x = boardX(i);
    if (color) {
      if (i === squash) {
        ctx.save();
        ctx.translate(x + BOARD.size / 2, BOARD.y + BOARD.size);
        ctx.scale(1.12, 0.9);
        ctx.translate(-(x + BOARD.size / 2), -(BOARD.y + BOARD.size));
        drawCell(ctx, x, BOARD.y, BOARD.size, color);
        ctx.restore();
      } else drawCell(ctx, x, BOARD.y, BOARD.size, color);
      return;
    }
    ctx.strokeStyle = i === next ? "rgba(255,236,190,.8)" : "rgba(255,255,255,.16)";
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    rr(ctx, x + 0.5, BOARD.y + 0.5, BOARD.size - 1, BOARD.size - 1, 6);
    ctx.stroke();
    ctx.setLineDash([]);
  });
}

function swatch(ctx, x, y, color, { r = 11, ring = "", scale = 1, alpha = 1, badge = "", empty = false } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  if (empty) {
    ctx.strokeStyle = COLORS[color].hex;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    const g = ctx.createLinearGradient(0, -r, 0, r);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.08, COLORS[color].hex);
    g.addColorStop(1, COLORS[color].hex);
    ctx.fillStyle = COLORS[color].hex;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.4)";
    ctx.beginPath();
    ctx.ellipse(-r * 0.25, -r * 0.5, r * 0.4, r * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (ring) {
    ctx.strokeStyle = ring;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, r + 3, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  if (badge) {
    ctx.fillStyle = "#0e0e14";
    rr(ctx, x + r - 6, y + r - 8, 13, 11, 5);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = "700 8px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(badge, x + r + 0.5, y + r);
  }
}

const PAL = { red: 26, yellow: 54, blue: 82, green: 118, purple: 144 };
function palette(ctx, opts = {}) {
  for (const [color, x] of Object.entries(PAL)) {
    const o = opts[color] || {};
    swatch(ctx, x, PAL_Y, color, { badge: color === "green" ? o.badge ?? "0" : color === "purple" ? "0" : "", empty: color === "purple" || (color === "green" && !o.badge), ...o });
  }
}

function arrow(ctx, x1, y1, x2, y2, color = "#ffd978") {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo((x1 + x2) / 2 + (y2 - y1) * 0.15, (y1 + y2) / 2, x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);
  const angle = Math.atan2(y2 - (y1 + y2) / 2, x2 - ((x1 + x2) / 2 + (y2 - y1) * 0.15));
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - 7 * Math.cos(angle - 0.4), y2 - 7 * Math.sin(angle - 0.4));
  ctx.lineTo(x2 - 7 * Math.cos(angle + 0.4), y2 - 7 * Math.sin(angle + 0.4));
  ctx.fill();
}

function text(ctx, value, x, y, { size = 14, color = "#fff", align = "center", weight = 900 } = {}) {
  ctx.font = `${weight} ${size}px "PingFang SC", sans-serif`;
  ctx.textAlign = align;
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(10,6,20,.85)";
  ctx.strokeText(value, x, y);
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

function shardsAround(ctx, colors, y, spread = 1, tint = null) {
  const rng = makeRng(Math.round(y * 7 + spread * 13));
  colors.forEach((color, j) => {
    const cx = barX(j) + BAR.size / 2;
    for (let q = 0; q < 4; q += 1) {
      ctx.save();
      ctx.translate(cx + (rng() - 0.5) * 40 * spread, y + 12 + (rng() - 0.3) * 40 * spread);
      ctx.rotate(rng() * 3);
      ctx.fillStyle = tint || COLORS[color].hex;
      rr(ctx, -5, -5, 10, 10, 3);
      ctx.fill();
      ctx.restore();
    }
    for (let n = 0; n < 5; n += 1) {
      ctx.fillStyle = COLORS[color].hex;
      ctx.beginPath();
      ctx.arc(cx + (rng() - 0.5) * 70 * spread, y + 12 + (rng() - 0.5) * 60 * spread, 1.5 + rng() * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function ring(ctx, x, y, r, color = "255,255,255", alpha = 0.7) {
  ctx.strokeStyle = `rgba(${color},${alpha})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

function death(ctx, y = 128) {
  ctx.fillStyle = "rgba(120,14,30,.6)";
  ctx.fillRect(0, y, W, 16);
  ctx.strokeStyle = "rgba(255,59,78,.5)";
  ctx.lineWidth = 4;
  for (let x = -20; x < W + 20; x += 10) {
    ctx.beginPath();
    ctx.moveTo(x, y + 16);
    ctx.lineTo(x + 16, y);
    ctx.stroke();
  }
  ctx.fillStyle = "#ff7a86";
  ctx.fillRect(0, y - 1, W, 2);
}

function hearts(ctx, lives, { pop = -1, y = 14 } = {}) {
  for (let i = 0; i < 3; i += 1) {
    const img = images[i < lives ? "heart.svg" : "heart-broken.svg"];
    if (!img) continue;
    const size = i === pop ? 26 : 14;
    ctx.drawImage(img, 12 + i * 17 - (size - 14) / 2, y - (size - 14) / 2, size, size);
  }
}

const BAR_COLORS = ["red", "yellow", "blue", "green", "red"];
const BOARDS = [
  {
    title: "A 点按填格",
    lead: "点一下颜色，就飞进下一个空格，色带上对应的格子同时亮起。",
    frames: [
      { t: "0 ms", d: "按下", e: "—", m: "颜料槽缩到 .86，暖色虚线标出下一格", draw(ctx) { base(ctx); bar(ctx, BAR_COLORS, { hint: true }); board(ctx, [null, null, null, null, null], { next: 0 }); palette(ctx, { red: { scale: 0.86, ring: "#fff" } }); } },
      { t: "0–120 ms", d: "120 ms", e: "--spring", m: "从槽中心飞到格中心，圆变方、缩放 .62 → 1", draw(ctx) { base(ctx); bar(ctx, BAR_COLORS, { hint: true }); board(ctx, [null, null, null, null, null], { next: 0 }); palette(ctx); drawCell(ctx, 22, 178, 18, "red"); arrow(ctx, 26, 196, 26, 168); } },
      { t: "140 ms", d: "60 ms", e: "ease-out", m: "落地挤压 1.12 × 0.9，再回弹 .96 × 1.04", draw(ctx) { base(ctx); bar(ctx, BAR_COLORS, { lock: true }); board(ctx, ["red", null, null, null, null], { next: 1, squash: 0 }); palette(ctx); } },
      { t: "200 ms", d: "250 ms", e: "sin", m: "色带第 1 格放大 1.16 再回落，加白框和对勾", draw(ctx) { base(ctx); bar(ctx, BAR_COLORS, { lock: true, lit: [0], pop: 0 }); board(ctx, ["red", null, null, null, null], { next: 1 }); palette(ctx); ring(ctx, barX(0) + 12, BAR.y + 12, 18, "255,236,190", 0.6); } },
      { t: "填错", d: "440 ms", e: "ease-in-out", m: "红框出现在下一格，左右抖 6px 后缩回颜料槽", draw(ctx) { base(ctx); bar(ctx, BAR_COLORS, { lock: true, lit: [0] }); board(ctx, ["red", null, null, null, null]); palette(ctx); drawCell(ctx, boardX(1), BOARD.y, BOARD.size, "blue"); ctx.strokeStyle = "#ff3b4e"; ctx.lineWidth = 2.5; rr(ctx, boardX(1) - 1, BOARD.y - 1, BOARD.size + 2, BOARD.size + 2, 7); ctx.stroke(); arrow(ctx, boardX(1) + 10, BOARD.y + 26, PAL.blue, PAL_Y - 12, "#ff7a86"); } },
    ],
  },
  {
    title: "B 拖拽调色",
    lead: "原色互相拖就能调出间色。拖动中先看到结果，松手才扣。",
    frames: [
      { t: "移动 > 8px", d: "—", e: "—", m: "原槽淡到 45%、缩 .9；影子 50px 跟手，上浮 6px", draw(ctx) { base(ctx); palette(ctx, { yellow: { alpha: 0.45, scale: 0.9 } }); swatch(ctx, 66, 178, "yellow", { r: 13 }); arrow(ctx, 54, 200, 64, 186); } },
      { t: "进入吸附", d: "跟手", e: "lerp .55", m: "距目标中心 < 半径 + 17px：影子被吸 55%，目标放大 1.16 加白圈，绿槽跳动", draw(ctx) { base(ctx); palette(ctx, { yellow: { alpha: 0.45, scale: 0.9 }, blue: { scale: 1.16, ring: "#fff" }, green: { ring: "#3ED07A", scale: 1.1 } }); swatch(ctx, 80, 196, "yellow", { r: 12 }); } },
      { t: "松手 0–160 ms", d: "160 ms", e: "--accel", m: "影子缩到 .4 钻进目标；绿槽亮 1.8 倍再弹回", draw(ctx) { base(ctx); palette(ctx, { green: { badge: "2", scale: 0.8 } }); swatch(ctx, 82, PAL_Y, "yellow", { r: 5, alpha: 0.5 }); ctx.save(); ctx.translate(PAL.green, PAL_Y); for (let i = 0; i < 3; i += 1) { ctx.strokeStyle = ["#FFC233", "#3ED07A", "#3D8BFF"][i]; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 16, i * 2.1, i * 2.1 + 1.4); ctx.stroke(); } ctx.restore(); } },
      { t: "160–700 ms", d: "700 ms", e: "ease-out", m: "墨水旋涡转 420° 放大到 1.7 后散掉，「+2」上飘 34px", draw(ctx) { base(ctx); palette(ctx, { green: { badge: "2" } }); text(ctx, "+2", PAL.green, PAL_Y - 22, { size: 14 }); ring(ctx, PAL.green, PAL_Y, 20, "62,208,122", 0.5); } },
      { t: "调不出", d: "220 ms", e: "--spring", m: "目标红圈，影子带回弹飞回原槽，提示原因", draw(ctx) { base(ctx); palette(ctx, { yellow: { ring: "#ff3b4e" } }); swatch(ctx, 46, 186, "red", { r: 12, alpha: 0.85 }); arrow(ctx, 46, 186, PAL.red + 2, PAL_Y - 12, "#ff7a86"); text(ctx, "这两种颜色调不出新颜色", W / 2, 140, { size: 9, weight: 600 }); } },
    ],
  },
  {
    title: "C 击落",
    lead: "填满第 5 格后的 1.3 秒，是这个游戏最主要的回报。",
    frames: [
      { t: "0 ms", d: "—", e: "—", m: "第 5 次点按落地，画板满，色带 5 格全亮", draw(ctx) { base(ctx); bar(ctx, BAR_COLORS, { y: 70, lock: true, lit: [0, 1, 2, 3, 4] }); board(ctx, BAR_COLORS); palette(ctx); } },
      { t: "0–380 ms", d: "每格 220 ms", e: "--accel", m: "每格间隔 40ms 依次飞上去，带 30px 弧线；镜像时先翻转 160ms", draw(ctx) { base(ctx); bar(ctx, BAR_COLORS, { y: 70 }); board(ctx, [null, null, null, null, null]); palette(ctx); [[0, 78], [1, 104], [2, 128], [3, 150], [4, 160]].forEach(([i, y]) => drawCell(ctx, boardX(i) + (barX(i) - boardX(i)) * (1 - (y - 70) / 90), y, 20, BAR_COLORS[i])); } },
      { t: "380 ms", d: "80 ms", e: "linear", m: "整条闪白，画面抖 0.16s（千钧一发 0.26s）", draw(ctx) { base(ctx); bar(ctx, BAR_COLORS, { y: 70, white: 0.85 }); board(ctx, [null, null, null, null, null]); palette(ctx); } },
      { t: "380–1330 ms", d: "950 ms", e: "重力 1100", m: "每格裂 4 块、9 粒颜料；白环扩 170px；溅墨 0.7s", draw(ctx) { base(ctx); shardsAround(ctx, BAR_COLORS, 70); ring(ctx, W / 2, 82, 50); board(ctx, [null, null, null, null, null]); palette(ctx); } },
      { t: "380–1200 ms", d: "820 ms", e: "ease-in-out", m: "+分先弹到 1.25 倍停一下，再飞进 HUD；称号升起 30px/s", draw(ctx) { base(ctx); text(ctx, "调色师", W / 2, 84, { size: 18, color: "#9fe8ff" }); text(ctx, "+140", 130, 30, { size: 13 }); arrow(ctx, 90, 70, 130, 36); ctx.fillStyle = "#2a2a38"; rr(ctx, 100, 12, 56, 5, 3); ctx.fill(); ctx.fillStyle = "#5ee6d6"; rr(ctx, 100, 12, 24, 5, 3); ctx.fill(); board(ctx, [null, null, null, null, null], { next: 0 }); palette(ctx); } },
    ],
  },
  {
    title: "D 扣命",
    lead: "越线不再一次判死。三颗心让失误有代价，但不至于一下就结束。",
    frames: [
      { t: "越线", d: "—", e: "—", m: "底边越过死亡线 12px", draw(ctx) { base(ctx, { tray: false }); hearts(ctx, 3); death(ctx, 150); bar(ctx, BAR_COLORS, { y: 138 }); } },
      { t: "0 ms", d: "520 ms", e: "ease-out", m: "色带炸开，游戏区红闪 .85 → 0，抖 0.4s、幅度 22px", draw(ctx) { base(ctx, { tray: false }); ctx.fillStyle = "rgba(255,40,60,.35)"; ctx.fillRect(0, 0, W, H); hearts(ctx, 3); death(ctx, 150); shardsAround(ctx, BAR_COLORS, 126, 0.8); ring(ctx, W / 2, 150, 40, "255,59,78"); } },
      { t: "0–560 ms", d: "560 ms", e: "--spring", m: "第 3 颗心放大 1.8、转 -8°，再换成碎心落下 4px", draw(ctx) { base(ctx, { tray: false }); hearts(ctx, 2, { pop: 2, y: 60 }); death(ctx, 150); text(ctx, "连击清零", W / 2, 120, { size: 11, weight: 700, color: "#ffb4bc" }); } },
      { t: "画板退回", d: "200 ms", e: "--accel", m: "锁的就是这条时，已填格子飞回各自的槽", draw(ctx) { base(ctx); hearts(ctx, 2); board(ctx, [null, null, null, null, null]); drawCell(ctx, 36, 182, 16, "green"); drawCell(ctx, 70, 176, 16, "blue"); arrow(ctx, boardX(0) + 10, BOARD.y + 12, PAL.green, PAL_Y - 12); arrow(ctx, boardX(1) + 10, BOARD.y + 12, PAL.blue, PAL_Y - 12); palette(ctx, { green: { badge: "2" } }); } },
      { t: "最后一颗", d: "900 ms", e: "× 0.3", m: "慢放、去色 0.6s，然后失败卡升起", draw(ctx) { base(ctx, { tray: false }); ctx.filter = "grayscale(.85) brightness(.7)"; bar(ctx, BAR_COLORS, { y: 60 }); death(ctx, 150); ctx.filter = "none"; hearts(ctx, 0); ctx.fillStyle = "#1c1c28"; rr(ctx, 20, 110, W - 40, 90, 14); ctx.fill(); text(ctx, "三条色带越线", W / 2, 150, { size: 13 }); ctx.fillStyle = "#ff8a2b"; rr(ctx, 34, 166, W - 68, 22, 8); ctx.fill(); } },
    ],
  },
  {
    title: "E 过关",
    lead: "达标那一刻停止生成，把剩下的色带全部炸掉作为谢幕。",
    frames: [
      { t: "0 ms", d: "—", e: "—", m: "最后一条击落，进度条满格变红金", draw(ctx) { base(ctx, { tray: false }); ctx.fillStyle = "#ff7a5a"; rr(ctx, 12, 12, W - 24, 5, 3); ctx.fill(); shardsAround(ctx, BAR_COLORS, 150); bar(ctx, ["blue", "purple", "yellow", "red", "green"], { y: 50 }); bar(ctx, ["yellow", "red", "blue", "blue", "red"], { y: 100 }); } },
      { t: "500 ms 起", d: "每条 +140 ms", e: "—", m: "剩下的色带由近到远依次爆开，每条一声音阶", draw(ctx) { base(ctx, { tray: false }); bar(ctx, ["blue", "purple", "yellow", "red", "green"], { y: 50, white: 0.7 }); shardsAround(ctx, ["yellow", "red", "blue", "blue", "red"], 100); ring(ctx, W / 2, 112, 46); } },
      { t: "900 ms", d: "450 ms", e: "--spring", m: "结算卡从 +70px、.92 倍弹起；头像跳出 .6s", draw(ctx) { base(ctx, { tray: false }); ctx.fillStyle = "#1c1c28"; rr(ctx, 18, 60, W - 36, 160, 16); ctx.fill(); arrow(ctx, W / 2, 228, W / 2, 196); text(ctx, "过关", W / 2, 110, { size: 18 }); } },
      { t: "+350 / 570 / 790 ms", d: "每颗 420 ms", e: "--spring", m: "星章从 2.6 倍、-30° 盖下，每颗一声", draw(ctx) { base(ctx, { tray: false }); ctx.fillStyle = "#1c1c28"; rr(ctx, 18, 40, W - 36, 170, 16); ctx.fill(); const star = images["star.svg"]; if (star) { ctx.drawImage(star, 30, 92, 32, 32); ctx.drawImage(star, 66, 82, 40, 40); ctx.save(); ctx.translate(126, 104); ctx.rotate(-0.5); ctx.globalAlpha = 0.6; ctx.drawImage(star, -34, -34, 68, 68); ctx.restore(); } } },
      { t: "+300 ms", d: "600 ms", e: "out-cubic", m: "分数滚动；1.2s 后 6 枚金币逐个弹起飞走", draw(ctx) { base(ctx, { tray: false }); ctx.fillStyle = "#1c1c28"; rr(ctx, 18, 40, W - 36, 170, 16); ctx.fill(); text(ctx, "4860", W / 2, 110, { size: 24, color: "#ffd978" }); const coin = images["coin.svg"]; if (coin) for (let i = 0; i < 6; i += 1) ctx.drawImage(coin, 40 + i * 16, 150 - Math.sin(i) * 14 - i * 4, 14, 14); } },
    ],
  },
];

function buildBoards() {
  const root = document.getElementById("storyboards");
  for (const group of BOARDS) {
    const section = document.createElement("article");
    section.className = "board-group";
    section.innerHTML = `<h3>${group.title}</h3><p>${group.lead}</p><div class="frames"></div>`;
    const frames = section.querySelector(".frames");
    group.frames.forEach((spec, index) => {
      const fig = document.createElement("figure");
      fig.innerHTML = `<canvas width="${W * 2}" height="${H * 2}"></canvas>
        <figcaption><b>${index + 1} · ${spec.t}</b><span>时长 ${spec.d} · 缓动 ${spec.e}</span><em>${spec.m}</em></figcaption>`;
      frames.appendChild(fig);
      const ctx = fig.querySelector("canvas").getContext("2d");
      ctx.scale(2, 2);
      spec.draw(ctx);
    });
    root.appendChild(section);
  }
}

function buildSpec() {
  const tokens = document.getElementById("colorTokens");
  tokens.innerHTML = ["red", "yellow", "blue", "green", "purple", "black"].map((id) => {
    const spec = COLORS[id];
    const kind = ["red", "yellow", "blue"].includes(id) ? "原色 · 不限量" : "间色 · 要调";
    return `<div class="token"><div class="token-cell"><span class="cell filled" data-pigment="${id}" style="--c:${spec.hex}"><i class="shape ${spec.shape}"></i></span></div><b>${spec.name} ${spec.hex}</b><span>${kind} · ${spec.shape}</span></div>`;
  }).join("");
  const states = [
    ["原色", '<button class="swatch" data-pigment="red" style="--c:#FF4D5E"><i class="shape circle"></i><em></em></button>'],
    ["间色有存量", '<button class="swatch mix" data-pigment="green" style="--c:#3ED07A"><i class="shape hbar"></i><em>3</em></button>'],
    ["间色为空", `<button class="swatch mix empty" data-pigment="purple" style="--c:#A15BFF"><i class="shape vbar"></i><em>0</em><span class="recipe"><i style="background:#FF4D5E"></i><i style="background:#3D8BFF"></i></span></button>`],
    ["吸附目标", '<button class="swatch magnet" data-pigment="blue" style="--c:#3D8BFF"><i class="shape diamond"></i><em></em></button>'],
    ["结果预告", '<button class="swatch mix incoming" data-pigment="green" style="--c:#3ED07A"><i class="shape hbar"></i><em>1</em></button>'],
    ["调不出", '<button class="swatch deny" data-pigment="yellow" style="--c:#FFC233"><i class="shape squircle"></i><em></em></button>'],
    ["幸运色", '<button class="swatch gold" data-pigment="blue" style="--c:#3D8BFF"><i class="shape diamond"></i><em></em></button>'],
    ["万能色", `<button class="swatch rainbow"><img src="${A}icon-rainbow.svg" alt=""><em>3</em></button>`],
  ];
  document.getElementById("swatchStates").innerHTML = states.map(([label, html]) => `<div class="state"><div class="state-box">${html}</div><span>${label}</span></div>`).join("");
  const cells = [
    ["空", '<span class="cell"></span>'],
    ["下一格", '<span class="cell next"></span>'],
    ["已填", '<span class="cell filled" data-pigment="blue" style="--c:#3D8BFF"><i class="shape diamond"></i></span>'],
    ["黑色描边", '<span class="cell filled" data-pigment="black" style="--c:#2B2B35"><i class="shape dots"></i></span>'],
    ["万能色", '<span class="cell filled rainbow" data-pigment="rainbow"><i class="shape rainbow"></i></span>'],
    ["填错弹回", '<span class="chip wrong" data-pigment="red" style="--c:#FF4D5E;position:relative;width:46px;height:46px"><i class="shape circle"></i></span>'],
  ];
  document.getElementById("cellStates").innerHTML = cells.map(([label, html]) => `<div class="state"><div class="state-box">${html}</div><span>${label}</span></div>`).join("");
  const hud = [
    ["心 · 满", `<img src="${A}heart.svg" width="28" alt="">`],
    ["心 · 碎", `<img src="${A}heart-broken.svg" width="28" alt="">`],
    ["星章", `<img src="${A}star.svg" width="36" alt="">`],
    ["金币", `<img src="${A}coin.svg" width="28" alt="">`],
    ["冻结", `<button class="tool"><img src="${A}icon-freeze.svg" alt=""><em>2</em></button>`],
    ["冻结中", `<button class="tool active"><img src="${A}icon-freeze.svg" alt=""><em>1</em></button>`],
    ["清空", `<button class="tool"><img src="${A}icon-clear.svg" alt=""></button>`],
    ["墨滴头像", ["idle", "worry", "cheer", "fail"].map((m) => `<img class="avatar" src="${A}avatar-${m}.jpg" alt="">`).join("")],
  ];
  document.getElementById("hudStates").innerHTML = hud.map(([label, html]) => `<div class="state"><div class="state-box">${html}</div><span>${label}</span></div>`).join("");
}

Promise.all(["heart.svg", "heart-broken.svg", "star.svg", "coin.svg"].map(load)).then(() => {
  buildBoards();
  buildSpec();
});
