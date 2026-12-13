/** Runtime helpers for web / WeChat mini-game / Douyin mini-game. */

function api() {
  if (typeof tt !== "undefined" && tt?.getStorageSync) return tt;
  if (typeof wx !== "undefined" && wx?.getStorageSync) return wx;
  return null;
}

export function platformName() {
  if (typeof tt !== "undefined" && tt?.getSystemInfoSync) return "tt";
  if (typeof wx !== "undefined" && wx?.getSystemInfoSync) return "wx";
  return "web";
}

export function isMinigame() {
  return platformName() !== "web";
}

export function storageGet(key) {
  const host = api();
  if (host) {
    try {
      const value = host.getStorageSync(key);
      return value == null || value === "" ? null : String(value);
    } catch {
      return null;
    }
  }
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function storageSet(key, value) {
  const host = api();
  if (host) {
    try {
      host.setStorageSync(key, value);
      return true;
    } catch {
      return false;
    }
  }
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function systemSize() {
  const host = api();
  if (host?.getSystemInfoSync) {
    try {
      const info = host.getSystemInfoSync();
      return {
        width: info.windowWidth || info.screenWidth || 375,
        height: info.windowHeight || info.screenHeight || 667,
        dpr: info.pixelRatio || 2,
      };
    } catch {
      /* fall through */
    }
  }
  return {
    width: Math.min(window.innerWidth || 375, 480),
    height: window.innerHeight || 667,
    dpr: window.devicePixelRatio || 2,
  };
}
