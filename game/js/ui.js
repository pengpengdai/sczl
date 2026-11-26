import { COLORS, RECIPES } from "./levels.js";

function clock(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function tip(level) {
  if (level === 1) return "点颜色就填进下一格，顺着色带填满 5 格";
  if (level === 2) return "绿色要调：把黄拖到蓝上，一次得 2 个";
  if (level === 3) return "紫 = 红 + 蓝。左边的雪花能冻住色带 3 秒";
  if (level === 5) return "黑 = 绿 + 红，或 紫 + 黄";
  return "色带更快了，先调好间色再开填";
}

function chips(library) {
  return library.map((id) => `<i style="--c:${COLORS[id].hex}" data-pigment="${id}"><b class="shape ${COLORS[id].shape}"></b></i>`).join("");
}

export function paintShape(node, pigment) {
  const shape = node.querySelector(".shape");
  if (!shape) return;
  if (!pigment) shape.className = "shape";
  else if (pigment === "rainbow") shape.className = "shape rainbow";
  else shape.className = `shape ${COLORS[pigment].shape}`;
}

export function paletteMarkup(game, base = "assets/") {
  const parts = [];
  let divided = false;
  game.palette.forEach((slot, index) => {
    if (!slot.primary && !divided) {
      parts.push('<span class="divider"></span>');
      divided = true;
    }
    const recipe = RECIPES[slot.id]?.from || [];
    const dots = recipe.map((id) => `<i style="background:${COLORS[id].hex}"></i>`).join("");
    parts.push(`<button class="swatch${slot.primary ? "" : " mix"}" type="button" data-slot="${index}" data-pigment="${slot.id}"
      style="--c:${COLORS[slot.id].hex}" aria-label="${COLORS[slot.id].name}">
      <i class="shape ${COLORS[slot.id].shape}"></i><em></em>${slot.primary ? "" : `<span class="recipe">${dots}</span>`}</button>`);
  });
  if ((game.config?.items.rainbow || 0) > 0) {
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
  if (game.phase === "home") {
    const level = game.meta.level || 1;
    return `<div class="sheet home">
      <img class="key-art" src="${base}key-art.jpg" alt="">
      <p class="eyebrow">COLOR DROP</p>
      <h1>色彩坠落</h1>
      <p class="sub">点色 · 调色 · 抢在落地前</p>
      <button class="btn btn-primary" type="button" data-go="play">继续第 ${level} 关</button>
      <p class="tip"><img src="${base}coin.svg" alt=""> ${game.meta.coins || 0}</p>
    </div>`;
  }
  if (game.phase === "intro") {
    return `<div class="sheet">
      <p class="eyebrow">LEVEL ${game.level}</p>
      <h1>第 ${game.level} 关</h1>
      <p class="sub">消除 ${game.config.target} 条色带 · 3 颗心</p>
      <div class="chips">${chips(game.config.library)}</div>
      <p class="tip">${tip(game.level)}</p>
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
    return `<div class="sheet win">
      <img class="hero sm" src="${base}mascot-cheer.jpg" alt="">
      <p class="eyebrow">LEVEL CLEAR</p>
      <h1>过关</h1>
      <div class="stars">${stars}</div>
      <ul class="stats">
        <li><span>用时</span><b>${clock(game.elapsed)}</b></li>
        <li><span>最高连击</span><b>${game.bestCombo}</b></li>
        <li><span>剩余心</span><b>${"♥".repeat(game.lives)}</b></li>
        <li><span>本关得分</span><b data-score>0</b></li>
        <li class="reward"><span>奖励</span><b><img src="${base}coin.svg" alt=""> +${game.coinGain}<span class="coins">${coins}</span></b></li>
      </ul>
      <button class="btn btn-primary" type="button" data-go="next">下一关</button>
      <button class="btn btn-text" type="button" data-go="home">返回</button>
    </div>`;
  }
  if (game.phase === "fail") {
    const pct = Math.round((game.progress / game.config.target) * 100);
    return `<div class="sheet lose">
      <img class="hero sm" src="${base}mascot-fail.jpg" alt="">
      <p class="eyebrow">GAME OVER</p>
      <h1>${game.failReason || "色带越线"}</h1>
      <p class="sub">目标 ${game.config.target} 条 · 已消除 ${game.progress} 条</p>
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
  const palette = document.getElementById("palette");
  const cells = [...document.querySelectorAll("[data-cell]")];
  const freezeBtn = document.querySelector('[data-act="freeze"]');
  const clearBtn = document.querySelector('[data-act="clear"]');
  const fill = document.getElementById("fill");
  const banner = document.getElementById("banner");
  const toast = document.getElementById("toast");
  const hand = document.getElementById("hand");
  const ice = document.getElementById("ice");
  const stage = document.getElementById("stage");
  const vignette = document.getElementById("vignette");
  const avatar = document.getElementById("avatar");
  const hearts = [...document.querySelectorAll("#hearts img")];
  let signature = "";
  let paletteKey = "";
  let roll = 0;
  let rollStart = 0;

  overlay.addEventListener("click", (event) => {
    const action = event.target.closest("[data-go]")?.dataset.go;
    if (!action) return;
    if (action === "play") game.startLevel(game.meta.level || 1);
    if (action === "start") game.beginFromIntro();
    if (action === "resume") game.resume();
    if (action === "home") game.goHome();
    if (action === "retry") game.startLevel(game.level);
    if (action === "next") game.startLevel(game.level + 1);
    signature = "";
  });

  function buildPalette() {
    const key = `${game.level}|${game.palette.map((slot) => slot.id).join()}|${game.config?.items.rainbow || 0}`;
    if (key === paletteKey) return;
    paletteKey = key;
    palette.innerHTML = paletteMarkup(game);
  }

  function syncPalette() {
    if (!game.config) return;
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
      button.classList.toggle("gold", !!lucky);
    });
  }

  function syncCells() {
    cells.forEach((node, index) => paintCell(node, game.board[index]));
    const next = game.nextCell();
    cells.forEach((node, index) => node.classList.toggle("next", game.phase === "playing" && index === next));
  }

  function syncTools() {
    const quota = game.config?.items || { freeze: 0 };
    freezeBtn.classList.toggle("gone", !game.config || quota.freeze <= 0);
    freezeBtn.querySelector("em").textContent = String(game.items.freeze || 0);
    freezeBtn.classList.toggle("off", (game.items.freeze || 0) <= 0);
    freezeBtn.classList.toggle("active", game.freezeLeft > 0);
    clearBtn.classList.toggle("off", !game.board[0]);
  }

  function syncHud() {
    const level = game.level || game.meta.level || 1;
    const target = game.config?.target || 10;
    const done = game.phase === "home" ? 0 : Math.min(game.progress || 0, target);
    document.getElementById("levelPill").textContent = `第 ${level} 关`;
    const doneNode = document.getElementById("done");
    if (doneNode.textContent !== String(done)) doneNode.textContent = String(done);
    document.getElementById("goal").textContent = `/${target}`;
    const ratio = target ? done / target : 0;
    fill.style.width = `${ratio * 100}%`;
    fill.style.background = ratio < 0.5 ? "linear-gradient(90deg,#33d1c2,#5ee6d6)" : ratio < 0.85 ? "linear-gradient(90deg,#ff9a3d,#ffc233)" : "linear-gradient(90deg,#ff3b4e,#ff7a5a)";
    const lives = game.phase === "home" ? 3 : game.lives;
    hearts.forEach((img, index) => {
      const alive = index < lives;
      const src = alive ? "assets/heart.svg" : "assets/heart-broken.svg";
      if (!img.src.endsWith(src)) img.src = src;
      img.classList.toggle("lost", !alive);
    });
    document.getElementById("hearts").classList.toggle("last", lives === 1 && game.phase === "playing");
    const mood = game.phase === "home" ? "idle" : game.mood;
    const src = `assets/avatar-${mood}.jpg`;
    if (!avatar.src.endsWith(src)) avatar.src = src;
  }

  function syncOverlay(now) {
    const count = game.phase === "countdown" ? Math.max(1, Math.ceil(game.countT)) : "";
    const next = [game.phase, game.level || "", game.meta.level, game.meta.coins, game.stars || "", count].join("|");
    overlay.classList.toggle("bare", game.phase === "countdown");
    overlay.classList.toggle("dim", game.phase === "fail" || game.phase === "clear");
    const shown = ["home", "intro", "countdown", "paused", "clear", "fail"].includes(game.phase);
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

  function sync(now = performance.now()) {
    app.classList.toggle("is-home", game.phase === "home");
    stage.classList.toggle("dying", game.phase === "dying" || game.phase === "fail");
    syncHud();
    syncCells();
    syncPalette();
    syncTools();
    vignette.classList.toggle("on", !!game.danger && (game.phase === "playing" || game.phase === "paused"));
    ice.hidden = !(game.freezeLeft > 0 && game.phase === "playing");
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
