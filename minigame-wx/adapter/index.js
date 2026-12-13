/**
 * Minimal mini-game adapter for WeChat (wx) / Douyin (tt).
 * Provides Image / rAF / localStorage shims expected by the H5 codebase.
 */

const host = (typeof tt !== "undefined" && tt) || (typeof wx !== "undefined" && wx) || null;

function ensureGlobal(name, value) {
  if (typeof globalThis !== "undefined") globalThis[name] = globalThis[name] || value;
  if (typeof GameGlobal !== "undefined") GameGlobal[name] = GameGlobal[name] || value;
}

if (host) {
  const g = typeof GameGlobal !== "undefined" ? GameGlobal : globalThis;

  if (!g.window) g.window = g;
  if (!g.document) {
    g.document = {
      createElement(tag) {
        if (tag === "canvas") return host.createCanvas();
        if (tag === "img" || tag === "image") return host.createImage();
        return { style: {}, appendChild() {}, setAttribute() {} };
      },
      createElementNS(_ns, tag) {
        return this.createElement(tag);
      },
      head: { appendChild() {} },
      body: { appendChild() {}, style: {} },
      getElementById() { return null; },
      querySelector() { return null; },
      querySelectorAll() { return []; },
      addEventListener() {},
      removeEventListener() {},
    };
  }

  if (!g.Image) {
    g.Image = function Image() {
      return host.createImage();
    };
  }

  if (!g.localStorage) {
    g.localStorage = {
      getItem(key) {
        try {
          const value = host.getStorageSync(key);
          return value == null ? null : String(value);
        } catch {
          return null;
        }
      },
      setItem(key, value) {
        try { host.setStorageSync(key, String(value)); } catch { /* ignore */ }
      },
      removeItem(key) {
        try { host.removeStorageSync?.(key); } catch { /* ignore */ }
      },
    };
  }

  if (!g.requestAnimationFrame) {
    g.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 16);
  }
  if (!g.cancelAnimationFrame) {
    g.cancelAnimationFrame = (id) => clearTimeout(id);
  }

  // HTMLAudioElement stub — game audio falls back silently if unsupported.
  if (!g.Audio) {
    g.Audio = function Audio() {
      return {
        play() { return Promise.resolve(); },
        pause() {},
        addEventListener() {},
        removeEventListener() {},
      };
    };
  }

  ensureGlobal("window", g.window);
  ensureGlobal("document", g.document);
}

export default host;
