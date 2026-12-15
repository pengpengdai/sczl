import { COLORS } from "./levels.js";
import { localRect } from "./ui.js";

export const ease = {
  outBack: (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
  outCubic: (t) => 1 - (1 - t) ** 3,
  inCubic: (t) => t * t * t,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
};

const SPRING = "cubic-bezier(.2,.9,.3,1.3)";
const ACCEL = "cubic-bezier(.5,0,.75,0)";

function vibrate(pattern) {
  try { navigator.vibrate?.(pattern); } catch { /* not supported */ }
}

export function createFx(game, audio) {
  const app = document.getElementById("app");
  const layer = document.getElementById("fx");
  const stage = document.getElementById("stage");
  const hurtFlash = document.getElementById("hurt");
  const state = {
    ghosts: [],
    shards: [],
    particles: [],
    splats: [],
    rings: [],
    titles: [],
    enter: new Map(),
    lit: new Map(),
    shake: 0,
    time: 0,
  };

  const rect = (el) => localRect(el, app);
  const stageBox = () => rect(stage);
  const slotEl = (index) => (index < 0 ? document.querySelector("[data-rainbow]") : document.querySelector(`[data-slot="${index}"]`));
  const cellEl = (index) => document.querySelector(`[data-cell="${index}"]`);

  function barCell(barY, j) {
    const s = stageBox();
    const { barX, cell, gap } = game.layout;
    return { x: s.x + barX + j * (cell + gap), y: s.y + barY, w: cell, h: cell };
  }

  function chip(box, color, rainbow) {
    const node = document.createElement("div");
    node.className = `chip${rainbow ? " rainbow" : ""}`;
    if (!rainbow) {
      node.style.setProperty("--c", COLORS[color].hex);
      node.dataset.pigment = color;
    }
    node.innerHTML = `<i class="shape ${rainbow ? "rainbow" : COLORS[color].shape}"></i>`;
    Object.assign(node.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
    layer.appendChild(node);
    return node;
  }

  function fly(node, from, to, opts) {
    const dx = to.x - from.x + (to.w - from.w) / 2;
    const dy = to.y - from.y + (to.h - from.h) / 2;
    const scale = to.w / from.w;
    const animation = node.animate(
      [
        { transform: "translate(0,0) scale(1)", opacity: 1 },
        { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - (opts.arc || 0)}px) scale(${(1 + scale) / 2 * (opts.mid || 1)})`, opacity: 1, offset: 0.5 },
        { transform: `translate(${dx}px, ${dy}px) scale(${scale * (opts.endScale ?? 1)})`, opacity: opts.fade ? 0 : 1 },
      ],
      { duration: opts.duration, delay: opts.delay || 0, easing: opts.easing || ACCEL, fill: "forwards" },
    );
    animation.onfinish = () => {
      node.remove();
      opts.done?.();
    };
  }

  function burstCell(x, y, size, color, power = 1) {
    const hex = COLORS[color]?.hex || "#ffffff";
    const half = size / 2;
    for (let q = 0; q < 4; q += 1) {
      const ox = (q % 2 ? 1 : -1) * half * 0.5;
      const oy = (q < 2 ? -1 : 1) * half * 0.5;
      state.shards.push({
        x: x + ox, y: y + oy, size: half * 0.92, color: hex,
        vx: ox * 5 * power + (Math.random() - 0.5) * 80,
        vy: -160 * power - Math.random() * 140 + oy * 2,
        rot: 0, vr: (Math.random() - 0.5) * 14,
        life: 0.95, max: 0.95,
      });
    }
    for (let n = 0; n < 9; n += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 80 + Math.random() * 220 * power;
      state.particles.push({
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 60,
        size: 2 + Math.random() * 3.5, color: hex, life: 0.4 + Math.random() * 0.35, max: 0.75,
      });
    }
  }

  function shatter(ghost) {
    const { barX, cell, gap } = game.layout;
    ghost.colors.forEach((color, j) => {
      const x = barX + j * (cell + gap) + cell / 2;
      burstCell(x, ghost.y + cell / 2, cell, color, ghost.kind === "hurt" ? 0.7 : 1);
    });
    const cx = barX + game.layout.barW / 2;
    const cy = ghost.y + cell / 2;
    state.splats.push({ x: cx, y: cy, size: game.layout.barW * 0.9, life: 0.7, max: 0.7, rot: Math.random() * 6 });
    state.rings.push({ x: cx, y: cy, r: 20, grow: 420, life: 0.4, max: 0.4, color: ghost.kind === "hurt" ? "255,59,78" : ghost.clutch ? "255,210,90" : "255,255,255" });
  }

  function scoreFly(bar, text, gold) {
    const from = barCell(bar.y, 2);
    const node = document.createElement("div");
    node.className = `score-fly${gold ? " gold" : ""}`;
    node.textContent = text;
    node.style.left = `${from.x + from.w / 2}px`;
    node.style.top = `${from.y}px`;
    layer.appendChild(node);
    const to = rect(document.getElementById("done"));
    const dx = to.x + to.w / 2 - (from.x + from.w / 2);
    const dy = to.y + to.h / 2 - from.y;
    const animation = node.animate(
      [
        { transform: "translate(-50%,-50%) scale(.6)", opacity: 0 },
        { transform: "translate(-50%,-90%) scale(1.25)", opacity: 1, offset: 0.25 },
        { transform: "translate(-50%,-90%) scale(1)", opacity: 1, offset: 0.45 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.5)`, opacity: 0.2 },
      ],
      { duration: 820, easing: "cubic-bezier(.45,0,.55,1)", fill: "forwards" },
    );
    animation.onfinish = () => {
      node.remove();
      document.getElementById("progressBox").animate(
        [{ transform: "scale(1)" }, { transform: "scale(1.08)" }, { transform: "scale(1)" }],
        { duration: 260, easing: SPRING },
      );
      document.getElementById("done").animate(
        [{ transform: "scale(1)", color: "#fff" }, { transform: "scale(1.5)", color: "#ffd978" }, { transform: "scale(1)", color: "#fff" }],
        { duration: 320, easing: SPRING },
      );
    };
  }

  function onPlace(event) {
    const cell = cellEl(event.cell);
    const from = slotEl(event.slot);
    if (cell && from) {
      const a = rect(from);
      const b = rect(cell);
      const dx = a.x + a.w / 2 - (b.x + b.w / 2);
      const dy = a.y + a.h / 2 - (b.y + b.h / 2);
      cell.animate(
        [
          { transform: `translate(${dx}px, ${dy}px) scale(.62)`, borderRadius: "50%" },
          { transform: "translate(0,0) scale(1.12, .9)", offset: 0.7 },
          { transform: "scale(.96, 1.04)", offset: 0.85 },
          { transform: "none" },
        ],
        { duration: 200, easing: "ease-out" },
      );
      from.animate([{ transform: "scale(.86)" }, { transform: "none" }], { duration: 160, easing: SPRING });
    }
    state.lit.set(`${event.bar}:${event.cell}`, state.time);
    audio.play("tap", event.cell);
    vibrate(8);
  }

  function onReject(event) {
    const cell = cellEl(event.cell);
    const from = slotEl(event.slot);
    if (cell && from) {
      const b = rect(cell);
      const a = rect(from);
      const node = chip(b, event.color, event.rainbow);
      node.classList.add("wrong");
      const dx = a.x + a.w / 2 - (b.x + b.w / 2);
      const dy = a.y + a.h / 2 - (b.y + b.h / 2);
      const animation = node.animate(
        [
          { transform: "scale(.7)", opacity: 0.4 },
          { transform: "scale(1.05)", opacity: 1, offset: 0.18 },
          { transform: "translateX(-6px)", offset: 0.3 },
          { transform: "translateX(6px)", offset: 0.42 },
          { transform: "translateX(-3px)", offset: 0.52 },
          { transform: "translateX(0)", offset: 0.6 },
          { transform: `translate(${dx}px, ${dy}px) scale(.5)`, opacity: 0 },
        ],
        { duration: 440, easing: "ease-in-out", fill: "forwards" },
      );
      animation.onfinish = () => node.remove();
      from.animate(
        [{ transform: "none" }, { transform: "translateX(-4px)" }, { transform: "translateX(4px)" }, { transform: "none" }],
        { duration: 200, delay: 240 },
      );
    }
    audio.play("deny");
    vibrate(30);
  }

  function onEmpty(event) {
    const el = slotEl(event.slot);
    if (el) {
      el.animate(
        [{ transform: "none" }, { transform: "rotate(-10deg)" }, { transform: "rotate(10deg)" }, { transform: "none" }],
        { duration: 260 },
      );
      el.querySelector(".recipe")?.animate([{ transform: "scale(1)" }, { transform: "scale(1.6)" }, { transform: "scale(1)" }], { duration: 420, easing: SPRING });
    }
    audio.play("deny");
    vibrate(20);
  }

  function onMix(event) {
    const el = slotEl(event.slot);
    if (!el) return;
    const box = rect(el);
    const swirl = document.createElement("div");
    swirl.className = "swirl";
    const a = COLORS[game.palette[event.from].id].hex;
    const b = COLORS[game.palette[event.to].id].hex;
    const c = COLORS[event.result].hex;
    swirl.style.background = `conic-gradient(${a}, ${c}, ${b}, ${c}, ${a})`;
    Object.assign(swirl.style, { left: `${box.x + box.w / 2}px`, top: `${box.y + box.h / 2}px`, width: `${box.w}px`, height: `${box.h}px` });
    layer.appendChild(swirl);
    const animation = swirl.animate(
      [
        { transform: "translate(-50%,-50%) rotate(0) scale(.5)", opacity: 0.95 },
        { transform: "translate(-50%,-50%) rotate(300deg) scale(1.15)", opacity: 0.9, offset: 0.6 },
        { transform: "translate(-50%,-50%) rotate(420deg) scale(1.7)", opacity: 0 },
      ],
      { duration: 360, easing: "ease-out", fill: "forwards" },
    );
    animation.onfinish = () => swirl.remove();
    el.animate(
      [{ transform: "scale(.7)", filter: "brightness(1.8)" }, { transform: "scale(1.18)", offset: 0.6 }, { transform: "none", filter: "none" }],
      { duration: 380, easing: SPRING },
    );
    const plus = document.createElement("div");
    plus.className = "plus";
    plus.textContent = `+${event.gain}`;
    Object.assign(plus.style, { left: `${box.x + box.w / 2}px`, top: `${box.y}px` });
    layer.appendChild(plus);
    plus.animate(
      [{ transform: "translate(-50%, 0) scale(.6)", opacity: 0 }, { transform: "translate(-50%, -18px) scale(1.1)", opacity: 1, offset: 0.35 }, { transform: "translate(-50%, -34px)", opacity: 0 }],
      { duration: 700, easing: "ease-out", fill: "forwards" },
    ).onfinish = () => plus.remove();
    audio.play("mix");
    vibrate(12);
  }

  function onRetrieve(event) {
    event.cells.forEach((item, n) => {
      const cell = cellEl(item.index);
      const target = item.rainbow ? slotEl(-1) : slotEl(game.palette.findIndex((slot) => slot.id === item.color));
      if (!cell || !target) return;
      const from = rect(cell);
      const to = rect(target);
      fly(chip(from, item.color, item.rainbow), from, to, { duration: 200, delay: n * 30, endScale: 0.5, fade: true, arc: 16 });
    });
    if (event.cells.length) audio.play("retrieve");
  }

  function onClear(event) {
    if (game.mode === "rush") {
      audio.play("match", event.combo);
      vibrate(event.combo ? 24 : 12);
      state.titles.push({ text: event.title, x: game.layout.w/2, y: event.bar.y-12,
        life: .6, max: .6, gold: !!event.combo });
      return;
    }
    const bar = event.bar;
    const base = event.mirror ? 0.16 : 0;
    const popAt = base + 0.04 * 4 + 0.22;
    state.ghosts.push({ kind: "clear", colors: bar.colors, y: bar.y, mirror: event.mirror, clutch: event.clutch, t: 0, popAt, flip: event.mirror ? 0.16 : 0 });
    event.cells.forEach((item, i) => {
      const cell = cellEl(i);
      if (!cell) return;
      const from = rect(cell);
      const to = barCell(bar.y, i);
      fly(chip(from, item.color, item.rainbow), from, to, { duration: 220, delay: (base + 0.04 * i) * 1000, arc: 30, mid: 1.1 });
    });
    setTimeout(() => {
      scoreFly(bar, `+${event.gained}`, event.clutch || event.mirror);
      if (event.title) {
        state.titles.push({ text: event.title, x: game.layout.w / 2, y: Math.max(48, bar.y - 8), life: 1.1, max: 1.1, gold: event.clutch || event.mirror });
      }
      audio.play(event.clutch ? "clutch" : "match", event.combo);
      vibrate(event.clutch ? [20, 30, 40] : 25);
    }, popAt * 1000);
    audio.play("whoosh");
  }

  function onChain(event) {
    event.bars.forEach((bar, i) => {
      state.ghosts.push({ kind: "chain", colors: bar.colors, y: bar.y, t: 0, popAt: 0.5 + i * 0.14 });
      setTimeout(() => audio.play("pop", i), (0.5 + i * 0.14) * 1000);
    });
  }

  function onHurt(event) {
    const y = Math.min(event.bar.y, game.layout.deathTop - game.layout.cell + 12);
    state.ghosts.push({ kind: "hurt", colors: event.bar.colors, y, t: 0, popAt: 0.02 });
    state.shake = Math.max(state.shake, 0.4);
    hurtFlash.animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 520, easing: "ease-out" });
    const heart = document.querySelectorAll("#hearts img")[event.lives];
    heart?.animate(
      [
        { transform: "scale(1)", filter: "none" },
        { transform: "scale(1.8) rotate(-8deg)", filter: "brightness(2)", offset: 0.25 },
        { transform: "scale(1) translateY(4px) rotate(-18deg)", filter: "none" },
      ],
      { duration: 560, easing: SPRING },
    );
    audio.play("hurt");
    vibrate([40, 30, 70]);
  }

  function onBounce(event) {
    const { barX, barW, cell } = game.layout;
    state.rings.push({ x: barX + barW / 2, y: event.bar.y + cell, r: 10, grow: 260, life: 0.35, max: 0.35, color: "255,255,255" });
    state.shake = Math.max(state.shake, 0.12);
    audio.play("bounce");
  }

  function onErase(event) {
    state.ghosts.push({ kind: "erase", colors: event.bar.colors, y: event.bar.y, t: 0, popAt: 0.35 });
  }

  function onLightning(event) {
    event.bars.forEach((bar, i) => {
      state.ghosts.push({ kind: "chain", colors: bar.colors, y: bar.y, t: 0, popAt: 0.08 + i * 0.06 });
      setTimeout(() => audio.play("pop", i + 2), (0.08 + i * 0.06) * 1000);
    });
    const { barX, barW, deathTop } = game.layout;
    state.rings.push({ x: barX + barW / 2, y: deathTop * 0.35, r: 16, grow: 420, life: 0.4, max: 0.4, color: "255,230,90" });
    state.shake = Math.max(state.shake, 0.32);
    audio.play("lightning");
    vibrate([18, 24, 40]);
  }


  function handle(event) {
    if (event.type === "level") {
      state.ghosts = [];
      state.shards = [];
      state.particles = [];
      state.splats = [];
      state.rings = [];
      state.titles = [];
      state.enter.clear();
      state.lit.clear();
      layer.replaceChildren();
    }
    if (event.type === "spawn") state.enter.set(event.id, state.time);
    if (event.type === "place") onPlace(event);
    if (event.type === "reject") onReject(event);
    if (event.type === "empty") onEmpty(event);
    if (event.type === "mix") onMix(event);
    if (event.type === "mixfail") audio.play("deny");
    if (event.type === "retrieve") onRetrieve(event);
    if (event.type === "rescue-pop") {
      audio.play(event.saved ? "clutch" : "match", event.size);
      vibrate(event.saved ? [20,30,20] : 12);
    }
    if (event.type === "clear") onClear(event);
    if (event.type === "chain") onChain(event);
    if (event.type === "hurt") onHurt(event);
    if (event.type === "bounce") onBounce(event);
    if (event.type === "erase") onErase(event);
    if (event.type === "lightning") onLightning(event);
    if (event.type === "magnet") audio.play("magnet");
    if (event.type === "slow" || event.type === "frenzy" || event.type === "mixer" || event.type === "heart" || event.type === "expand" || event.type === "tide") {
      audio.play("event");
    }
    if (event.type === "rewind") audio.play("flip");
    if (event.type === "blast") {
      onErase(event);
      audio.play("lightning");
    }
    if (event.type === "freeze") audio.play("freeze");
    if (event.type === "event") audio.play("event");
    if (event.type === "dying") audio.play("fail");
    if (event.type === "won") {
      audio.play("win");
      for (let star = 1; star <= game.stars; star += 1) setTimeout(() => audio.play("stamp", star), (0.35 + star * 0.22) * 1000 + 180);
    }
  }

  function tick(dt) {
    state.time += dt;
    for (const event of game.drainEvents()) handle(event);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    for (const ghost of state.ghosts) {
      const before = ghost.t;
      ghost.t += dt;
      if (before < ghost.popAt && ghost.t >= ghost.popAt) {
        shatter(ghost);
        state.shake = Math.max(state.shake, ghost.clutch ? 0.26 : ghost.kind === "chain" ? 0.1 : 0.16);
      }
    }
    state.ghosts = state.ghosts.filter((ghost) => ghost.t < ghost.popAt + 0.1);
    for (const shard of state.shards) {
      shard.x += shard.vx * dt;
      shard.y += shard.vy * dt;
      shard.vy += 1100 * dt;
      shard.rot += shard.vr * dt;
      shard.life -= dt;
    }
    state.shards = state.shards.filter((shard) => shard.life > 0);
    for (const particle of state.particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 420 * dt;
      particle.vx *= 0.98;
      particle.life -= dt;
    }
    state.particles = state.particles.filter((particle) => particle.life > 0);
    for (const list of [state.splats, state.rings, state.titles]) for (const item of list) item.life -= dt;
    state.splats = state.splats.filter((item) => item.life > 0);
    state.rings = state.rings.filter((item) => item.life > 0);
    for (const title of state.titles) title.y -= 30 * dt;
    state.titles = state.titles.filter((item) => item.life > 0);
  }

  return { state, tick };
}
