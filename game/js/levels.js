export const COLORS = {
  red: { id: "red", name: "红", hex: "#FF4D5E", shape: "circle", bases: ["red"] },
  yellow: { id: "yellow", name: "黄", hex: "#FFC233", shape: "squircle", bases: ["yellow"] },
  blue: { id: "blue", name: "蓝", hex: "#3D8BFF", shape: "diamond", bases: ["blue"] },
  green: { id: "green", name: "绿", hex: "#3ED07A", shape: "hbar", bases: ["yellow", "blue"] },
  purple: { id: "purple", name: "紫", hex: "#A15BFF", shape: "vbar", bases: ["red", "blue"] },
  black: { id: "black", name: "黑", hex: "#2B2B35", shape: "dots", bases: ["red", "yellow", "blue"] },
  rainbow: { id: "rainbow", name: "万能", hex: "#F5F5F7", shape: "rainbow", bases: [] },
};

export const PRIMARY = ["red", "yellow", "blue"];
export const MIXED = ["green", "purple", "black"];
export const MIX_CAP = 4;
export const RAINBOW_PER_ROW = 2;

export const RECIPES = {
  green: { from: ["yellow", "blue"], gain: 2 },
  purple: { from: ["red", "blue"], gain: 2 },
  black: { from: ["green", "red"], alt: ["purple", "yellow"], gain: 1 },
};

const SIX = ["red", "yellow", "blue", "green", "purple", "black"];

const TABLE = {
  1: { target: 10, library: ["red", "yellow", "blue"], speed: 18, interval: 5, items: { rainbow: 0, freeze: 0 } },
  2: { target: 20, library: ["red", "yellow", "blue", "green"], speed: 20, interval: 5, items: { rainbow: 2, freeze: 0 } },
  3: { target: 30, library: ["red", "yellow", "blue", "green", "purple"], speed: 24, interval: 4.5, items: { rainbow: 3, freeze: 2 } },
  4: { target: 40, library: ["red", "yellow", "blue", "green", "purple"], speed: 28, interval: 4, items: { rainbow: 3, freeze: 2 } },
  5: { target: 50, library: SIX, speed: 32, interval: 3.5, items: { rainbow: 3, freeze: 2 } },
  6: { target: 60, library: SIX, speed: 34, interval: 3.4, items: { rainbow: 4, freeze: 2 } },
  7: { target: 70, library: SIX, speed: 37, interval: 3.2, items: { rainbow: 4, freeze: 2 } },
  8: { target: 80, library: SIX, speed: 40, interval: 3, items: { rainbow: 4, freeze: 2 } },
  9: { target: 90, library: SIX, speed: 43, interval: 2.9, items: { rainbow: 4, freeze: 2 } },
  10: { target: 100, library: SIX, speed: 45, interval: 2.8, items: { rainbow: 4, freeze: 2 } },
};

const round2 = (n) => Math.round(n * 100) / 100;

export function isPrimary(id) {
  return PRIMARY.includes(id);
}

export function mixColor(a, b) {
  if (!COLORS[a] || !COLORS[b] || a === b) return null;
  for (const [result, recipe] of Object.entries(RECIPES)) {
    for (const pair of [recipe.from, recipe.alt]) {
      if (!pair) continue;
      if ((pair[0] === a && pair[1] === b) || (pair[0] === b && pair[1] === a)) return result;
    }
  }
  return null;
}

export function canMix(a, b, library) {
  const result = mixColor(a, b);
  if (!result) return { ok: false, result: null, reason: "这两种颜色调不出新颜色" };
  if (!library.includes(result)) return { ok: false, result, reason: `本关用不到${COLORS[result].name}色` };
  return { ok: true, result, gain: RECIPES[result].gain };
}

export function recipeText(id) {
  const recipe = RECIPES[id];
  if (!recipe) return "";
  return recipe.from.map((part) => COLORS[part].name).join("+");
}

function same(cell, color) {
  return !!(cell && (cell.rainbow || cell.color === color));
}

export function prefixFits(board, colors) {
  const filled = board.filter(Boolean);
  const forward = filled.every((cell, index) => same(cell, colors[index]));
  const mirror = filled.every((cell, index) => same(cell, colors[4 - index]));
  return { forward, mirror, any: forward || mirror };
}

export function rowMatches(board, colors) {
  if (board.some((cell) => !cell)) return { match: false, mirror: false };
  const fit = prefixFits(board, colors);
  return { match: fit.any, mirror: fit.mirror && !fit.forward };
}

export function pickTarget(board, bars) {
  let best = null;
  for (const bar of bars) {
    const fit = prefixFits(board, bar.colors);
    if (!fit.any) continue;
    if (!best || bar.y > best.bar.y) best = { bar, forward: fit.forward, mirror: fit.mirror };
  }
  return best;
}

export function crossedDeath(bottom, deathTop) {
  return bottom >= deathTop + 12;
}

export function scoreFor({ combo, level, rage = false, clutch = false }) {
  const mult = Math.min(3, 1 + 0.2 * (combo - 1));
  const coef = 1 + 0.1 * (level - 1);
  let score = 100 * mult * coef;
  if (rage) score *= 2;
  if (clutch) score += 200 * coef;
  return Math.round(score);
}

export function comboTitle(combo) {
  if (combo >= 5) return "色彩风暴";
  if (combo >= 3) return "调色师";
  if (combo >= 2) return "连色";
  return "";
}

export function barTimeFor(level) {
  if (level <= 1) return 9;
  if (level >= 8) return 3.5;
  return { 2: 8, 3: 7, 4: 6, 5: 5, 6: 4.5, 7: 4 }[level] ?? 3.5;
}

export function starCount(elapsedSec, target, barTime) {
  const standard = target * barTime;
  if (standard <= 0) return 1;
  const ratio = elapsedSec / standard;
  if (ratio <= 1) return 3;
  if (ratio <= 1.3) return 2;
  return 1;
}

export function rollEvent(rng) {
  const roll = rng();
  if (roll < 0.45) return "lucky";
  if (roll < 0.8) return "eraser";
  return "rage";
}

export function makeRng(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function getLevel(n) {
  const level = Math.max(1, n | 0);
  let row;
  if (level >= 11) {
    const step = level - 10;
    row = {
      target: 100 + 15 * step,
      library: SIX,
      speed: round2(Math.min(52, 45 + 1.5 * step)),
      interval: round2(Math.max(2.2, 2.8 - 0.06 * step)),
      items: { rainbow: 4, freeze: 2 },
    };
  } else {
    row = TABLE[level];
  }
  return {
    level,
    target: row.target,
    speed: row.speed,
    interval: row.interval,
    library: row.library.slice(),
    items: { ...row.items },
    lives: 3,
    barTime: barTimeFor(level),
  };
}

export function layoutView(w, h) {
  const gap = 6;
  let cell = 56;
  if (cell * 5 + gap * 4 > w - 32) cell = Math.floor((w - 32 - gap * 4) / 5);
  cell = Math.max(44, cell);
  const barW = cell * 5 + gap * 4;
  const barX = Math.round((w - barW) / 2);
  const deathH = 26;
  return { w, h, cell, gap, barW, barH: cell, barX, deathTop: Math.max(0, h - deathH), deathH };
}

function overlapKinds(seq, prev) {
  const seen = new Set(prev);
  let count = 0;
  for (const color of new Set(seq)) if (seen.has(color)) count += 1;
  return count;
}

function sequenceOk(seq, prev, synth) {
  for (let i = 0; i < 3; i += 1) {
    if (seq[i] === seq[i + 1] && seq[i] === seq[i + 2]) return false;
  }
  if (seq.every((color) => color === seq[0])) return false;
  const used = seq.filter((color) => synth.has(color)).length;
  if (used > 2) return false;
  if (prev && seq.every((color, index) => color === prev[index])) return false;
  return true;
}

function fallback(library, prev) {
  const seq = [];
  for (let i = 0; i < 5; i += 1) seq.push(library[i % Math.min(3, library.length)]);
  if (prev && seq.every((color, index) => color === prev[index]) && library.length > 1) seq[4] = library[1];
  return seq;
}

export function makeBarSequence(library, prev, rng) {
  const synth = new Set(library.filter((id) => !isPrimary(id)));
  let loose = null;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const seq = [];
    for (let i = 0; i < 5; i += 1) {
      let pool = library;
      if (prev && rng() < 0.6) {
        const shared = [...new Set(prev)].filter((color) => library.includes(color));
        if (shared.length) pool = shared;
      }
      let color = pool[Math.floor(rng() * pool.length)];
      if (i >= 2 && seq[i - 1] === color && seq[i - 2] === color) {
        const alt = library.filter((item) => item !== color);
        if (alt.length) color = alt[Math.floor(rng() * alt.length)];
      }
      seq.push(color);
    }
    if (!sequenceOk(seq, prev, synth)) continue;
    const share = prev ? overlapKinds(seq, prev) : 2;
    if (prev && (share < 2 || share > 3) && attempt < 40) {
      loose = seq;
      continue;
    }
    return seq;
  }
  return loose || fallback(library, prev);
}
