import { Game } from "./game.js";
import { createFx } from "./fx.js";
import { bindInput } from "./input.js";
import { play, unlock } from "./audio.js";
import { draw, preloadArt } from "./render.js";
import { runTests } from "./test.js";
import { createUI } from "./ui.js";

const STORE = "colordrop-v2";

function loadMeta() {
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return null;
    const meta = JSON.parse(raw);
    if (!meta || typeof meta.level !== "number") return null;
    return meta;
  } catch {
    return null;
  }
}

const params = new URLSearchParams(location.search);
const game = new Game({
  meta: loadMeta() || undefined,
  onMeta: (meta) => localStorage.setItem(STORE, JSON.stringify(meta)),
});
const fx = createFx(game, { play });
window.game = game;
window.fx = fx;

preloadArt();
const canvas = document.getElementById("view");
const ctx = canvas.getContext("2d");
const ui = createUI(game);
bindInput(game, { unlock });

document.getElementById("pauseBtn").addEventListener("click", () => {
  unlock();
  if (game.phase === "playing") game.pause(false);
});

window.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (game.phase === "playing") game.pause(false);
  else if (game.phase === "paused") game.resume();
});


let hiddenAt = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) hiddenAt = performance.now();
  else if (game.mode === "versus" && game.phase === "playing" && performance.now() - hiddenAt > 3000) game.pause(true);
  if (document.hidden && game.phase === "playing" && game.mode !== "versus") game.pause(true);
});

function fit() {
  const scale = Math.min(window.innerWidth / 375, window.innerHeight / 812);
  document.documentElement.style.setProperty("--s", String(Math.max(0.45, scale)));
}
fit();
window.addEventListener("resize", fit);

if (params.get("test") === "1") {
  const results = runTests();
  const bad = results.filter((result) => !result.ok);
  const log = document.getElementById("tests");
  log.hidden = false;
  log.className = bad.length ? "bad" : "";
  log.textContent = bad.length
    ? bad.map((result) => `${result.name}\n${result.error}`).join("\n\n")
    : `${results.length} tests passed`;
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (width > 0 && height > 0) {
    const scale = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--s")) || 1;
    const dpr = window.devicePixelRatio || 1;
    const bufferW = Math.max(1, Math.round(width * scale * dpr));
    const bufferH = Math.max(1, Math.round(height * scale * dpr));
    if (canvas.width !== bufferW || canvas.height !== bufferH) {
      canvas.width = bufferW;
      canvas.height = bufferH;
    }
    ctx.setTransform(bufferW / width, 0, 0, bufferH / height, 0, 0);
    game.setViewport(width, height);
  }
  const paused = game.phase === "paused";
  game.step(dt);
  if (!paused) fx.tick(dt);
  if (width > 0 && height > 0) draw(ctx, game, fx, fx.state.time);
  ui.sync(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
