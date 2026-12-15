import { makeRescue, pop } from "./rescue.js";
import {
  COLORS,
  MIX_CAP,
  RAINBOW_PER_ROW,
  canMix,
  comboTitle,
  crossedDeath,
  getDailyChallenge,
  getLevel,
  isPrimary,
  layoutVersus,
  layoutView,
  makeBarSequence, makeRng,
  pickTarget,
  pickTideColor,
  recipeText,
  rollEvent,
  scoreFor,
  starCount,
} from "./levels.js";
import { DAILY_GIFT, ITEM_KEYS, ITEMS, canAfford, maxUsesPerRound } from "./shop.js";
import {
  closeVersusNet,
  createVersusState,
  enterVersusPlaying,
  finishVersusFail,
  stepVersus,
  versusClearBoard,
  versusCreateRoom,
  versusJoinRoom,
  versusLibrary,
  versusMix,
  versusPractice,
  versusPreviewMix,
  versusRetrieve,
  versusTap,
} from "./battle.js";

const EVENTS = {
  lucky: { title: "幸运色", sub: "含这个颜色的色带，进度 +2" },
  eraser: { title: "天降橡皮擦", sub: "最危险的那条色带被擦掉了" },
  rage: { title: "狂暴模式", sub: "场上叠满三条时，得分 ×2" },
  tide: { title: "单色潮", sub: "同一种间色大量涌来" },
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
    this.meta = opts.meta || { level: 1, stars: {}, coins: 0, best: {}, hints: {}, dailyDone: {} };
    this.meta.stars ||= {};
    this.meta.best ||= {};
    this.meta.hints ||= {};
    this.meta.dailyDone ||= {};
    for (const key of ITEM_KEYS) this.meta[key] ||= 0;
    if (!this.meta.level) this.meta.level = 1;
    this.skillUsed = Object.fromEntries(ITEM_KEYS.map((key) => [key, 0]));
    this.shopToast = "";
    this.shopFlash = null;
    this.boltFlash = 0;
    this.mode = "story";
    this.frenzyLeft = 0;
    this.slowMoLeft = 0;
    this.claimDailySkills();
    this.viewW = 375;
    this.viewH = 640;
    this.layout = layoutView(this.viewW, this.viewH);
    this.phase = "home";
    this.levelFocus = null;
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
    this.layout = this.mode === "versus" ? layoutVersus(w, h) : layoutView(w, h);
  }

  isVersus() {
    return this.mode === "versus";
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
    this.mode = "story";
    this.beginRun(getLevel(n));
  }

  startRush() {
    this.mode = "rush";
    this.beginRun({ ...getLevel(1), target: Infinity, speed: 0, items: { rainbow: 0, freeze: 0 } });
    this.tutorialDone = this.tutorialPlaced = true;
    this.introT = Infinity;
    const day = this.todayKey();
    this.rush = {
      day, rng: makeRng(Number(day.replaceAll("-", ""))), remaining: 45,
      streak: 0, hits: 0, extra: 0, previous: this.meta.rush?.day === day ? this.meta.rush.best : 0,
    };
    this.rush.next = this.rushPattern();
  }

  rushPattern() {
    const { rng } = this.rush;
    const colors = makeBarSequence(this.config.library, null, rng);
    // Distinct endpoints make the first tap a clear choice of direction.
    if (colors[4] === colors[0]) {
      colors[4] = this.config.library.find(c => c !== colors[0] && c !== colors[3]);
    }
    return { colors, reverse: rng() < 0.5 };
  }

  rushSpawn() {
    const bar = { ...this.rush.next, id: ++this.uid, y: Math.round(this.layout.h * 0.44), hold: true };
    this.bars = [bar];
    this.rush.next = this.rushPattern();
    this.emit("spawn", { id: bar.id });
  }

  rushClear(lock) {
    const r = this.rush;
    const mirror = !lock.forward;
    const hit = mirror === lock.bar.reverse;
    r.streak = hit ? r.streak + 1 : 0;
    if (hit) r.hits++;
    const extend = hit && r.streak % 3 === 0 && r.extra < 12;
    if (extend) {
      r.extra += 2;
      r.remaining += 2;
    }
    this.bestCombo = Math.max(this.bestCombo, r.streak);
    const gained = hit ? 200 : 100;
    this.score += gained;
    this.progress++;
    this.emit("clear", { bar: snapshot(lock.bar), cells: this.board, mirror, gained,
      steps: 1, combo: r.streak, title: extend ? "+200 分 · +2 秒" : hit ? "双倍 +200" : "+100" });
    this.board = blankBoard();
    this.lock = null;
    this.cheerT = 0.4;
    this.rushSpawn();
    return { ok: true, matched: true, mirror };
  }

  finishRush() {
    const r = this.rush;
    const best = Math.max(r.previous, this.score);
    const reward = score => [1000, 2000, 3000].filter(n => score >= n).length * 30;
    this.coinGain = reward(best) - reward(r.previous);
    this.meta.coins += this.coinGain;
    this.meta.rush = { day: r.day, best };
    this.meta.rushBest = Math.max(this.meta.rushBest || 0, best);
    this.phase = "clear";
    this.emit("won");
    this.onMeta(this.meta);
  }

  startDaily() {
    this.mode = "daily";
    this.beginRun(getDailyChallenge(this.todayKey()));
  }

  startVersus() {
    closeVersusNet(this);
    this.mode = "versus";
    this.versus = createVersusState(this.rng);
    this.vsResult = null;
    this.config = {
      level: 0,
      title: "邀请对战",
      sub: "右侧接下砸来的双色条，消掉后从左侧上抛丢给对手",
      target: 0,
      speed: this.versus.speed,
      interval: this.versus.rainInterval,
      library: versusLibrary(0),
      items: { rainbow: 0, freeze: 0 },
      lives: 0,
      barTime: 5,
      comboNeed: 0,
    };
    this.level = 0;
    this.phase = "lobby";
    this.introT = 0;
    this.countT = 0;
    this.progress = 0;
    this.score = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.elapsed = 0;
    this.board = [null, null];
    this.palette = [];
    this.items = { rainbow: 0, freeze: 0 };
    this.lives = 0;
    this.bars = [];
    this.lock = null;
    this.banner = null;
    this.toastMsg = "";
    this.toastT = 0;
    this.failReason = "";
    this.hover = null;
    this.danger = false;
    this.mood = "idle";
    this.cheerT = 0;
    this.hurtT = 0;
    this.slowT = 0;
    this.freezeLeft = 0;
    this.frenzyLeft = 0;
    this.slowMoLeft = 0;
    this.boltFlash = 0;
    this.events = [];
    this.skillUsed = Object.fromEntries(ITEM_KEYS.map((key) => [key, 0]));
    this.joinCodeDraft = "";
    this.setViewport(this.viewW, this.viewH);
    this.emit("versus");
  }

  createVersusRoom() {
    if (this.mode !== "versus") return { ok: false };
    return versusCreateRoom(this);
  }

  joinVersusRoom(code) {
    if (this.mode !== "versus") return { ok: false };
    return versusJoinRoom(this, code || this.joinCodeDraft || "");
  }

  practiceVersus() {
    if (this.mode !== "versus") return;
    versusPractice(this);
  }

  setJoinCodeDraft(value) {
    this.joinCodeDraft = String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  }

  beginRun(config) {
    closeVersusNet(this);
    this.versus = null;
    this.vsResult = null;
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
    this.rescue = null;
    this.lastMove = 0;
    this.comboWindow = 3.5;
    this.bonus = 0;
    this.record = false;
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
    this.skillUsed = Object.fromEntries(ITEM_KEYS.map((key) => [key, 0]));
    this.boltFlash = 0;
    this.frenzyLeft = 0;
    this.slowMoLeft = 0;
    this.bars = [];
    this.lock = null;
    this.spawnAcc = 0;
    this.claimDailySkills();
    this.prevColors = null;
    this.eventFired = false;
    this.rage = false;
    this.lucky = null;
    this.tide = null;
    this.tideChanceFired = false;
    this.banner = null;
    this.toastMsg = "";
    this.toastT = 0;
    this.tutorialDone = this.mode === "daily" || config.level !== 1;
    this.tutorialPlaced = this.tutorialDone;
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
    if (this.mode === "story" && this.level === 1) {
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
    if (this.mode === "versus") {
      enterVersusPlaying(this);
      return;
    }
    if (this.mode === "rush") {
      if (!this.bars.length) this.rushSpawn();
      return;
    }
    if (this.bars.length === 0) this.spawnBar();
    this.showHint();
  }

  showHint() {
    const hints = this.meta.hints;
    if (this.mode === "daily") {
      this.toast(this.config.sub || "完成今日挑战", 3.2);
      return;
    }
    if (this.level === 1 && !hints.l1) this.toast("点颜色，按色带顺序填满 5 格", 3);
    else if (!hints.skills) {
      hints.skills = true;
      this.toast("上方可滑动使用道具，每关每种只用一次", 3.4);
      this.onMeta(this.meta);
    }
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
    closeVersusNet(this);
    this.phase = "home";
    this.mode = "story";
    this.versus = null;
    this.vsResult = null;
    this.joinCodeDraft = "";
    this.levelFocus = null;
    this.banner = null;
    this.toastMsg = "";
    this.shopToast = "";
    this.shopFlash = null;
    this.hover = null;
    this.bars = [];
    this.board = blankBoard();
    this.lock = null;
    this.frenzyLeft = 0;
    this.slowMoLeft = 0;
    this.setViewport(this.viewW, this.viewH);
    this.claimDailySkills();
  }

  openLevels() {
    this.phase = "levels";
    this.mode = "story";
    this.levelFocus = null;
    this.banner = null;
    this.toastMsg = "";
    this.shopToast = "";
    this.shopFlash = null;
    this.hover = null;
    this.bars = [];
    this.board = blankBoard();
    this.lock = null;
  }

  openShop() {
    this.phase = "shop";
    this.mode = "story";
    this.levelFocus = null;
    this.banner = null;
    this.toastMsg = "";
    this.shopToast = "";
    this.shopFlash = null;
    this.hover = null;
    this.bars = [];
    this.board = blankBoard();
    this.lock = null;
    this.claimDailySkills();
  }

  clearShopFlash() {
    this.shopFlash = null;
    this.shopToast = "";
  }

  showShopFlash({ kind = "ok", title, sub = "", icon = "coin.svg", key = "" }) {
    this.shopFlash = { kind, title, sub, icon, key };
    this.shopToast = title;
  }

  unlockedLevel() {
    return Math.max(1, this.meta.level || 1);
  }

  isLevelUnlocked(n) {
    return (n | 0) >= 1 && (n | 0) <= this.unlockedLevel();
  }

  focusLevel(n) {
    const level = Math.max(1, n | 0);
    this.levelFocus = {
      level,
      locked: !this.isLevelUnlocked(level),
    };
  }

  clearLevelFocus() {
    this.levelFocus = null;
  }

  todayKey() {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${m}-${day}`;
  }

  dailyChallenge() {
    return getDailyChallenge(this.todayKey());
  }

  dailyFinishedToday() {
    return !!this.meta.dailyDone?.[this.todayKey()];
  }

  claimDailySkills() {
    const today = this.todayKey();
    if (this.meta.skillDay === today) return false;
    this.meta.skillDay = today;
    for (const key of DAILY_GIFT) {
      this.meta[key] = (this.meta[key] || 0) + 1;
    }
    this.onMeta(this.meta);
    return true;
  }

  grantSkill(key, count = 1) {
    if (!ITEM_KEYS.includes(key)) return 0;
    this.meta[key] = Math.max(0, (this.meta[key] || 0) + count);
    this.onMeta(this.meta);
    return this.meta[key];
  }

  buyItem(key) {
    const item = ITEMS[key];
    if (!item) return this.fail("未知道具");
    if (!canAfford(this.meta, key)) {
      this.showShopFlash({
        kind: "err",
        title: "金币不够啦",
        sub: `购买 ${item.name} 还需要 ${Math.max(0, item.price - (this.meta.coins || 0))} 金币`,
        icon: "coin.svg",
        key,
      });
      return { ok: false, reason: "金币不够啦" };
    }
    this.meta.coins -= item.price;
    this.meta[key] = (this.meta[key] || 0) + 1;
    this.onMeta(this.meta);
    this.showShopFlash({
      kind: "ok",
      title: "购买成功",
      sub: `${item.name} ×1 已入背包，当前库存 ${this.meta[key]}`,
      icon: item.icon,
      key,
    });
    this.emit("shop-buy", { key, via: "coins" });
    return { ok: true, key, stock: this.meta[key] };
  }

  watchAdForItem(key) {
    const item = ITEMS[key];
    if (!item) return this.fail("未知道具");
    // TODO: wire rewarded ad SDK, then call grantSkill(key, 1) on success.
    this.showShopFlash({
      kind: "ad",
      title: "广告即将开放",
      sub: `看完广告可免费领取 ${item.name}`,
      icon: item.icon,
      key,
    });
    return { ok: false, pendingAd: true, skill: key };
  }

  mixCap() {
    return MIX_CAP + Math.min(3, this.skillUsed.expand || 0);
  }

  spendSkill(key) {
    if (!ITEM_KEYS.includes(key)) return this.fail("", true);
    const used = this.skillUsed[key] || 0;
    const limit = maxUsesPerRound(key);
    if (used >= limit) {
      return this.fail(limit > 1 ? `本关${ITEMS[key].name}已达上限` : `本关已用过${ITEMS[key].name}`);
    }
    if ((this.meta[key] || 0) <= 0) return this.fail("道具不足，去道具店购买");
    this.meta[key] -= 1;
    this.skillUsed[key] = used + 1;
    this.onMeta(this.meta);
    return { ok: true };
  }

  nearestBar() {
    if (!this.bars.length) return null;
    return this.bars.reduce((a, b) => (a.y > b.y ? a : b));
  }

  afterClearProgress() {
    this.maybeEvent();
    if (this.progress >= this.config.target && this.phase === "playing") {
      this.residual = this.bars.length;
      if (this.residual) this.emit("chain", { bars: this.bars.map(snapshot) });
      this.bars = [];
      this.phase = "burst";
      this.burstT = 0.85 + this.residual * 0.1;
    }
  }

  spawnInterval() {
    let interval = this.config.interval;
    if (this.progress < this.config.target * 0.3) interval *= 1.1;
    return interval;
  }

  spawnBar() {
    const tideColor = this.tide && this.tide.barsLeft > 0 ? this.tide.color : null;
    const colors = makeBarSequence(this.config.library, this.prevColors, this.rng, tideColor ? { tide: tideColor } : {});
    this.prevColors = colors.slice();
    if (this.tide && this.tide.barsLeft > 0) {
      this.tide.barsLeft -= 1;
      if (this.tide.barsLeft <= 0) {
        this.tide = null;
        this.toast("单色潮过去了", 1.4);
      }
    }
    const hold = this.mode === "story" && this.level === 1 && !this.tutorialDone;
    const bar = { id: ++this.uid, colors, y: hold ? 80 : 8, hold };
    this.bars.push(bar);
    this.emit("spawn", { id: bar.id, tide: !!tideColor });
    return bar;
  }

  trySpawn(dt) {
    if (this.mode === "story" && this.level === 1 && !this.tutorialDone) return;
    if (this.progress >= this.config.target) return;
    if (!this.bars.length && this.elapsed - this.lastClearAt >= 0.22) {
      this.spawnAcc = 0;
      this.spawnBar().y = 12;
      return;
    }
    if (this.freezeLeft > 0) return;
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
      if (this.mode === "story" && this.level === 1) {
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

  tap(slotIndex, sideId = null) {
    if (this.mode === "versus") return versusTap(this, sideId, slotIndex);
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
    const last = this.board.length - 1;
    if (index === last && this.config.rule === "mirrorOnly" && !(lock.mirror && !lock.forward)) {
      this.emit("reject", { slot: slotIndex, cell: index, color: cell.color, rainbow: cell.rainbow });
      return this.fail("今日必须镜像填完");
    }
    if (cell.rainbow) this.items.rainbow -= 1;
    else if (slotIndex >= 0 && !this.palette[slotIndex].primary) this.palette[slotIndex].count -= 1;
    this.lastMove = this.elapsed;
    this.board = trial;
    this.lock = lock;
    this.emit("place", { slot: slotIndex, cell: index, color: cell.color, rainbow: cell.rainbow, bar: lock.bar.id });
    if (this.mode === "story" && this.level === 1 && !this.tutorialPlaced) {
      this.tutorialPlaced = true;
      this.toast("顺着亮起的色带填下去，倒着填也算", 2.6);
    }
    if (index === last) return this.consumeClear(lock);
    return { ok: true, matched: false };
  }

  refundCell(cell) {
    if (!cell) return;
    if (cell.rainbow) {
      this.items.rainbow += 1;
      return;
    }
    const slot = this.palette.find((item) => item.id === cell.color);
    if (slot && !slot.primary) slot.count = Math.min(this.mixCap(), slot.count + 1);
  }

  retrieve(index, sideId = null) {
    if (this.mode === "versus") return versusRetrieve(this, this.versus?.me, index);
    if (this.phase !== "playing") return this.fail("", true);
    if (!this.board[index]) return this.fail("", true);
    const cells = [];
    for (let i = index; i < this.board.length; i += 1) {
      if (!this.board[i]) continue;
      cells.push({ index: i, color: this.board[i].color, rainbow: this.board[i].rainbow, slot: this.board[i].slot });
      this.refundCell(this.board[i]);
      this.board[i] = null;
    }
    this.relock();
    this.emit("retrieve", { cells });
    return { ok: true, count: cells.length };
  }

  clearBoard(sideId = null) {
    if (this.mode === "versus") return versusClearBoard(this);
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

  previewMix(from, to, sideId = null) {
    if (this.mode === "versus") {
      const me = this.versus?.me;
      if (!me) return { ok: false };
      return versusPreviewMix(me, from, to, versusLibrary(this.versus.elapsed));
    }
    if (from === to) return { ok: false, same: true };
    const left = this.palette[from];
    const right = this.palette[to];
    if (!left || !right) return { ok: false };
    if (!this.canUseSlot(left) || !this.canUseSlot(right)) return { ok: false, reason: "颜料不够" };
    const verdict = canMix(left.id, right.id, this.config.library);
    if (!verdict.ok) return verdict;
    const target = this.palette.findIndex((slot) => slot.id === verdict.result);
    if (this.palette[target].count >= this.mixCap()) {
      return { ok: false, result: verdict.result, reason: `${COLORS[verdict.result].name}色已经满了` };
    }
    return { ...verdict, target };
  }

  mix(from, to, sideId = null) {
    if (this.mode === "versus") return versusMix(this, sideId, from, to);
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
    target.count = Math.min(this.mixCap(), target.count + verdict.gain);
    this.mixedOnce = true;
    this.emit("mix", { from, to, slot: verdict.target, result: verdict.result, gain: target.count - before });
    this.relock();
    return { ok: true, result: verdict.result, gain: target.count - before };
  }

  consumeClear(lock) {
    if (this.mode === "rush") return this.rushClear(lock);
    const bar = lock.bar;
    const mirror = lock.mirror && !lock.forward;
    if (this.elapsed - this.lastClearAt > this.comboWindow) this.combo = 1;
    else this.combo += 1;
    this.lastClearAt = this.elapsed;
    if (this.combo > this.bestCombo) this.bestCombo = this.combo;
    if (this.combo >= 3) {
      if (this.frenzyLeft <= 0) {
        this.banner = { id: "frenzy", title: "狂热时刻", sub: "8 秒内得分 ×2", t: 2.2 };
        this.emit("frenzy");
      }
      this.frenzyLeft = 8;
    }
    const clutch = this.layout.deathTop - (bar.y + this.layout.cell) <= 40;
    const rage = !!(this.rage && this.bars.length >= 3);
    const frenzy = this.frenzyLeft > 0;
    const gained = scoreFor({ combo: this.combo, level: Math.max(1, this.level), rage, clutch, frenzy });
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
    if (frenzy) bits.push("狂热");
    const title = comboTitle(this.combo);
    if (title) bits.push(title);
    this.lastClear = { mirror, clutch, score: gained, combo: this.combo, rage, frenzy, steps, title: bits.join(" · ") };
    this.emit("clear", { bar: snapshot(bar), cells, mirror, clutch, gained, steps, combo: this.combo, title: bits.join(" · ") });
    if (this.mode === "story" && this.level === 1 && !this.tutorialDone) {
      this.tutorialDone = true;
      this.meta.hints.l1 = true;
      this.onMeta(this.meta);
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
    if (this.mode === "story" && !this.rescue && this.phase === "playing" &&
        this.progress >= 2 && this.config.target - this.progress >= 2) {
      this.openRescue();
    }
    return { ok: true, matched: true, mirror, clutch };
  }

  openRescue(practice = false) {
    this.rescue = { practice, grid: makeRescue(this.rng), saved: 0, history: [], drops: [], size: 0 };
    this.phase = "rescue";
  }

  rescueMove(i) {
    if (this.phase !== "rescue") return;
    const r = this.rescue;
    if (r.history.length >= 4 || r.saved === 2) return;
    const step = pop(r.grid,i);
    if (!step) return;
    r.history.push({ grid: r.grid, saved: r.saved });
    r.grid = step.grid;
    r.saved += step.saved;
    r.drops = step.drops;
    r.size = step.size;
    this.emit("rescue-pop", { saved: step.saved, size: step.size });
  }

  undoRescue() {
    if (this.phase !== "rescue" || !this.rescue.history.length) return;
    Object.assign(this.rescue, this.rescue.history.pop(), { drops: [], size: 0 });
  }

  exitRescue() {
    if (this.phase !== "rescue") return;
    if (this.rescue.practice) { this.goHome(); return; }
    this.phase = "playing";
    const n = this.rescue.saved;
    if (n) {
      this.progress += n;
      this.score += 200*n;
      this.toast("救出 " + n + " 颗星 · 进度 +" + n, 1.5);
      this.afterClearProgress();
    }
    if (this.phase === "playing" && !this.bars.length) this.spawnBar();
  }

  maybeEvent() {
    this.maybeRandomTide();
    if (this.mode === "daily" || this.eventFired || this.level < 4) return;
    if (this.progress / this.config.target < 0.6) return;
    this.triggerEvent();
  }

  maybeRandomTide() {
    if (this.mode === "daily" || this.tide || this.tideChanceFired) return;
    if (this.level < 2 && this.mode === "story") return;
    const ratio = this.progress / this.config.target;
    if (ratio < 0.5 || ratio > 0.7) return;
    if (this.rng() >= 0.1) return;
    if (this.startTide()) this.tideChanceFired = true;
  }

  startTide(forcedColor) {
    if (this.tide) return false;
    const color = forcedColor || pickTideColor(this.config.library, this.rng);
    if (!color) return false;
    this.tide = { color, barsLeft: 5 };
    this.banner = {
      id: "tide",
      title: EVENTS.tide.title,
      sub: `${COLORS[color].name}色潮汐来袭 · 接下来几条色带`,
      t: 2.6,
      color,
    };
    this.emit("tide", { color, barsLeft: 5 });
    return true;
  }

  triggerEvent(forced) {
    if (this.mode === "daily" || this.eventFired || this.level < 4) return;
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

  use(action, sideId = null) {
    if (this.mode === "rush" && action !== "clear") return this.fail("闪击赛不使用道具");
    if (this.mode === "versus") {
      if (action === "clear") return this.clearBoard(sideId);
      return this.fail("对战模式不可使用道具");
    }
    if (action === "freeze") return this.useFreeze();
    if (action === "lightning") return this.useLightning();
    if (action === "magnet") return this.useMagnet();
    if (action === "slow") return this.useSlow();
    if (action === "expand") return this.useExpand();
    if (action === "heart") return this.useHeart();
    if (action === "rewind") return this.useRewind();
    if (action === "blast") return this.useBlast();
    if (action === "mixer") return this.useMixer();
    if (action === "tide") return this.useTide();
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

  useLightning() {
    if (this.phase !== "playing") return this.fail("", true);
    if (!this.bars.length) return this.fail("场上没有色带");
    const spent = this.spendSkill("lightning");
    if (!spent.ok) return spent;
    const bars = this.bars.map(snapshot);
    this.bars = [];
    this.progress = Math.min(this.config.target, this.progress + bars.length);
    this.score += 80 * bars.length;
    this.combo = Math.max(this.combo, 1);
    this.cheerT = 0.9;
    this.boltFlash = 0.45;
    this.slowT = Math.max(this.slowT, 0.2);
    this.relock();
    this.emit("lightning", { bars });
    this.afterClearProgress();
    return { ok: true, cleared: bars.length };
  }

  neededColor(index, lock) {
    const forward = lock.forward || (!lock.mirror);
    const last = lock.bar.colors.length - 1;
    return forward ? lock.bar.colors[index] : lock.bar.colors[last - index];
  }

  useMagnet() {
    if (this.phase !== "playing") return this.fail("", true);
    if (!this.bars.length) return this.fail("场上没有色带");
    const index = this.nextCell();
    if (index < 0) return this.fail("画板已满");
    let lock = this.lock;
    if (!lock) {
      const nearest = this.bars.reduce((a, b) => (a.y > b.y ? a : b));
      lock = { bar: nearest, forward: true, mirror: false };
    }
    const color = this.neededColor(index, lock);
    const slotIndex = this.palette.findIndex((slot) => slot.id === color);
    if (slotIndex < 0) return this.fail("本关没有这种颜色");
    const slot = this.palette[slotIndex];
    let cell;
    if (this.canUseSlot(slot)) cell = { color: slot.id, rainbow: false, slot: slotIndex };
    else if (this.items.rainbow > 0) cell = { color: null, rainbow: true, slot: -1 };
    else {
      this.emit("empty", { slot: slotIndex });
      return this.fail(`${COLORS[slot.id].name}色不够，先调出来`);
    }
    const spent = this.spendSkill("magnet");
    if (!spent.ok) return spent;
    const result = this.tryPlace(index, cell, cell.rainbow ? -1 : slotIndex);
    if (!result.ok) {
      this.meta.magnet += 1;
      this.skillUsed.magnet = Math.max(0, (this.skillUsed.magnet || 1) - 1);
      this.onMeta(this.meta);
      return result;
    }
    this.emit("magnet", { cell: index, color });
    return { ok: true, ...result };
  }

  useSlow() {
    if (this.phase !== "playing") return this.fail("", true);
    if (this.slowMoLeft > 0) return this.fail("慢动作进行中", true);
    const spent = this.spendSkill("slow");
    if (!spent.ok) return spent;
    this.slowMoLeft = 5;
    this.banner = { id: "slow", title: "慢动作", sub: "全场减速 5 秒", t: 1.8 };
    this.emit("slow");
    return { ok: true };
  }

  useExpand() {
    if (this.phase !== "playing") return this.fail("", true);
    if ((this.skillUsed.expand || 0) >= 3) return this.fail("本关扩容已达上限");
    const spent = this.spendSkill("expand");
    if (!spent.ok) return spent;
    const cap = this.mixCap();
    this.emit("expand", { cap, boost: this.skillUsed.expand });
    this.toast(`间色上限提升到 ${cap}`, 1.8);
    this.banner = { id: "expand", title: "扩容瓶", sub: `间色上限 ${cap}（还可提升 ${3 - this.skillUsed.expand} 次）`, t: 1.8 };
    return { ok: true, cap };
  }

  useHeart() {
    if (this.phase !== "playing") return this.fail("", true);
    if (this.lives >= 3) return this.fail("心已经满了");
    const spent = this.spendSkill("heart");
    if (!spent.ok) return spent;
    this.lives = Math.min(3, this.lives + 1);
    this.cheerT = 0.8;
    this.emit("heart");
    this.toast("续命成功 +1♥", 1.6);
    return { ok: true };
  }

  useRewind() {
    if (this.phase !== "playing") return this.fail("", true);
    if (!this.bars.length) return this.fail("场上没有色带");
    const spent = this.spendSkill("rewind");
    if (!spent.ok) return spent;
    const lift = Math.max(100, this.layout.cell * 2.2);
    for (const bar of this.bars) {
      if (bar.hold) continue;
      bar.y = Math.max(-8, bar.y - lift);
    }
    this.emit("rewind", { lift });
    this.banner = { id: "rewind", title: "时光推", sub: "色带被往上推开了", t: 1.6 };
    return { ok: true };
  }

  useBlast() {
    if (this.phase !== "playing") return this.fail("", true);
    const nearest = this.nearestBar();
    if (!nearest) return this.fail("场上没有色带");
    const spent = this.spendSkill("blast");
    if (!spent.ok) return spent;
    const bar = snapshot(nearest);
    this.bars = this.bars.filter((item) => item !== nearest);
    this.progress = Math.min(this.config.target, this.progress + 1);
    this.score += 100;
    this.combo = Math.max(1, this.combo);
    this.cheerT = 0.8;
    this.relock();
    this.emit("blast", { bar });
    this.afterClearProgress();
    return { ok: true };
  }

  useMixer() {
    if (this.phase !== "playing") return this.fail("", true);
    const mixed = this.palette.filter((slot) => !slot.primary);
    if (!mixed.length) return this.fail("本关没有间色可补");
    const spent = this.spendSkill("mixer");
    if (!spent.ok) return spent;
    let gained = 0;
    const cap = this.mixCap();
    for (const slot of mixed) {
      const before = slot.count;
      slot.count = Math.min(cap, slot.count + 2);
      gained += slot.count - before;
    }
    this.emit("mixer", { gained });
    this.toast(gained ? `调色壶补给 +${gained}` : "间色已经满了", 1.8);
    return { ok: true, gained };
  }

  useTide() {
    if (this.phase !== "playing") return this.fail("", true);
    if (this.tide) return this.fail("单色潮进行中");
    if (!pickTideColor(this.config.library, this.rng)) return this.fail("本关没有间色，掀不起潮");
    const spent = this.spendSkill("tide");
    if (!spent.ok) return spent;
    if (!this.startTide()) {
      this.meta.tide += 1;
      this.skillUsed.tide = Math.max(0, (this.skillUsed.tide || 1) - 1);
      this.onMeta(this.meta);
      return this.fail("单色潮发动失败");
    }
    return { ok: true, color: this.tide.color };
  }

  finishClear() {
    const comboNeed = this.config.comboNeed || 0;
    this.stars = starCount(this.elapsed, this.config.target, this.config.barTime, this.bestCombo, comboNeed);
    this.comboBlocked = comboNeed > 0 && this.bestCombo < comboNeed;
    this.clearBonus = 200 * Math.max(1, this.level || 1);
    this.score += this.clearBonus;
    const mixedLeft = this.palette.reduce((sum, slot) => sum + (slot.primary ? 0 : slot.count), 0);
    this.itemLeft = this.items.rainbow + this.items.freeze;
    this.coinGain = this.itemLeft * 50 + this.lives * 30 + this.residual * 20 + mixedLeft * 5;
    if (this.mode === "daily") {
      const day = this.config.dayKey || this.todayKey();
      if (!this.meta.dailyDone[day]) {
        this.meta.dailyDone[day] = { stars: this.stars, score: this.score };
        this.coinGain += 80;
        this.grantSkill("lightning", 1);
      } else {
        this.meta.dailyDone[day] = {
          stars: Math.max(this.meta.dailyDone[day].stars || 0, this.stars),
          score: Math.max(this.meta.dailyDone[day].score || 0, this.score),
        };
      }
    } else {
      const previous = this.meta.best[this.level] || 0;
      this.record = previous > 0 && this.score > previous;
      if (this.bestCombo >= 3 && this.meta.comboDay !== this.todayKey()) {
        this.meta.comboDay = this.todayKey();
        this.bonus = 60;
        this.coinGain += this.bonus;
      }
      this.meta.stars[this.level] = Math.max(this.meta.stars[this.level] || 0, this.stars);
      this.meta.best[this.level] = Math.max(this.meta.best[this.level] || 0, this.score);
      if ((this.meta.level || 1) < this.level + 1) this.meta.level = this.level + 1;
    }
    this.meta.coins += this.coinGain;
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
    if (this.boltFlash > 0) this.boltFlash = Math.max(0, this.boltFlash - dt);
    if (this.frenzyLeft > 0) this.frenzyLeft = Math.max(0, this.frenzyLeft - dt);
    if (this.slowMoLeft > 0) this.slowMoLeft = Math.max(0, this.slowMoLeft - dt);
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
    if (this.slowMoLeft > 0) return 0.4;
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
      if (this.failT <= 0) {
        if (this.mode === "versus") finishVersusFail(this);
        else this.phase = "fail";
      }
      return;
    }
    if (this.phase !== "playing") return;
    if (this.mode === "versus") {
      this.elapsed += sim;
      stepVersus(this, sim, frame);
      this.tickTimers(frame);
      return;
    }
    if (this.mode === "rush") {
      this.elapsed += frame;
      this.tickTimers(frame);
      this.rush.remaining = Math.max(0, this.rush.remaining - frame);
      if (this.rush.remaining < 0.00001) this.finishRush();
      return;
    }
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
