import { makeRescue, pop, solvable } from "./rescue.js";
import { overlayMarkup } from "./ui.js";
import { Game } from "./game.js";
import {
  MIX_CAP,
  canMix,
  crossedDeath,
  getDailyChallenge,
  getLevel,
  layoutVersus,
  layoutView,
  makeBarSequence,
  makePairSequence,
  makeRng,
  mixColor,
  pickTarget,
  pickTideColor,
  prefixFits,
  rowMatches,
  scoreFor,
  starCount,
} from "./levels.js";

function assert(condition, message) {
  if (!condition) throw new Error(message || "assertion failed");
}

function playing(level, rng = makeRng(1)) {
  const game = new Game({ rng });
  game.setViewport(363, 600);
  game.startLevel(level);
  game.phase = "playing";
  game.tutorialDone = true;
  game.toastMsg = "";
  return game;
}

function withBar(game, colors, y = 100) {
  const bar = { id: ++game.uid, colors, y, hold: false };
  game.bars.push(bar);
  return bar;
}

function slotOf(game, id) {
  return game.palette.findIndex((slot) => slot.id === id);
}

function tapAll(game, colors) {
  let result;
  for (const color of colors) result = game.tap(slotOf(game, color));
  return result;
}

function paint(colors) {
  return colors.map((color) => ({ color, rainbow: false }));
}

export function runTests() {
  const tests = [];
  const test = (name, fn) => tests.push({ name, fn });

  test("level table keeps targets and speeds, drops refresh and bomb", () => {
    const one = getLevel(1);
    assert(one.target === 5 && one.speedTier === 1 && one.lives === 3);
    assert(one.library.join() === "red,yellow,blue");
    assert(!("refresh" in one.items) && !("bomb" in one.items));
    const two = getLevel(2);
    assert(two.target === 10 && two.speedTier === 2 && two.speed > one.speed);
    const three = getLevel(3);
    assert(three.target === 15 && three.speedTier === 3 && three.speed > two.speed);
    const five = getLevel(5);
    assert(five.target === 25 && five.library.includes("black") && five.items.freeze === 2);
    const ten = getLevel(10);
    assert(ten.target === 50 && ten.speed > five.speed && ten.speed <= 26);
    const twenty = getLevel(20);
    assert(twenty.target === 100);
    assert(twenty.speed >= getLevel(19).speed);
    for (let n = 1; n <= 12; n += 1) {
      assert(getLevel(n).target === n * 5);
      assert(!getLevel(n).library.includes("orange"));
      if (n > 1) assert(getLevel(n).speed >= getLevel(n - 1).speed);
    }
  });

  test("recipes: two primaries make a mixed color, black needs a mixed color", () => {
    assert(mixColor("yellow", "blue") === "green" && mixColor("blue", "yellow") === "green");
    assert(mixColor("red", "blue") === "purple");
    assert(mixColor("red", "yellow") === null, "orange is gone");
    assert(mixColor("green", "red") === "black" && mixColor("yellow", "purple") === "black");
    assert(mixColor("red", "red") === null && mixColor("green", "blue") === null);
    assert(canMix("red", "blue", getLevel(2).library).ok === false, "no purple on level 2");
    assert(canMix("yellow", "blue", getLevel(2).library).gain === 2);
  });

  test("prefix fits forward, mirror, and rainbow", () => {
    const colors = ["red", "yellow", "blue", "green", "red"];
    assert(prefixFits(paint(["red", "yellow"]), colors).forward);
    assert(prefixFits(paint(["red", "green"]), colors).mirror);
    assert(!prefixFits(paint(["blue"]), colors).any);
    assert(prefixFits([{ rainbow: true }, { color: "yellow" }], colors).forward);
    assert(rowMatches(paint(colors.slice().reverse()), colors).mirror);
    assert(!rowMatches(paint(colors), colors).mirror);
    const pal = ["red", "blue", "yellow", "blue", "red"];
    assert(!rowMatches(paint(pal), pal).mirror, "a palindrome counts as forward");
  });

  test("the closest fitting bar is the lock", () => {
    const far = { id: 1, colors: ["red", "yellow", "blue", "red", "yellow"], y: 40 };
    const near = { id: 2, colors: ["red", "blue", "yellow", "red", "blue"], y: 300 };
    assert(pickTarget(paint(["red"]), [far, near]).bar === near);
    assert(pickTarget(paint(["red", "yellow"]), [far, near]).bar === far);
    assert(pickTarget(paint(["green"]), [far, near]) === null);
  });

  test("tapping fills the next cell and locks a bar", () => {
    const game = playing(1);
    const bar = withBar(game, ["red", "yellow", "blue", "red", "yellow"]);
    const result = game.tap(slotOf(game, "red"));
    assert(result.ok && game.board[0].color === "red");
    assert(game.lock.bar === bar);
    game.tap(slotOf(game, "yellow"));
    assert(game.board[1].color === "yellow" && game.nextCell() === 2);
  });

  test("a wrong tap bounces and spends nothing", () => {
    const game = playing(2);
    withBar(game, ["red", "yellow", "blue", "red", "yellow"]);
    game.tap(slotOf(game, "red"));
    game.events = [];
    const result = game.tap(slotOf(game, "blue"));
    assert(!result.ok && result.wrong);
    assert(!game.board[1]);
    assert(game.events.some((event) => event.type === "reject" && event.cell === 1));
  });

  test("five right taps clear the bar, mirrored taps say so", () => {
    const game = playing(2);
    const bar = withBar(game, ["red", "yellow", "blue", "red", "yellow"]);
    const result = tapAll(game, bar.colors);
    assert(result.matched && !result.mirror);
    assert(game.progress === 1 && game.score === 110 && game.bars.length === 0);
    assert(game.board.every((cell) => !cell));
    const again = withBar(game, ["blue", "blue", "yellow", "red", "red"]);
    const mirrored = tapAll(game, again.colors.slice().reverse());
    assert(mirrored.matched && mirrored.mirror && game.lastClear.title.includes("镜像"));
  });

  test("primaries are unlimited, mixed colors come from dragging", () => {
    const game = playing(2);
    const green = slotOf(game, "green");
    assert(game.palette[slotOf(game, "red")].count === Infinity);
    assert(game.palette[green].count === 0);
    withBar(game, ["green", "red", "yellow", "blue", "red"]);
    const empty = game.tap(green);
    assert(!empty.ok && game.toastMsg.includes("黄+蓝"));
    const mixed = game.mix(slotOf(game, "yellow"), slotOf(game, "blue"));
    assert(mixed.ok && mixed.result === "green" && game.palette[green].count === 2);
    assert(game.tap(green).ok && game.palette[green].count === 1);
  });

  test("mixed colors cap at four and black consumes a mixed color", () => {
    const game = playing(5);
    const y = slotOf(game, "yellow");
    const b = slotOf(game, "blue");
    const green = slotOf(game, "green");
    game.mix(y, b);
    game.mix(y, b);
    assert(game.palette[green].count === MIX_CAP);
    const full = game.mix(y, b);
    assert(!full.ok && full.reason.includes("满"));
    const black = game.mix(green, slotOf(game, "red"));
    assert(black.ok && black.result === "black");
    assert(game.palette[green].count === 3 && game.palette[slotOf(game, "black")].count === 1);
    const bad = game.mix(slotOf(game, "red"), y);
    assert(!bad.ok);
  });

  test("retrieving a cell takes back everything to its right and refunds mixed paint", () => {
    const game = playing(2);
    const green = slotOf(game, "green");
    game.mix(slotOf(game, "yellow"), slotOf(game, "blue"));
    withBar(game, ["red", "green", "yellow", "blue", "red"]);
    tapAll(game, ["red", "green", "yellow"]);
    assert(game.palette[green].count === 1);
    game.retrieve(1);
    assert(game.board[0] && !game.board[1] && !game.board[2]);
    assert(game.palette[green].count === 2);
    assert(game.clearBoard().ok && !game.board[0] && game.lock === null);
    assert(game.clearBoard().silent, "clearing an empty board is silent");
  });

  test("rainbow fills any cell, two per row", () => {
    const game = playing(2);
    withBar(game, ["red", "yellow", "blue", "red", "yellow"]);
    assert(game.tapRainbow().ok && game.tapRainbow().ok);
    const third = game.tapRainbow();
    assert(!third.ok && game.items.rainbow === 0);
    game.retrieve(0);
    assert(game.items.rainbow === 2);
  });

  test("crossing the line costs a heart, the third one fails", () => {
    const game = playing(2);
    const deathTop = game.layout.deathTop;
    for (let i = 0; i < 3; i += 1) {
      game.bars = [];
      withBar(game, ["red", "yellow", "blue", "red", "yellow"], deathTop - game.layout.cell + 11);
      game.spawnAcc = -99;
      game.step(0.2);
    }
    assert(game.lives === 0);
    assert(game.phase === "dying" || game.phase === "fail");
    game.step(5);
    assert(game.phase === "fail" && game.failReason);
  });

  test("losing the locked bar returns the board", () => {
    const game = playing(2);
    const green = slotOf(game, "green");
    game.mix(slotOf(game, "yellow"), slotOf(game, "blue"));
    withBar(game, ["green", "yellow", "blue", "red", "yellow"], game.layout.deathTop - game.layout.cell + 11);
    game.tap(green);
    assert(game.palette[green].count === 1);
    game.spawnAcc = -99;
    game.step(0.2);
    assert(game.lives === 2 && !game.board[0] && game.palette[green].count === 2);
  });

  test("level 1 bounces bars instead of costing hearts", () => {
    const game = playing(1);
    withBar(game, ["red", "yellow", "blue", "red", "yellow"], game.layout.deathTop - game.layout.cell + 11);
    game.spawnAcc = -99;
    game.step(0.2);
    assert(game.lives === 3 && game.bars.length === 1 && game.bars[0].y < 100);
  });

  test("death needs twelve pixels past the line", () => {
    assert(!crossedDeath(111, 100) && crossedDeath(112, 100) && !crossedDeath(111.9, 100));
  });

  test("score, combo, clutch, and stars follow the formulas", () => {
    assert(scoreFor({ combo: 1, level: 1 }) === 100);
    assert(scoreFor({ combo: 3, level: 1 }) === 140);
    assert(scoreFor({ combo: 20, level: 1 }) === 300);
    assert(scoreFor({ combo: 1, level: 1, rage: true }) === 200);
    assert(scoreFor({ combo: 1, level: 1, clutch: true }) === 300);
    assert(starCount(90, 10, 9) === 3 && starCount(117, 10, 9) === 2 && starCount(200, 10, 9) === 1);
    assert(getLevel(2).comboNeed === 2 && getLevel(1).comboNeed === 0);
    const game = playing(2);
    const bar = withBar(game, ["red", "yellow", "blue", "red", "yellow"], game.layout.deathTop - game.layout.cell - 20);
    const result = tapAll(game, bar.colors);
    assert(result.clutch && game.slowT > 0 && game.lastClear.title.includes("千钧一发"));
  });

  test("freeze stops bars for three seconds", () => {
    const game = playing(3);
    const bar = withBar(game, ["red", "yellow", "blue", "red", "yellow"], 50);
    game.spawnAcc = -99;
    assert(game.useFreeze().ok && game.items.freeze === 1);
    game.step(2);
    assert(bar.y === 50);
    game.step(1.5);
    assert(bar.y > 50);
  });

  test("lightning clears every bar once per round and spends stock", () => {
    const game = playing(2);
    game.meta.lightning = 2;
    game.skillUsed.lightning = 0;
    withBar(game, ["red", "yellow", "blue", "red", "yellow"], 80);
    withBar(game, ["blue", "yellow", "red", "blue", "yellow"], 180);
    game.spawnAcc = -99;
    const result = game.useLightning();
    assert(result.ok && result.cleared === 2);
    assert(game.bars.length === 0 && game.progress === 2 && game.meta.lightning === 1);
    assert(game.skillUsed.lightning === 1);
    assert(!game.useLightning().ok);
    game.meta.lightning = 0;
    game.skillUsed.lightning = 0;
    withBar(game, ["red", "yellow", "blue", "red", "yellow"], 90);
    const empty = game.useLightning();
    assert(!empty.ok && /道具不足/.test(empty.reason || ""));
  });

  test("shop buys with coins and new items work once per level", () => {
    const game = playing(3);
    game.meta.coins = 200;
    game.meta.heart = 0;
    game.meta.blast = 1;
    game.meta.rewind = 1;
    game.meta.mixer = 1;
    game.skillUsed.heart = 0;
    game.skillUsed.blast = 0;
    game.skillUsed.rewind = 0;
    game.skillUsed.mixer = 0;
    game.lives = 1;
    assert(game.buyItem("heart").ok && game.meta.heart === 1 && game.meta.coins === 100);
    assert(game.useHeart().ok && game.lives === 2 && game.meta.heart === 0);
    assert(!game.useHeart().ok);
    const bar = withBar(game, ["red", "yellow", "blue", "red", "yellow"], 200);
    const y = bar.y;
    assert(game.useRewind().ok && bar.y < y);
    withBar(game, ["blue", "yellow", "red", "blue", "yellow"], 300);
    assert(game.useBlast().ok && game.progress === 1);
    const green = game.palette.find((slot) => slot.id === "green");
    const before = green.count;
    assert(game.useMixer().ok && green.count === Math.min(4, before + 2));
    const ad = game.watchAdForItem("lightning");
    assert(!ad.ok && ad.pendingAd);
  });

  test("mono tide biases bars toward one mixed color and can be started by item", () => {
    const library = getLevel(5).library;
    const color = pickTideColor(library, makeRng(3));
    assert(color === "green" || color === "purple" || color === "black");
    let prev = null;
    for (let i = 0; i < 8; i += 1) {
      const seq = makeBarSequence(library, prev, makeRng(20 + i), { tide: color });
      assert(seq.filter((item) => item === color).length >= 2);
      prev = seq;
    }
    const game = playing(5);
    game.meta.tide = 1;
    game.skillUsed.tide = 0;
    game.spawnAcc = -99;
    assert(game.useTide().ok && game.tide && game.tide.barsLeft === 5);
    const first = game.spawnBar();
    assert(first.colors.filter((item) => item === game.tide.color).length >= 2);
    assert(!game.useTide().ok);
  });

  test("magnet fills the next correct color, expand raises mix cap thrice", () => {
    const game = playing(2);
    game.meta.magnet = 1;
    game.meta.expand = 4;
    game.skillUsed.magnet = 0;
    game.skillUsed.expand = 0;
    withBar(game, ["red", "yellow", "blue", "red", "yellow"], 160);
    game.spawnAcc = -99;
    assert(game.useMagnet().ok && game.board[0].color === "red");
    assert(game.mixCap() === 4);
    assert(game.useExpand().ok && game.mixCap() === 5);
    assert(game.useExpand().ok && game.mixCap() === 6);
    assert(game.useExpand().ok && game.mixCap() === 7);
    assert(!game.useExpand().ok);
    assert(game.meta.expand === 1);
  });

  test("combo three starts frenzy scoring, and stars need combo", () => {
    assert(scoreFor({ combo: 3, level: 1, frenzy: true }) === 280);
    assert(starCount(10, 10, 9, 1, 2) === 2);
    assert(starCount(10, 10, 9, 2, 2) === 3);
    const daily = getDailyChallenge("2026-12-06");
    assert(daily.daily && daily.target >= 8 && daily.rule);
  });

  test("only three bars at once, and spawns wait for room", () => {
    const game = playing(2);
    game.step(60);
    assert(game.bars.length <= 3);
  });

  test("reaching the target chains the rest and banks stars", () => {
    const game = playing(2);
    game.progress = game.config.target - 1;
    const bar = withBar(game, ["red", "yellow", "blue", "red", "yellow"], 300);
    withBar(game, ["blue", "yellow", "red", "blue", "yellow"], 120);
    tapAll(game, bar.colors);
    assert(game.phase === "burst" && game.residual === 1);
    assert(game.events.some((event) => event.type === "chain"));
    game.step(3);
    assert(game.phase === "clear" && game.stars >= 1 && game.coinGain >= 3 * 30);
  });

  test("the 60 percent event fires once; eraser removes the nearest bar", () => {
    const game = playing(4);
    withBar(game, ["red", "yellow", "blue", "red", "yellow"], 40);
    const near = withBar(game, ["blue", "yellow", "red", "blue", "yellow"], 300);
    game.triggerEvent("eraser");
    assert(!game.bars.includes(near) && game.bars.length === 1);
    game.triggerEvent("rage");
    assert(!game.rage, "fires only once");
  });

  test("generated bars avoid triple repeats and too many mixed colors", () => {
    const rng = makeRng(7);
    let prev = null;
    for (let i = 0; i < 200; i += 1) {
      const seq = makeBarSequence(getLevel(6).library, prev, rng);
      assert(seq.length === 5);
      for (let k = 0; k < 3; k += 1) assert(!(seq[k] === seq[k + 1] && seq[k] === seq[k + 2]));
      assert(seq.filter((color) => ["green", "purple", "black"].includes(color)).length <= 2);
      prev = seq;
    }
  });

  test("the playfield cells stay larger than the board cells", () => {
    const view = layoutView(363, 620);
    assert(view.cell === 56 && view.barX >= 28);
  });

  test("versus clear throws outbound rising pair and death ends match", () => {
    const game = new Game({ rng: makeRng(3) });
    game.setViewport(375, 600);
    game.startVersus();
    assert(game.mode === "versus" && game.phase === "lobby");
    const lay = layoutVersus(375, 600);
    assert(lay.out && lay.in && lay.gutter >= 18);
    assert(makePairSequence(["red", "blue"], null, makeRng(1)).length === 2);
    game.practiceVersus();
    game.phase = "playing";
    const me = game.versus.me;
    me.bars = [];
    me.pending = [];
    me.board = [null, null];
    game.versus.outbound = [];
    const colors = ["red", "yellow"];
    me.bars.push({ id: ++game.uid, colors, y: 100, hold: false, lane: "in" });
    const red = me.palette.findIndex((slot) => slot.id === "red");
    const yellow = me.palette.findIndex((slot) => slot.id === "yellow");
    assert(game.tap(red, "in").ok);
    const cleared = game.tap(yellow, "in");
    assert(cleared.ok && cleared.matched);
    assert(me.bars.length === 0);
    assert(game.versus.outbound.length >= 1);
    assert(me.clears === 1);
    assert(game.use("lightning").ok === false, "no items in versus");
    me.bars.push({ id: ++game.uid, colors: ["blue", "red"], y: game.layout.in.deathTop, hold: false, lane: "in" });
    game.step(0.05);
    assert(game.phase === "dying" || game.phase === "fail");
    assert(game.versus.winner === "them");
  });

  test("pair prefix fits length-2 bars", () => {
    const colors = ["green", "purple"];
    assert(prefixFits([{ color: "green" }], colors).forward);
    assert(prefixFits([{ color: "purple" }], colors).mirror);
    assert(rowMatches([{ color: "purple" }, { color: "green" }], colors).mirror);
  });

  test("empty field refills within combo window", () => {
    const g = playing(1);
    g.spawnBar();
    tapAll(g, g.bars[0].colors);
    g.step(0.3);
    assert(g.bars.length === 1);
    g.step(2.6);
    tapAll(g, g.bars[0].colors);
    assert(g.bestCombo === 2);
  });

  test("daily story combo bonus pays once", () => {
    const g = playing(1);
    g.bestCombo = 3;
    g.residual = 0;
    g.finishClear();
    assert(g.bonus === 60);
    const first = g.coinGain;
    g.startLevel(1);
    g.bestCombo = 3;
    g.residual = 0;
    g.finishClear();
    assert(g.bonus === 0 && first === g.coinGain + 60);
  });

  function rushGame() {
    const g = playing(1);
    g.startRush();
    g.beginFromIntro();
    return g;
  }

  function solveRush(g, hit = true) {
    const bar = g.bars[0];
    const colors = bar.colors.slice();
    if (bar.reverse === hit) colors.reverse();
    assert(tapAll(g, colors).matched);
  }

  test("rush preview, direction, reset and time cap", () => {
    const g = rushGame();
    const next = g.rush.next.colors;
    solveRush(g);
    assert(g.bars[0].colors === next);
    solveRush(g, false);
    assert(g.score === 300 && !g.rush.streak);
    for (let i=0; i<21; i++) solveRush(g);
    assert(g.rush.extra === 12 && g.rush.remaining === 57);
  });

  test("rush pause, replay, reward tiers and daily reset", () => {
    const g = rushGame();
    const first = g.bars[0].colors.join();
    const before = g.meta.coins;
    g.pause();
    g.step(5);
    assert(g.rush.remaining === 45);
    g.resume();
    for (let i=0; i<5; i++) solveRush(g);
    g.step(48);
    assert(g.phase === "clear" && g.meta.coins === before + 30);
    g.startRush();
    g.beginFromIntro();
    assert(first === g.bars[0].colors.join());
    for (let i=0; i<10; i++) solveRush(g);
    g.step(60);
    assert(g.meta.coins === before + 60 && g.meta.level === 1);
    g.todayKey = () => "2099-01-01";
    g.startRush();
    assert(!g.rush.previous && g.meta.rushBest === 2000);
  });

  test("rescue boards have a four-move solution and rows do not wrap", () => {
    const rng = makeRng(19);
    for (let i=0;i<100;i++) assert(solvable(makeRescue(rng),4));
    const grid = Array(25).fill(null);
    grid[4] = grid[5] = "blue";
    assert(pop(grid,4).size === 1);
  });

  test("story rescue pauses, supports undo and pays only once", () => {
    const g = playing(1);
    for (let i=0;i<2;i++) tapAll(g,g.spawnBar().colors);
    assert(g.phase === "rescue" && overlayMarkup(g).includes("跳过奖励关"));
    g.step(5);
    assert(g.elapsed === 0);
    g.rescue.grid = Array(25).fill("red");
    g.rescue.grid[1] = g.rescue.grid[3] = "star";
    g.rescueMove(21);
    assert(g.rescue.saved === 2);
    g.undoRescue();
    assert(!g.rescue.saved && !g.rescue.history.length);
    g.rescueMove(22);
    const score = g.score;
    g.exitRescue();
    g.exitRescue();
    assert(g.score === score + 400 && g.progress === 4 && g.phase === "playing");
  });

  test("practice can start from home without a level", () => {
    const g = new Game();
    g.openRescue(true);
    assert(overlayMarkup(g).includes("换一盘"));
    g.exitRescue();
    assert(g.phase === "home");
  });

  return tests.map(({ name, fn }) => {
    try {
      fn();
      return { name, ok: true };
    } catch (error) {
      return { name, ok: false, error: error.message };
    }
  });
}

const isNode = typeof process !== "undefined" && process.versions?.node;
if (isNode && process.argv[1] && process.argv[1].endsWith("test.js")) {
  const results = runTests();
  let failed = 0;
  for (const result of results) {
    if (result.ok) console.log("ok", result.name);
    else {
      failed += 1;
      console.error("FAIL", result.name, result.error);
    }
  }
  console.log(`${results.length - failed}/${results.length}`);
  process.exit(failed ? 1 : 0);
}
