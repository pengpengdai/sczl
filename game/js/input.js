import { COLORS } from "./levels.js";

const MAGNET = 34;

function center(el) {
  const rect = el.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

function paintGhost(ghost, id) {
  ghost.style.setProperty("--c", COLORS[id].hex);
  ghost.dataset.pigment = id;
  ghost.querySelector(".shape").className = `shape ${COLORS[id].shape}`;
}

export function bindInput(game, { unlock }) {
  const tray = document.getElementById("tray");
  const ghost = document.getElementById("ghost");
  let start = null;
  let drag = null;

  function moveGhost(x, y) {
    ghost.style.left = `${x}px`;
    ghost.style.top = `${y}px`;
  }

  function hideGhost() {
    ghost.hidden = true;
    ghost.classList.remove("magnet");
    game.hover = null;
  }

  function flyGhost(to, { shrink = false } = {}) {
    const from = { x: parseFloat(ghost.style.left), y: parseFloat(ghost.style.top) };
    const animation = ghost.animate(
      [
        { left: `${from.x}px`, top: `${from.y}px`, opacity: 1, scale: 1 },
        { left: `${to.x}px`, top: `${to.y}px`, opacity: shrink ? 0 : 0.9, scale: shrink ? 0.4 : 1 },
      ],
      { duration: shrink ? 160 : 220, easing: shrink ? "cubic-bezier(.5,0,.75,0)" : "cubic-bezier(.2,.9,.3,1.25)" },
    );
    animation.onfinish = hideGhost;
  }

  function slotAt(x, y) {
    let best = null;
    let bestDist = Infinity;
    for (const el of tray.querySelectorAll("[data-slot]")) {
      const c = center(el);
      const dist = Math.hypot(c.x - x, c.y - y);
      const reach = (el.getBoundingClientRect().width / 2) + MAGNET * 0.5;
      if (dist < reach && dist < bestDist) {
        best = el;
        bestDist = dist;
      }
    }
    return best;
  }

  tray.addEventListener("pointerdown", (event) => {
    unlock();
    if (game.phase !== "playing") return;
    const slot = event.target.closest("[data-slot]");
    const rainbow = event.target.closest("[data-rainbow]");
    const cell = event.target.closest("[data-cell]");
    const act = event.target.closest("[data-act]");
    const base = { x: event.clientX, y: event.clientY, id: event.pointerId };
    if (slot) start = { ...base, type: "slot", index: Number(slot.dataset.slot), el: slot };
    else if (rainbow) start = { ...base, type: "rainbow", el: rainbow };
    else if (cell) start = { ...base, type: "cell", index: Number(cell.dataset.cell), el: cell };
    else if (act) start = { ...base, type: "act", act: act.dataset.act, el: act };
    else return;
    start.el.classList.add("press");
    try { start.el.setPointerCapture(event.pointerId); } catch { /* synthetic pointers are not active */ }
  });

  window.addEventListener("pointermove", (event) => {
    if (!start || start.type !== "slot") return;
    const distance = Math.hypot(event.clientX - start.x, event.clientY - start.y);
    if (!drag && distance > 8) {
      drag = { ...start };
      paintGhost(ghost, game.palette[drag.index].id);
      ghost.hidden = false;
      start.el.classList.add("lifted");
    }
    if (!drag) return;
    let x = event.clientX;
    let y = event.clientY - 6;
    const over = slotAt(event.clientX, event.clientY);
    if (over && Number(over.dataset.slot) !== drag.index) {
      const index = Number(over.dataset.slot);
      const c = center(over);
      x += (c.x - x) * 0.55;
      y += (c.y - y) * 0.55;
      game.hover = { kind: "slot", index, ...game.previewMix(drag.index, index) };
      ghost.classList.add("magnet");
    } else {
      game.hover = null;
      ghost.classList.remove("magnet");
    }
    moveGhost(x, y);
  });

  function finish(event, cancelled) {
    if (!start) return;
    const begun = start;
    const dragging = drag;
    start = null;
    drag = null;
    begun.el.classList.remove("press", "lifted");
    if (game.phase !== "playing") {
      hideGhost();
      return;
    }
    if (dragging) {
      const over = cancelled ? null : slotAt(event.clientX, event.clientY);
      const index = over ? Number(over.dataset.slot) : -1;
      game.hover = null;
      if (over && index !== dragging.index) {
        const result = game.mix(dragging.index, index);
        if (result.ok) {
          flyGhost(center(over), { shrink: true });
          return;
        }
      }
      flyGhost(center(dragging.el));
      return;
    }
    if (cancelled) return;
    if (begun.type === "slot") game.tap(begun.index);
    else if (begun.type === "rainbow") game.tapRainbow();
    else if (begun.type === "cell") game.retrieve(begun.index);
    else if (begun.type === "act") game.use(begun.act);
  }

  window.addEventListener("pointerup", (event) => finish(event, false));
  window.addEventListener("pointercancel", (event) => finish(event, true));

  window.addEventListener("keydown", (event) => {
    if (game.phase !== "playing") return;
    const n = Number(event.key);
    if (n >= 1 && n <= game.palette.length) game.tap(n - 1);
    if (event.key === "Backspace") {
      const last = game.board.findLastIndex((cell) => !!cell);
      if (last >= 0) game.retrieve(last);
    }
  });
}
