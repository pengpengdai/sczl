import {
  COLORS,
  MIX_CAP,
  RAINBOW_PER_ROW,
  canMix,
  comboTitle,
  crossedDeath,
  getLevel,
  isPrimary,
  layoutView,
  makeBarSequence,
  pickTarget,
  recipeText,
  rollEvent,
  scoreFor,
  starCount,
} from "./levels.js";

const EVENTS = {
  lucky: { title: "幸运色", sub: "含这个颜色的色带，进度 +2" },
  eraser: { title: "天降橡皮擦", sub: "最危险的那条色带被擦掉了" },
  rage: { title: "狂暴模式", sub: "场上叠满三条时，得分 ×2" },
};

function blankBoard() {
  return [null, null, null, null, null];
}

function snapshot(bar) {
  return { id: bar.id, colors: bar.colors.slice(), y: bar.y };
}

export class Game {
  constructor(opts = {}) {
    this.rng = opts.rng || Math.random;
    this.onMeta = opts.onMeta || (() => {});
    this.meta = opts.meta || { level: 1, stars: {}, coins: 0, best: {}, hints: {} };
    this.meta.stars ||= {};
    this.meta.best ||= {};
    this.meta.hints ||= {};
    if (!this.meta.level) this.meta.level = 1;
    this.viewW = 375;
    this.viewH = 640;
    this.layout = layoutView(this.viewW, this.viewH);
    this.phase = "home";
    this.palette = [];
    this.board = blankBoard();
    this.bars = [];
    this.items = { rainbow: 0, freeze: 0 };
    this.lives = 3;
    this.lock = null;
    this.hover = null;
    this.banner = null;
    this.toastMsg = "";
    this.toastT = 0;
    this.uid = 1;
    this.mood = "idle";
    this.events = [];
    this.slowT = 0;
  }

  emit(type, data = {}) {
    this.events.push({ type, ...data });
    if (this.events.length > 80) this.events.shift();
  }

  drainEvents() {
    const list = this.events;
    this.events = [];
    return list;
  }

  setViewport(w, h) {
    if (w < 10 || h < 10) return;
    this.viewW = w;
    this.viewH = h;
    this.layout = layoutView(w, h);
  }

  toast(message, seconds = 1.6) {
    this.toastMsg = message;
    this.toastT = seconds;
  }

  fail(reason, silent = false) {
    if (!silent && reason) this.toast(reason);
    return { ok: false, reason, silent };
  }

  startLevel(n) {
    const config = getLevel(n);
    this.config = config;
    this.level = config.level;
    this.phase = "intro";
    this.introT = 2.5;
    this.countT = 0;
    this.progress = 0;
    this.score = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.lastClearAt = -99;
    this.elapsed = 0;
    this.board = blankBoard();
    this.palette = config.library.map((id) => ({
      id,
      primary: isPrimary(id),
      count: isPrimary(id) ? Infinity : 0,
    }));
    this.items = { ...config.items };
    this.lives = config.lives;
    this.freezeLeft = 0;
    this.bars = [];
    this.lock = null;
    this.spawnAcc = 0;
    this.prevColors = null;
    this.eventFired = false;
    this.rage = false;
    this.lucky = null;
    this.banner = null;
    this.toastMsg = "";
    this.toastT = 0;
    this.tutorialDone = false;
    this.tutorialPlaced = false;
    this.mixedOnce = false;
    this.residual = 0;
    this.failReason = "";
    this.hover = null;
    this.danger = false;
    this.mood = "idle";
    this.cheerT = 0;
    this.hurtT = 0;
    this.slowT = 0;
    this.stars = 0;
    this.coinGain = 0;
    this.clearBonus = 0;
    this.itemLeft = 0;
    this.lastClear = null;
    this.burstT = 0;
    this.failT = 0;
    this.events = [];
    this.setViewport(this.viewW, this.viewH);
    this.emit("level");
  }

  beginFromIntro() {
    if (this.phase !== "intro") return;
    if (this.level === 1) {
      this.phase = "countdown";
      this.countT = 3;
      return;
    }
    this.enterPlaying();
  }

  enterPlaying() {
    if (this.phase === "playing") return;
    this.phase = "playing";
    this.spawnAcc = 0;
    if (this.bars.length === 0) this.spawnBar();
    this.showHint();
  }

  showHint() {
    const hints = this.meta.hints;
    if (this.level === 1 && !hints.l1) this.toast("点颜色，按色带顺序填满 5 格", 3);
    if (this.level === 2 && !hints.mix) {
      hints.mix = true;
      this.toast("把黄拖到蓝上，调出 2 个绿", 3.2);
      this.onMeta(this.meta);
    }
    if (this.level === 3 && !hints.item) {
      hints.item = true;
      this.toast("左边冻结色带 3 秒，紫色 = 红 + 蓝", 3.2);
      this.onMeta(this.meta);
    }
    if (this.level === 4 && !hints.event) {
      hints.event = true;
      this.toast("进度过六成，会来一次随机事件", 3.2);
      this.onMeta(this.meta);
    }
    if (this.level === 5 && !hints.black) {
      hints.black = true;
      this.toast("黑色 = 绿 + 红，或 紫 + 黄", 3.2);
      this.onMeta(this.meta);
    }
  }

  pause(fromHide = false) {
    if (this.phase !== "playing") return;
    this.phase = "paused";
    this.resumeCountdown = fromHide;
  }

  resume() {
    if (this.phase !== "paused") return;
    if (this.resumeCountdown) {
      this.phase = "countdown";
      this.countT = 3;
      this.resumeCountdown = false;
      return;
    }
    this.phase = "playing";
  }

  goHome() {
    this.phase = "home";
    this.banner = null;
    this.toastMsg = "";
    this.hover = null;
    this.bars = [];
    this.board = blankBoard();
    this.lock = null;
  }

  spawnInterval() {
    let interval = this.config.interval;
    if (this.progress < this.config.target * 0.3) interval *= 1.1;
    return interval;
  }

  spawnBar() {
    const colors = makeBarSequence(this.config.library, this.prevColors, this.rng);
    this.prevColors = colors.slice();
    const hold = this.level === 1 && !this.tutorialDone;
    const bar = { id: ++this.uid, colors, y: hold ? 80 : -8, hold };
    this.bars.push(bar);
    this.emit("spawn", { id: bar.id });
    return bar;
  }

  trySpawn(dt) {
    if (this.level === 1 && !this.tutorialDone) return;
    if (this.freezeLeft > 0) return;
    if (this.progress >= this.config.target) return;
    this.spawnAcc += dt;
    if (this.bars.length >= 3) return;
    if (this.bars.some((bar) => bar.y < this.layout.cell + 100)) return;
    if (this.spawnAcc < this.spawnInterval()) return;
    this.spawnAcc = 0;
    this.spawnBar();
  }

  moveBars(dt) {
    if (this.freezeLeft > 0) return;
    for (const bar of [...this.bars]) {
      if (bar.hold) continue;
      bar.y += this.config.speed * dt;
      if (!crossedDeath(bar.y + this.layout.cell, this.layout.deathTop)) continue;
      if (this.level === 1) {
        this.emit("bounce", { bar: snapshot(bar) });
        bar.y = 40;
        this.toast("第 1 关碰线不扣心，下一关就要小心了", 2.4);
        continue;
      }
      this.loseLife(bar);
      if (this.phase !== "playing") return;
    }
  }

  loseLife(bar) {
    this.bars = this.bars.filter((item) => item !== bar);
    this.lives = Math.max(0, this.lives - 1);
    this.combo = 0;
    this.hurtT = 0.9;
    this.emit("hurt", { bar: snapshot(bar), lives: this.lives });
    if (this.lives <= 0) {
      this.failReason = "三条色带越线";
      this.phase = "dying";
      this.failT = 0.9;
      this.mood = "fail";
      this.emit("dying");
      return;
    }
    this.relock();
  }

  slotRecipe(slot) {
    return recipeText(slot.id);
  }

  canUseSlot(slot) {
    return slot.primary || slot.count > 0;
  }

  nextCell() {
    return this.board.findIndex((cell) => !cell);
  }

  tap(slotIndex) {
    if (this.phase !== "playing") return this.fail("", true);
    const slot = this.palette[slotIndex];
    if (!slot) return this.fail("", true);
    const index = this.nextCell();
    if (index < 0) return this.fail("", true);
    if (!this.canUseSlot(slot)) {
      this.emit("empty", { slot: slotIndex });
      return this.fail(`${COLORS[slot.id].name}色要调：把${this.slotRecipe(slot)}拖到一起`);
    }
    return this.tryPlace(index, { color: slot.id, rainbow: false, slot: slotIndex }, slotIndex);
  }

  tapRainbow() {
    if (this.phase !== "playing") return this.fail("", true);
    const index = this.nextCell();
    if (index < 0) return this.fail("", true);
    if (this.items.rainbow <= 0) return this.fail("万能色用完了");
    if (this.board.filter((cell) => cell?.rainbow).length >= RAINBOW_PER_ROW) return this.fail("一行最多两个万能色");
    return this.tryPlace(index, { color: null, rainbow: true, slot: -1 }, -1);
  }

  tryPlace(index, cell, slotIndex) {
    const trial = this.board.slice();
    trial[index] = cell;
    const lock = pickTarget(trial, this.bars);
    if (!lock) {
      this.emit("reject", { slot: slotIndex, cell: index, color: cell.color, rainbow: cell.rainbow });
      return { ok: false, wrong: true, reason: "对不上" };
    }
    if (cell.rainbow) this.items.rainbow -= 1;
    else if (!this.palette[slotIndex].primary) this.palette[slotIndex].count -= 1;
    this.board = trial;
    this.lock = lock;
    this.emit("place", { slot: slotIndex, cell: index, color: cell.color, rainbow: cell.rainbow, bar: lock.bar.id });
    if (this.level === 1 && !this.tutorialPlaced) {
      this.tutorialPlaced = true;
      this.toast("顺着亮起的色带填下去，倒着填也算", 2.6);
    }
    if (index === 4) return this.consumeClear(lock);
    return { ok: true, matched: false };
  }

  refundCell(cell) {
    if (!cell) return;
    if (cell.rainbow) {
      this.items.rainbow += 1;
      return;
    }
    const slot = this.palette.find((item) => item.id === cell.color);
    if (slot && !slot.primary) slot.count = Math.min(MIX_CAP, slot.count + 1);
  }

  retrieve(index) {
    if (this.phase !== "playing") return this.fail("", true);
    if (!this.board[index]) return this.fail("", true);
    const cells = [];
    for (let i = index; i < 5; i += 1) {
      if (!this.board[i]) continue;
      cells.push({ index: i, color: this.board[i].color, rainbow: this.board[i].rainbow, slot: this.board[i].slot });
      this.refundCell(this.board[i]);
      this.board[i] = null;
    }
    this.relock();
    this.emit("retrieve", { cells });
    return { ok: true, count: cells.length };
  }

  clearBoard() {
    if (this.phase !== "playing") return this.fail("", true);
    if (!this.board[0]) return this.fail("", true);
    return this.retrieve(0);
  }

  relock() {
    if (!this.board[0]) {
      this.lock = null;
      return;
    }
    this.lock = pickTarget(this.board, this.bars);
    if (this.lock) return;
    const cells = [];
    this.board.forEach((cell, index) => {
      if (!cell) return;
      cells.push({ index, color: cell.color, rainbow: cell.rainbow, slot: cell.slot });
      this.refundCell(cell);
    });
    this.board = blankBoard();
    this.emit("retrieve", { cells });
    this.toast("目标色带没了，画板已退回", 1.6);
  }

  previewMix(from, to) {
    if (from === to) return { ok: false, same: true };
    const left = this.palette[from];
    const right = this.palette[to];
    if (!left || !right) return { ok: false };
    if (!this.canUseSlot(left) || !this.canUseSlot(right)) return { ok: false, reason: "颜料不够" };
    const verdict = canMix(left.id, right.id, this.config.library);
    if (!verdict.ok) return verdict;
    const target = this.palette.findIndex((slot) => slot.id === verdict.result);
    if (this.palette[target].count >= MIX_CAP) return { ok: false, result: verdict.result, reason: `${COLORS[verdict.result].name}色已经满了` };
    return { ...verdict, target };
  }

  mix(from, to) {
    if (this.phase !== "playing") return this.fail("", true);
    if (from === to) return this.fail("", true);
    const verdict = this.previewMix(from, to);
    if (!verdict.ok) {
      this.emit("mixfail", { from, to });
      return this.fail(verdict.reason || "调不出来", !verdict.reason);
    }
    for (const index of [from, to]) {
      const slot = this.palette[index];
      if (!slot.primary) slot.count -= 1;
    }
    const target = this.palette[verdict.target];
    const before = target.count;
    target.count = Math.min(MIX_CAP, target.count + verdict.gain);
    this.mixedOnce = true;
    this.emit("mix", { from, to, slot: verdict.target, result: verdict.result, gain: target.count - before });
    this.relock();
    return { ok: true, result: verdict.result, gain: target.count - before };
  }

  consumeClear(lock) {
    const bar = lock.bar;
    const mirror = lock.mirror && !lock.forward;
    if (this.elapsed - this.lastClearAt > 2.5) this.combo = 1;
    else this.combo += 1;
    this.lastClearAt = this.elapsed;
    if (this.combo > this.bestCombo) this.bestCombo = this.combo;
    const clutch = this.layout.deathTop - (bar.y + this.layout.cell) <= 40;
    const rage = !!(this.rage && this.bars.length >= 3);
    const gained = scoreFor({ combo: this.combo, level: this.level, rage, clutch });
    this.score += gained;
    let steps = 1;
    if (this.lucky && this.lucky.left > 0 && bar.colors.includes(this.lucky.color)) {
      steps = 2;
      this.lucky.left -= 1;
    }
    this.progress = Math.min(this.config.target, this.progress + steps);
    this.bars = this.bars.filter((item) => item !== bar);
    const cells = this.board.map((cell) => ({ color: cell.color, rainbow: cell.rainbow }));
    this.board = blankBoard();
    this.lock = null;
    this.cheerT = 0.9;
    if (clutch) this.slowT = 0.25;
    const bits = [];
    if (clutch) bits.push("千钧一发");
    if (mirror) bits.push("镜像");
    const title = comboTitle(this.combo);
    if (title) bits.push(title);
    this.lastClear = { mirror, clutch, score: gained, combo: this.combo, rage, steps, title: bits.join(" · ") };
    this.emit("clear", { bar: snapshot(bar), cells, mirror, clutch, gained, steps, combo: this.combo, title: bits.join(" · ") });
    if (this.level === 1 && !this.tutorialDone) {
      this.tutorialDone = true;
      this.meta.hints.l1 = true;
      for (const item of this.bars) item.hold = false;
      if (this.bars.length === 0 && this.progress < this.config.target) this.spawnBar();
    }
    this.maybeEvent();
    if (this.progress >= this.config.target && this.phase === "playing") {
      this.residual = this.bars.length;
      this.emit("chain", { bars: this.bars.map(snapshot) });
      this.bars = [];
      this.phase = "burst";
      this.burstT = 0.9 + this.residual * 0.14;
    }
    return { ok: true, matched: true, mirror, clutch };
  }

  maybeEvent() {
    if (this.eventFired || this.level < 4) return;
    if (this.progress / this.config.target < 0.6) return;
    this.triggerEvent();
  }

  triggerEvent(forced) {
    if (this.eventFired || this.level < 4) return;
    this.eventFired = true;
    const type = forced || rollEvent(this.rng);
    if (type === "lucky") {
      const color = this.config.library[Math.floor(this.rng() * this.config.library.length)];
      this.lucky = { color, left: 3 };
      this.banner = { id: type, title: "幸运色", sub: `${COLORS[color].name} · 含这个颜色的色带进度 +2`, t: 2.6, color };
    } else if (type === "eraser") {
      this.eraseNearest();
      this.banner = { id: type, title: EVENTS.eraser.title, sub: EVENTS.eraser.sub, t: 2.6 };
    } else {
      this.rage = true;
      this.banner = { id: type, title: EVENTS.rage.title, sub: EVENTS.rage.sub, t: 2.6 };
    }
    this.emit("event", { id: type });
  }

  eraseNearest() {
    if (!this.bars.length) return;
    const nearest = this.bars.reduce((a, b) => (a.y > b.y ? a : b));
    this.bars = this.bars.filter((bar) => bar !== nearest);
    this.emit("erase", { bar: snapshot(nearest) });
    this.relock();
  }

  use(action) {
    if (action === "freeze") return this.useFreeze();
    if (action === "clear") return this.clearBoard();
    return this.fail("", true);
  }

  useFreeze() {
    if (this.phase !== "playing") return this.fail("", true);
    if (this.items.freeze <= 0) return this.fail("冻结用完了");
    if (this.freezeLeft > 0) return this.fail("", true);
    this.items.freeze -= 1;
    this.freezeLeft = 3;
    this.emit("freeze");
    return { ok: true };
  }

  finishClear() {
    this.stars = starCount(this.elapsed, this.config.target, this.config.barTime);
    this.clearBonus = 200 * this.level;
    this.score += this.clearBonus;
    const mixedLeft = this.palette.reduce((sum, slot) => sum + (slot.primary ? 0 : slot.count), 0);
    this.itemLeft = this.items.rainbow + this.items.freeze;
    this.coinGain = this.itemLeft * 50 + this.lives * 30 + this.residual * 20 + mixedLeft * 5;
    this.meta.coins += this.coinGain;
    this.meta.stars[this.level] = Math.max(this.meta.stars[this.level] || 0, this.stars);
    this.meta.best[this.level] = Math.max(this.meta.best[this.level] || 0, this.score);
    if ((this.meta.level || 1) < this.level + 1) this.meta.level = this.level + 1;
    this.phase = "clear";
    this.emit("won");
    this.onMeta(this.meta);
  }

  tickTimers(dt) {
    if (this.toastT > 0) this.toastT -= dt;
    if (this.toastT <= 0) this.toastMsg = "";
    if (this.banner) {
      this.banner.t -= dt;
      if (this.banner.t <= 0) this.banner = null;
    }
    if (this.cheerT > 0) this.cheerT -= dt;
    if (this.hurtT > 0) this.hurtT -= dt;
  }

  computeMood() {
    if (this.hurtT > 0) return "fail";
    if (this.cheerT > 0) return "cheer";
    const close = this.bars.some((bar) => this.layout.deathTop - (bar.y + this.layout.cell) < 100);
    return close ? "worry" : "idle";
  }

  computeDanger() {
    const near = this.bars.some((bar) => this.layout.deathTop - (bar.y + this.layout.cell) < 80);
    const late = this.config && this.progress / this.config.target >= 0.9;
    return near || late || this.lives === 1;
  }

  timeScale() {
    if (this.phase === "dying") return 0.3;
    return this.slowT > 0 ? 0.35 : 1;
  }

  step(dt) {
    let left = Math.max(0, dt);
    while (left > 0.0001) {
      const frame = Math.min(0.05, left);
      left -= frame;
      const sim = frame * this.timeScale();
      if (this.slowT > 0) this.slowT = Math.max(0, this.slowT - frame);
      this.stepFrame(frame, sim);
      if (this.phase === "fail" || this.phase === "clear" || this.phase === "home") return;
    }
  }

  stepFrame(frame, sim = frame) {
    if (this.phase === "intro") {
      this.introT -= frame;
      if (this.introT <= 0) this.beginFromIntro();
      return;
    }
    if (this.phase === "countdown") {
      this.countT -= frame;
      if (this.countT <= 0) this.enterPlaying();
      return;
    }
    if (this.phase === "burst") {
      this.tickTimers(frame);
      this.burstT -= frame;
      if (this.burstT <= 0) this.finishClear();
      return;
    }
    if (this.phase === "dying") {
      this.tickTimers(frame);
      this.failT -= frame;
      if (this.failT <= 0) this.phase = "fail";
      return;
    }
    if (this.phase !== "playing") return;
    this.elapsed += sim;
    if (this.freezeLeft > 0) this.freezeLeft = Math.max(0, this.freezeLeft - sim);
    this.moveBars(sim);
    if (this.phase !== "playing") return;
    this.trySpawn(sim);
    this.tickTimers(frame);
    this.mood = this.computeMood();
    this.danger = this.computeDanger();
  }
}
