const socket = io({ reconnection: true, reconnectionAttempts: Infinity, reconnectionDelay: 500, reconnectionDelayMax: 3000, timeout: 20000 });
const app = document.getElementById("app");
let S = null; // server state
let local = { ranking: [], submitted: {}, drawing: null, dgStrokes: [], dgRound: 0, dgColor: "#111111", dgWidth: 6, guessDraft: "", guessFocus: false };
// Session/token/name are stored redundantly: localStorage AND a cookie.
// iOS evicts localStorage for in-app browsers and unused sites, and each
// browser context (Safari vs in-app) has separate storage — the cookie
// copy gives auto-rejoin a second chance in the same browser. A totally
// different browser still has neither, which is why the join screen also
// has an explicit "Rejoin as host" by room code.
const COOKIE_KEYS = { pg_session: 1, pg_host_token: 1, pg_name: 1, pg_code: 1 };
const cookieGet = (k) => {
  try {
    const m = document.cookie.match(new RegExp("(?:^|; )" + k + "=([^;]*)"));
    return m ? decodeURIComponent(m[1]) : null;
  } catch (e) { return null; }
};
const cookieSet = (k, v) => { try { document.cookie = k + "=" + encodeURIComponent(v) + "; path=/; max-age=" + 30 * 24 * 3600 + "; SameSite=Lax"; } catch (e) {} };
const cookieDel = (k) => { try { document.cookie = k + "=; path=/; max-age=0; SameSite=Lax"; } catch (e) {} };
const lsGet = (k) => {
  try { const v = localStorage.getItem(k); if (v != null) return v; } catch (e) {}
  return COOKIE_KEYS[k] ? cookieGet(k) : null;
};
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} if (COOKIE_KEYS[k]) cookieSet(k, v); };
const lsDel = (k) => { try { localStorage.removeItem(k); } catch (e) {} if (COOKIE_KEYS[k]) cookieDel(k); };
let homeNotice = ""; // persistent message on the join screen (room gone, etc.)
let muted = lsGet("pg_muted") === "1";
// Persistent host token: proves this phone is the host on rejoin,
// even if the name changed. Stored only on this device.
function hostToken() {
  let t = lsGet("pg_host_token");
  if (!t) {
    t = (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
      : "ht-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    lsSet("pg_host_token", t);
  }
  return t;
}
socket.on("hostToken", ({ hostToken: t }) => { if (t) lsSet("pg_host_token", t); });
// Session survives refresh/reconnect/redeploy so we can rejoin automatically.
function saveSession() {
  if (!S) return;
  const me = (S.players || []).find(p => p.id === S.myId);
  const name = (me && me.name) || lsGet("pg_name") || "";
  if (name) lsSet("pg_name", name);
  lsSet("pg_code", S.code);
  lsSet("pg_session", JSON.stringify({ code: S.code, name, isHost: !!S.isHost, isTV: !!S.isTV }));
}
function loadSession() { try { return JSON.parse(lsGet("pg_session") || "null"); } catch (e) { return null; } }
function connBanner(msg) {
  const el = document.getElementById("conn");
  if (!el) return;
  if (msg) { el.textContent = msg; el.style.display = "block"; }
  else el.style.display = "none";
}
let everConnected = false;
socket.on("connect", () => {
  const sess = loadSession();
  if (sess && sess.code) {
    connBanner("Reconnecting to your room…");
    socket.emit("rejoin", { name: sess.name, code: sess.code, isTV: sess.isTV, wasHost: sess.isHost, hostToken: hostToken() });
  } else {
    connBanner(null);
    if (everConnected && S) { S = null; renderHome(); }
  }
  everConnected = true;
});
socket.on("disconnect", () => connBanner("⚠️ Connection lost — reconnecting…"));
socket.on("connect_error", () => connBanner("⚠️ Can't reach the game server — retrying…"));
socket.io.on("reconnect_attempt", () => connBanner("⚠️ Reconnecting…"));
socket.on("roomGone", ({ code } = {}) => {
  lsDel("pg_session"); S = null; document.body.classList.remove("tv"); connBanner(null);
  homeNotice = "Room " + (code || "you were in") + " no longer exists — it ended when the server restarted or redeployed, so it can't be rejoined. Create a new room below and share the new code with everyone.";
  renderHome();
});

// Custom mode icons (Kevin: custom emojis, not generic ones) — detailed SVG
// polished app-icon realism (multi-stop gradients, shadows, specular
// highlights, texture detail), strong silhouettes, readable
// small on dark tiles and white selected tiles. Gradient IDs prefixed per mode.
const MODE_ICONS = {
  funniest: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><linearGradient id="mi-fun-bub" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="0.55" stop-color="#eef4fa"/><stop offset="1" stop-color="#b9c9da"/></linearGradient><radialGradient id="mi-fun-face" cx="0.35" cy="0.28" r="0.9"><stop offset="0" stop-color="#fff6dc"/><stop offset="0.6" stop-color="#f7d3a5"/><stop offset="1" stop-color="#e2a468"/></radialGradient><linearGradient id="mi-fun-mouth" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9a4433"/><stop offset="1" stop-color="#5e2015"/></linearGradient></defs><ellipse cx="12" cy="22" rx="7.5" ry="1.35" fill="#000" opacity=".28"/><path d="M4 2.8h16a2.8 2.8 0 0 1 2.8 2.8v9.2a2.8 2.8 0 0 1-2.8 2.8H9.8L3.6 22v-4.4A2.8 2.8 0 0 1 1.2 14.8V5.6A2.8 2.8 0 0 1 4 2.8z" fill="url(#mi-fun-bub)" stroke="#1a1a1a" stroke-width="1.3" stroke-linejoin="round"/><path d="M2.6 5.4a2 2 0 0 1 2-1.7h14.8" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".9"/><circle cx="12" cy="10.3" r="5.9" fill="url(#mi-fun-face)" stroke="#1a1a1a" stroke-width="1.1"/><ellipse cx="8.2" cy="12.3" rx="1.25" ry=".8" fill="#f0937a" opacity=".65"/><ellipse cx="15.8" cy="12.3" rx="1.25" ry=".8" fill="#f0937a" opacity=".65"/><path d="M7.9 9.1q1.3-1.7 2.7 0M13.4 9.1q1.3-1.7 2.7 0" fill="none" stroke="#1a1a1a" stroke-width="1.5" stroke-linecap="round"/><path d="M8.3 11.5q3.7 3.6 7.4 0q-.4 3.9-3.7 3.9t-3.7-3.9z" fill="url(#mi-fun-mouth)" stroke="#1a1a1a" stroke-width=".9" stroke-linejoin="round"/><path d="M8.9 12q3.1 2.5 6.2 0l-.35 1.25H9.25z" fill="#fff"/><path d="M10.2 14.8q1.8-1.05 3.6 0q-.55 1.15-1.8 1.15t-1.8-1.15z" fill="#e56b7a"/><ellipse cx="7.2" cy="5.2" rx="3.4" ry="1" fill="#fff" opacity=".8" transform="rotate(-13 7.2 5.2)"/></svg>`,
  trivia: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><linearGradient id="mi-tri-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="0.7" stop-color="#e6eef6"/><stop offset="1" stop-color="#bccddd"/></linearGradient><linearGradient id="mi-tri-edge" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9a86"/><stop offset="0.45" stop-color="#e03434"/><stop offset="1" stop-color="#7d1010"/></linearGradient><radialGradient id="mi-tri-q" cx="0.35" cy="0.28" r="0.9"><stop offset="0" stop-color="#42566b"/><stop offset="1" stop-color="#101a26"/></radialGradient></defs><ellipse cx="12" cy="21.8" rx="8.5" ry="1.35" fill="#000" opacity=".28"/><path d="M12 2.4 22.6 21H1.4z" fill="url(#mi-tri-fill)" stroke="url(#mi-tri-edge)" stroke-width="2.5" stroke-linejoin="round"/><path d="M12 5.6 19.4 18.6H4.6z" fill="none" stroke="#d92b2b" stroke-width=".7" opacity=".5" stroke-linejoin="round"/><text x="12" y="18.9" font-size="11.5" font-weight="900" text-anchor="middle" fill="url(#mi-tri-q)" font-family="system-ui,sans-serif">?</text><path d="M7.2 13.5 11 6.8" stroke="#fff" stroke-width="1.7" stroke-linecap="round" opacity=".65"/><circle cx="12" cy="4.6" r=".65" fill="#8b97a5" stroke="#39424c" stroke-width=".5"/><circle cx="3.6" cy="19.6" r=".65" fill="#8b97a5" stroke="#39424c" stroke-width=".5"/><circle cx="20.4" cy="19.6" r=".65" fill="#8b97a5" stroke="#39424c" stroke-width=".5"/></svg>`,
  trivia_sw: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><linearGradient id="mi-sw-hilt" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffffff"/><stop offset="0.3" stop-color="#c7d1dc"/><stop offset="0.52" stop-color="#7c8896"/><stop offset="0.72" stop-color="#454f5a"/><stop offset="1" stop-color="#222a33"/></linearGradient><linearGradient id="mi-sw-blade" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#bfe0ff"/><stop offset="0.5" stop-color="#4da3ff"/><stop offset="1" stop-color="#1d5fc4"/></linearGradient></defs><ellipse cx="7" cy="20.5" rx="5" ry="1.2" fill="#000" opacity=".25"/><line x1="9.3" y1="14.7" x2="20.3" y2="3.7" stroke="#2f6fd0" stroke-width="7.4" stroke-linecap="round" opacity=".22"/><line x1="9.3" y1="14.7" x2="20.3" y2="3.7" stroke="#4da3ff" stroke-width="4.7" stroke-linecap="round" opacity=".55"/><line x1="9.3" y1="14.7" x2="20.3" y2="3.7" stroke="url(#mi-sw-blade)" stroke-width="3.1" stroke-linecap="round"/><line x1="9.3" y1="14.7" x2="20.3" y2="3.7" stroke="#ffffff" stroke-width="1.35" stroke-linecap="round"/><path d="M3.6 20.4 9.3 14.7l3 3-5.7 5.7z" fill="url(#mi-sw-hilt)" stroke="#1a1a1a" stroke-width="1.2" stroke-linejoin="round"/><path d="M5.5 18.5l3 3M7.2 16.8l3 3" stroke="#222a33" stroke-width="1.15"/><path d="M4.6 19.4 9.6 14.4" stroke="#fff" stroke-width=".8" opacity=".8" stroke-linecap="round"/><rect x="8.4" y="12.9" width="3.9" height="1.9" rx=".6" fill="#39424c" stroke="#141a21" stroke-width=".7" transform="rotate(-45 10.35 13.85)"/><circle cx="6" cy="20.8" r=".95" fill="#e03434" stroke="#5e0d0d" stroke-width=".7"/><circle cx="5.7" cy="20.5" r=".32" fill="#ffb3a6"/></svg>`,
  trivia_hp: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><linearGradient id="mi-hp-hat" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9cc8ff"/><stop offset="0.4" stop-color="#3d7edb"/><stop offset="0.75" stop-color="#1d4c8c"/><stop offset="1" stop-color="#102f57"/></linearGradient><linearGradient id="mi-hp-brim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7db8ff"/><stop offset="0.55" stop-color="#2f6fd0"/><stop offset="1" stop-color="#173f78"/></linearGradient><linearGradient id="mi-hp-band" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a5a33"/><stop offset="1" stop-color="#4a2d14"/></linearGradient></defs><ellipse cx="12" cy="21.4" rx="9" ry="1.35" fill="#000" opacity=".28"/><path d="M12.6 1.6q.5 3.8 2.1 6.9 1.8 3.4 3.9 7.8H5.9L8.8 9.2q1.9-4.2 3.8-7.6z" fill="url(#mi-hp-hat)" stroke="#1a1a1a" stroke-width="1.3" stroke-linejoin="round"/><path d="M12 4.6q-1.2 5.6-2.4 11.7M14.6 7.6q1.3 3.8 2.8 8.7M10.2 7q-1 4.4-1.9 9.3" fill="none" stroke="#102f57" stroke-width="1" opacity=".55"/><path d="M11 5.4q-1.4 5-2.7 10.4" fill="none" stroke="#cfe7ff" stroke-width="1" opacity=".7" stroke-linecap="round"/><path d="M6.5 12.9h11.6l.5 3.4H5.9z" fill="url(#mi-hp-band)" stroke="#1a1a1a" stroke-width=".9" stroke-linejoin="round"/><rect x="10.7" y="13.2" width="2.7" height="2.5" rx=".4" fill="none" stroke="#e8edf2" stroke-width=".9"/><circle cx="9.2" cy="10.4" r=".7" fill="#fff"/><path d="M15 10.6l.4 1 1 .4-1 .4-.4 1-.4-1-1-.4 1-.4z" fill="#fff"/><ellipse cx="12" cy="18.2" rx="10" ry="3.1" fill="url(#mi-hp-brim)" stroke="#1a1a1a" stroke-width="1.3"/><ellipse cx="12" cy="17.7" rx="6.4" ry="1.7" fill="#102f57" opacity=".45"/><ellipse cx="8.6" cy="17.2" rx="4.4" ry=".95" fill="#cfe7ff" opacity=".65"/><path d="M20.4 2.2l.65 1.75 1.75.65-1.75.65L20.4 7l-.65-1.75L18 4.6l1.75-.65z" fill="#fff" stroke="#1a1a1a" stroke-width=".8" stroke-linejoin="round"/></svg>`,
  trivia_shit: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><radialGradient id="mi-shit-body" cx="0.36" cy="0.24" r="0.9"><stop offset="0" stop-color="#dca76a"/><stop offset="0.45" stop-color="#9a6535"/><stop offset="0.8" stop-color="#6e4520"/><stop offset="1" stop-color="#452a10"/></radialGradient><linearGradient id="mi-shit-shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#00000000"/><stop offset="1" stop-color="#2a1806"/></linearGradient></defs><ellipse cx="12" cy="21.4" rx="8.5" ry="1.35" fill="#000" opacity=".28"/><path d="M12 2.2q4.2 2.8 2.3 6.3 5.1.4 5.8 4.4 3.4.9 3.1 4.2-.5 4-5.8 4H6.6Q1.3 21.1.8 17.1q-.3-3.3 3.1-4.2.7-4 5.8-4.4Q7.8 5 12 2.2z" fill="url(#mi-shit-body)" stroke="#1a1a1a" stroke-width="1.3" stroke-linejoin="round"/><path d="M4.6 13.2q7.4 2.8 14.8 0M6.9 9.2q5.1 2 10.2 0M9.9 5.6q2.1 1.2 4.2 0" fill="none" stroke="#452a10" stroke-width="1.15" opacity=".75"/><path d="M5.2 12.2q6.8 2.4 13.6 0M7.6 8.3q4.4 1.7 8.8 0" fill="none" stroke="#e8bc82" stroke-width=".8" opacity=".8"/><ellipse cx="8.4" cy="7.6" rx="2.1" ry=".95" fill="#fbe3bb" opacity=".55" transform="rotate(-24 8.4 7.6)"/><ellipse cx="16.8" cy="16.8" rx="3.4" ry="2.2" fill="#2a1806" opacity=".28"/><circle cx="8.9" cy="15.8" r="1.25" fill="#fff"/><circle cx="15.1" cy="15.8" r="1.25" fill="#fff"/><circle cx="9.15" cy="16" r=".55" fill="#141414"/><circle cx="15.35" cy="16" r=".55" fill="#141414"/><circle cx="8.7" cy="15.4" r=".3" fill="#fff"/><circle cx="14.9" cy="15.4" r=".3" fill="#fff"/><path d="M9.5 18.4q2.5 1.7 5 0" fill="none" stroke="#fff" stroke-width="1.45" stroke-linecap="round"/></svg>`,
  faker: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><linearGradient id="mi-fak-mask" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="0.6" stop-color="#e2eaf2"/><stop offset="1" stop-color="#a9bccd"/></linearGradient><radialGradient id="mi-fak-glass" cx="0.32" cy="0.26" r="0.9"><stop offset="0" stop-color="#ffffff"/><stop offset="0.45" stop-color="#cfe7ff"/><stop offset="1" stop-color="#6ea8e8"/></radialGradient><linearGradient id="mi-fak-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8fc2f2"/><stop offset="0.5" stop-color="#2f6fd0"/><stop offset="1" stop-color="#102f57"/></linearGradient></defs><ellipse cx="11" cy="20.6" rx="8" ry="1.35" fill="#000" opacity=".28"/><path d="M2.4 5.2q9.6-3.5 19.2 0 .1 7.8-5.1 10.8Q12 18.4 7.5 16Q2.3 13 2.4 5.2z" fill="url(#mi-fak-mask)" stroke="#1a1a1a" stroke-width="1.3" stroke-linejoin="round"/><path d="M12 3.4v14.4q5.1-2.5 5.5-12.2z" fill="#7d93ab" opacity=".35"/><ellipse cx="7" cy="6.4" rx="3.6" ry="1.1" fill="#fff" opacity=".9" transform="rotate(-8 7 6.4)"/><ellipse cx="7.7" cy="10" rx="2.45" ry="1.65" fill="#101a26"/><ellipse cx="16.3" cy="10" rx="2.45" ry="1.65" fill="#101a26"/><ellipse cx="7.7" cy="9.7" rx="1.9" ry="1.15" fill="#2c4258"/><ellipse cx="16.3" cy="9.7" rx="1.9" ry="1.15" fill="#2c4258"/><path d="M5 7.4q2.7-1.35 5.4 0M13.6 7.4q2.7-1.35 5.4 0" fill="none" stroke="#1a1a1a" stroke-width="1.15" stroke-linecap="round"/><circle cx="16.7" cy="16.7" r="4.7" fill="#dff1ff" fill-opacity=".18" stroke="url(#mi-fak-rim)" stroke-width="2.1"/><path d="M13.9 14.3a3.6 3.6 0 0 1 2.5-1.7" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/><circle cx="18.2" cy="18.4" r=".7" fill="#fff" opacity=".7"/><line x1="20.1" y1="20.1" x2="22.9" y2="22.9" stroke="#1a1a1a" stroke-width="2.9" stroke-linecap="round"/><line x1="20.4" y1="19.8" x2="22.6" y2="22" stroke="#8b97a5" stroke-width="1.05" stroke-linecap="round"/></svg>`,
  drawing: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><radialGradient id="mi-drw-pal" cx="0.4" cy="0.3" r="0.9"><stop offset="0" stop-color="#f6cf9a"/><stop offset="0.55" stop-color="#e0aa6e"/><stop offset="0.85" stop-color="#b57e42"/><stop offset="1" stop-color="#7d5326"/></radialGradient></defs><ellipse cx="11.5" cy="21.6" rx="8.5" ry="1.35" fill="#000" opacity=".28"/><path d="M12 2.4a9.6 9.6 0 1 0 0 19.2q-2.8 0-2.8-2.8t2.3-2.8q2 0 2.8-1.7.6-1.4 2.4-1.4h2.4a3.3 3.3 0 0 0 3.3-3.3Q22.4 2.4 12 2.4z" fill="url(#mi-drw-pal)" stroke="#1a1a1a" stroke-width="1.3" stroke-linejoin="round"/><path d="M4.6 8.6q4.4 2.2 9.8 1.1M4 13.4q3.8 1.8 7.8.9M6 18.6q3 1.2 6.2.6" fill="none" stroke="#7d5326" stroke-width=".8" opacity=".6"/><path d="M5 7.8q4.2 2 9.4 1" fill="none" stroke="#fbe3bb" stroke-width=".7" opacity=".8"/><circle cx="7.3" cy="8.7" r="2.05" fill="#e03434" stroke="#7d1010" stroke-width=".9"/><path d="M5.865 9.622499999999999q1.4349999999999998 1.1275 2.8699999999999997 0" fill="none" stroke="#7d1010" stroke-width=".7" opacity=".6"/><ellipse cx="6.5825" cy="7.879999999999999" rx="0.8609999999999999" ry="0.5329999999999999" fill="#ff9a8a" transform="rotate(-25 7.3 8.7)"/><circle cx="12" cy="6.3" r="2.05" fill="#2f6fd0" stroke="#102f57" stroke-width=".9"/><path d="M10.565 7.2225q1.4349999999999998 1.1275 2.8699999999999997 0" fill="none" stroke="#102f57" stroke-width=".7" opacity=".6"/><ellipse cx="11.2825" cy="5.4799999999999995" rx="0.8609999999999999" ry="0.5329999999999999" fill="#9cc8ff" transform="rotate(-25 12 6.3)"/><circle cx="16.7" cy="9.1" r="2.05" fill="#2fae5f" stroke="#145c2e" stroke-width=".9"/><path d="M15.264999999999999 10.022499999999999q1.4349999999999998 1.1275 2.8699999999999997 0" fill="none" stroke="#145c2e" stroke-width=".7" opacity=".6"/><ellipse cx="15.9825" cy="8.28" rx="0.8609999999999999" ry="0.5329999999999999" fill="#9fe8bb" transform="rotate(-25 16.7 9.1)"/><circle cx="7.6" cy="14.4" r="1.8" fill="#eef2f6" stroke="#8b97a5" stroke-width=".9"/><path d="M6.34 15.21q1.26 0.9900000000000001 2.52 0" fill="none" stroke="#8b97a5" stroke-width=".7" opacity=".6"/><ellipse cx="6.97" cy="13.68" rx="0.756" ry="0.468" fill="#ffffff" transform="rotate(-25 7.6 14.4)"/><circle cx="16.9" cy="17.8" r="1.6" fill="#5b3a1e" stroke="#1a1a1a" stroke-width="1"/><circle cx="16.9" cy="17.8" r="1.05" fill="#2a1806"/><path d="M14.8 20.6 20.8 14.6" stroke="#7a4a26" stroke-width="1.9" stroke-linecap="round"/><path d="M20.8 14.6l1.7-1.7-1.2-1.2-1.7 1.7z" fill="#cfd6dd" stroke="#39424c" stroke-width=".7"/><path d="M22.5 12.9q1.3-1.8.4-3-1.6.3-2.8 1.8z" fill="#e03434" stroke="#7d1010" stroke-width=".7" stroke-linejoin="round"/></svg>`,
  drawguess: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><linearGradient id="mi-dg-body" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9cc8ff"/><stop offset="0.35" stop-color="#3d7edb"/><stop offset="0.7" stop-color="#1d4c8c"/><stop offset="1" stop-color="#0d2748"/></linearGradient><linearGradient id="mi-dg-eraser" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc9d4"/><stop offset="1" stop-color="#d94f68"/></linearGradient><linearGradient id="mi-dg-ferrule" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="0.5" stop-color="#aeb9c4"/><stop offset="1" stop-color="#5c6773"/></linearGradient></defs><ellipse cx="10" cy="21.8" rx="7" ry="1.35" fill="#000" opacity=".28"/><path d="M3.4 20.6l1.2-4.8L16.4 4a2.45 2.45 0 0 1 3.5 3.5L8.2 19.3z" fill="url(#mi-dg-body)" stroke="#1a1a1a" stroke-width="1.3" stroke-linejoin="round"/><path d="M6.3 14.2 17.9 2.6" stroke="#cfe7ff" stroke-width="1.15" opacity=".85" stroke-linecap="round"/><path d="M8.9 16.5 20.4 5" stroke="#0d2748" stroke-width=".9" opacity=".7"/><path d="M15.5 3.1l2.7-1.2a2.45 2.45 0 0 1 3.5 3.5l-1.2 2.7z" fill="url(#mi-dg-eraser)" stroke="#1a1a1a" stroke-width="1.1" stroke-linejoin="round"/><path d="M16.6 2.6l4.9 4.9M15.5 3.1l5 5-1.5 1.5-5-5z" fill="url(#mi-dg-ferrule)" stroke="#39424c" stroke-width=".8"/><path d="M3.4 20.6l1.2-4.8 3.6 3.5z" fill="#f2c79b" stroke="#1a1a1a" stroke-width="1.1" stroke-linejoin="round"/><path d="M4.7 17.2l2.2 2.2M3.4 20.6l1.9-1.9 1.2 1.2z" fill="#222"/><text x="18.7" y="22.2" font-size="11" font-weight="900" text-anchor="middle" fill="#e03434" stroke="#ffffff" stroke-width=".8" font-family="system-ui,sans-serif">?</text></svg>`,
  house: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><linearGradient id="mi-hou-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="0.7" stop-color="#dde6ef"/><stop offset="1" stop-color="#a9bccd"/></linearGradient><linearGradient id="mi-hou-roof" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9a86"/><stop offset="0.5" stop-color="#d92b2b"/><stop offset="1" stop-color="#7d1010"/></linearGradient><linearGradient id="mi-hou-door" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#a8743c"/><stop offset="1" stop-color="#5b3a1e"/></linearGradient><linearGradient id="mi-hou-win" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dff1ff"/><stop offset="1" stop-color="#6ea8e8"/></linearGradient></defs><ellipse cx="12" cy="21.6" rx="9" ry="1.35" fill="#000" opacity=".28"/><rect x="16.1" y="4.2" width="2.7" height="4" fill="#8a5a33" stroke="#1a1a1a" stroke-width=".95"/><rect x="15.8" y="3.8" width="3.3" height=".9" fill="#5b3a1e" stroke="#1a1a1a" stroke-width=".7"/><path d="M4.8 10.6V20.4h14.4v-9.8z" fill="url(#mi-hou-wall)" stroke="#1a1a1a" stroke-width="1.3" stroke-linejoin="round"/><path d="M4.8 13h14.4M4.8 15.6h14.4M4.8 18.2h14.4" stroke="#a9bccd" stroke-width=".65" opacity=".8"/><path d="M12 2.2 22.8 11h-3.2L12 5.1 4.4 11H1.2z" fill="url(#mi-hou-roof)" stroke="#1a1a1a" stroke-width="1.25" stroke-linejoin="round"/><path d="M5.8 9.6h12.4M7.8 7.5h8.4M9.9 5.6h4.2" stroke="#7d1010" stroke-width=".8" opacity=".65"/><path d="M6.6 8.8 10.8 5M17.4 8.8 13.2 5" stroke="#ffb3a6" stroke-width=".8" opacity=".8"/><rect x="10" y="14" width="4" height="6.4" rx=".5" fill="url(#mi-hou-door)" stroke="#1a1a1a" stroke-width="1.05"/><rect x="10.65" y="14.7" width="2.7" height="2" fill="none" stroke="#3d2612" stroke-width=".65"/><circle cx="13.35" cy="17.5" r=".48" fill="#f2c79b" stroke="#3d2612" stroke-width=".5"/><rect x="6.2" y="12.3" width="3" height="3" fill="url(#mi-hou-win)" stroke="#1a1a1a" stroke-width=".95"/><rect x="14.8" y="12.3" width="3" height="3" fill="url(#mi-hou-win)" stroke="#1a1a1a" stroke-width=".95"/><path d="M7.7 12.3v3M6.2 13.8h3M16.3 12.3v3M14.8 13.8h3" stroke="#1a1a1a" stroke-width=".65"/><ellipse cx="5.2" cy="20" rx="2.3" ry="1.35" fill="#2fae5f" stroke="#145c2e" stroke-width=".8"/><ellipse cx="18.8" cy="20" rx="2.3" ry="1.35" fill="#2fae5f" stroke="#145c2e" stroke-width=".8"/><ellipse cx="4.6" cy="19.6" rx="1" ry=".55" fill="#9fe8bb" opacity=".8"/><ellipse cx="18.2" cy="19.6" rx="1" ry=".55" fill="#9fe8bb" opacity=".8"/></svg>`,
  mostlikely: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><radialGradient id="mi-ml-out" cx="0.34" cy="0.26" r="0.9"><stop offset="0" stop-color="#ffffff"/><stop offset="0.75" stop-color="#e6eef6"/><stop offset="1" stop-color="#a9bccd"/></radialGradient><radialGradient id="mi-ml-red" cx="0.36" cy="0.28" r="0.9"><stop offset="0" stop-color="#ff9a86"/><stop offset="0.55" stop-color="#e03434"/><stop offset="1" stop-color="#8f1414"/></radialGradient><linearGradient id="mi-ml-shaft" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#e8bc82"/><stop offset="1" stop-color="#7a4a26"/></linearGradient></defs><ellipse cx="10.6" cy="21.8" rx="8" ry="1.35" fill="#000" opacity=".28"/><circle cx="10.6" cy="13.4" r="9" fill="url(#mi-ml-out)" stroke="#1a1a1a" stroke-width="1.3"/><circle cx="10.6" cy="13.4" r="6" fill="url(#mi-ml-red)"/><circle cx="10.6" cy="13.4" r="2.9" fill="url(#mi-ml-out)" stroke="#1a1a1a" stroke-width=".75"/><circle cx="10.6" cy="13.4" r="1.05" fill="#e03434"/><path d="M4.2 9.4a8.6 8.6 0 0 1 5-4.2" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" opacity=".8"/><path d="M10.6 13.4 19.8 4.2" stroke="url(#mi-ml-shaft)" stroke-width="2.15" stroke-linecap="round"/><path d="M11.4 12.9 19.4 4.9" stroke="#fbe3bb" stroke-width=".75" stroke-linecap="round"/><path d="M21 2.4l-5.4.8 4 4z" fill="#3d7edb" stroke="#1a1a1a" stroke-width="1.05" stroke-linejoin="round"/><path d="M21 2.4l-2.4 3.3 3.3.9z" fill="#173f78"/><path d="M17.2 5.4l-2.2.4 1.6 1.6z" fill="#8fc2f2"/></svg>`,
  restaurant: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><linearGradient id="mi-res-bun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbe3bb"/><stop offset="0.45" stop-color="#eec084"/><stop offset="0.8" stop-color="#c98d54"/><stop offset="1" stop-color="#96632e"/></linearGradient><linearGradient id="mi-res-patty" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a8743c"/><stop offset="0.6" stop-color="#6e4520"/><stop offset="1" stop-color="#3d2612"/></linearGradient><linearGradient id="mi-res-let" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fe3a3"/><stop offset="0.6" stop-color="#2fae5f"/><stop offset="1" stop-color="#145c2e"/></linearGradient><linearGradient id="mi-res-cheese" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6dc"/><stop offset="1" stop-color="#e8d9ae"/></linearGradient></defs><ellipse cx="12" cy="22.2" rx="9" ry="1.35" fill="#000" opacity=".28"/><path d="M3.6 10.8a8.4 6.7 0 0 1 16.8 0z" fill="url(#mi-res-bun)" stroke="#1a1a1a" stroke-width="1.3" stroke-linejoin="round"/><ellipse cx="8.2" cy="6.2" rx="3.8" ry="1.45" fill="#fff" opacity=".55" transform="rotate(-16 8.2 6.2)"/><circle cx="6.4" cy="8.6" r=".55" fill="#b57e42" opacity=".7"/><circle cx="17.8" cy="8.8" r=".6" fill="#b57e42" opacity=".7"/><circle cx="12.6" cy="5.2" r=".5" fill="#b57e42" opacity=".6"/><ellipse cx="7.4" cy="7.7" rx="1.08" ry=".56" fill="#fff3d6" stroke="#a8743c" stroke-width=".45" transform="rotate(-25 7.4 7.7)"/><ellipse cx="10.5" cy="6.3" rx="1.08" ry=".56" fill="#fff3d6" stroke="#a8743c" stroke-width=".45" transform="rotate(15 10.5 6.3)"/><ellipse cx="13.9" cy="6.4" rx="1.08" ry=".56" fill="#fff3d6" stroke="#a8743c" stroke-width=".45" transform="rotate(-10 13.9 6.4)"/><ellipse cx="16.7" cy="7.9" rx="1.08" ry=".56" fill="#fff3d6" stroke="#a8743c" stroke-width=".45" transform="rotate(30 16.7 7.9)"/><ellipse cx="9" cy="9.4" rx="1.08" ry=".56" fill="#fff3d6" stroke="#a8743c" stroke-width=".45" transform="rotate(40 9 9.4)"/><ellipse cx="15.1" cy="9.5" rx="1.08" ry=".56" fill="#fff3d6" stroke="#a8743c" stroke-width=".45" transform="rotate(-35 15.1 9.5)"/><ellipse cx="12.2" cy="8.3" rx="1.08" ry=".56" fill="#fff3d6" stroke="#a8743c" stroke-width=".45" transform="rotate(5 12.2 8.3)"/><path d="M2.5 12.5q2.4 2.6 4.8.7t4.7.7 4.7-.7 4.8.7v2.1q-2.4 2-4.8.4t-4.7-.4-4.7.4-4.8-.4z" fill="url(#mi-res-let)" stroke="#1a1a1a" stroke-width="1.05" stroke-linejoin="round"/><path d="M4.3 13.8q2.2-1.5 4.5 0t4.5 0 4.5 0" fill="none" stroke="#0f4524" stroke-width=".8" opacity=".75"/><path d="M4.8 15h14.4l-2.4 2.7-2.5-1.9-2.5 2.6-2.5-2.6-2.5 1.9z" fill="url(#mi-res-cheese)" stroke="#1a1a1a" stroke-width=".9" stroke-linejoin="round"/><rect x="3.1" y="16.7" width="17.8" height="3.2" rx="1.6" fill="url(#mi-res-patty)" stroke="#1a1a1a" stroke-width="1.15"/><circle cx="6.8" cy="18.3" r=".48" fill="#2a1806"/><circle cx="11.8" cy="18.6" r=".48" fill="#2a1806"/><circle cx="16.9" cy="18.3" r=".48" fill="#2a1806"/><circle cx="9.3" cy="17.7" r=".35" fill="#e8bc82"/><circle cx="14.6" cy="17.7" r=".35" fill="#e8bc82"/><path d="M3.6 20.6h16.8a8.4 3.2 0 0 1-16.8 0z" fill="url(#mi-res-bun)" stroke="#1a1a1a" stroke-width="1.25" stroke-linejoin="round"/><ellipse cx="8.6" cy="21.1" rx="3.4" ry=".75" fill="#fff" opacity=".4"/></svg>`,
  brand: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><linearGradient id="mi-br-red" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffb3a6"/><stop offset="0.28" stop-color="#e03434"/><stop offset="0.62" stop-color="#a81a1a"/><stop offset="0.85" stop-color="#7d1010"/><stop offset="1" stop-color="#4d0808"/></linearGradient><linearGradient id="mi-br-blue" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#bfe0ff"/><stop offset="0.28" stop-color="#3d7edb"/><stop offset="0.62" stop-color="#1d4c8c"/><stop offset="0.85" stop-color="#102f57"/><stop offset="1" stop-color="#081c36"/></linearGradient><linearGradient id="mi-br-top" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffffff"/><stop offset="0.45" stop-color="#d8e2ec"/><stop offset="0.75" stop-color="#9fb2c4"/><stop offset="1" stop-color="#5c6773"/></linearGradient></defs><ellipse cx="12" cy="22" rx="9.5" ry="1.35" fill="#000" opacity=".28"/><rect x="2.5" y="5.6" width="7.9" height="15.8" rx="1.6" fill="url(#mi-br-red)" stroke="#1a1a1a" stroke-width="1.3"/><ellipse cx="6.45" cy="5.6" rx="3.95" ry="1.5" fill="url(#mi-br-top)" stroke="#1a1a1a" stroke-width="1.05"/><ellipse cx="6.45" cy="5.6" rx="2.3" ry=".82" fill="none" stroke="#6d7885" stroke-width=".8"/><ellipse cx="6.45" cy="5.45" rx="1.05" ry=".42" fill="#8b97a5"/><circle cx="6.45" cy="5.45" r=".34" fill="#39424c"/><rect x="3.55" y="7.2" width="1.45" height="13.2" rx=".72" fill="#fff" opacity=".55"/><rect x="8.65" y="7.2" width=".8" height="13.2" rx=".4" fill="#000" opacity=".22"/><path d="M2.5 12q3.95 2.6 7.9 0v3.4q-3.95 2.6-7.9 0z" fill="#fff" opacity=".96"/><path d="M2.5 12q3.95 2.6 7.9 0" fill="none" stroke="#d92b2b" stroke-width="1.05"/><circle cx="6.45" cy="14.05" r="1.2" fill="#d92b2b"/><ellipse cx="6.05" cy="13.65" rx=".42" ry=".28" fill="#fff" opacity=".85"/><circle cx="4.5" cy="9.6" r=".42" fill="#dff1ff" opacity=".9"/><circle cx="8.4" cy="10.4" r=".34" fill="#dff1ff" opacity=".85"/><circle cx="5.1" cy="18.6" r=".38" fill="#dff1ff" opacity=".8"/><circle cx="8.7" cy="19.4" r=".3" fill="#dff1ff" opacity=".8"/><path d="M4.5 10v1.5M8.4 10.7v1.2" stroke="#dff1ff" stroke-width=".55" opacity=".7" stroke-linecap="round"/><rect x="13.6" y="5.6" width="7.9" height="15.8" rx="1.6" fill="url(#mi-br-blue)" stroke="#1a1a1a" stroke-width="1.3"/><ellipse cx="17.55" cy="5.6" rx="3.95" ry="1.5" fill="url(#mi-br-top)" stroke="#1a1a1a" stroke-width="1.05"/><ellipse cx="17.55" cy="5.6" rx="2.3" ry=".82" fill="none" stroke="#6d7885" stroke-width=".8"/><ellipse cx="17.55" cy="5.45" rx="1.05" ry=".42" fill="#8b97a5"/><circle cx="17.55" cy="5.45" r=".34" fill="#39424c"/><rect x="14.65" y="7.2" width="1.45" height="13.2" rx=".72" fill="#fff" opacity=".55"/><rect x="19.75" y="7.2" width=".8" height="13.2" rx=".4" fill="#000" opacity=".22"/><path d="M13.6 12q3.95 2.6 7.9 0v3.4q-3.95 2.6-7.9 0z" fill="#fff" opacity=".96"/><path d="M13.6 12q3.95 2.6 7.9 0" fill="none" stroke="#2f6fd0" stroke-width="1.05"/><circle cx="17.55" cy="14.05" r="1.2" fill="#2f6fd0"/><ellipse cx="17.15" cy="13.65" rx=".42" ry=".28" fill="#fff" opacity=".85"/><circle cx="15.6" cy="9.6" r=".42" fill="#dff1ff" opacity=".9"/><circle cx="19.5" cy="10.4" r=".34" fill="#dff1ff" opacity=".85"/><circle cx="16.2" cy="18.6" r=".38" fill="#dff1ff" opacity=".8"/><circle cx="19.8" cy="19.4" r=".3" fill="#dff1ff" opacity=".8"/><path d="M15.6 10v1.5M19.5 10.7v1.2" stroke="#dff1ff" stroke-width=".55" opacity=".7" stroke-linecap="round"/></svg>`,
  wyr: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><linearGradient id="mi-wyr-red" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffb3a6"/><stop offset="0.5" stop-color="#e03434"/><stop offset="1" stop-color="#7d1010"/></linearGradient><linearGradient id="mi-wyr-blue" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe0ff"/><stop offset="0.5" stop-color="#2f6fd0"/><stop offset="1" stop-color="#102f57"/></linearGradient><linearGradient id="mi-wyr-post" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e8edf2"/><stop offset="0.5" stop-color="#8b97a5"/><stop offset="1" stop-color="#39424c"/></linearGradient></defs><ellipse cx="12" cy="22.2" rx="6" ry="1.35" fill="#000" opacity=".28"/><rect x="10.7" y="14.6" width="2.6" height="7" rx="1.1" fill="url(#mi-wyr-post)" stroke="#222a33" stroke-width=".9"/><path d="M12 15.6Q12 8 5 6.1" fill="none" stroke="#7d1010" stroke-width="4.1" stroke-linecap="round"/><path d="M12 15.6q0-7.6 7-9.5" fill="none" stroke="#102f57" stroke-width="4.1" stroke-linecap="round"/><path d="M12 15.6Q12 8 5 6.1" fill="none" stroke="url(#mi-wyr-red)" stroke-width="3.1" stroke-linecap="round"/><path d="M12 15.6q0-7.6 7-9.5" fill="none" stroke="url(#mi-wyr-blue)" stroke-width="3.1" stroke-linecap="round"/><path d="M11.2 14.7Q11 8.7 5.4 6.8M12.8 14.7q.2-6 5.8-7.9" fill="none" stroke="#fff" stroke-width=".95" opacity=".7" stroke-linecap="round"/><path d="M1.9 2.9 6.3 3.5 5.4 8z" fill="url(#mi-wyr-red)" stroke="#1a1a1a" stroke-width="1.05" stroke-linejoin="round"/><path d="M22.1 2.9 17.7 3.5l.9 4.5z" fill="url(#mi-wyr-blue)" stroke="#1a1a1a" stroke-width="1.05" stroke-linejoin="round"/><path d="M3 3.6l2.6.4M21 3.6l-2.6.4" stroke="#fff" stroke-width=".8" opacity=".8" stroke-linecap="round"/><circle cx="12" cy="15.6" r="1.65" fill="#e8edf2" stroke="#1a1a1a" stroke-width="1"/><circle cx="11.5" cy="15.1" r=".5" fill="#fff"/></svg>`,
  story: "__DRUMSTICK__",
  redflags: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><linearGradient id="mi-rf-flag" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffb3a6"/><stop offset="0.32" stop-color="#e03434"/><stop offset="0.58" stop-color="#b81c1c"/><stop offset="0.8" stop-color="#d92b2b"/><stop offset="1" stop-color="#7d1010"/></linearGradient><linearGradient id="mi-rf-pole" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffffff"/><stop offset="0.45" stop-color="#aeb9c4"/><stop offset="1" stop-color="#454f5a"/></linearGradient><radialGradient id="mi-rf-ball" cx="0.32" cy="0.28" r="0.9"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#7c8896"/></radialGradient></defs><ellipse cx="8" cy="22.2" rx="6" ry="1.35" fill="#000" opacity=".28"/><rect x="4.7" y="2.6" width="2.3" height="19.2" rx="1.1" fill="url(#mi-rf-pole)" stroke="#1a1a1a" stroke-width="1.05"/><rect x="5.25" y="3.4" width=".65" height="17.6" rx=".32" fill="#fff" opacity=".75"/><circle cx="5.85" cy="2.3" r="1.5" fill="url(#mi-rf-ball)" stroke="#1a1a1a" stroke-width=".95"/><path d="M7 3.2q5-2.3 10.2-.2l3.6.75q-1.7 1.8-1.7 3.7t1.7 3.7l-3.6.75Q12 10.1 7 11.6z" fill="url(#mi-rf-flag)" stroke="#1a1a1a" stroke-width="1.3" stroke-linejoin="round"/><path d="M10.7 2.9q-.8 4.1 0 8.2M14.8 3q-.8 4 0 8M18.2 3.6q-.6 3.5 0 7" fill="none" stroke="#7d1010" stroke-width="1.05" opacity=".6"/><path d="M8.2 4.1q4.2-1.7 8.6-.3M8.2 10.2q4.2-1.2 8.6-.2" fill="none" stroke="#ffb3a6" stroke-width="1.05" opacity=".85" stroke-linecap="round"/><ellipse cx="19.6" cy="21.4" rx="2.6" ry="1" fill="#000" opacity=".18"/></svg>`,
  knowme: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><radialGradient id="mi-km-heart" cx="0.33" cy="0.24" r="0.9"><stop offset="0" stop-color="#ffb3a6"/><stop offset="0.32" stop-color="#f0564a"/><stop offset="0.68" stop-color="#c41f1f"/><stop offset="1" stop-color="#6e0f0f"/></radialGradient><radialGradient id="mi-km-glow" cx="0.5" cy="0.45" r="0.55"><stop offset="0" stop-color="#ff8a7a"/><stop offset="1" stop-color="#ff8a7a00"/></radialGradient></defs><ellipse cx="12" cy="21.6" rx="7.5" ry="1.35" fill="#000" opacity=".28"/><path d="M12 21.2S2.8 15.4 2.8 9.1A4.95 4.95 0 0 1 12 5.4a4.95 4.95 0 0 1 9.2 3.7C21.2 15.4 12 21.2 12 21.2z" fill="url(#mi-km-heart)" stroke="#1a1a1a" stroke-width="1.3" stroke-linejoin="round"/><path d="M4.6 10.6q.7 4.6 5.4 7.9" fill="none" stroke="#ffb3a6" stroke-width="1.1" opacity=".65" stroke-linecap="round"/><ellipse cx="7.5" cy="8.1" rx="2.7" ry="1.55" fill="#fff" opacity=".7" transform="rotate(-28 7.5 8.1)"/><ellipse cx="16.9" cy="15.6" rx="2.6" ry="3.4" fill="#4d0808" opacity=".3" transform="rotate(-24 16.9 15.6)"/><text x="12" y="15.1" font-size="10" font-weight="900" text-anchor="middle" fill="#ffffff" stroke="#7d1010" stroke-width=".45" font-family="system-ui,sans-serif">?</text></svg>`,
};
const HOW = {
  funniest: "Funniest Answer. Everyone gets the same prompt. Write the funniest answer you can. Then vote for your favorite. You can't vote for your own. A hundred points per vote, double in the final round.",
  trivia: "Trivia Danger. Answer fast, faster means more points. Get it wrong and you face a brutal death question. Answer it correctly to live — get it wrong and you become a ghost. Ghosts keep playing and can still win.",
  trivia_sw: "Star Wars Trivia. All Star Wars questions. Answer fast for more points. Wrong answers face a brutal death question — answer it correctly to live, get it wrong and you become a ghost. Ghosts keep playing and can still win.",
  trivia_hp: "Harry Potter Trivia. All Harry Potter questions. Answer fast for more points. Wrong answers face a brutal death question — answer it correctly to live, get it wrong and you become a ghost. Ghosts keep playing and can still win.",
  trivia_shit: "Know You're Shit. Questions a good person would know. Get one wrong and you get shamed, then face a brutal death question. Die and you get extra shamed. Ghosts keep playing and can still win, but everyone will remember.",
  faker: "Spot the Faker. Everyone gets a prompt except one faker, who only sees the category. Answer, then accuse who you think is faking. If caught, the faker can steal the win by guessing the real prompt.",
  drawing: "Drawing Battle. Draw the prompt on your phone. Then caption somebody else's drawing. Designs battle head to head. Vote for the best shirt. Last design standing is champion.",
  drawguess: "Draw and Guess. The drawer secretly picks one of three things nobody else can see, then draws it. Everyone else watches, then gets a timed race to type what it is. You get blanks showing how many letters, with one letter revealed in its spot. Faster correct guesses score more, and the drawer scores for every person who gets it. Everyone draws once.",
  house: "House Vote. Three houses. Rank them first to third, best to worst, like you actually have to live there. Closest to the group consensus wins best taste.",
  mostlikely: "Most Likely. Read the prompt and vote for the player it fits best. Yes, you can vote for yourself. The majority pick scores.",
  restaurant: "HUNGRY 4. Three familiar places. Tap the best one first, then the worst one. Closest to the group consensus wins best taste.",
  brand: "Brand Battle. Three brands of the same food. Tap the best one first, then the worst one. Closest to the group consensus wins best taste.",
  wyr: "Would You Rather. Two options, both rough. Pick one. Majority scores, a lone wolf scores triple, unanimous gets a bonus.",
  redflags: "Red Flags. Two kinds of questions: judge a trait red flag or green flag, or pick which of two obvious red flags you would rather deal with. With three or more players, matching the group scores points, and whoever answered least like everyone else at the end is named the red flag. With two players, no score, just reveal your answers and argue about them as long as you want.",
  knowme: "Prove how well you know each other. One player answers a question about themselves first, in secret. Everyone else guesses what they picked. Right guesses score. Wrong guesses cost one of your four hearts. Lose all four and you are a ghost, still playing but dead. Ten questions per person: seven multiple choice, then three fill-in-the-blank questions where everyone else submits an answer and the subject judges: one on one, good or bad answer; in a group, the subject ranks them best to worst and points follow the ranking. Die early and you are a bad friend. Survive to the end and you are the best friend. One on one, the winner is simply the better friend and the loser is a bad friend.",
  story: "Story Survival. First, hear the introduction — the clues you need are in the story. Then pick how to survive each scenario: three options, and the right answer is hidden in those clues. Everyone starts with three drumsticks. A wrong answer breaks a drumstick, a fatal answer breaks them all, and lose all three and you are dead. In teams mode, pick Team 1 or Team 2 during the introduction — each team votes together and shares its own three drumsticks. More than one survivor means more than one winner.",
};
function speak(text) {
  if (muted || !window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text); u.rate = 1.02; speechSynthesis.speak(u);
}
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const scrollTop = () => requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "instant" }));
// Custom drumstick icon (Kevin asked for a whole new emoji for it):
// simple and instantly readable — tapered wood-tan stick, dark outline,
// oval bead tip. Broken = same drumstick snapped in two at a jagged
// break, pieces separated and dimmed. Emoji-sized, inline in text.
const drumstickIcon = (broken) => {
  const edge = "#2a1806", gid = broken ? "ds-wood-b" : "ds-wood";
  const defs = `<defs><linearGradient id="${gid}" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="${broken ? "#7d5a36" : "#96632e"}"/><stop offset=".38" stop-color="${broken ? "#b08a5e" : "#e0aa6e"}"/><stop offset=".72" stop-color="${broken ? "#d3ac7c" : "#f2c79b"}"/><stop offset="1" stop-color="#fbe3bb"/></linearGradient><radialGradient id="${gid}-bead" cx=".32" cy=".26" r=".95"><stop offset="0" stop-color="#fff3d6"/><stop offset=".45" stop-color="${broken ? "#c49a68" : "#eec084"}"/><stop offset=".8" stop-color="#b57e42"/><stop offset="1" stop-color="#7d5326"/></radialGradient></defs>`;
  const shadow = `<ellipse cx="11" cy="21.7" rx="7.5" ry="1.15" fill="#000" opacity=".25"/>`;
  const bead = `<ellipse cx="18.5" cy="5.5" rx="3.45" ry="2.2" fill="url(#${gid}-bead)" stroke="${edge}" stroke-width="1.2" transform="rotate(-45 18.5 5.5)"/><path d="M16.2 3.9q2.2-.7 4.4.7" fill="none" stroke="#96632e" stroke-width=".65" opacity=".7" transform="rotate(-8 18.4 4.2)"/><ellipse cx="17.2" cy="4.4" rx="1.65" ry=".75" fill="#fff" opacity=".75" transform="rotate(-45 17.2 4.4)"/>`;
  const grain = `<path d="M5.8 19.6 14.8 9.5M4.7 18.3 12.9 9.7M7 20.3 15.4 10.9" stroke="#96632e" stroke-width=".6" opacity=".65" stroke-linecap="round"/>`;
  const splinters = broken ? `<path d="M10.6 14.6l1.7-.5M11.2 13.2l1.5-1M12.6 12.2l.4-1.7" stroke="#e8bc82" stroke-width=".85" stroke-linecap="round"/>` : "";
  const body = broken
    ? `<polygon points="2.8,18.8 8.7,12.9 10.4,13.8 9.4,15.1 11.1,15.4 5.1,21.2" fill="url(#${gid})" stroke="${edge}" stroke-width="1.2" stroke-linejoin="round"/>
       <polygon points="12.3,11.5 13.8,12 13,10.6 14.5,10.8 17,7.8 16.1,6.9 13.6,9.5" fill="url(#${gid})" stroke="${edge}" stroke-width="1.2" stroke-linejoin="round"/>${grain}${splinters}${bead}`
    : `<polygon points="2.8,18.8 16.1,6.9 17.1,7.9 5.1,21.2" fill="url(#${gid})" stroke="${edge}" stroke-width="1.2" stroke-linejoin="round"/>
       <line x1="5.1" y1="19.3" x2="15" y2="8.7" stroke="#fff3d6" stroke-width="1.25" stroke-linecap="round" opacity=".95"/>
       <line x1="6.3" y1="20.2" x2="15.7" y2="10.1" stroke="#7d5326" stroke-width=".8" stroke-linecap="round" opacity=".55"/>${grain}${bead}`;
  return `<svg width="1.25em" height="1.25em" viewBox="0 0 24 24" style="vertical-align:-0.28em${broken ? ";opacity:.72" : ""}" role="img" aria-label="${broken ? "broken drumstick" : "drumstick"}">${defs}${shadow}${body}</svg>`;
};
// drumsticks(n): 3 icons — n whole drumsticks, the rest broken.
const drumsticks = (n) => {
  const whole = Math.max(0, Math.min(3, n || 0));
  return `<span title="${whole} drumstick${whole === 1 ? "" : "s"} left, ${3 - whole} broken">${drumstickIcon(false).repeat(whole)}${drumstickIcon(true).repeat(3 - whole)}</span>`;
};
MODE_ICONS.story = `<span style="font-size:.8em">${drumstickIcon(false)}</span>`;
const sticksHtml = (sticks) => {
  const whole = Math.max(0, Math.min(3, sticks || 0));
  return `${drumsticks(whole)} <span class="muted">(${whole} drumstick${whole === 1 ? "" : "s"}${3 - whole ? ", " + (3 - whole) + " broken" : ""})</span>`;
};
const act = (type, value) => {
  if (!socket.connected) { connBanner("⚠️ Reconnecting… your tap will need a retry"); toast("Reconnecting… tap again in a second."); return; }
  socket.emit("action", { type, value });
  // After submitting, back to the top — no scrolling up/down between questions.
  if (!["dgStroke", "dgUndo", "dgClear", "nextVote"].includes(type)) scrollTop();
};
function toast(msg) { const t = document.getElementById("toast"); t.textContent = msg; t.style.display = "block"; setTimeout(() => t.style.display = "none", 4000); }
socket.on("errorMsg", (msg) => {
  toast(msg);
  if (!S) { homeNotice = msg; renderHome(); } // re-enable buttons, keep the message visible
});
socket.on("leftRoom", () => { S = null; document.body.classList.remove("tv"); connBanner(null); renderHome(); });
socket.on("publicRooms", (list) => {
  const el = document.getElementById("publicRooms"); if (!el || S) return;
  if (!list.length) { el.innerHTML = `<p class="muted">No open lobbies right now — create a room and it'll show up here.</p>`; return; }
  el.innerHTML = list.map(r => `<button class="choice" data-join-public="${esc(r.code)}">👑 ${esc(r.host)}'s lobby · ${r.players} player${r.players === 1 ? "" : "s"} · ${esc(r.mode)}${r.phase !== "lobby" ? " (in game)" : ""} — tap to join</button>`).join("");
  el.querySelectorAll("[data-join-public]").forEach(b => b.onclick = () => {
    const n = document.getElementById("name").value.trim();
    if (!n) return toast("Enter your name first.");
    lsSet("pg_name", n);
    socket.emit("joinRoom", { name: n, code: b.dataset.joinPublic, hostToken: hostToken() });
  });
});
socket.on("state", (state) => {
  const prevPhase = S && S.phase, prevRound = S && S.game && S.game.round;
  S = state;
  if (S.hostConnected === false && !S.isHost)
    connBanner("⏸ Host disconnected — waiting for host to rejoin. Nobody's kicked; the game is paused.");
  else connBanner(null);
  saveSession();
  if (S.isTV) document.body.classList.add("tv");
  const newScreen = S.phase !== prevPhase || (S.game && S.game.round !== prevRound);
  if (newScreen) local.submitted = {}, local.ranking = [];
  if (S.game && S.game.round !== prevRound) { local.dgStrokes = []; local.guessDraft = ""; }
  if (S.mode === "drawguess" && S.game && S.game.strokes && !S.game.amDrawer) local.dgStrokes = S.game.strokes;
  if (S.mode === "drawguess" && S.game && S.game.amDrawer && local.dgStrokes.length === 0 && S.game.strokes) local.dgStrokes = S.game.strokes;
  render();
  if (newScreen) scrollTop(); // new question/phase starts at the top
});
setInterval(() => { if (S && S.game && S.game.deadline) { const s = Math.max(0, Math.round((S.game.deadline - Date.now()) / 1000)); const el = document.getElementById("timer"); if (el) el.textContent = s + "s"; const el2 = document.getElementById("timer2"); if (el2) el2.textContent = s + "s"; } }, 500);

// Draw & Guess live strokes + private guess feedback (no full re-render,
// so canvases and typed guesses are never wiped mid-round).
function dgDrawStrokes(canvas, strokes) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const s of strokes || []) {
    if (!s.points || !s.points.length) continue;
    ctx.strokeStyle = s.color || "#111111"; ctx.lineWidth = s.width || 6;
    ctx.beginPath(); ctx.moveTo(s.points[0][0], s.points[0][1]);
    if (s.points.length === 1) ctx.lineTo(s.points[0][0] + 0.1, s.points[0][1] + 0.1);
    for (const p of s.points.slice(1)) ctx.lineTo(p[0], p[1]);
    ctx.stroke();
  }
}
socket.on("dgSync", ({ strokes }) => {
  local.dgStrokes = strokes || [];
  dgDrawStrokes(document.getElementById("dgCanvas"), local.dgStrokes);
});
socket.on("dgFeedback", (fb) => {
  const el = document.getElementById("dgFeedback");
  if (el) { el.textContent = fb.text; el.className = "dg-feedback " + fb.kind; }
  if (fb.kind === "correct") { local.guessDraft = ""; }
});
function dgHintHtml(g) {
  if (!g.hintBlanks) return "";
  return `<div class="dg-hint" aria-label="hint">${g.hintBlanks.map(c =>
    c === " " ? `<span class="dg-space"></span>` : `<span class="dg-blank ${c !== "_" ? "revealed" : ""}">${c === "_" ? "&nbsp;" : esc(c)}</span>`).join("")}</div>
    <p class="muted">${g.letterCount} letters · one letter revealed in its spot</p>`;
}
function renderHome() {
  const savedName = lsGet("pg_name") || "";
  const sess = loadSession();
  const savedCode = (sess && sess.code) || lsGet("pg_code") || "";
  // One-tap rejoin for a saved room (host, guest, or TV). Auto-rejoin on
  // connect usually beats you here; this covers a dropped connection,
  // a failed auto-rejoin, or coming back to this screen.
  const rejoinCard = sess && sess.code ? `<div class="card rejoin-card">
    <h2>↩ Back to your room</h2>
    <p class="muted">You were in room <strong>${esc(sess.code)}</strong>${sess.isTV ? " as the TV display" : sess.isHost ? " as host 👑" : ""}${sess.name ? " (" + esc(sess.name) + ")" : ""}. Your seat and score are saved.</p>
    <button class="primary" id="rejoinSaved">Rejoin room ${esc(sess.code)}${sess.isHost ? " as host" : ""}</button>
    <button id="forgetSaved" class="small-btn">Forget this room</button></div>` : "";
  app.innerHTML = `<h1>🎉 Party Game</h1>
  ${homeNotice ? `<div class="card notice-card"><p>${esc(homeNotice)}</p></div>` : ""}
  ${rejoinCard}
  <div class="card"><h2>Your name</h2>
    <input type="text" id="name" placeholder="Name" value="${esc(savedName)}" maxlength="20">
    <button class="primary" id="create">Create room (host)</button></div>
  <div class="card"><h2>Open lobbies</h2><div id="publicRooms"><p class="muted">Looking for open lobbies…</p></div></div>
  <div class="card"><h2>Join with a code</h2>
    <input type="text" id="code" class="code" placeholder="CODE" maxlength="4" value="${esc(savedCode)}">
    <button id="join">Join game</button>
    <button id="reclaim">👑 Rejoin as host</button>
    <p class="muted">Host got disconnected, refreshed, or switched phones/browsers? Enter the room code and tap <strong>Rejoin as host</strong> — you'll get your host seat, score, and game back. Nobody gets kicked.</p>
    <button id="tv">📺 TV display</button></div>`;
  const name = () => { const n = document.getElementById("name").value.trim(); if (n) lsSet("pg_name", n); return n; };
  const code = () => { const c = document.getElementById("code").value.trim().toUpperCase(); if (c) lsSet("pg_code", c); return c; };
  const guard = (btn, label) => {
    if (!socket.connected) { toast("Connecting to the game server… try again in a second."); connBanner("⚠️ Connecting…"); return false; }
    homeNotice = "";
    btn.textContent = label; btn.disabled = true;
    setTimeout(() => { if (!S) renderHome(); }, 4000);
    return true;
  };
  const codeInput = document.getElementById("code");
  codeInput.oninput = () => lsSet("pg_code", codeInput.value.trim().toUpperCase());
  document.getElementById("create").onclick = (e) => { if (guard(e.target, "Creating room…")) socket.emit("createRoom", { name: name(), hostToken: hostToken() }); };
  document.getElementById("join").onclick = (e) => { if (guard(e.target, "Joining…")) socket.emit("joinRoom", { name: name(), code: code(), hostToken: hostToken() }); };
  document.getElementById("reclaim").onclick = (e) => { if (guard(e.target, "Reclaiming host seat…")) socket.emit("reclaimHost", { name: name(), code: code(), hostToken: hostToken() }); };
  document.getElementById("tv").onclick = (e) => { if (guard(e.target, "Connecting TV…")) socket.emit("joinTV", { code: code() }); };
  const rj = document.getElementById("rejoinSaved");
  if (rj) rj.onclick = (e) => {
    if (!guard(e.target, "Rejoining…")) return;
    socket.emit("rejoin", { name: sess.name || name(), code: sess.code, isTV: sess.isTV, wasHost: sess.isHost, hostToken: hostToken() });
  };
  const loadPublic = () => socket.emit("listRooms");
  loadPublic();
  const pubTimer = setInterval(() => { if (!S && document.getElementById("publicRooms")) loadPublic(); else clearInterval(pubTimer); }, 5000);
  const fg = document.getElementById("forgetSaved");
  if (fg) fg.onclick = () => { lsDel("pg_session"); homeNotice = ""; renderHome(); };
}
function playersHtml() {
  const showReady = S.phase === "lobby" || S.phase === "final";
  return `<div class="players">${S.players.map(p => `<span class="chip ${p.isHost ? "host" : ""} ${p.connected ? "" : "off"}">${p.isHost ? "👑 " : ""}${esc(p.name)}${showReady ? (p.ready ? " ✅" : " ⏳") : ""}</span>`).join("")}</div>`;
}
function scoreboardHtml(title) {
  const rp = (S.game && S.game.roundPts) || {};
  return `<div class="card"><h2>${title || "Scoreboard"}</h2><table class="scores">
    ${S.scoreboard.map((p, i) => `<tr><td>${i + 1}. ${esc(p.name)}</td><td class="pts">${p.score}${rp[p.id] ? ` <span class="small">(+${rp[p.id]})</span>` : ""}</td></tr>`).join("")}
  </table></div>`;
}
function hostControls() {
  if (!S.isHost) return "";
  let h = `<div class="row"><button id="advance">⏭ Skip / next</button><button id="lobby">Lobby</button></div>`;
  return h;
}
function bindHost() {
  const a = document.getElementById("advance"), l = document.getElementById("lobby");
  if (a) a.onclick = () => socket.emit("advance");
  if (l) l.onclick = () => socket.emit("backToLobby");
}
function header() {
  const g = S.game;
  return `<div class="row" style="align-items:center"><div class="chip">${S.code}</div>
    <div class="timer" id="timer"></div>
    <button id="mute" style="width:auto;padding:10px 16px">${muted ? "🔇" : "🔊"}</button>
    ${S.isTV ? "" : `<button id="leave" style="width:auto;padding:10px 16px">Leave</button>`}</div>
    ${g ? `<p class="muted">${esc(S.modes[S.mode].name)} · ${g.twoPlayer ? "Round " + g.round : "Round " + g.round + "/" + g.totalRounds}</p>` : ""}`;
}
function bindHeader() {
  const m = document.getElementById("mute"), l = document.getElementById("leave");
  if (m) m.onclick = () => { muted = !muted; lsSet("pg_muted", muted ? "1" : "0"); if (muted && window.speechSynthesis) speechSynthesis.cancel(); render(); };
  if (l) l.onclick = () => { socket.emit("leaveRoom"); S = null; document.body.classList.remove("tv"); renderHome(); };
}
// Neat, ordered list of what everyone answered: right answers first, then A-Z.
function answersHtml(title, rows) {
  const sorted = [...rows].sort((x, y) => (y.good - x.good) || x.name.localeCompare(y.name));
  return `<div class="card"><h2>${esc(title)}</h2><table class="scores answers">
    ${sorted.map(r => `<tr><td>${r.mark || ""} ${esc(r.name)}</td><td>${esc(r.answer)}</td></tr>`).join("")}
  </table></div>`;
}
function waiting(text) { return `<div class="card"><p class="prompt">${esc(text)}</p><p class="muted">Waiting for everyone…</p></div>`; }

function render() {
  if (!S) return renderHome();
  if (S.phase === "lobby") return renderLobby();
  if (S.phase === "final") return renderFinal();
  const g = S.game; if (!g) return renderLobby();
  let h = header();
  const tv = S.isTV;
  switch (S.mode) {
    case "funniest":
      h += `<div class="card"><p class="prompt">${esc(g.prompt)}</p></div>`;
      if (S.phase === "answer") h += tv ? waiting(`${g.answeredCount} answered`) :
        local.submitted.answer ? waiting("Answer locked in!") :
        `<div class="card"><input type="text" id="ans" maxlength="140" placeholder="Your funniest answer"><button class="primary" id="submit">Submit</button></div>`;
      if (S.phase === "vote") h += tv ? waiting("Vote on your phones!") :
        local.submitted.vote ? waiting("Vote locked in!") :
        g.answers.map(a => `<button class="choice" data-vote="${a.id}" ${a.mine ? "disabled" : ""}>${esc(a.text)}${a.mine ? " (yours)" : ""}</button>`).join("");
      if (S.phase === "reveal") h += answersHtml("Everyone's answers", [...g.answers].sort((x, y) => y.votes - x.votes).map(a => ({ name: a.author, answer: a.text + " — " + a.votes + " vote" + (a.votes === 1 ? "" : "s"), good: a.votes, mark: a.votes ? "⭐" : "" }))) + scoreboardHtml();
      break;
    case "trivia": case "trivia_sw": case "trivia_hp": case "trivia_shit":
      h += `<div class="card"><p class="prompt">${esc(g.question)}</p>
        ${g.ghosts.length ? `<p class="muted">👻 Ghosts: ${g.ghosts.map(esc).join(", ")}</p>` : ""}</div>`;
      if (S.phase === "answer") h += tv ? `<div class="card">${g.choices.map(c => `<p class="prompt">${esc(c)}</p>`).join("")}<p class="muted">${g.answeredCount} answered</p></div>` :
        g.myAnswer !== null && g.myAnswer !== undefined ? waiting("Locked in!") :
        g.choices.map((c, i) => `<button class="choice" data-trivia="${i}">${esc(c)}</button>`).join("");
      if (S.phase === "danger") h += `<div class="card"><p class="prompt">💀 Death question for ${g.dangerFor.map(esc).join(", ")}</p>
        <p class="muted">Answer correctly to live. Wrong or silent, you die.</p>
        ${g.shame ? `<p class="prompt">😬 ${esc(g.shame)}</p>` : ""}
        <p class="prompt">${esc(g.dangerQuestion || "")}</p></div>` +
        (tv ? `<div class="card">${g.dangerChoices.map(c => `<p class="prompt">${esc(c)}</p>`).join("")}</div>` :
          !g.iAmInDanger ? waiting("Watch them squirm…") :
          g.myDangerAnswer !== null && g.myDangerAnswer !== undefined ? waiting("Locked in. Good luck.") :
          g.dangerChoices.map((c, i) => `<button class="choice" data-danger="${i}">${esc(c)}</button>`).join(""));
      if (S.phase === "reveal") h += `<div class="card">${g.choices.map((c, i) => `<p class="prompt" style="${i === g.correctIndex ? "color:#3ddc84" : "opacity:.5"}">${esc(c)}</p>`).join("")}
        ${g.shame && g.results.some(r => !r.correct) ? `<p class="prompt">😬 ${esc(g.shame)}</p>` : ""}
        </div>` + answersHtml("Everyone's answers", g.results.map(r => ({ name: r.name + (r.ghost ? " 👻" : ""), answer: r.answerText || (r.correct ? "correct" : "wrong"), good: r.correct ? 1 : 0, mark: r.correct ? "✅" : "❌" }))) + `<div class="card">
        ${g.dangerQuestion ? `<p class="prompt">💀 ${esc(g.dangerQuestion)}</p>${g.dangerChoices.map((c, i) => `<p class="prompt" style="${i === g.dangerCorrectIndex ? "color:#3ddc84" : "opacity:.5"}">${esc(c)}</p>`).join("")}${g.dangerResults.map(r => `<p class="muted">${r.survived ? "😮‍💨" : "💀"} ${esc(r.name)} ${r.survived ? "lived" : "died"}${r.extraShame ? `<br>😬 ${esc(r.extraShame)}` : ""}</p>`).join("")}` : ""}</div>` + scoreboardHtml();
      break;
    case "faker":
      h += `<div class="card"><p class="muted">Category: ${esc(g.category)}</p>
        <p class="prompt">${g.amFaker && S.phase === "answer" ? "🤫 You're the FAKER. Blend in!" : esc(g.prompt || "")}</p></div>`;
      if (S.phase === "answer") h += tv ? waiting(`${g.respondedCount} responded`) :
        local.submitted.answer ? waiting("Response locked in!") :
        `<div class="card"><input type="text" id="ans" maxlength="80" placeholder="Your response"><button class="primary" id="submit">Submit</button></div>`;
      if (S.phase === "accuse" || S.phase === "guess" || S.phase === "reveal") {
        h += answersHtml("Everyone's answers", g.responses.map(r => ({ name: r.name, answer: r.text, good: 0, mark: "" })));
        if (S.phase === "accuse" && !tv) h += g.responses.filter(r => r.id !== S.myId).map(r =>
          `<button data-accuse="${r.id}" ${local.submitted.accuse ? "disabled" : ""}>☝️ ${esc(r.name)} is the faker</button>`).join("");
        if (S.phase === "accuse" && local.submitted.accuse) h += waiting("Accusation locked in!");
        if (S.phase === "guess") h += `<div class="card"><p class="prompt">Caught! ${esc(g.fakerName)} can steal it by guessing the prompt:</p></div>` +
          (!tv && g.amFaker ? g.guessOptions.map(o => `<button class="choice" data-guess="${esc(o)}">${esc(o)}</button>`).join("") : waiting("Faker is guessing…"));
        if (S.phase === "reveal") h += `<div class="card"><p class="prompt">The faker was ${esc(g.fakerName)} — ${g.caught ? "caught!" : "got away with it!"}</p></div>` + scoreboardHtml();
      }
      break;
    case "drawing":
      h += `<div class="card"><p class="prompt">Draw: ${esc(g.prompt)}</p></div>`;
      if (S.phase === "draw") h += tv ? waiting(`${g.drawnCount} drawn`) :
        local.submitted.draw ? waiting("Drawing submitted!") :
        `<div class="card"><canvas id="draw" width="600" height="450"></canvas>
         <div class="row"><button id="clear">Clear</button><button class="primary" id="submitDraw">Submit drawing</button></div></div>`;
      if (S.phase === "caption") h += tv ? waiting("Captioning…") :
        local.submitted.caption ? waiting("Caption locked in!") :
        g.captionTarget ? `<div class="card"><img class="design-img" src="${g.captionTarget.img}">
          <input type="text" id="cap" maxlength="80" placeholder="Caption this masterpiece"><button class="primary" id="submitCap">Submit caption</button></div>` : waiting("No drawing assigned.");
      if (S.phase === "battle" && g.matchup) h += `<p class="muted">Matchup ${g.matchupIdx + 1}/${g.matchupTotal} — vote for the best design</p>
        <div class="battle-grid">${["left", "right"].map(side => `<div class="card"><img class="design-img" src="${g.matchup[side].img}">
          <p class="caption">${esc(g.matchup[side].caption)}</p>
          ${tv || local.submitted.battle ? "" : `<button data-battle="${side}">Vote this one</button>`}</div>`).join("")}</div>` +
        (local.submitted.battle && !tv ? waiting("Vote locked in!") : "");
      if (S.phase === "reveal") h += g.champion ? `<div class="card"><h2>🏆 Champion design</h2><img class="design-img" src="${g.champion.img}">
        <p class="caption">${esc(g.champion.caption)}</p><p class="muted">Drawn by ${esc(g.champion.drawer)} · Captioned by ${esc(g.champion.captioner)}</p></div>` + scoreboardHtml() : scoreboardHtml();
      break;
    case "drawguess": {
      const drawerLabel = g.amDrawer ? "You are drawing!" : `${esc(g.drawerName)} is drawing`;
      if (S.phase === "choose") {
        h += `<div class="card"><p class="prompt">✏️ ${drawerLabel}</p>
          <p class="muted">${g.amDrawer ? "Pick 1 of 3 — nobody else can see these:" : esc(g.drawerName) + " is choosing what to draw…"}</p></div>`;
        if (g.amDrawer && !tv && g.choices) h += g.choices.map((c, i) =>
          `<button class="choice dg-choice" data-dgpick="${i}">${esc(c)}</button>`).join("");
        else if (!tv) h += waiting("Secret choice in progress…");
      }
      if (S.phase === "draw" || S.phase === "guess" || S.phase === "reveal") {
        h += `<div class="card"><p class="prompt">✏️ ${drawerLabel}</p>
          ${S.phase === "reveal" ? `<p class="prompt">It was: ${esc(g.word || "")}</p>` :
            g.amDrawer ? `<p class="prompt">Draw: ${esc(g.word || "")}</p>` : dgHintHtml(g)}
          ${S.phase === "draw" ? `<p class="muted">${g.amDrawer ? "Draw it! Guessers are watching live." : "Watch the drawing… guessing starts next (" + g.guessTime + "s)."}</p>` : ""}
          ${S.phase === "guess" ? `<p class="muted">⏱️ Type what it is! ${g.correctCount}/${g.eligibleCount} got it</p>` : ""}
          <canvas id="dgCanvas" width="600" height="450"></canvas>
          ${S.phase === "draw" && g.amDrawer && !tv ? `
            <div class="dg-tools">
              ${[["#111111","Black"],["#d32f2f","Red"],["#1f6fd6","Blue"],["#1e8e4a","Green"],["#ffffff","Eraser"]].map(([c,n]) =>
                `<button class="dg-tool ${local.dgColor === c ? "selected" : ""}" data-dgcolor="${c}"><span class="dg-swatch" style="background:${c}"></span>${n}</button>`).join("")}
            </div>
            <div class="dg-tools">
              ${[[3,"Thin"],[6,"Medium"],[12,"Thick"]].map(([w,n]) =>
                `<button class="dg-tool ${local.dgWidth === w && local.dgColor !== "#ffffff" ? "selected" : ""}" data-dgwidth="${w}">${n}</button>`).join("")}
              <button class="dg-tool" id="dgUndo">↩ Undo</button>
              <button class="dg-tool" id="dgClear">Clear</button>
            </div>
            <button class="primary" id="dgDone">Done drawing — start guessing</button>` : ""}
          ${S.phase === "guess" && !tv ? (
            g.amDrawer ? `<p class="muted">Your drawing is up. ${g.correctCount}/${g.eligibleCount} guessed it — you get +250 each!</p>` :
            g.myCorrect ? `<p class="dg-feedback correct">✅ You got it! Waiting for everyone else…</p>` :
            !g.amEligible ? `<p class="muted">👀 Spectating this round — you guess next round.</p>` :
            `<div id="dgFeedback" class="dg-feedback ${g.myFeedback ? g.myFeedback.kind : ""}">${g.myFeedback ? esc(g.myFeedback.text) : ""}</div>
             <input type="text" id="dgGuess" maxlength="60" placeholder="Type your guess" value="${esc(local.guessDraft)}" autocomplete="off">
             <button class="primary" id="dgSubmitGuess">Guess</button>`) : ""}
          ${S.phase === "reveal" ? `<p class="muted">${g.correctList && g.correctList.length ?
            "Got it: " + g.correctList.map(c => esc(c.name) + " (+" + c.pts + ")").join(", ") : "Nobody got it!"}</p>` : ""}
        </div>`;
        if (S.phase === "reveal") h += scoreboardHtml();
      }
      break; }
    case "house": case "restaurant": case "brand":
      h += `<div class="card"><p class="prompt">${S.mode === "house" ? "Rank these houses best to worst" : esc(g.category)}</p>
        <p class="muted">${tv ? g.rankedCount + " ranked" : S.mode === "house" ? "Tap in order: 1st pick first" : local.ranking.length === 0 ? "Tap the BEST one" : local.ranking.length === 1 ? "Now tap the WORST one" : "Best and worst picked"}</p></div>`;
      if (S.phase === "rank") {
        h += `<div class="house-grid">${g.items.map(it => {
          const rank = local.ranking.indexOf(it.id);
          return `<button class="house-card ${rank >= 0 ? "ranked" : ""}" data-rank="${it.id}" ${tv ? "disabled" : ""}>
            ${it.img ? `<img src="${it.img}" alt="">` : ""}
            <div class="house-info">${rank >= 0 ? `<span class="rank-badge">#${rank + 1}</span>` : ""}
            ${S.mode === "house" ? `<div class="house-name">${esc(it.style)}</div><div class="muted" style="text-align:left">${it.beds} bd · ${it.baths} ba · ${it.sqft.toLocaleString()} sq ft</div>`
              : `<div class="house-name" style="font-size:1.3rem">${esc(it.style)}</div><div>${esc(it.blurb)}</div>`}
            </div></button>`; }).join("")}</div>`;
        if (!tv) h += local.submitted.rank ? waiting("Ranking locked in!") :
          `<div class="row"><button id="clearRank">Clear</button><button class="primary" id="submitRank" ${local.ranking.length < (S.mode === "house" ? g.items.length : 2) ? "disabled" : ""}>Lock it in (${local.ranking.length}/${S.mode === "house" ? g.items.length : 2})</button></div>`;
      }
      if (S.phase === "reveal" && g.consensus) {
        h += g.consensus.map((c, i) => `<div class="card">
        ${c.item.img ? `<img class="design-img" style="height:240px;object-fit:cover" src="${c.item.img}">` : ""}
        <p class="prompt">#${i + 1} ${esc(c.item.style)}</p>
        <p class="muted">Average rank ${c.avgRank}</p></div>`).join("")
        + answersHtml("How everyone ranked", g.consensus.flatMap(c => c.ranks.map(r => ({ name: r.name, answer: "#" + r.rank + " " + c.item.style, good: -r.rank, mark: "" })))) + scoreboardHtml();
        if (S.mode === "house") h += `<div class="card"><p class="prompt">Next round in <span id="timer2"></span></p>
          <p class="muted">Host can move on anytime, or a majority vote (${g.nextVotes || 0}/${g.nextNeeded || 1}) moves on early.</p>
          ${tv ? "" : `<button id="nextVote" class="${g.myNextVote ? "selected" : "primary"}" ${g.myNextVote ? "disabled" : ""}>${g.myNextVote ? "✓ SELECTED — voted for next round" : "Vote: next round"}</button>`}</div>`;
      }
      break;
    case "mostlikely":
      h += `<div class="card"><p class="prompt">${esc(g.prompt)}</p></div>`;
      if (S.phase === "vote") h += tv ? waiting(`${g.votedCount} voted`) :
        local.submitted.vote ? waiting("Vote locked in!") :
        S.players.filter(p => p.connected).map(p => `<button class="choice" data-player="${p.id}">${esc(p.name)}</button>`).join("");
      if (S.phase === "reveal") h += `<div class="card">${(g.tally || []).map(t => `<p class="prompt">${esc(t.name)} — ${t.votes} vote${t.votes === 1 ? "" : "s"}</p>`).join("")}</div>`
        + answersHtml("Who voted for who", (g.voteList || []).map(v => ({ name: v.voter, answer: "→ " + v.target, good: 0, mark: "" }))) + scoreboardHtml();
      break;
    case "wyr":
      if (S.phase === "vote") h += `<div class="wyr-grid">
        <button class="wyr-a" data-wyr="a" ${tv || local.submitted.wyr ? "disabled" : ""}>${esc(g.a)}</button>
        <button class="wyr-b" data-wyr="b" ${tv || local.submitted.wyr ? "disabled" : ""}>${esc(g.b)}</button></div>` +
        (local.submitted.wyr && !tv ? waiting("Locked in!") : `<p class="muted">${g.votedCount} voted</p>`);
      if (S.phase === "reveal" && g.split) h += `<div class="card"><p class="prompt">${esc(g.a)}</p>
        <div class="splitbar"><div class="a" style="width:${g.split.aPct}%">${g.split.aPct}%</div><div class="b" style="width:${g.split.bPct}%">${g.split.bPct}%</div></div>
        <p class="prompt">${esc(g.b)}</p></div>`
        + answersHtml("Everyone's answers", [
            ...g.split.aNames.map(n => ({ name: n, answer: g.a, good: 1, mark: "🔵" })),
            ...g.split.bNames.map(n => ({ name: n, answer: g.b, good: 0, mark: "⚪" }))]) + scoreboardHtml();
      break;
    case "redflags":
      h += `<div class="card"><p class="muted">${g.choices.length === 2 && g.question.includes("rather") ? "Pick your poison" : "Red or green?"}</p><p class="prompt">${esc(g.question)}</p></div>`;
      if (S.phase === "answer") h += tv ? waiting(`${g.answeredCount} answered`) :
        g.myAnswer !== null && g.myAnswer !== undefined ? waiting("Locked in!") :
        g.choices.map((c, i) => `<button class="choice" data-redflag="${i}">${esc(c)}</button>`).join("");
      if (S.phase === "reveal") h += answersHtml("Everyone's answers", g.results.map(r => ({ name: r.name, answer: r.answer, good: r.matched ? 1 : 0, mark: r.matched ? "✅" : "" })))
        + (g.twoPlayer ? "" : scoreboardHtml());
      break;
    case "knowme": {
      const heartsLine = (g.hearts || []).map(x => `<p class="muted">${x.ghost ? "👻💀" : "❤️".repeat(x.hearts) + "🖤".repeat(4 - x.hearts)} ${esc(x.name)}</p>`).join("");
      h += `<div class="card"><p class="muted">About ${esc(g.subjectName)} · Question ${g.qNum} of 10${g.isFill ? " · ✏️ fill in the blank" : ""}</p>
        <p class="prompt">${esc(g.question)}</p>${heartsLine}</div>`;
      if (S.phase === "subject") {
        if (tv) h += waiting(`${g.subjectName} is answering in secret…`);
        else if (!g.amSubject) h += waiting(`${g.subjectName} is answering first. No peeking.`);
        else if (g.isFill) h += `<div class="card"><p class="muted">Your answer.</p><input type="text" id="kmAns" maxlength="120" placeholder="Your answer"><button class="primary" id="kmSubjectSubmit">Lock it in</button></div>`;
        else h += g.choices.map((c, i) => `<button class="choice" data-km-subject="${i}">${esc(c)}</button>`).join("");
      }
      if (S.phase === "guess") {
        if (tv) h += `<div class="card">${g.isFill ? `<p class="prompt">✏️ Fill in the blank — what did ${esc(g.subjectName)} say?</p>` : g.choices.map(c => `<p class="prompt">${esc(c)}</p>`).join("")}<p class="muted">${g.guessedCount} guessed</p></div>`;
        else if (g.amSubject) h += waiting(g.isFill ? "They're submitting their answers. You'll judge them." : "Locked in. Watch them prove they know you…");
        else if (g.myGuess !== null && g.myGuess !== undefined) h += waiting("Guess locked in!");
        else if (g.isFill) h += `<div class="card"><p class="muted">Answer for ${esc(g.subjectName)} — as many words as you need. ${esc(g.subjectName)} judges it.</p><input type="text" id="kmAns" maxlength="120" placeholder="Your answer"><button class="primary" id="kmGuessSubmit">Submit</button></div>`;
        else h += g.choices.map((c, i) => `<button class="choice" data-km-guess="${i}">${esc(c)}</button>`).join("");
      }
      if (S.phase === "judge") {
        const fa = g.fillAnswers || [];
        if (tv || !g.amSubject) h += waiting(`${g.subjectName} is judging the answers…`) + answersHtml("The answers", fa.map(x => ({ name: x.name, answer: x.word, good: 0, mark: "" })));
        else if (fa.length === 1) h += `<div class="card"><p class="prompt">${esc(fa[0].name)} said: ${esc(fa[0].word)}</p>
          <p class="muted">Good answer or bad answer?</p></div>
          <button class="choice" id="kmGood">👍 Good answer</button>
          <button class="choice" id="kmBad">👎 Bad answer</button>`;
        else h += `<div class="card"><p class="muted">Tap answers best to worst — best gets 500, worst loses a heart.</p></div>`
          + fa.map(x => { const r = local.ranking.indexOf(x.id);
              return `<button class="choice ${r >= 0 ? "selected" : ""}" data-km-rank="${x.id}">${r >= 0 ? "#" + (r + 1) + " " : ""}${esc(x.word)} <span class="muted">— ${esc(x.name)}</span></button>`; }).join("")
          + `<div class="row"><button id="kmRankClear">Clear</button><button class="primary" id="kmRankSubmit" ${local.ranking.length < fa.length ? "disabled" : ""}>Lock in ranking (${local.ranking.length}/${fa.length})</button></div>`;
      }
      if (S.phase === "reveal") h += `<div class="card"><p class="prompt">${g.isFill ? esc(g.subjectAnswer) : esc(g.subjectName) + " said: " + esc(g.subjectAnswer)}</p></div>`
        + answersHtml("Everyone's guesses", g.results.map(r => ({ name: r.name + (r.ghost ? " 👻" : " " + "❤️".repeat(r.hearts)), answer: r.guessText, good: r.correct ? 1 : 0, mark: r.correct ? "✅" : "❌💔" }))) + scoreboardHtml();
      break; }
    case "story": {
      const partyLine = (p) => `<p class="muted">${p.dead ? "💀 " : ""}${sticksHtml(p.sticks)} <b>${esc(p.name)}</b>${p.effects && p.effects.length ? " · " + p.effects.map(esc).join(", ") : ""}</p>`;
      if (S.phase === "intro") {
        h += `<div class="card"><h2>📖 ${esc(g.title)}</h2>
          <p style="font-size:1.15rem;line-height:1.5">${esc(g.intro || "")}</p>
          <p class="muted">Everyone starts with 3 drumsticks. Wrong answers break them. Listen for clues — the right answers are hidden in this introduction.</p></div>`;
        if (g.storyMode === "teams") {
          h += `<div class="card"><h2>Pick your team</h2>` + (g.teams || []).map(t =>
            tv ? `<p class="prompt">${esc(t.name)}: ${t.members.length ? t.members.map(esc).join(", ") : "nobody yet"}</p>`
               : `<button class="choice ${g.myTeam === t.team ? "selected" : ""}" data-story-team="${t.team}">${g.myTeam === t.team ? "✓ SELECTED — " : ""}${esc(t.name)}${t.members.length ? " · " + t.members.map(esc).join(", ") : " · nobody yet"}</button>`).join("")
            + `<p class="muted">Each team votes together and shares its own 3 drumsticks. No pick? You'll be put on the smaller team when the story begins.</p></div>`;
        }
        h += tv ? `<div class="card"><p class="muted">Waiting for the host to begin the story…</p></div>`
          : S.isHost ? `<button class="primary" id="storyBegin">▶ Begin the story</button>`
          : `<div class="card"><p class="muted">Waiting for the host to begin the story…</p></div>`;
        break;
      }
      h += `<div class="card"><h2>${esc(g.title)}</h2>
        <p class="prompt" style="font-size:1.35rem">${esc(g.scenario || "")}</p>
        ${g.party.map(partyLine).join("")}</div>`;
      if (S.phase === "choose") h += tv ? `<div class="card">${g.options.map(o => `<p class="prompt" style="font-size:1.4rem">${esc(o.text)}</p>`).join("")}<p class="muted">${g.votedCount} chose</p></div>` :
        local.submitted.story ? waiting("Choice locked in. Fate pending…") :
        (g.storyMode === "teams" && g.myTeam ? `<div class="card"><p class="muted">You are on <b>Team ${g.myTeam}</b> — your team votes together.</p></div>` : "") +
        g.options.map((o, i) => `<button class="choice" data-story="${i}" ${o.locked ? "disabled" : ""}>${esc(o.text)}${o.locked ? ` 🔒 needs ${esc(o.requires)}` : ""}</button>`).join("");
      if (S.phase === "reveal" && g.outcome) {
        if (g.outcome.perTeam) h += g.outcome.perTeam.map(o => `<div class="card"><p><b>${esc(o.name)}</b>${o.members && o.members.length ? " — " + o.members.map(esc).join(", ") : ""} ${o.ghost ? "👻" : o.grade === 3 ? "✅" : o.grade === 0 ? "💀" : "🩹"} ${sticksHtml(o.sticks)}</p>${o.choiceText ? `<p class="muted">Chose: ${esc(o.choiceText)}</p>` : ""}<p>${esc(o.result || "")}</p></div>`).join("");
        else if (g.outcome.perPlayer) h += g.outcome.perPlayer.map(o => `<div class="card"><p><b>${esc(o.name)}</b> ${o.ghost ? "👻" : o.grade === 3 ? "✅" : o.grade === 0 ? "💀" : "🩹"} ${sticksHtml(o.sticks)}</p><p>${esc(o.result || "")}</p></div>`).join("");
        h += scoreboardHtml();
      }
      break; }
  }
  h += hostControls();
  app.innerHTML = h;
  bindHeader(); bindHost(); bindGame();
}
function bindGame() {
  const on = (sel, fn) => document.querySelectorAll(sel).forEach(el => el.onclick = () => fn(el));
  const submit = document.getElementById("submit");
  if (submit) submit.onclick = () => { act("answer", document.getElementById("ans").value); local.submitted.answer = 1; render(); };
  on("[data-vote]", el => { act("voteAnswer", Number(el.dataset.vote)); local.submitted.vote = 1; render(); });
  on("[data-trivia]", el => act("triviaAnswer", Number(el.dataset.trivia)));
  on("[data-danger]", el => act("dangerAnswer", Number(el.dataset.danger)));
  on("[data-accuse]", el => { act("accuse", el.dataset.accuse); local.submitted.accuse = 1; render(); });
  on("[data-guess]", el => act("fakerGuess", el.dataset.guess));
  on("[data-battle]", el => { act("battleVote", el.dataset.battle); local.submitted.battle = 1; render(); });
  on("[data-player]", el => { act("votePlayer", el.dataset.player); local.submitted.vote = 1; render(); });
  on("[data-wyr]", el => { act("wyr", el.dataset.wyr); local.submitted.wyr = 1; render(); });
  on("[data-redflag]", el => act("redflagsAnswer", Number(el.dataset.redflag)));
  const kmGood = document.getElementById("kmGood"); if (kmGood) kmGood.onclick = () => act("knowmeJudge", true);
  const kmBad = document.getElementById("kmBad"); if (kmBad) kmBad.onclick = () => act("knowmeJudge", false);
  on("[data-km-rank]", el => { const id = el.dataset.kmRank; const i = local.ranking.indexOf(id);
    if (i >= 0) local.ranking.splice(i, 1); else local.ranking.push(id); render(); });
  const kmrc = document.getElementById("kmRankClear"); if (kmrc) kmrc.onclick = () => { local.ranking = []; render(); };
  const kmrs = document.getElementById("kmRankSubmit"); if (kmrs) kmrs.onclick = () => act("knowmeRank", local.ranking);
  on("[data-km-subject]", el => act("knowmeSubject", Number(el.dataset.kmSubject)));
  on("[data-km-guess]", el => act("knowmeGuess", Number(el.dataset.kmGuess)));
  const kms = document.getElementById("kmSubjectSubmit"); if (kms) kms.onclick = () => act("knowmeSubject", document.getElementById("kmAns").value);
  const kmg = document.getElementById("kmGuessSubmit"); if (kmg) kmg.onclick = () => act("knowmeGuess", document.getElementById("kmAns").value);
  on("[data-story]", el => { act("storyPick", Number(el.dataset.story)); local.submitted.story = 1; render(); });
  on("[data-story-team]", el => act("storyTeam", Number(el.dataset.storyTeam)));
  const stb = document.getElementById("storyBegin"); if (stb) stb.onclick = () => act("storyBegin");
  on("[data-rank]", el => {
    if (S.isTV || local.submitted.rank) return;
    const id = el.dataset.rank; const i = local.ranking.indexOf(id);
    if (i >= 0) local.ranking.splice(i, 1); else if (local.ranking.length < (S.mode === "house" ? S.game.items.length : 2)) local.ranking.push(id);
    render();
  });
  const cr = document.getElementById("clearRank"); if (cr) cr.onclick = () => { local.ranking = []; render(); };
  const sr = document.getElementById("submitRank"); if (sr) sr.onclick = () => { act("ranking", local.ranking); local.submitted.rank = 1; render(); };
  const nv = document.getElementById("nextVote"); if (nv) nv.onclick = () => act("nextVote");
  const cap = document.getElementById("submitCap");
  if (cap) cap.onclick = () => { act("caption", document.getElementById("cap").value); local.submitted.caption = 1; render(); };
  // Draw & Guess bindings
  on("[data-dgpick]", el => act("dgPick", Number(el.dataset.dgpick)));
  on("[data-dgcolor]", el => { local.dgColor = el.dataset.dgcolor; if (local.dgColor === "#ffffff") local.dgWidth = 24; else if (local.dgWidth === 24) local.dgWidth = 6; render(); });
  on("[data-dgwidth]", el => { local.dgWidth = Number(el.dataset.dgwidth); if (local.dgColor === "#ffffff") local.dgColor = "#111111"; render(); });
  const dgCanvas = document.getElementById("dgCanvas");
  if (dgCanvas) {
    dgDrawStrokes(dgCanvas, local.dgStrokes.length ? local.dgStrokes : (S.game.strokes || []));
    if (S.mode === "drawguess" && S.phase === "draw" && S.game.amDrawer && !S.isTV) {
      let drawing = false, cur = null, pending = [], lastSend = 0;
      const pos = (e) => { const r = dgCanvas.getBoundingClientRect(); const t = e.touches ? e.touches[0] : e;
        return [Math.round((t.clientX - r.left) * 600 / r.width), Math.round((t.clientY - r.top) * 450 / r.height)]; };
      const flush = () => { if (cur && pending.length) { act("dgStroke", { id: cur.id, color: cur.color, width: cur.width, points: pending }); pending = []; lastSend = Date.now(); } };
      const start = (e) => { e.preventDefault(); drawing = true;
        cur = { id: "s" + Date.now() + Math.random().toString(36).slice(2, 7), color: local.dgColor, width: local.dgWidth, points: [pos(e)] };
        local.dgStrokes.push(cur); pending = [cur.points[0]]; dgDrawStrokes(dgCanvas, local.dgStrokes); flush(); };
      const move = (e) => { if (!drawing || !cur) return; e.preventDefault(); const p = pos(e);
        cur.points.push(p); pending.push(p); dgDrawStrokes(dgCanvas, local.dgStrokes);
        if (Date.now() - lastSend > 70) flush(); };
      const end = () => { if (drawing) flush(); drawing = false; cur = null; };
      dgCanvas.addEventListener("mousedown", start); dgCanvas.addEventListener("mousemove", move);
      dgCanvas.addEventListener("touchstart", start, { passive: false }); dgCanvas.addEventListener("touchmove", move, { passive: false });
      window.addEventListener("mouseup", end); dgCanvas.addEventListener("touchend", end);
      const undo = document.getElementById("dgUndo");
      if (undo) undo.onclick = () => { local.dgStrokes.pop(); dgDrawStrokes(dgCanvas, local.dgStrokes); act("dgUndo"); };
      const clr = document.getElementById("dgClear");
      if (clr) clr.onclick = () => { local.dgStrokes = []; dgDrawStrokes(dgCanvas, []); act("dgClear"); };
      const doneBtn = document.getElementById("dgDone");
      if (doneBtn) doneBtn.onclick = () => act("dgDone");
    }
  }
  const dgGuessInput = document.getElementById("dgGuess");
  if (dgGuessInput) {
    dgGuessInput.oninput = () => { local.guessDraft = dgGuessInput.value; };
    dgGuessInput.onfocus = () => { local.guessFocus = true; };
    dgGuessInput.onblur = () => { local.guessFocus = false; };
    const submitGuess = () => { const v = dgGuessInput.value.trim(); if (!v) return; local.guessDraft = ""; dgGuessInput.value = ""; act("dgGuess", v); dgGuessInput.focus(); };
    document.getElementById("dgSubmitGuess").onclick = submitGuess;
    dgGuessInput.onkeydown = (e) => { if (e.key === "Enter") submitGuess(); };
    if (local.guessFocus) { dgGuessInput.focus(); dgGuessInput.setSelectionRange(dgGuessInput.value.length, dgGuessInput.value.length); }
  }
  const canvas = document.getElementById("draw");
  if (canvas) {
    const ctx = canvas.getContext("2d"); ctx.lineWidth = 6; ctx.lineCap = "round"; ctx.strokeStyle = "#111111";
    let drawing = false, last = null;
    const pos = (e) => { const r = canvas.getBoundingClientRect(); const t = e.touches ? e.touches[0] : e;
      return { x: (t.clientX - r.left) * canvas.width / r.width, y: (t.clientY - r.top) * canvas.height / r.height }; };
    const start = (e) => { drawing = true; last = pos(e); e.preventDefault(); };
    const move = (e) => { if (!drawing) return; const p = pos(e); ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p; e.preventDefault(); };
    canvas.addEventListener("mousedown", start); canvas.addEventListener("mousemove", move);
    canvas.addEventListener("touchstart", start, { passive: false }); canvas.addEventListener("touchmove", move, { passive: false });
    window.addEventListener("mouseup", () => drawing = false); canvas.addEventListener("touchend", () => drawing = false);
    document.getElementById("clear").onclick = () => ctx.clearRect(0, 0, canvas.width, canvas.height);
    document.getElementById("submitDraw").onclick = () => { act("drawing", canvas.toDataURL("image/png")); local.submitted.draw = 1; render(); };
  }
}
function readyHtml() {
  if (S.isTV) return "";
  const me = S.players.find(p => p.id === S.myId);
  const readyCount = S.players.filter(p => p.connected && p.ready).length;
  const total = S.players.filter(p => p.connected).length;
  return `<button class="${me && me.ready ? "" : "primary"}" id="readyBtn">${me && me.ready ? "✅ You're ready (tap to un-ready)" : "🙋 I'm ready"}</button>
    <p class="muted">${readyCount}/${total} ready${readyCount === total && total ? " — everyone is ready!" : " — game starts when everyone is ready"}</p>`;
}
function bindReady() {
  const b = document.getElementById("readyBtn");
  if (b) b.onclick = () => { const me = S.players.find(p => p.id === S.myId); socket.emit("ready", { ready: !(me && me.ready) }); };
}
function allReady() { const ps = S.players.filter(p => p.connected); return ps.length > 0 && ps.every(p => p.ready); }
function renderLobby() {
  const tv = S.isTV;
  app.innerHTML = `${header()}
    <div class="card"><p class="muted">Friends join on their phones with this code:</p>
    <div class="big-code">${S.code}</div>${playersHtml()}
    ${S.isHost ? `<button id="togglePublic">${S.isPublic ? "🌐 Public lobby — listed for anyone to join. Tap to make private" : "🔒 Private lobby — code only. Tap to make public"}</button>` : `<p class="muted">${S.isPublic ? "🌐 Public lobby" : "🔒 Private lobby"}</p>`}</div>
    <div class="card"><h2>${S.isHost ? "Pick a game" : "Host is picking a game…"}</h2>
    <div class="mode-grid">${Object.entries(S.modes).map(([key, m]) => `
      <button class="mode-card ${S.mode === key ? "selected" : ""}" data-mode="${key}" ${S.isHost ? "" : "disabled"}>
        <div class="mname"><span class="micon">${MODE_ICONS[key] || "🎮"}</span>${esc(m.name)}</div></button>`).join("")}</div>
    <p class="muted mode-desc">${MODE_ICONS[S.mode] || ""} <b>${esc(S.modes[S.mode].name)}</b> — ${esc(S.modes[S.mode].desc)}</p>
    <button id="how">🔊 Hear how to play</button>
    ${S.isHost ? `${S.mode === "knowme" ? `<label class="muted">10 questions per person (7 multiple choice + 3 one-word)</label><select id="rounds" style="display:none"><option>${S.options.rounds}</option></select>` : S.mode === "drawguess" ? `<label class="muted">Guess time (everyone draws once)</label>
      <select id="guessTime">${[30, 40, 50, 60].map(n => `<option value="${n}" ${Number(S.options.guessTime) === n ? "selected" : ""}>${n} seconds to guess</option>`).join("")}</select>
      <select id="rounds" style="display:none"><option>${S.options.rounds}</option></select>`
      : `<label class="muted">Rounds</label>
      <select id="rounds">${[3, 5, 7, 10, 15, 20].map(n => `<option ${S.options.rounds === n ? "selected" : ""}>${n}</option>`).join("")}</select>`}
      ${S.mode === "story" ? `<label class="muted">Story mode</label>
      <select id="storyMode"><option value="solo" ${S.options.storyMode === "solo" ? "selected" : ""}>Solo — everyone for themselves, 3 drumsticks each</option>
      <option value="teams" ${(S.options.storyMode === "teams" || S.options.storyMode === "team") ? "selected" : ""}>Teams — pick Team 1 or Team 2, shared drumsticks per team</option></select>` : ""}
      <button class="primary" id="start" ${allReady() ? "" : "disabled"}>▶ Start ${esc(S.modes[S.mode].name)}${allReady() ? "" : " (waiting for everyone to be ready)"}</button>
      ${allReady() ? "" : `<button id="forceStart">Force start anyway</button>`}` : ""}
    ${readyHtml()}
    </div>${tv ? "" : ""}`;
  bindHeader(); bindReady();
  const tp = document.getElementById("togglePublic"); if (tp) tp.onclick = () => socket.emit("setPublic", { isPublic: !S.isPublic });
  document.querySelectorAll("[data-mode]").forEach(el => el.onclick = () => {
    if (!socket.connected) { toast("Reconnecting… tap again in a second."); return; }
    document.querySelectorAll("[data-mode]").forEach(x => x.classList.remove("selected"));
    el.classList.add("selected");
    socket.emit("setMode", { mode: el.dataset.mode });
  });
  document.getElementById("how").onclick = () => speak(HOW[S.mode]);
  const doStart = (force) => {
    if (!socket.connected) { toast("Reconnecting… tap Start again in a second."); return; }
    const opts = { rounds: Number(document.getElementById("rounds").value) };
    const sm = document.getElementById("storyMode"); if (sm) opts.storyMode = sm.value;
    const gt = document.getElementById("guessTime"); if (gt) opts.guessTime = Number(gt.value);
    socket.emit("setOptions", opts);
    setTimeout(() => socket.emit("startGame", { force: !!force }), 60);
  };
  const start = document.getElementById("start");
  if (start) start.onclick = () => { start.textContent = "▶ Starting…"; start.disabled = true; doStart(false); };
  const fs = document.getElementById("forceStart");
  if (fs) fs.onclick = () => { fs.textContent = "▶ Force starting…"; fs.disabled = true; doStart(true); };
}
function renderFinal() {
  const g = S.game;
  let extra = "";
  if (g && g.taste) extra = `<div class="card"><h2>👅 Taste rankings</h2><table class="scores">
    ${g.taste.map((t, i) => `<tr><td>${i === 0 ? "👑 Best taste: " : i === g.taste.length - 1 ? "🤢 Worst taste: " : (i + 1) + ". "}${esc(t.name)}</td><td class="pts">${t.pts}</td></tr>`).join("")}</table></div>`;
  if (g && g.redFlagPerson) extra = `<div class="card"><h2>🚩 The Red Flag</h2><p class="prompt">${esc(g.redFlagPerson)} answered least like everyone else. A walking red flag.</p></div>`;
  if (g && g.friendRanks) extra = `<div class="card"><h2>💛 Friend rankings</h2>${g.friendRanks.map(f => `<p class="prompt">${esc(f.name)} — ${esc(f.rank)} ${f.hearts ? "❤️".repeat(f.hearts) : "👻"}</p>`).join("")}</div>`;
  if (g && g.winners) extra = `<div class="card"><h2>🏆 Survivors</h2>${g.winners.map(w => `<p class="prompt">${esc(w)}</p>`).join("")}</div>`;
  app.innerHTML = `${header()}<h1>🏆 Final scores</h1>${extra}${scoreboardHtml("Final scoreboard")}
    ${playersHtml()}
    ${S.isHost ? `<button class="primary" id="rematch" ${allReady() ? "" : "disabled"}>Rematch${allReady() ? "" : " (waiting for everyone to be ready)"}</button>${allReady() ? "" : `<button id="forceRematch">Force rematch anyway</button>`}<button id="lobby2">Back to lobby / change game</button>` : `<p class="muted">Waiting for host…</p>`}
    ${readyHtml()}`;
  bindHeader(); bindReady();
  const tp = document.getElementById("togglePublic"); if (tp) tp.onclick = () => socket.emit("setPublic", { isPublic: !S.isPublic });
  const r = document.getElementById("rematch"), l = document.getElementById("lobby2");
  if (r) r.onclick = () => socket.emit("startGame", { force: false });
  const fr = document.getElementById("forceRematch");
  if (fr) fr.onclick = () => socket.emit("startGame", { force: true });
  if (l) l.onclick = () => socket.emit("backToLobby");
}
renderHome();
