import { Game } from "./game.js";
import { createFx } from "./fx.js";
import { play, unlock } from "./audio.js";
import { draw, preloadArt } from "./render.js";
import { createMgUI } from "./mg-ui.js";
import { platformName, storageGet, storageSet, systemSize } from "./platform.js";

const STORE = "colordrop-v2";

function loadMeta() {
  try {
    const raw = storageGet(STORE);
    if (!raw) return null;
    const meta = JSON.parse(raw);
    if (!meta || typeof meta.level !== "number") return null;
    return meta;
  } catch {
    return null;
  }
}

function hostApi() {
  if (typeof tt !== "undefined") return tt;
  if (typeof wx !== "undefined") return wx;
  return null;
}

function createCanvas() {
  const api = hostApi();
  if (api?.createCanvas) {
    const canvas = api.createCanvas();
    const size = systemSize();
    const dpr = size.dpr || 2;
    canvas.width = Math.round(size.width * dpr);
    canvas.height = Math.round(size.height * dpr);
    canvas._cssWidth = size.width;
    canvas._cssHeight = size.height;
    canvas._dpr = dpr;
    return canvas;
  }
  throw new Error("当前环境不支持小游戏 Canvas");
}

export function boot() {
  const canvas = createCanvas();
  const ctx = canvas.getContext("2d");
  const dpr = canvas._dpr || 2;

  const game = new Game({
    meta: loadMeta() || undefined,
    onMeta: (meta) => storageSet(STORE, JSON.stringify(meta)),
  });
  const fx = createFx(game, { play });
  const ui = createMgUI(game, canvas);

  game.setViewport(canvas._cssWidth, canvas._cssHeight - ui.layout().trayH);
  preloadArt();

  const api = hostApi();
  if (api?.onTouchStart) {
    api.onTouchStart((event) => {
      unlock();
      const touch = event.touches?.[0] || event.changedTouches?.[0];
      if (!touch) return;
      ui.onTap(touch.clientX ?? touch.x, touch.clientY ?? touch.y);
    });
  }
  if (api?.onShow) {
    api.onShow(() => {});
  }
  if (api?.onHide) {
    api.onHide(() => {
      if (game.phase === "playing") game.pause(true);
    });
  }

  let last = Date.now();
  function frame() {
    const now = Date.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const paused = game.phase === "paused";
    game.step(dt);
    if (!paused) fx.tick(dt);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const L = ui.layout();
    // Playfield uses upper area; tray/overlays drawn by mg-ui.
    const playH = Math.max(280, L.h - L.trayH);
    game.setViewport(L.w, playH);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, L.hudH, L.w, playH - L.hudH);
    ctx.clip();
    ctx.translate(0, L.hudH);
    if (["playing", "paused", "countdown", "burst", "dying", "intro"].includes(game.phase)) {
      draw(ctx, game, fx, fx.state.time);
    } else {
      // dark backdrop for menu screens
      ctx.fillStyle = "#0b1020";
      ctx.fillRect(0, -L.hudH, L.w, L.h);
    }
    ctx.restore();
    ui.paint(ctx);
    const raf = (typeof requestAnimationFrame === "function" && requestAnimationFrame)
      || hostApi()?.requestAnimationFrame
      || ((cb) => setTimeout(cb, 16));
    raf(frame);
  }

  console.log(`[色彩坠落] minigame boot on ${platformName()}`);
  frame();
  return { game, canvas };
}
