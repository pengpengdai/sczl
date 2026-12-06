import {
  COLORS,
  canMix,
  crossedDeath,
  isPrimary,
  makePairSequence,
  makeRng,
  pickTarget,
  recipeText,
} from "./levels.js";
import { hostRoom, joinRoom, normalizeRoomCode } from "./net.js";

export const VERSUS_MIX_CAP = 3;
export const VERSUS_COMBO_WINDOW = 1.5;
export const VERSUS_MAX_BARS = 8;
export const VERSUS_RAIN_INTERVAL = 3;
export const VERSUS_SPEED = 16;
export const VERSUS_OUT_SPEED = 22;

export function versusLibrary(elapsed) {
  if (elapsed >= 45) return ["red", "yellow", "blue", "green", "purple"];
  return ["red", "yellow", "blue"];
}

function blankPairBoard() {
  return [null, null];
}

function makePalette(library) {
  return library.map((id) => ({
    id,
    primary: isPrimary(id),
    count: isPrimary(id) ? Infinity : 0,
  }));
}

function syncPaletteLibrary(side, library) {
  const have = new Set(side.palette.map((slot) => slot.id));
  for (const id of library) {
    if (have.has(id)) continue;
    side.palette.push({
      id,
      primary: isPrimary(id),
      count: isPrimary(id) ? Infinity : 0,
    });
  }
}

function snapshot(bar) {
  return { id: bar.id, colors: bar.colors.slice(), y: bar.y };
}

function canUseSlot(slot) {
  return slot.primary || slot.count > 0;
}

function refundCell(me, cell) {
  if (!cell || cell.rainbow) return;
  const slot = me.palette.find((item) => item.id === cell.color);
  if (slot && !slot.primary) slot.count = Math.min(VERSUS_MIX_CAP, slot.count + 1);
}

function relock(me) {
  if (!me.board[0]) {
    me.lock = null;
    return;
  }
  me.lock = pickTarget(me.board, me.bars);
  if (me.lock) return;
  me.board.forEach((cell) => refundCell(me, cell));
  me.board = blankPairBoard();
  me.lock = null;
}

/** First-person versus: left outbound (rise), right inbound (fall). */
export function createVersusState(rng) {
  const library = versusLibrary(0);
  return {
    rainAcc: 0,
    rainInterval: VERSUS_RAIN_INTERVAL,
    speed: VERSUS_SPEED,
    outSpeed: VERSUS_OUT_SPEED,
    elapsed: 0,
    seed: Math.floor((rng?.() || Math.random()) * 1e9),
    rng: rng || Math.random,
    role: null,
    roomCode: "",
    netStatus: "lobby",
    netHint: "创建房间邀请好友，或输入邀请码加入",
    net: null,
    winner: null, // me | them | draw
    loser: null,
    resultReason: "",
    sentClears: 0,
    gotClears: 0,
    // rising bars I threw (visual)
    outbound: [],
    // falling bars from opponent / rain (gameplay)
    me: {
      board: blankPairBoard(),
      palette: makePalette(library),
      bars: [],
      lock: null,
      prevColors: null,
      lastClearAt: -99,
      combo: 0,
      pending: [],
      clears: 0,
    },
  };
}

export function versusActive(game) {
  return game.mode === "versus" && game.versus;
}

export function getVersusMe(game) {
  return game.versus?.me || null;
}

function inboundLayout(game) {
  return game.layout?.in || game.layout?.b;
}

function outboundLayout(game) {
  return game.layout?.out || game.layout?.a;
}

function sendNet(game, msg) {
  return game.versus?.net?.send?.(msg) || false;
}

function spawnInbound(game, colors, y = -8) {
  const me = game.versus.me;
  if (me.bars.length >= VERSUS_MAX_BARS) {
    me.pending.push(colors.slice());
    return null;
  }
  const bar = { id: ++game.uid, colors: colors.slice(), y, hold: false, lane: "in" };
  me.bars.push(bar);
  me.prevColors = colors.slice();
  game.emit("spawn", { id: bar.id, versus: true, lane: "in" });
  return bar;
}

function spawnOutbound(game, colors) {
  const layout = outboundLayout(game);
  const startY = layout ? Math.max(40, layout.deathTop - layout.cell - 8) : 420;
  const bar = {
    id: ++game.uid,
    colors: colors.slice(),
    y: startY,
    hold: false,
    lane: "out",
  };
  game.versus.outbound.push(bar);
  game.emit("spawn", { id: bar.id, versus: true, lane: "out" });
  return bar;
}

function flushPending(game) {
  const me = game.versus.me;
  const layout = inboundLayout(game);
  const cell = layout?.cell || 40;
  while (me.pending.length && me.bars.length < VERSUS_MAX_BARS) {
    if (me.bars.some((bar) => bar.y < cell + 70)) break;
    spawnInbound(game, me.pending.shift());
  }
}

function receiveAttack(game, colors) {
  const list = Array.isArray(colors) ? colors.slice(0, 2) : null;
  if (!list || list.length < 2) return;
  game.versus.gotClears += 1;
  spawnInbound(game, list);
  flushPending(game);
}

function throwAttack(game, colors, bonusColors = null) {
  spawnOutbound(game, colors);
  game.versus.sentClears += 1;
  sendNet(game, { t: "attack", colors });
  if (bonusColors) {
    spawnOutbound(game, bonusColors);
    game.versus.sentClears += 1;
    sendNet(game, { t: "attack", colors: bonusColors });
  }
}

function rainSelf(game) {
  const library = versusLibrary(game.versus.elapsed);
  syncPaletteLibrary(game.versus.me, library);
  const colors = makePairSequence(library, game.versus.me.prevColors, game.versus.rng);
  spawnInbound(game, colors);
}

function endMatch(game, winner, reason) {
  if (game.versus.winner) return;
  game.versus.winner = winner;
  game.versus.loser = winner === "me" ? "them" : winner === "them" ? "me" : null;
  game.versus.resultReason = reason || "色带越线";
  game.failReason = winner === "me" ? "你赢了" : winner === "them" ? "你输了" : "平局";
  game.vsResult = {
    winner,
    reason: game.versus.resultReason,
    sent: game.versus.sentClears,
    got: game.versus.gotClears,
    clears: game.versus.me.clears,
  };
  game.phase = "dying";
  game.failT = 0.85;
  game.mood = winner === "me" ? "cheer" : "fail";
  game.emit("versus-end", { ...game.vsResult });
}

function iLose(game, reason) {
  sendNet(game, { t: "lose", reason: reason || "色带越线" });
  endMatch(game, "them", reason || "色带越线");
}

function handleNetMessage(game, msg) {
  if (!msg || !game.versus) return;
  if (msg.t === "hello") {
    game.versus.netHint = "对手已进入，准备开战";
    return;
  }
  if (msg.t === "start") {
    beginOnlineMatch(game, msg.seed | 0);
    return;
  }
  if (msg.t === "attack") {
    receiveAttack(game, msg.colors);
    return;
  }
  if (msg.t === "lose") {
    endMatch(game, "me", "对手越线");
    return;
  }
  if (msg.t === "ping") {
    sendNet(game, { t: "pong", at: msg.at });
  }
}

function onNetStatus(game, status, detail = {}) {
  const vs = game.versus;
  if (!vs) return;
  vs.netStatus = status;
  if (status === "waiting") {
    vs.netHint = `邀请码 ${vs.roomCode} · 等待好友加入`;
    game.phase = "lobby";
  } else if (status === "connecting") {
    vs.netHint = "正在连接房间…";
  } else if (status === "connected") {
    vs.netHint = "已连上，即将开始";
    sendNet(game, { t: "hello", role: vs.role });
    if (vs.role === "host") {
      const seed = vs.seed;
      sendNet(game, { t: "start", seed });
      beginOnlineMatch(game, seed);
    }
  } else if (status === "disconnected") {
    vs.netHint = "对手已断开";
    if (game.phase === "playing") endMatch(game, "me", "对手断开");
  } else if (status === "error") {
    vs.netHint = detail.error || "连接失败，请重试";
  }
  game.emit("versus-net", { status, ...detail });
}

function beginOnlineMatch(game, seed) {
  const vs = game.versus;
  if (!vs) return;
  vs.seed = seed || vs.seed;
  vs.rng = makeRng(vs.seed);
  vs.elapsed = 0;
  vs.rainAcc = 0;
  vs.outbound = [];
  vs.me.bars = [];
  vs.me.pending = [];
  vs.me.board = blankPairBoard();
  vs.me.lock = null;
  vs.me.clears = 0;
  vs.me.combo = 0;
  vs.me.lastClearAt = -99;
  vs.sentClears = 0;
  vs.gotClears = 0;
  vs.winner = null;
  vs.netStatus = "playing";
  vs.netHint = "";
  game.phase = "countdown";
  game.countT = 3;
  game.toastMsg = "";
  game.emit("versus-start", { seed: vs.seed });
}

export async function versusCreateRoom(game) {
  closeVersusNet(game);
  const vs = game.versus;
  if (!vs) return { ok: false };
  vs.role = "host";
  vs.netStatus = "connecting";
  vs.netHint = "正在创建房间…";
  try {
    const net = await hostRoom({
      onMessage: (msg) => handleNetMessage(game, msg),
      onStatus: (status, detail) => onNetStatus(game, status, detail),
    });
    vs.net = net;
    vs.roomCode = net.code;
    vs.netStatus = "waiting";
    vs.netHint = `邀请码 ${net.code} · 等待好友加入`;
    game.phase = "lobby";
    return { ok: true, code: net.code };
  } catch (error) {
    vs.netStatus = "error";
    vs.netHint = error.message || "创建失败";
    return { ok: false, reason: vs.netHint };
  }
}

export async function versusJoinRoom(game, code) {
  closeVersusNet(game);
  const vs = game.versus;
  if (!vs) return { ok: false };
  const normalized = normalizeRoomCode(code);
  if (normalized.length < 4) {
    vs.netHint = "请输入至少 4 位邀请码";
    return { ok: false, reason: vs.netHint };
  }
  vs.role = "guest";
  vs.roomCode = normalized;
  vs.netStatus = "connecting";
  vs.netHint = "正在加入房间…";
  try {
    const net = await joinRoom(normalized, {
      onMessage: (msg) => handleNetMessage(game, msg),
      onStatus: (status, detail) => onNetStatus(game, status, detail),
    });
    vs.net = net;
    game.phase = "lobby";
    return { ok: true, code: normalized };
  } catch (error) {
    vs.netStatus = "error";
    vs.netHint = error.message || "加入失败";
    return { ok: false, reason: vs.netHint };
  }
}

/** Offline practice: local rain only, throws go outbound visually. */
export function versusPractice(game) {
  closeVersusNet(game);
  const vs = game.versus;
  if (!vs) return;
  vs.role = "practice";
  vs.netStatus = "playing";
  vs.roomCode = "";
  vs.netHint = "";
  vs.rng = makeRng(vs.seed);
  game.phase = "countdown";
  game.countT = 3;
}

export function closeVersusNet(game) {
  try { game.versus?.net?.close?.(); } catch { /* ignore */ }
  if (game.versus) game.versus.net = null;
}

export function stepVersus(game, sim) {
  const vs = game.versus;
  if (!vs || game.phase !== "playing") return;

  vs.elapsed += sim;
  const library = versusLibrary(vs.elapsed);
  syncPaletteLibrary(vs.me, library);

  const inLay = inboundLayout(game);
  const outLay = outboundLayout(game);

  for (const bar of [...vs.me.bars]) {
    bar.y += vs.speed * sim;
    if (inLay && crossedDeath(bar.y + inLay.cell, inLay.deathTop)) {
      iLose(game, "色带越线");
      return;
    }
  }

  vs.outbound = vs.outbound.filter((bar) => {
    bar.y -= vs.outSpeed * sim;
    return bar.y + (outLay?.cell || 40) > -20;
  });

  // Practice / host-synced rain: both practice and online get local rain for pressure.
  vs.rainAcc += sim;
  const interval = Math.max(2.4, vs.rainInterval - vs.elapsed * 0.008);
  if (vs.rainAcc >= interval) {
    vs.rainAcc = 0;
    rainSelf(game);
  }

  flushPending(game);

  const danger = inLay
    ? vs.me.bars.some((bar) => inLay.deathTop - (bar.y + inLay.cell) < 80)
    : false;
  game.danger = danger;
  game.mood = danger ? "worry" : game.cheerT > 0 ? "cheer" : "idle";
}

export function enterVersusPlaying(game) {
  const vs = game.versus;
  if (!vs) return;
  vs.rainAcc = Math.max(0, vs.rainInterval - 0.4);
  rainSelf(game);
  game.toast(
    vs.role === "practice"
      ? "练习：右侧消掉后，左侧会上抛出击"
      : "消掉右侧来袭色带，左侧会丢向对手",
    3.2,
  );
}

export function versusNextCell(me) {
  return me.board.findIndex((cell) => !cell);
}

export function versusTap(game, _sideId, slotIndex) {
  if (game.phase !== "playing" || !versusActive(game)) return game.fail("", true);
  const me = getVersusMe(game);
  if (!me) return game.fail("", true);
  const slot = me.palette[slotIndex];
  if (!slot) return game.fail("", true);
  const index = versusNextCell(me);
  if (index < 0) return game.fail("", true);
  if (!canUseSlot(slot)) {
    game.emit("empty", { slot: slotIndex });
    return game.fail(`${COLORS[slot.id].name}色要调：把${recipeText(slot.id)}拖到一起`);
  }
  return versusTryPlace(game, me, index, { color: slot.id, rainbow: false, slot: slotIndex }, slotIndex);
}

function versusTryPlace(game, me, index, cell, slotIndex) {
  const trial = me.board.slice();
  trial[index] = cell;
  const lock = pickTarget(trial, me.bars);
  if (!lock) {
    game.emit("reject", { slot: slotIndex, cell: index });
    return { ok: false, wrong: true, reason: "对不上" };
  }
  if (slotIndex >= 0 && !me.palette[slotIndex].primary) me.palette[slotIndex].count -= 1;
  me.board = trial;
  me.lock = lock;
  game.emit("place", { slot: slotIndex, cell: index, bar: lock.bar.id, versus: true });
  if (index === 1) return versusConsumeClear(game, me, lock);
  return { ok: true, matched: false };
}

function versusConsumeClear(game, me, lock) {
  const bar = lock.bar;
  const mirror = lock.mirror && !lock.forward;
  if (game.versus.elapsed - me.lastClearAt > VERSUS_COMBO_WINDOW) me.combo = 1;
  else me.combo += 1;
  me.lastClearAt = game.versus.elapsed;
  me.clears += 1;

  const cells = me.board.map((cell) => ({ color: cell.color, rainbow: cell.rainbow }));
  me.bars = me.bars.filter((item) => item !== bar);
  me.board = blankPairBoard();
  me.lock = null;

  let bonusColors = null;
  if (me.combo >= 2) {
    const library = versusLibrary(game.versus.elapsed);
    bonusColors = makePairSequence(library, bar.colors, game.versus.rng);
  }
  throwAttack(game, bar.colors, bonusColors);

  game.emit("clear", {
    bar: snapshot(bar),
    cells,
    mirror,
    versus: true,
    combo: me.combo,
    bonus: !!bonusColors,
  });
  game.cheerT = 0.55;
  return { ok: true, matched: true, mirror, combo: me.combo };
}

export function versusClearBoard(game) {
  if (game.phase !== "playing" || !versusActive(game)) return game.fail("", true);
  const me = getVersusMe(game);
  if (!me || !me.board[0]) return game.fail("", true);
  return versusRetrieve(game, me, 0);
}

export function versusRetrieve(game, meOrSide, index) {
  const me = meOrSide?.board ? meOrSide : getVersusMe(game);
  if (!me || !me.board[index]) return game.fail("", true);
  const cells = [];
  for (let i = index; i < 2; i += 1) {
    if (!me.board[i]) continue;
    cells.push({ index: i, color: me.board[i].color, rainbow: me.board[i].rainbow });
    refundCell(me, me.board[i]);
    me.board[i] = null;
  }
  relock(me);
  game.emit("retrieve", { cells, versus: true });
  return { ok: true, count: cells.length };
}

export function versusPreviewMix(me, from, to, library) {
  if (from === to) return { ok: false, same: true };
  const left = me.palette[from];
  const right = me.palette[to];
  if (!left || !right) return { ok: false };
  if (!canUseSlot(left) || !canUseSlot(right)) return { ok: false, reason: "颜料不够" };
  const verdict = canMix(left.id, right.id, library);
  if (!verdict.ok) return verdict;
  const target = me.palette.findIndex((slot) => slot.id === verdict.result);
  if (target < 0) return { ok: false, result: verdict.result, reason: "本局还用不了这种颜色" };
  if (me.palette[target].count >= VERSUS_MIX_CAP) {
    return { ok: false, result: verdict.result, reason: `${COLORS[verdict.result].name}色已经满了` };
  }
  return { ...verdict, target };
}

export function versusMix(game, _sideId, from, to) {
  if (game.phase !== "playing" || !versusActive(game)) return game.fail("", true);
  const me = getVersusMe(game);
  if (!me) return game.fail("", true);
  const library = versusLibrary(game.versus.elapsed);
  const verdict = versusPreviewMix(me, from, to, library);
  if (!verdict.ok) {
    game.emit("mixfail", { from, to });
    return game.fail(verdict.reason || "调不出来", !verdict.reason);
  }
  for (const index of [from, to]) {
    const slot = me.palette[index];
    if (!slot.primary) slot.count -= 1;
  }
  const target = me.palette[verdict.target];
  const before = target.count;
  target.count = Math.min(VERSUS_MIX_CAP, target.count + verdict.gain);
  game.emit("mix", { from, to, slot: verdict.target, result: verdict.result, versus: true });
  relock(me);
  return { ok: true, result: verdict.result, gain: target.count - before };
}

export function finishVersusFail(game) {
  game.phase = "fail";
  if (!game.vsResult && game.versus?.winner) {
    game.vsResult = {
      winner: game.versus.winner,
      reason: game.versus.resultReason,
      sent: game.versus.sentClears,
      got: game.versus.gotClears,
      clears: game.versus.me.clears,
    };
  }
}

export { blankPairBoard };
