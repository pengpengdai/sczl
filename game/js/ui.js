import { COLORS, LEVEL_SELECT_COUNT, RECIPES, levelGuide } from "./levels.js";
import { ITEM_KEYS, ITEMS, canAfford, itemStock, maxUsesPerRound } from "./shop.js";

function clock(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function tip(level) {
  return levelGuide(level).lines[2] || levelGuide(level).lines[0];
}

function starsRow(count, base) {
  return [1, 2, 3].map((star) => {
    const on = star <= (count || 0);
    return `<img class="mini-star${on ? " on" : ""}" src="${base}star.svg" alt="">`;
  }).join("");
}

function levelGrid(game, base) {
  const unlocked = game.unlockedLevel();
  const total = Math.max(LEVEL_SELECT_COUNT, unlocked + 2);
  const cells = [];
  for (let n = 1; n <= total; n += 1) {
    const open = n <= unlocked;
    const current = n === unlocked;
    const stars = game.meta.stars?.[n] || 0;
    cells.push(`<button class="level-cell${open ? "" : " locked"}${current ? " current" : ""}" type="button" data-level="${n}" aria-label="第 ${n} 关">
      <b>${n}</b>
      ${open ? `<span class="mini-stars">${starsRow(stars, base)}</span>` : `<span class="lock">锁</span>`}
    </button>`);
  }
  return cells.join("");
}

function levelInfoModal(game, base) {
  const focus = game.levelFocus;
  if (!focus) return "";
  const guide = levelGuide(focus.level);
  if (focus.locked) {
    return `<div class="level-modal">
      <p class="eyebrow">LOCKED</p>
      <h2>第 ${focus.level} 关未解锁</h2>
      <p class="sub">先通关第 ${focus.level - 1} 关才能打开</p>
      <button class="btn btn-primary" type="button" data-go="close-info">知道了</button>
    </div>`;
  }
  const lines = guide.lines.map((line) => `<li>${line}</li>`).join("");
  return `<div class="level-modal">
    <p class="eyebrow">LEVEL ${guide.level}</p>
    <h2>${guide.title}</h2>
    <p class="sub">速度档 ${guide.speed} · 目标 ${guide.target} 条</p>
    <div class="chips">${chips(guide.library)}</div>
    <ul class="guide-list">${lines}</ul>
    <button class="btn btn-primary" type="button" data-go="play-level" data-level="${guide.level}">开始挑战</button>
    <button class="btn btn-text" type="button" data-go="close-info">关闭</button>
  </div>`;
}

function chips(library) {
  return library.map((id) => `<i style="--c:${COLORS[id].hex}" data-pigment="${id}"><b class="shape ${COLORS[id].shape}"></b></i>`).join("");
}

function shopCards(game, base) {
  return ITEM_KEYS.map((key) => {
    const item = ITEMS[key];
    const stock = itemStock(game.meta, key);
    const afford = canAfford(game.meta, key);
    return `<article class="shop-card" data-item="${key}">
      <div class="icon"><img src="${base}${item.icon}" alt=""></div>
      <div class="name"><span>${item.name}</span><span class="tag">${item.tag}</span></div>
      <p class="desc">${item.desc}</p>
      <div class="meta">
        <span class="stock">库存 ${stock}</span>
        <div class="shop-actions">
          <button class="buy" type="button" data-go="buy" data-item="${key}" ${afford ? "" : "disabled"}>${item.price} 金币</button>
          <button class="ad" type="button" data-go="ad" data-item="${key}">看广告</button>
        </div>
      </div>
    </article>`;
  }).join("");
}

export function paintShape(node, pigment) {
  const shape = node.querySelector(".shape");
  if (!shape) return;
  if (!pigment) shape.className = "shape";
  else if (pigment === "rainbow") shape.className = "shape rainbow";
  else shape.className = `shape ${COLORS[pigment].shape}`;
}

export function paletteMarkup(game, base = "assets/", opts = {}) {
  const palette = opts.palette || game.palette;
  const side = opts.side || null;
  const sideAttr = side ? ` data-side="${side}"` : "";
  const parts = [];
  let divided = false;
  palette.forEach((slot, index) => {
    if (!slot.primary && !divided) {
      parts.push('<span class="divider"></span>');
      divided = true;
    }
    const recipe = RECIPES[slot.id]?.from || [];
    const dots = recipe.map((id) => `<i style="background:${COLORS[id].hex}"></i>`).join("");
    parts.push(`<button class="swatch${slot.primary ? "" : " mix"}" type="button" data-slot="${index}" data-pigment="${slot.id}"${sideAttr}
      style="--c:${COLORS[slot.id].hex}" aria-label="${COLORS[slot.id].name}">
      <i class="shape ${COLORS[slot.id].shape}"></i><em></em>${slot.primary ? "" : `<span class="recipe">${dots}</span>`}</button>`);
  });
  if (!side && (game.config?.items.rainbow || 0) > 0) {
    parts.push('<span class="divider"></span>');
    parts.push(`<button class="swatch rainbow" type="button" data-rainbow aria-label="万能色"><img src="${base}icon-rainbow.svg" alt=""><em></em></button>`);
  }
  return parts.join("");
}

export function paintPalette(root, game) {
  root.querySelectorAll("[data-slot]").forEach((button) => {
    const slot = game.palette[Number(button.dataset.slot)];
    if (!slot) return;
    button.querySelector("em").textContent = slot.primary ? "" : String(slot.count);
    button.classList.toggle("empty", !slot.primary && slot.count <= 0);
  });
  const rainbow = root.querySelector("[data-rainbow]");
  if (rainbow) {
    rainbow.querySelector("em").textContent = String(game.items.rainbow);
    rainbow.classList.toggle("off", game.items.rainbow <= 0);
  }
}

export function paintCell(node, cell) {
  const pigment = cell ? (cell.rainbow ? "rainbow" : cell.color) : "";
  if (node.dataset.pigment === pigment) return;
  node.dataset.pigment = pigment;
  node.classList.toggle("filled", !!cell);
  node.classList.toggle("rainbow", !!cell?.rainbow);
  if (cell && !cell.rainbow) node.style.setProperty("--c", COLORS[cell.color].hex);
  else node.style.removeProperty("--c");
  paintShape(node, pigment);
}

export function localRect(el, app) {
  const scale = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--s")) || 1;
  const a = app.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  return { x: (r.left - a.left) / scale, y: (r.top - a.top) / scale, w: r.width / scale, h: r.height / scale };
}

export function overlayMarkup(game, base = "assets/") {
  if (game.phase === "rescue") {
    const r = game.rescue;
    const moves = 4-r.history.length;
    const over = !moves || r.saved === 2;
    const names = { red:"红", blue:"蓝", yellow:"黄", star:"星星" };
    const tiles = r.grid.map((id,i) => {
      if (!id) return "<i></i>";
      const star = id === "star";
      return `<button class="gem ${id}" data-gem="${i}" aria-label="${Math.floor(i/5)+1}行${i%5+1}列${names[id]}" ${star || over ? "disabled" : ""} style="--fall:${r.drops[i] || 0}">${star ? '<img src="'+base+'star.svg" alt="">' : {red:"●",yellow:"■",blue:"◆"}[id]}</button>`;
    }).join("");
    return `<div class="sheet rescue-card">
      <p class="eyebrow">${r.practice ? "自由练习　·　四步救援" : "奖励关　·　主线已暂停"}</p>
      <h1>${r.saved === 2 ? "两颗都救到了！" : over ? "步数用完啦" : "救星星"}</h1>
      <p class="sub">点掉星星下方的方块，相连同色一起消。<br>${r.practice ? "四步之内，让两颗星落到底。" : "每颗星落到底，主线进度 +1、得分 +200。"}</p>
      <div class="rescue-info"><b>剩 ${moves} 步</b><span>${r.size ? "消掉 " + r.size + " 块" : "上下左右相连"}</span><b>★ ${r.saved} / 2</b></div>
      <div class="gem-grid">${tiles}</div>
      ${r.practice ? '<button class="btn btn-primary" data-go="practice-star">换一盘</button><button class="btn btn-text" data-go="home">返回主页</button>' : `<button class="btn btn-primary" data-go="back-story">${r.saved ? "领取 +" + r.saved + " 进度并继续" : over ? "继续闯关" : "跳过奖励关"}</button>`}
      <button class="btn btn-text" data-go="undo-star" ${r.history.length ? "" : "disabled"}>↶ 撤销上一步</button>
    </div>`;
  }
  if (game.phase === "home") {
    const level = game.meta.level || 1;
    const daily = game.dailyChallenge();
    const done = game.dailyFinishedToday();
    const bag = ITEM_KEYS.reduce((sum, key) => sum + (game.meta[key] || 0), 0);
    return `<div class="sheet home">
      <div class="home-top">
        <span class="home-pill"><img src="${base}coin.svg" alt=""> ${game.meta.coins || 0}</span>
        <span class="home-pill soft">道具 ${bag}</span>
      </div>
      <img class="key-art" src="${base}key-art.jpg" alt="">
      <p class="eyebrow">COLOR DROP</p>
      <h1>色彩坠落</h1>
      <button class="star-link" data-go="practice-star">★ 救星星</button>
      <button class="star-link" data-go="play">继续第 ${level} 关</button>
      <button class="btn btn-primary home-play" type="button" data-go="cascade">
        <img src="${base}icon-levels.svg" alt="">
        <span>彩虹连锁　▶</span>
      </button>
      <button type="button" class="rush-entry" data-go="rush">
        <img src="${base}icon-lightning.svg" alt=""><b>45 秒闪击</b>
        <span>${game.meta.rush?.day === game.todayKey() ? "今日 " + game.meta.rush.best + " 分" : "每日挑战 · 90 金币"}</span>
      </button>
      <div class="home-grid">
        <button class="home-tile" type="button" data-go="versus">
          <i class="tile-icon versus"><img src="${base}icon-blast.svg" alt=""></i>
          <b>对战</b>
          <span>邀请好友</span>
        </button>
        <button class="home-tile" type="button" data-go="shop">
          <i class="tile-icon shop"><img src="${base}icon-shop.svg" alt=""></i>
          <b>道具店</b>
          <span>金币购买</span>
        </button>
        <button class="home-tile" type="button" data-go="levels">
          <i class="tile-icon levels"><img src="${base}icon-levels.svg" alt=""></i>
          <b>关卡</b>
          <span>查看玩法</span>
        </button>
        <button class="home-tile${done ? " done" : ""}" type="button" data-go="daily">
          <i class="tile-icon daily"><img src="${base}icon-daily.svg" alt=""></i>
          <b>${done ? "再挑战" : "每日"}</b>
          <span>${daily.title}</span>
        </button>
      </div>
      <p class="daily-tag">${daily.sub}</p>
    </div>`;
  }
  if (game.phase === "levels") {
    return `<div class="sheet levels">
      <p class="eyebrow">LEVEL SELECT</p>
      <h1>关卡解锁</h1>
      <p class="sub">点关卡查看玩法，已解锁的可直接开打</p>
      <div class="level-grid">${levelGrid(game, base)}</div>
      <button class="btn btn-text" type="button" data-go="home">返回主页</button>
      ${levelInfoModal(game, base)}
    </div>`;
  }
  if (game.phase === "shop") {
    const flash = game.shopFlash;
    const flashModal = flash ? `<div class="shop-flash ${flash.kind}">
      <div class="flash-icon"><img src="${base}${flash.icon}" alt=""></div>
      <h2>${flash.title}</h2>
      <p class="sub">${flash.sub}</p>
      <button class="btn btn-primary" type="button" data-go="close-flash">好的</button>
    </div>` : "";
    return `<div class="sheet shop">
      <div class="shop-head">
        <div>
          <p class="eyebrow">ITEM SHOP</p>
          <h1>道具店</h1>
        </div>
        <span class="shop-coins"><img src="${base}coin.svg" alt=""> ${game.meta.coins || 0}</span>
      </div>
      <p class="sub">金币可买，也可看广告领取。除扩容瓶外，每关每种道具只能用 1 次。</p>
      <div class="shop-list">${shopCards(game, base)}</div>
      <button class="btn btn-text" type="button" data-go="home">返回主页</button>
      ${flashModal}
    </div>`;
  }
  if (game.phase === "lobby") {
    const vs = game.versus || {};
    const code = vs.roomCode || "";
    const hint = vs.netHint || "创建房间邀请好友，或输入邀请码加入";
    const draft = game.joinCodeDraft || "";
    return `<div class="sheet versus-lobby">
      <p class="eyebrow">VERSUS</p>
      <h1>邀请对战</h1>
      <p class="sub">左上抛出击 · 右接下落 · 无道具 · 先越线者负</p>
      <p class="tip">${hint}</p>
      ${code ? `<div class="invite-code" data-code="${code}">${code}</div>
        <button class="btn btn-text" type="button" data-go="copy-code">复制邀请码</button>` : ""}
      <button class="btn btn-primary" type="button" data-go="vs-host">创建房间</button>
      <div class="join-row">
        <input class="join-input" id="joinCodeInput" type="text" maxlength="6" placeholder="输入邀请码" value="${draft}" autocomplete="off" spellcheck="false">
        <button class="btn btn-primary" type="button" data-go="vs-join">加入</button>
      </div>
      <button class="btn btn-text" type="button" data-go="vs-practice">单人练习</button>
      <button class="btn btn-text" type="button" data-go="home">返回主页</button>
    </div>`;
  }
  if (game.mode === "rush" && game.phase === "intro") {
    return `<div class="sheet rush-sheet">
      <p class="eyebrow">45 秒 · 每日同题</p><h1>闪击赛</h1>
      <p class="sub">按颜色点满 5 格，顺着倒着都能消。</p>
      <div class="rush-demo">→ 从左往右　← 从右往左</div>
      <p class="tip">消一条得 100 分，跟对箭头得 200 分。<br>连续跟对 3 条加 2 秒，最多加 12 秒。</p>
      <p class="sub">每天达到 1000、2000、3000 分<br>各领一次 30 金币</p>
      <button class="btn btn-primary" data-go="start">开始闪击</button>
      <button class="btn btn-text" data-go="home">返回主页</button></div>`;
  }
  if (game.mode === "rush" && game.phase === "clear") {
    const r = game.rush;
    const next = [1000,2000,3000].find(n => n > game.meta.rush.best);
    return `<div class="sheet rush-sheet">
      <p class="eyebrow">${game.score > r.previous ? "今日新纪录" : "闪击结束"}</p>
      <h1>${game.score} 分</h1>
      <p class="sub">消除 ${game.progress} 条 · 跟对 ${r.hits} 条 · 加时 ${r.extra} 秒</p>
      <div class="rush-demo">今日最佳 ${game.meta.rush.best}　历史 ${game.meta.rushBest}</div>
      <p class="tip">${game.coinGain ? "获得 " + game.coinGain + " 金币<br>" : ""}${next ? "再得 " + (next-game.score) + " 分就能拿下一档奖励" : "今日奖励已全部领取"}</p>
      <button class="btn btn-primary" data-go="again">再冲一次</button>
      <button class="btn btn-text" data-go="home">返回主页</button></div>`;
  }
  if (game.phase === "intro") {
    const daily = game.mode === "daily";
    const need = game.config.comboNeed || 0;
    const tier = game.config.speedTier || game.level;
    return `<div class="sheet">
      <p class="eyebrow">${daily ? "DAILY" : `LEVEL ${game.level}`}</p>
      <h1>${daily ? game.config.title : `第 ${game.level} 关`}</h1>
      <p class="sub">消除 ${game.config.target} 条 · 速度档 ${daily ? "挑战" : tier} · 3 颗心${need ? ` · 连击 ${need} 保三星` : ""}</p>
      <div class="chips">${chips(game.config.library)}</div>
      <p class="tip">${daily ? game.config.sub : tip(game.level)}</p>
      <button class="btn btn-primary" type="button" data-go="start">开始</button>
    </div>`;
  }
  if (game.phase === "countdown") {
    const n = Math.max(1, Math.ceil(game.countT));
    return `<div class="count-num" data-n="${n}">${n}</div>`;
  }
  if (game.phase === "paused") {
    return `<div class="sheet">
      <h1>暂停</h1>
      <p class="sub">色带停在原地</p>
      <button class="btn btn-primary" type="button" data-go="resume">继续</button>
      <button class="btn btn-text" type="button" data-go="home">返回主页</button>
    </div>`;
  }
  if (game.phase === "clear") {
    const stars = [1, 2, 3].map((star) => `<img class="star${star <= game.stars ? " on" : ""}" style="--d:${0.35 + star * 0.22}s" src="${base}star.svg" alt="">`).join("");
    const coins = Array.from({ length: 6 }, (_, i) => `<i style="--i:${i}"></i>`).join("");
    const daily = game.mode === "daily";
    const comboTip = game.comboBlocked ? `<p class="tip">连击未到 ${game.config.comboNeed}，第三颗星未解锁</p>` : "";
    return `<div class="sheet win">
      <img class="hero sm" src="${base}mascot-cheer.jpg" alt="">
      <p class="eyebrow">${daily ? "DAILY CLEAR" : "LEVEL CLEAR"}</p>
      <h1>${daily ? "挑战完成" : game.record ? "刷新本关纪录！" : "过关"}</h1>
      <div class="stars">${stars}</div>
      ${comboTip}
      <ul class="stats">
        <li><span>用时</span><b>${clock(game.elapsed)}</b></li>
        <li><span>最高连击</span><b>${game.bestCombo}</b></li>
        <li><span>剩余心</span><b>${"♥".repeat(game.lives)}</b></li>
        <li><span>本关得分</span><b data-score>0</b></li>
        <li class="reward"><span>${game.bonus ? "含每日连击奖 +60" : "奖励"}</span><b><img src="${base}coin.svg" alt=""> +${game.coinGain}<span class="coins">${coins}</span></b></li>
      </ul>
      <button class="btn btn-primary" type="button" data-go="${daily ? "home" : "next"}">${daily ? "返回主页" : "下一关"}</button>
      <button class="btn btn-text" type="button" data-go="home">返回</button>
    </div>`;
  }
  if (game.phase === "fail") {
    if (game.mode === "versus") {
      const result = game.vsResult || {};
      const winner = result.winner === "draw"
        ? "平局"
        : result.winner === "me"
          ? "你赢了"
          : "你输了";
      return `<div class="sheet lose">
        <img class="hero sm" src="${base}${result.winner === "me" ? "mascot-cheer.jpg" : "mascot-fail.jpg"}" alt="">
        <p class="eyebrow">VERSUS</p>
        <h1>${winner}</h1>
        <p class="sub">${result.reason || game.failReason || "色带越线"} · 出击 ${result.sent || 0} / 接下 ${result.clears || 0}</p>
        <button class="btn btn-primary" type="button" data-go="retry">再来一局</button>
        <button class="btn btn-text" type="button" data-go="home">返回主页</button>
      </div>`;
    }
    const pct = Math.round((game.progress / game.config.target) * 100);
    return `<div class="sheet lose">
      <img class="hero sm" src="${base}mascot-fail.jpg" alt="">
      <p class="eyebrow">GAME OVER</p>
      <h1>${game.failReason || "色带越线"}</h1>
      <p class="sub">还差 ${Math.max(0, game.config.target - game.progress)} 条 · 最高 ${game.bestCombo} 连击</p>
      <div class="track fat"><i style="width:${pct}%"></i></div>
      <button class="btn btn-primary" type="button" data-go="retry">重新挑战</button>
      <button class="btn btn-text" type="button" data-go="home">返回主页</button>
    </div>`;
  }
  return "";
}

export function createUI(game) {
  const app = document.getElementById("app");
  const overlay = document.getElementById("overlay");
  const tray = document.getElementById("tray");
  const versusTray = document.getElementById("versusTray");
  const palette = document.getElementById("palette");
  const paletteVersus = document.getElementById("paletteVersus");
  const cells = [...document.querySelectorAll("#board [data-cell]")];
  const cellsVersus = [...document.querySelectorAll("#versusTray [data-cell]")];
  const skillBtns = Object.fromEntries(
    ITEM_KEYS.map((key) => [key, document.querySelector(`#skills [data-act="${key}"]`)]),
  );
  const freezeBtn = document.querySelector('#tray [data-act="freeze"]');
  const clearBtn = document.querySelector('#tray [data-act="clear"]');
  const clearVersus = document.querySelector('#versusTray [data-act="clear"]');
  const fill = document.getElementById("fill");
  const banner = document.getElementById("banner");
  const toast = document.getElementById("toast");
  const hand = document.getElementById("hand");
  const ice = document.getElementById("ice");
  const bolt = document.getElementById("bolt");
  const slowfx = document.getElementById("slowfx");
  const stage = document.getElementById("stage");
  const vignette = document.getElementById("vignette");
  const avatar = document.getElementById("avatar");
  const hearts = [...document.querySelectorAll("#hearts img")];
  let signature = "";
  let paletteKey = "";
  let versusPaletteKey = "";
  let roll = 0;
  let rollStart = 0;

  overlay.addEventListener("click", (event) => {
    const gem = event.target.closest("[data-gem]");
    if (gem) { game.rescueMove(Number(gem.dataset.gem)); return; }
    const levelBtn = event.target.closest("[data-level]");
    if (levelBtn && game.phase === "levels" && !event.target.closest("[data-go]")) {
      game.focusLevel(Number(levelBtn.dataset.level));
      signature = "";
      return;
    }
    const action = event.target.closest("[data-go]")?.dataset.go;
    if (!action) return;
    if (action === "cascade") location.assign("cascade.html");
    if (action === "practice-star") { game.openRescue(true); signature = ""; }
    if (action === "undo-star") game.undoRescue();
    if (action === "back-story") game.exitRescue();
    if (action === "rush") game.startRush();
    if (action === "again") { game.startRush(); game.beginFromIntro(); }
    if (action === "play") game.startLevel(game.meta.level || 1);
    if (action === "versus") game.startVersus();
    if (action === "levels") game.openLevels();
    if (action === "shop") game.openShop();
    if (action === "daily") game.startDaily();
    if (action === "start") game.beginFromIntro();
    if (action === "vs-host") game.createVersusRoom();
    if (action === "vs-join") {
      const input = document.getElementById("joinCodeInput");
      if (input) game.setJoinCodeDraft(input.value);
      game.joinVersusRoom();
    }
    if (action === "vs-practice") game.practiceVersus();
    if (action === "copy-code") {
      const code = game.versus?.roomCode || "";
      if (code && navigator.clipboard?.writeText) navigator.clipboard.writeText(code).catch(() => {});
      game.toast?.("邀请码已复制", 1.4);
      if (game.versus) game.versus.netHint = `邀请码 ${code} 已复制，发给好友吧`;
    }
    if (action === "resume") game.resume();
    if (action === "home") game.goHome();
    if (action === "close-info") game.clearLevelFocus();
    if (action === "buy") {
      const key = event.target.closest("[data-item]")?.dataset.item;
      if (key) game.buyItem(key);
    }
    if (action === "ad") {
      const key = event.target.closest("[data-item]")?.dataset.item;
      if (key) game.watchAdForItem(key);
    }
    if (action === "close-flash") game.clearShopFlash();
    if (action === "play-level") {
      const n = Number(event.target.closest("[data-go]")?.dataset.level);
      if (n) game.startLevel(n);
    }
    if (action === "retry") {
      if (game.mode === "versus") game.startVersus();
      else if (game.mode === "daily") game.startDaily();
      else game.startLevel(game.level);
    }
    if (action === "next") game.startLevel(game.level + 1);
    signature = "";
  });

  overlay.addEventListener("input", (event) => {
    if (event.target?.id === "joinCodeInput") game.setJoinCodeDraft(event.target.value);
  });

  function buildPalette() {
    const key = `${game.level}|${game.palette.map((slot) => slot.id).join()}|${game.config?.items.rainbow || 0}`;
    if (key === paletteKey) return;
    paletteKey = key;
    palette.innerHTML = paletteMarkup(game);
  }

  function syncPaletteRoot(root, sidePalette, sideId) {
    if (!root) return;
    const fake = { palette: sidePalette, config: game.config };
    paintPalette(root, fake);
    const hover = game.hover?.kind === "slot" && (!sideId || game.hover.side === sideId) ? game.hover : null;
    root.querySelectorAll("[data-slot]").forEach((button) => {
      const index = Number(button.dataset.slot);
      const slot = sidePalette[index];
      if (!slot) return;
      button.classList.toggle("magnet", !!(hover && hover.index === index));
      button.classList.toggle("deny", !!(hover && hover.index === index && !hover.ok && !hover.same));
      button.classList.toggle("incoming", !!(hover && hover.ok && hover.target === index));
    });
  }

  function syncPalette() {
    if (!game.config) return;
    if (game.mode === "versus" && game.versus?.me) {
      const key = game.versus.me.palette.map((slot) => slot.id).join(",");
      if (key !== versusPaletteKey) {
        versusPaletteKey = key;
        paletteVersus.innerHTML = paletteMarkup(game, "assets/", { palette: game.versus.me.palette, side: "in" });
      }
      syncPaletteRoot(paletteVersus, game.versus.me.palette, "in");
      return;
    }
    buildPalette();
    paintPalette(palette, game);
    const hover = game.hover?.kind === "slot" ? game.hover : null;
    palette.querySelectorAll("[data-slot]").forEach((button) => {
      const index = Number(button.dataset.slot);
      const slot = game.palette[index];
      if (!slot) return;
      button.classList.toggle("magnet", !!(hover && hover.index === index));
      button.classList.toggle("deny", !!(hover && hover.index === index && !hover.ok && !hover.same));
      button.classList.toggle("incoming", !!(hover && hover.ok && hover.target === index));
      const lucky = game.lucky && game.lucky.left > 0 && slot.id === game.lucky.color;
      const tide = game.tide && game.tide.barsLeft > 0 && slot.id === game.tide.color;
      button.classList.toggle("gold", !!lucky);
      button.classList.toggle("tide", !!tide);
    });
  }

  function syncCells() {
    if (game.mode === "versus" && game.versus?.me) {
      const me = game.versus.me;
      cellsVersus.forEach((node, index) => {
        paintCell(node, me.board[index]);
        node.classList.toggle("next", game.phase === "playing" && index === me.board.findIndex((cell) => !cell));
      });
      clearVersus?.classList.toggle("off", !me.board[0]);
      return;
    }
    cells.forEach((node, index) => paintCell(node, game.board[index]));
    const next = game.nextCell();
    cells.forEach((node, index) => node.classList.toggle("next", game.phase === "playing" && index === next));
  }

  function syncTools() {
    const quota = game.config?.items || { freeze: 0 };
    for (const [key, btn] of Object.entries(skillBtns)) {
      if (!btn) continue;
      const stock = game.meta[key] || 0;
      const used = game.skillUsed?.[key] || 0;
      const limit = maxUsesPerRound(key);
      const spent = used >= limit;
      btn.querySelector("em").textContent = String(stock);
      btn.classList.toggle("off", stock <= 0 || spent);
      btn.classList.toggle("used", spent);
      btn.classList.toggle(
        "active",
        (key === "slow" && game.slowMoLeft > 0)
          || (key === "expand" && used > 0 && !spent)
          || (key === "tide" && game.tide && game.tide.barsLeft > 0),
      );
    }
    freezeBtn.classList.toggle("gone", !game.config || quota.freeze <= 0 || game.phase === "home" || game.phase === "levels" || game.phase === "shop");
    freezeBtn.querySelector("em").textContent = String(game.items.freeze || 0);
    freezeBtn.classList.toggle("off", (game.items.freeze || 0) <= 0);
    freezeBtn.classList.toggle("active", game.freezeLeft > 0);
    clearBtn.classList.toggle("off", !game.board[0]);
  }

  function syncHud() {
    const versus = game.mode === "versus";
    const level = game.level || game.meta.level || 1;
    const target = game.config?.target || 10;
    const done = game.phase === "home" ? 0 : Math.min(game.progress || 0, target);
    document.getElementById("levelPill").textContent = versus && game.phase !== "home"
      ? (game.versus?.role === "practice" ? "对战练习" : "邀请对战")
      : game.mode === "daily" && game.phase !== "home"
        ? "每日挑战"
        : `第 ${level} 关`;
    const doneNode = document.getElementById("done");
    if (game.mode === "rush") {
      const seconds = game.rush.remaining;
      document.getElementById("levelPill").textContent = seconds.toFixed(1) + " 秒";
      doneNode.textContent = game.score;
      document.getElementById("goal").textContent = " 分";
      fill.style.width = Math.min(100, seconds / 45 * 100) + "%";
      fill.style.background = seconds < 10 ? "#ff5966" : "#53ead3";
    } else if (versus && game.versus) {
      const text = `${game.versus.sentClears || 0}:${game.versus.me?.clears || 0}`;
      if (doneNode.textContent !== text) doneNode.textContent = text;
      document.getElementById("goal").textContent = " 丢/消";
      fill.style.width = "100%";
      fill.style.background = "linear-gradient(90deg,#5b8cff,#ff6b8a)";
    } else {
      if (doneNode.textContent !== String(done)) doneNode.textContent = String(done);
      document.getElementById("goal").textContent = `/${target}`;
      const ratio = target ? done / target : 0;
      fill.style.width = `${ratio * 100}%`;
      fill.style.background = ratio < 0.5 ? "linear-gradient(90deg,#33d1c2,#5ee6d6)" : ratio < 0.85 ? "linear-gradient(90deg,#ff9a3d,#ffc233)" : "linear-gradient(90deg,#ff3b4e,#ff7a5a)";
    }
    const lives = versus ? 0 : game.phase === "home" ? 3 : game.lives;
    hearts.forEach((img, index) => {
      const alive = versus ? false : index < lives;
      const src = alive ? "assets/heart.svg" : "assets/heart-broken.svg";
      if (!img.src.endsWith(src)) img.src = src;
      img.classList.toggle("lost", !alive);
      img.hidden = versus;
    });
    document.getElementById("hearts").classList.toggle("last", !versus && lives === 1 && game.phase === "playing");
    const mood = game.phase === "home" ? "idle" : game.mood;
    const src = `assets/avatar-${mood}.jpg`;
    if (!avatar.src.endsWith(src)) avatar.src = src;
  }

  function syncOverlay(now) {
    const count = game.phase === "countdown" ? Math.max(1, Math.ceil(game.countT)) : "";
    const focus = game.levelFocus ? `${game.levelFocus.level}-${game.levelFocus.locked ? 1 : 0}` : "";
    const bag = ITEM_KEYS.map((key) => game.meta[key] || 0).join(",");
    const next = [
      game.phase,
      game.rescue?.history.length,
      game.mode || "",
      game.level || "",
      game.meta.level,
      game.meta.coins,
      bag,
      game.shopToast || "",
      game.shopFlash ? `${game.shopFlash.kind}:${game.shopFlash.title}` : "",
      game.stars || "",
      game.comboBlocked ? 1 : 0,
      focus,
      count,
      game.versus?.netStatus || "",
      game.versus?.roomCode || "",
      game.versus?.netHint || "",
      game.joinCodeDraft || "",
      game.vsResult?.winner || "",
    ].join("|");
    overlay.classList.toggle("bare", game.phase === "countdown");
    overlay.classList.toggle("dim", game.phase === "fail" || game.phase === "clear" || game.phase === "levels" || game.phase === "shop" || game.phase === "lobby");
    const shown = ["rescue", "home", "levels", "shop", "lobby", "intro", "countdown", "paused", "clear", "fail"].includes(game.phase);
    overlay.hidden = !shown;
    if (!shown) {
      signature = next;
      return;
    }
    const markup = next !== signature ? overlayMarkup(game) : null;
    if (markup !== null) {
      signature = next;
      roll = 0;
      rollStart = now;
      overlay.innerHTML = markup;
    } else if (game.phase === "clear") {
      const node = overlay.querySelector("[data-score]");
      if (node && now - rollStart > 300) {
        const t = Math.min(1, (now - rollStart - 300) / 600);
        roll = Math.round(game.score * (1 - (1 - t) ** 3));
        node.textContent = String(roll);
      }
    }
  }

  function syncHand() {
    let show = false;
    if (game.phase === "playing" && game.level === 1 && !game.tutorialPlaced && game.bars[0]) {
      const first = game.bars[0].colors[0];
      const index = game.palette.findIndex((slot) => slot.id === first);
      const el = palette.querySelector(`[data-slot="${index}"]`);
      if (el) {
        const r = localRect(el, app);
        hand.className = "hand tap";
        hand.style.left = `${r.x + r.w * 0.55}px`;
        hand.style.top = `${r.y + r.h * 0.5}px`;
        show = true;
      }
    } else if (game.phase === "playing" && game.level === 2 && !game.mixedOnce) {
      const y = palette.querySelector('[data-pigment="yellow"]');
      const b = palette.querySelector('[data-pigment="blue"]');
      if (y && b) {
        const ry = localRect(y, app);
        const rb = localRect(b, app);
        hand.className = "hand drag";
        hand.style.left = `${ry.x + ry.w * 0.55}px`;
        hand.style.top = `${ry.y + ry.h * 0.5}px`;
        hand.style.setProperty("--dx", `${rb.x - ry.x}px`);
        show = true;
      }
    }
    hand.hidden = !show;
  }

  const guide = document.createElement("div");
  guide.className = "run-guide";
  stage.append(guide);
  function syncGuide() {
    app.classList.toggle("rush-mode", game.mode === "rush");
    if (game.mode === "rush" && game.phase === "playing") {
      guide.hidden = false;
      const r = game.rush;
      guide.textContent = r.extra >= 12 ? "加时已满 · 跟对箭头得双倍分" :
        "连续跟对 " + (r.streak % 3) + " / 3　再跟对 " + (3-r.streak%3) + " 条加 2 秒";
      guide.style.setProperty("--remaining", (r.streak % 3)*100/3 + "%");
      return;
    }
    guide.hidden = game.phase !== "playing" || game.mode !== "story";
    if (guide.hidden) return;
    const left = Math.max(0, game.comboWindow - (game.elapsed - game.lastClearAt));
    const bar = game.lock?.bar || game.nearestBar();
    let label = game.meta.comboDay === game.todayKey()
      ? "本局最高 " + game.bestCombo + " 连击"
      : game.bestCombo >= 3 ? "连击达成 · 通关领取 60 金币" : "每日目标 · 3 连击通关 +60 金币";
    if (left && game.combo) {
      label = game.combo + " 连击 · " + left.toFixed(1) + " 秒内再消一条";
    } else if (bar && game.elapsed - game.lastMove > 5) {
      const i = game.nextCell();
      const id = game.lock ? game.neededColor(i, game.lock) : bar.colors[0];
      const slot = game.palette.find(s => s.id === id);
      if (slot) label = game.canUseSlot(slot)
        ? "试试第 " + (i + 1) + " 格填" + COLORS[id].name + "色"
        : "拖动调色 · " + game.slotRecipe(slot) + " → " + COLORS[id].name;
    }
    if (guide.textContent !== label) guide.textContent = label;
    guide.style.setProperty("--remaining", (100 * left / game.comboWindow).toFixed(1) + "%");
  }

  function sync(now = performance.now()) {
    const versus = game.mode === "versus";
    const versusPlay = versus && (game.phase === "playing" || game.phase === "paused" || game.phase === "countdown" || game.phase === "dying");
    app.classList.toggle("is-home", game.phase === "home" || game.phase === "levels" || game.phase === "shop" || game.phase === "lobby");
    app.classList.toggle("is-versus", versusPlay);
    tray.hidden = versus;
    versusTray.hidden = !versusPlay;
    stage.classList.toggle("dying", game.phase === "dying" || game.phase === "fail");
    syncGuide();
    syncHud();
    syncCells();
    syncPalette();
    if (!versus) syncTools();
    vignette.classList.toggle("on", !!game.danger && (game.phase === "playing" || game.phase === "paused"));
    ice.hidden = !(game.freezeLeft > 0 && game.phase === "playing");
    bolt.hidden = !(game.boltFlash > 0 && (game.phase === "playing" || game.phase === "burst"));
    slowfx.hidden = !(game.slowMoLeft > 0 && game.phase === "playing");
    stage.classList.toggle("frenzy", game.frenzyLeft > 0 && game.phase === "playing");
    if (game.banner && (game.phase === "playing" || game.phase === "burst")) {
      if (banner.hidden || banner.dataset.id !== game.banner.id) {
        banner.dataset.id = game.banner.id;
        banner.innerHTML = `<b>${game.banner.title}</b><span>${game.banner.sub}</span>`;
      }
      banner.hidden = false;
    } else banner.hidden = true;
    if (game.toastMsg && game.toastT > 0 && game.phase === "playing") {
      if (toast.textContent !== game.toastMsg || toast.hidden) {
        toast.textContent = game.toastMsg;
        toast.hidden = false;
        toast.animate([{ opacity: 0, translate: "-50% 8px" }, { opacity: 1, translate: "-50% 0" }], { duration: 180, easing: "ease-out" });
      }
    } else toast.hidden = true;
    syncHand();
    syncOverlay(now);
  }

  return { sync };
}
