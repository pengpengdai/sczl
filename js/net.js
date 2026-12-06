/** PeerJS invite room for 1v1 versus. */

const PEER_CDN = "https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js";
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

let loading = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing && window.Peer) {
      resolve(window.Peer);
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => resolve(window.Peer);
    script.onerror = () => reject(new Error("无法加载实时通讯库"));
    document.head.appendChild(script);
  });
}

export async function ensurePeer() {
  if (window.Peer) return window.Peer;
  if (!loading) loading = loadScript(PEER_CDN);
  const Peer = await loading;
  if (!Peer) throw new Error("PeerJS 不可用");
  return Peer;
}

export function makeRoomCode(length = 4) {
  let code = "";
  for (let i = 0; i < length; i += 1) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export function roomPeerId(code) {
  return `sczl${String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "")}`;
}

export function normalizeRoomCode(raw) {
  return String(raw || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 6);
}

/**
 * Create a host room. Resolves with { peer, code, send, close }.
 * onMessage(msg), onPeer(status)
 */
export async function hostRoom({ onMessage, onStatus, preferredCode } = {}) {
  const Peer = await ensurePeer();
  const code = preferredCode || makeRoomCode(4);
  const id = roomPeerId(code);
  const peer = new Peer(id);

  let conn = null;
  const api = {
    role: "host",
    code,
    peer,
    send(msg) {
      if (!conn || !conn.open) return false;
      conn.send(msg);
      return true;
    },
    close() {
      try { conn?.close(); } catch { /* ignore */ }
      try { peer.destroy(); } catch { /* ignore */ }
      conn = null;
    },
  };

  peer.on("open", () => onStatus?.("waiting", { code }));
  peer.on("error", (err) => onStatus?.("error", { error: err?.type || err?.message || "连接失败" }));
  peer.on("connection", (connection) => {
    if (conn && conn.open) {
      connection.close();
      return;
    }
    conn = connection;
    wireConn(conn, onMessage, onStatus, "host");
  });

  return api;
}

export async function joinRoom(code, { onMessage, onStatus } = {}) {
  const Peer = await ensurePeer();
  const normalized = normalizeRoomCode(code);
  if (normalized.length < 4) throw new Error("邀请码至少 4 位");
  const hostId = roomPeerId(normalized);
  const peer = new Peer();

  let conn = null;
  const api = {
    role: "guest",
    code: normalized,
    peer,
    send(msg) {
      if (!conn || !conn.open) return false;
      conn.send(msg);
      return true;
    },
    close() {
      try { conn?.close(); } catch { /* ignore */ }
      try { peer.destroy(); } catch { /* ignore */ }
      conn = null;
    },
  };

  peer.on("open", () => {
    onStatus?.("connecting", { code: normalized });
    conn = peer.connect(hostId, { reliable: true });
    wireConn(conn, onMessage, onStatus, "guest");
  });
  peer.on("error", (err) => onStatus?.("error", { error: err?.type || err?.message || "连接失败" }));

  return api;
}

function wireConn(conn, onMessage, onStatus, role) {
  conn.on("open", () => onStatus?.("connected", { role }));
  conn.on("data", (data) => {
    if (!data || typeof data !== "object") return;
    onMessage?.(data);
  });
  conn.on("close", () => onStatus?.("disconnected", { role }));
  conn.on("error", (err) => onStatus?.("error", { error: err?.type || err?.message || "连接异常" }));
}
