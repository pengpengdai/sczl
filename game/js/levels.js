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

/** Visible slots on the level select screen. */
export const LEVEL_SELECT_COUNT = 30;

/** Speed tier 1 maps to this px/s; each next level adds a small step. */
const SPEED_BASE = 12;
const SPEED_STEP = 1.15;
const SPEED_CAP = 26;

const round2 = (n) => Math.round(n * 100) / 100;

export function targetFor(level) {
  return Math.max(1, level | 0) * 5;
}

export function speedTier(level) {
  return Math.max(1, level | 0);
}

export function speedFor(level) {
  const tier = speedTier(level);
  return round2(Math.min(SPEED_CAP, SPEED_BASE + (tier - 1) * SPEED_STEP));
}

export function intervalFor(level) {
  return round2(Math.max(2.6, 5 - (Math.max(1, level | 0) - 1) * 0.1));
}

function contentFor(level) {
  if (level <= 1) {
    return { library: ["red", "yellow", "blue"], items: { rainbow: 0, freeze: 0 } };
  }
  if (level === 2) {
    return { library: ["red", "yellow", "blue", "green"], items: { rainbow: 2, freeze: 0 } };
  }
  if (level === 3) {
    return { library: ["red", "yellow", "blue", "green", "purple"], items: { rainbow: 3, freeze: 2 } };
  }
  if (level === 4) {
    return { library: ["red", "yellow", "blue", "green", "purple"], items: { rainbow: 3, freeze: 2 } };
  }
  if (level === 5) {
    return { library: SIX, items: { rainbow: 3, freeze: 2 } };
  }
  return {
    library: SIX,
    items: { rainbow: Math.min(4, 3 + Math.floor((level - 5) / 3)), freeze: 2 },
  };
}

export function levelGuide(level) {
  const n = Math.max(1, level | 0);
  const content = contentFor(n);
  const lines = [
    `下落速度档 ${speedTier(n)} · 每关只加快一点点`,
    `消除 ${targetFor(n)} 条色带即可过关`,
  ];
  if (n === 1) lines.push("点颜色按顺序填满 5 格，倒着填也算");
  if (n === 2) lines.push("解锁绿色：把黄拖到蓝上，一次得 2 个");
  if (n === 3) lines.push("解锁紫色：红 + 蓝；本关开放冻结 3 秒");
  if (n === 4) lines.push("进度过六成会触发幸运色 / 橡皮擦 / 狂暴");
  if (n === 5) lines.push("解锁黑色：绿 + 红，或 紫 + 黄");
  if (n >= 6) lines.push("六色齐全，注意先备好间色再开填");
  if (content.items.freeze > 0) lines.push(`本关冻结 ×${content.items.freeze}`);
  if (content.items.rainbow > 0) lines.push(`本关万能色 ×${content.items.rainbow}`);
  const need = comboNeedFor(n);
  if (need > 0) lines.push(`想拿三星：最高连击至少 ${need}`);
  lines.push("上方道具可左右滑动；单色潮会让某种间色集中出现");
  return {
    level: n,
    title: `第 ${n} 关`,
    speed: speedTier(n),
    target: targetFor(n),
    library: content.library.slice(),
    lines,
  };
}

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
  const last = colors.length - 1;
  const forward = filled.every((cell, index) => same(cell, colors[index]));
  const mirror = filled.every((cell, index) => same(cell, colors[last - index]));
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

export function scoreFor({ combo, level, rage = false, clutch = false, frenzy = false }) {
  const mult = Math.min(3, 1 + 0.2 * (combo - 1));
  const coef = 1 + 0.1 * (Math.max(1, level) - 1);
  let score = 100 * mult * coef;
  if (rage || frenzy) score *= 2;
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
  if (level >= 10) return 4;
  return { 2: 8, 3: 7.5, 4: 7, 5: 6.5, 6: 6, 7: 5.5, 8: 5, 9: 4.5 }[level] ?? 4;
}

export function comboNeedFor(level) {
  if (level <= 1) return 0;
  if (level <= 4) return 2;
  if (level <= 7) return 3;
  return 4;
}

export function starCount(elapsedSec, target, barTime, bestCombo = 0, comboNeed = 0) {
  const standard = target * barTime;
  if (standard <= 0) return 1;
  const ratio = elapsedSec / standard;
  let stars = 1;
  if (ratio <= 1) stars = 3;
  else if (ratio <= 1.3) stars = 2;
  if (comboNeed > 0 && bestCombo < comboNeed && stars >= 3) stars = 2;
  return stars;
}

function dayHash(dayKey) {
  let h = 2166136261;
  for (let i = 0; i < dayKey.length; i += 1) {
    h ^= dayKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getDailyChallenge(dayKey) {
  const modes = [
    {
      id: "mirror",
      title: "镜像挑战",
      sub: "必须倒序填完色带",
      rule: "mirrorOnly",
      target: 8,
      library: ["red", "yellow", "blue", "green", "purple"],
      speed: 18,
      interval: 4,
      items: { rainbow: 2, freeze: 1 },
    },
    {
      id: "trio",
      title: "三原色日",
      sub: "只有红黄蓝，节奏更快",
      rule: "trio",
      target: 10,
      library: ["red", "yellow", "blue"],
      speed: 17,
      interval: 3.8,
      items: { rainbow: 1, freeze: 1 },
    },
    {
      id: "rush",
      title: "疾速挑战",
      sub: "色带更快，目标更精简",
      rule: "rush",
      target: 8,
      library: SIX,
      speed: 28,
      interval: 3,
      items: { rainbow: 3, freeze: 2 },
    },
  ];
  const pick = modes[dayHash(dayKey) % modes.length];
  return {
    level: 0,
    daily: true,
    dayKey,
    id: pick.id,
    title: pick.title,
    sub: pick.sub,
    rule: pick.rule,
    target: pick.target,
    speed: pick.speed,
    interval: pick.interval,
    library: pick.library.slice(),
    items: { ...pick.items },
    lives: 3,
    barTime: 5,
    comboNeed: 2,
  };
}

export function rollEvent(rng) {
  const roll = rng();
  if (roll < 0.45) return "lucky";
  if (roll < 0.8) return "eraser";
  return "rage";
}

export function pickTideColor(library, rng) {
  const mixed = library.filter((id) => !isPrimary(id));
  if (!mixed.length) return null;
  return mixed[Math.floor(rng() * mixed.length)];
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
  const content = contentFor(level);
  return {
    level,
    target: targetFor(level),
    speed: speedFor(level),
    speedTier: speedTier(level),
    interval: intervalFor(level),
    library: content.library.slice(),
    items: { ...content.items },
    lives: 3,
    barTime: barTimeFor(level),
    comboNeed: comboNeedFor(level),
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

/**
 * Versus first-person layout:
 * left = outbound (rise), right = inbound (fall), with a center gutter.
 */
export function layoutVersus(w, h) {
  const gutter = Math.max(18, Math.round(w * 0.08));
  const mid = w / 2;
  const gap = 6;
  const pad = 12;
  const deathH = 28;
  const deathTop = Math.max(0, h - deathH);
  const halfW = (w - gutter) / 2;
  let cell = 48;
  const halfInner = halfW - pad * 2;
  if (cell * 2 + gap > halfInner) cell = Math.floor((halfInner - gap) / 2);
  cell = Math.max(36, cell);
  const barW = cell * 2 + gap;
  function lane(x0, width) {
    const barX = Math.round(x0 + pad + (width - pad * 2 - barW) / 2);
    return {
      x0,
      w: width,
      h,
      cell,
      gap,
      barW,
      barH: cell,
      barX,
      deathTop,
      deathH,
    };
  }
  const out = lane(0, halfW);
  const inn = lane(halfW + gutter, halfW);
  return {
    w,
    h,
    mid,
    gutter,
    deathTop,
    deathH,
    cell,
    gap,
    out,
    in: inn,
    // aliases kept for older draw helpers
    a: out,
    b: inn,
  };
}

/** Build a 2-color attack / rain bar. */
export function makePairSequence(library, prev, rng) {
  const pool = library.length ? library : ["red", "yellow", "blue"];
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const a = pool[Math.floor(rng() * pool.length)];
    const b = pool[Math.floor(rng() * pool.length)];
    const seq = [a, b];
    if (prev && seq[0] === prev[0] && seq[1] === prev[1] && pool.length > 1) continue;
    return seq;
  }
  return [pool[0], pool[Math.min(1, pool.length - 1)]];
}

function overlapKinds(seq, prev) {
  const seen = new Set(prev);
  let count = 0;
  for (const color of new Set(seq)) if (seen.has(color)) count += 1;
  return count;
}

function sequenceOk(seq, prev, synth, tide = null) {
  for (let i = 0; i < 3; i += 1) {
    if (seq[i] === seq[i + 1] && seq[i] === seq[i + 2]) return false;
  }
  if (seq.every((color) => color === seq[0])) return false;
  const used = seq.filter((color) => synth.has(color)).length;
  const maxSynth = tide ? 3 : 2;
  if (used > maxSynth) return false;
  if (tide) {
    const tideCount = seq.filter((color) => color === tide).length;
    if (tideCount < 2) return false;
  }
  if (prev && seq.every((color, index) => color === prev[index])) return false;
  return true;
}

function fallback(library, prev, tide = null) {
  if (tide && library.includes(tide)) {
    const seq = [tide, library[0], tide, library[Math.min(1, library.length - 1)], tide];
    if (seq[0] === seq[1]) seq[1] = library.find((id) => id !== tide) || library[0];
    return seq;
  }
  const seq = [];
  for (let i = 0; i < 5; i += 1) seq.push(library[i % Math.min(3, library.length)]);
  if (prev && seq.every((color, index) => color === prev[index]) && library.length > 1) seq[4] = library[1];
  return seq;
}

export function makeBarSequence(library, prev, rng, opts = {}) {
  const tide = opts.tide && library.includes(opts.tide) ? opts.tide : null;
  const synth = new Set(library.filter((id) => !isPrimary(id)));
  let loose = null;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const seq = [];
    for (let i = 0; i < 5; i += 1) {
      let pool = library;
      if (tide && rng() < 0.62) pool = [tide];
      else if (prev && rng() < 0.6) {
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
    if (!sequenceOk(seq, prev, synth, tide)) continue;
    if (tide) return seq;
    const share = prev ? overlapKinds(seq, prev) : 2;
    if (prev && (share < 2 || share > 3) && attempt < 40) {
      loose = seq;
      continue;
    }
    return seq;
  }
  return loose || fallback(library, prev, tide);
}
