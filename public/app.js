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
// with gradients/highlights for a touch of realism, bold outlines, readable
// small on dark tiles and white selected tiles. Gradient IDs prefixed per mode.
const MODE_ICONS = {
  funniest: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><linearGradient id="mi-fun-bub" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="0.7" stop-color="#eef2f6"/><stop offset="1" stop-color="#c9d4df"/></linearGradient><radialGradient id="mi-fun-face" cx="0.35" cy="0.3" r=".85"><stop offset="0" stop-color="#fff3d6"/><stop offset="1" stop-color="#f2c79b"/></radialGradient></defs><path d="M4 3.5h16a2.5 2.5 0 0 1 2.5 2.5v9A2.5 2.5 0 0 1 20 17.5H9.5L4 21.5v-4H4A2.5 2.5 0 0 1 1.5 15V6A2.5 2.5 0 0 1 4 3.5z" fill="url(#mi-fun-bub)" stroke="#222222" stroke-linejoin="round" stroke-width="1.5"/><circle cx="12" cy="10.5" r="5.6" fill="url(#mi-fun-face)" stroke="#222222" stroke-linejoin="round" stroke-width="1.2"/><path d="M8.2 9.2q1.2-1.5 2.4 0M13.4 9.2q1.2-1.5 2.4 0" fill="none" stroke="#222" stroke-width="1.5" stroke-linecap="round"/><path d="M8.6 11.8q3.4 3.2 6.8 0q-.5 3.4-3.4 3.4t-3.4-3.4z" fill="#7a2e22" stroke="#222" stroke-width="1"/><path d="M9.2 12.3q2.8 2.2 5.6 0l-.3 1.1H9.5z" fill="#fff"/><path d="M10.4 14.7q1.6-.9 3.2 0q-.5 1-1.6 1t-1.6-1z" fill="#e56b7a"/><ellipse cx="7.6" cy="6.2" rx="3.2" ry="1.1" fill="#fff" opacity=".75" transform="rotate(-14 7.6 6.2)"/></svg>`,
  trivia: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><linearGradient id="mi-tri-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d8e2ec"/></linearGradient><linearGradient id="mi-tri-edge" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7a6b"/><stop offset="0.5" stop-color="#d92b2b"/><stop offset="1" stop-color="#8f1414"/></linearGradient></defs><path d="M12 3.2 22.2 20.8H1.8z" fill="url(#mi-tri-fill)" stroke="url(#mi-tri-edge)" stroke-width="2.4" stroke-linejoin="round"/><path d="M12 6.2 18.6 18H5.4z" fill="none" stroke="#d92b2b" stroke-width=".7" opacity=".45" stroke-linejoin="round"/><text x="12" y="18.6" font-size="11" font-weight="900" text-anchor="middle" fill="#1c2733" font-family="system-ui,sans-serif">?</text><ellipse cx="8.6" cy="10.5" rx="2.6" ry="4.6" fill="#fff" opacity=".55" transform="rotate(24 8.6 10.5)"/></svg>`,
  trivia_sw: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><linearGradient id="mi-sw-hilt" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f2f5f8"/><stop offset="0.45" stop-color="#aeb9c4"/><stop offset="0.55" stop-color="#6d7885"/><stop offset="1" stop-color="#39424c"/></linearGradient></defs><line x1="9.5" y1="14.5" x2="20" y2="4" stroke="#2f6fd0" stroke-width="5.6" stroke-linecap="round" opacity=".38"/><line x1="9.5" y1="14.5" x2="20" y2="4" stroke="#4da3ff" stroke-width="3.9" stroke-linecap="round"/><line x1="9.5" y1="14.5" x2="20" y2="4" stroke="#eaf6ff" stroke-width="1.5" stroke-linecap="round"/><path d="M4.2 19.8 9.5 14.5l2.7 2.7-5.3 5.3z" fill="url(#mi-sw-hilt)" stroke="#222222" stroke-linejoin="round" stroke-width="1.3"/><path d="M6.1 17.9l2.7 2.7M7.8 16.2l2.7 2.7" stroke="#222" stroke-width="1.1"/><rect x="8.6" y="13.2" width="3.4" height="1.7" rx=".6" fill="#39424c" transform="rotate(-45 10.3 14)"/><circle cx="6.4" cy="20.2" r=".85" fill="#d92b2b" stroke="#222" stroke-width=".7"/></svg>`,
  trivia_hp: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><linearGradient id="mi-hp-hat" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7db8ff"/><stop offset="0.55" stop-color="#2f6fd0"/><stop offset="1" stop-color="#173f78"/></linearGradient><linearGradient id="mi-hp-brim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b97e8"/><stop offset="1" stop-color="#1d4c8c"/></linearGradient></defs><path d="M12.4 2.2q.7 3.4 2.2 6.2 1.7 3.2 3.7 7.4H6.2L9 9.6q1.8-3.9 3.4-7.4z" fill="url(#mi-hp-hat)" stroke="#222222" stroke-linejoin="round" stroke-width="1.5"/><path d="M11.4 5.2q-.8 4.6-1.9 10.6M14 8q1.2 3.4 2.6 7.8" fill="none" stroke="#173f78" stroke-width="1" opacity=".65"/><path d="M6.8 13.2h11.1l.4 2.6H6.2z" fill="#173f78"/><circle cx="9.6" cy="10.8" r=".75" fill="#fff"/><path d="M14.8 11.2l.45 1.1 1.1.45-1.1.45-.45 1.1-.45-1.1-1.1-.45 1.1-.45z" fill="#fff"/><ellipse cx="12" cy="17.8" rx="9.7" ry="3" fill="url(#mi-hp-brim)" stroke="#222222" stroke-linejoin="round" stroke-width="1.5"/><ellipse cx="9" cy="16.9" rx="4.6" ry="1" fill="#bcd9ff" opacity=".65"/><path d="M20 2.6l.6 1.6 1.6.6-1.6.6L20 7l-.6-1.6-1.6-.6 1.6-.6z" fill="#fff" stroke="#222" stroke-width=".9"/></svg>`,
  trivia_shit: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><radialGradient id="mi-shit-body" cx="0.38" cy="0.28" r=".85"><stop offset="0" stop-color="#c98d54"/><stop offset="0.55" stop-color="#8a5a33"/><stop offset="1" stop-color="#5b3a1e"/></radialGradient></defs><path d="M12 2.8q3.8 2.6 2.1 5.8q4.7.4 5.3 4.1q3.1.8 2.9 3.8Q21.8 20.2 17 20.2H7Q2.2 20.2 1.7 16.5q-.2-3 2.9-3.8.6-3.7 5.3-4.1Q8.2 5.4 12 2.8z" fill="url(#mi-shit-body)" stroke="#222222" stroke-linejoin="round" stroke-width="1.5"/><path d="M5.4 13.1q6.6 2.4 13.2 0M7.6 9.2q4.4 1.7 8.8 0" fill="none" stroke="#5b3a1e" stroke-width="1.1" opacity=".7"/><ellipse cx="8.2" cy="7.4" rx="2.5" ry="1.25" fill="#fff" opacity=".5" transform="rotate(-24 8.2 7.4)"/><circle cx="9" cy="15.6" r="1.15" fill="#fff"/><circle cx="15" cy="15.6" r="1.15" fill="#fff"/><circle cx="9.2" cy="15.8" r=".5" fill="#222"/><circle cx="15.2" cy="15.8" r=".5" fill="#222"/><path d="M9.6 18.1q2.4 1.5 4.8 0" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/></svg>`,
  faker: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><linearGradient id="mi-fak-mask" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#c3cfdb"/></linearGradient><radialGradient id="mi-fak-glass" cx="0.35" cy="0.3" r=".85"><stop offset="0" stop-color="#dff1ff"/><stop offset="1" stop-color="#8fc2f2"/></radialGradient></defs><path d="M2.8 5.6q9.2-3.2 18.4 0q.1 7.2-4.7 9.9Q12 17.9 7.5 15.5Q2.7 12.8 2.8 5.6z" fill="url(#mi-fak-mask)" stroke="#222222" stroke-linejoin="round" stroke-width="1.5"/><path d="M12 3.6v13.2q4.5-2.2 4.9-11.2z" fill="#9fb2c4" opacity=".38"/><ellipse cx="7.8" cy="9.9" rx="2.3" ry="1.55" fill="#1c2733"/><ellipse cx="16.2" cy="9.9" rx="2.3" ry="1.55" fill="#1c2733"/><path d="M5.2 7.4q2.6-1.2 5.2 0M13.6 7.4q2.6-1.2 5.2 0" fill="none" stroke="#222" stroke-width="1.1" stroke-linecap="round"/><circle cx="16.6" cy="16.6" r="4.5" fill="url(#mi-fak-glass)" fill-opacity=".32" stroke="#2f6fd0" stroke-width="2"/><path d="M14.1 14.2a3.4 3.4 0 0 1 2.2-1.5" fill="none" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/><line x1="19.9" y1="19.9" x2="22.7" y2="22.7" stroke="#222" stroke-width="2.6" stroke-linecap="round"/><line x1="20.2" y1="19.6" x2="22.4" y2="21.8" stroke="#6d7885" stroke-width="1" stroke-linecap="round"/></svg>`,
  drawing: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><radialGradient id="mi-drw-pal" cx="0.4" cy="0.32" r=".85"><stop offset="0" stop-color="#f2c79b"/><stop offset="0.6" stop-color="#e0aa6e"/><stop offset="1" stop-color="#a8743c"/></radialGradient></defs><path d="M12 2.8a9.2 9.2 0 1 0 0 18.4q-2.6 0-2.6-2.6t2.1-2.6q1.9 0 2.6-1.6.6-1.3 2.3-1.3h2.3a3.1 3.1 0 0 0 3.1-3.1Q21.8 2.8 12 2.8z" fill="url(#mi-drw-pal)" stroke="#222222" stroke-linejoin="round" stroke-width="1.5"/><path d="M5 8.5q4 2 9 1M4.2 13q3.4 1.6 7 .8" fill="none" stroke="#a8743c" stroke-width=".8" opacity=".65"/><circle cx="7.4" cy="8.8" r="2" fill="#d92b2b" stroke="#222" stroke-width=".9"/><ellipse cx="6.7" cy="8.0" rx="0.84" ry="0.52" fill="#ff9a8a" opacity=".9" transform="rotate(-25 7.4 8.8)"/><circle cx="12" cy="6.5" r="2" fill="#2f6fd0" stroke="#222" stroke-width=".9"/><ellipse cx="11.3" cy="5.7" rx="0.84" ry="0.52" fill="#9cc8ff" opacity=".9" transform="rotate(-25 12 6.5)"/><circle cx="16.6" cy="9.2" r="2" fill="#2fae5f" stroke="#222" stroke-width=".9"/><ellipse cx="15.900000000000002" cy="8.399999999999999" rx="0.84" ry="0.52" fill="#9fe8bb" opacity=".9" transform="rotate(-25 16.6 9.2)"/><circle cx="7.7" cy="14.4" r="1.75" fill="#e8edf2" stroke="#222" stroke-width=".9"/><ellipse cx="7.0875" cy="13.700000000000001" rx="0.735" ry="0.455" fill="#ffffff" opacity=".9" transform="rotate(-25 7.7 14.4)"/><circle cx="16.8" cy="17.6" r="1.55" fill="#8a5a33" stroke="#222" stroke-width="1"/></svg>`,
  drawguess: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><linearGradient id="mi-dg-body" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7db8ff"/><stop offset="0.5" stop-color="#2f6fd0"/><stop offset="1" stop-color="#173f78"/></linearGradient><linearGradient id="mi-dg-eraser" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb3c0"/><stop offset="1" stop-color="#e56b7a"/></linearGradient></defs><path d="M3.8 20.2l1.1-4.4L16.2 4.5a2.3 2.3 0 0 1 3.3 3.3L8.2 19.1z" fill="url(#mi-dg-body)" stroke="#222222" stroke-linejoin="round" stroke-width="1.5"/><path d="M6.6 14.1 17.8 2.9M8.8 16.3 20 5.1" stroke="#173f78" stroke-width=".9" opacity=".7"/><path d="M15.3 3.6l2.6-1.1a2.3 2.3 0 0 1 3.3 3.3l-1.1 2.6z" fill="url(#mi-dg-eraser)" stroke="#222222" stroke-linejoin="round" stroke-width="1.2"/><path d="M15.3 3.6l4.8 4.8-1.4 1.4-4.8-4.8z" fill="#cfd6dd" stroke="#222" stroke-width="1"/><path d="M3.8 20.2l1.1-4.4 3.3 3.3z" fill="#f2c79b" stroke="#222222" stroke-linejoin="round" stroke-width="1.2"/><path d="M3.8 20.2l1.7-1.7 1.1 1.1z" fill="#222"/><text x="18.6" y="21.8" font-size="10.5" font-weight="900" text-anchor="middle" fill="#d92b2b" stroke="#ffffff" stroke-width=".7" font-family="system-ui,sans-serif">?</text></svg>`,
  house: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><linearGradient id="mi-hou-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#cfd9e4"/></linearGradient><linearGradient id="mi-hou-roof" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff7a6b"/><stop offset="0.55" stop-color="#d92b2b"/><stop offset="1" stop-color="#8f1414"/></linearGradient></defs><path d="M5 10.5V20h14v-9.5z" fill="url(#mi-hou-wall)" stroke="#222222" stroke-linejoin="round" stroke-width="1.5"/><path d="M12 2.6 22.4 11h-3L12 5.4 4.6 11h-3z" fill="url(#mi-hou-roof)" stroke="#222222" stroke-linejoin="round" stroke-width="1.4"/><path d="M6.4 9.2h11.2M8.4 7h7.2" stroke="#8f1414" stroke-width=".8" opacity=".65"/><rect x="15.8" y="4.6" width="2.6" height="3.6" fill="#8a5a33" stroke="#222" stroke-width="1"/><rect x="10.1" y="14.2" width="3.8" height="5.8" rx=".5" fill="#7a4a26" stroke="#222" stroke-width="1.1"/><circle cx="13.1" cy="17.2" r=".45" fill="#f2c79b"/><rect x="6.4" y="12.6" width="2.9" height="2.9" fill="#9cc8ff" stroke="#222" stroke-width="1"/><rect x="14.7" y="12.6" width="2.9" height="2.9" fill="#9cc8ff" stroke="#222" stroke-width="1"/><path d="M7.85 12.6v2.9M6.4 14.05h2.9M16.15 12.6v2.9M14.7 14.05h2.9" stroke="#222" stroke-width=".7"/><path d="M6.7 12.9l1.6 2.3M15 12.9l1.6 2.3" stroke="#fff" stroke-width=".8" opacity=".85"/></svg>`,
  mostlikely: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><radialGradient id="mi-ml-out" cx="0.35" cy="0.3" r=".85"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#c3cfdb"/></radialGradient><radialGradient id="mi-ml-red" cx="0.35" cy="0.3" r=".85"><stop offset="0" stop-color="#ff8a7a"/><stop offset="1" stop-color="#b81c1c"/></radialGradient></defs><circle cx="10.8" cy="13.2" r="8.7" fill="url(#mi-ml-out)" stroke="#222222" stroke-linejoin="round" stroke-width="1.5"/><circle cx="10.8" cy="13.2" r="5.7" fill="url(#mi-ml-red)"/><circle cx="10.8" cy="13.2" r="2.7" fill="url(#mi-ml-out)" stroke="#222" stroke-width=".8"/><ellipse cx="7.4" cy="8.6" rx="3.4" ry="1.5" fill="#fff" opacity=".55" transform="rotate(-28 7.4 8.6)"/><path d="M10.8 13.2 19.6 4.4" stroke="#7a4a26" stroke-width="2" stroke-linecap="round"/><path d="M10.8 13.2 19.6 4.4" stroke="#c98d54" stroke-width=".9" stroke-linecap="round"/><path d="M20.6 2.8l-5 .7 3.7 3.7z" fill="#2f6fd0" stroke="#222222" stroke-linejoin="round" stroke-width="1.1"/><path d="M20.6 2.8l-2.2 3 3 .8z" fill="#173f78"/></svg>`,
  restaurant: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><linearGradient id="mi-res-bun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6cf9a"/><stop offset="0.6" stop-color="#e0aa6e"/><stop offset="1" stop-color="#b57e42"/></linearGradient><linearGradient id="mi-res-patty" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9a6535"/><stop offset="1" stop-color="#5b3a1e"/></linearGradient><linearGradient id="mi-res-let" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5fd68a"/><stop offset="1" stop-color="#1f7a42"/></linearGradient></defs><path d="M3.8 10.6a8.2 6.4 0 0 1 16.4 0z" fill="url(#mi-res-bun)" stroke="#222222" stroke-linejoin="round" stroke-width="1.5"/><ellipse cx="8.4" cy="6.4" rx="3.6" ry="1.4" fill="#fff" opacity=".5" transform="rotate(-16 8.4 6.4)"/><ellipse cx="7.5" cy="7.6" rx="1.05" ry=".55" fill="#fff3d6" stroke="#a8743c" stroke-width=".45" transform="rotate(-25 7.5 7.6)"/><ellipse cx="10.5" cy="6.3" rx="1.05" ry=".55" fill="#fff3d6" stroke="#a8743c" stroke-width=".45" transform="rotate(15 10.5 6.3)"/><ellipse cx="13.8" cy="6.4" rx="1.05" ry=".55" fill="#fff3d6" stroke="#a8743c" stroke-width=".45" transform="rotate(-10 13.8 6.4)"/><ellipse cx="16.6" cy="7.8" rx="1.05" ry=".55" fill="#fff3d6" stroke="#a8743c" stroke-width=".45" transform="rotate(30 16.6 7.8)"/><ellipse cx="9" cy="9.3" rx="1.05" ry=".55" fill="#fff3d6" stroke="#a8743c" stroke-width=".45" transform="rotate(40 9 9.3)"/><ellipse cx="15" cy="9.4" rx="1.05" ry=".55" fill="#fff3d6" stroke="#a8743c" stroke-width=".45" transform="rotate(-35 15 9.4)"/><ellipse cx="12.2" cy="8.2" rx="1.05" ry=".55" fill="#fff3d6" stroke="#a8743c" stroke-width=".45" transform="rotate(5 12.2 8.2)"/><path d="M2.8 12.4q3.1 2.4 6.2 0t6.2 0 6 0v2q-3 2.2-6 0t-6.2 0-6.2 0z" fill="url(#mi-res-let)" stroke="#222222" stroke-linejoin="round" stroke-width="1.1"/><path d="M4.5 13.6q2.2-1.4 4.5 0t4.5 0 4.5 0" fill="none" stroke="#145c2e" stroke-width=".8" opacity=".7"/><path d="M5 14.9h14l-2.2 2.4-2.4-1.7-2.4 1.7-2.4-1.7-2.4 1.7z" fill="#f2f5f8" stroke="#222" stroke-width=".9" stroke-linejoin="round"/><rect x="3.3" y="16.4" width="17.4" height="3.1" rx="1.55" fill="url(#mi-res-patty)" stroke="#222222" stroke-linejoin="round" stroke-width="1.2"/><circle cx="7" cy="18" r=".45" fill="#3d2612"/><circle cx="12" cy="18.3" r=".45" fill="#3d2612"/><circle cx="17" cy="18" r=".45" fill="#3d2612"/><path d="M3.8 20.3h16.4a8.2 3.1 0 0 1-16.4 0z" fill="url(#mi-res-bun)" stroke="#222222" stroke-linejoin="round" stroke-width="1.4"/></svg>`,
  brand: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><linearGradient id="mi-br-red" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff8a7a"/><stop offset="0.35" stop-color="#d92b2b"/><stop offset="0.75" stop-color="#a81a1a"/><stop offset="1" stop-color="#6e0f0f"/></linearGradient><linearGradient id="mi-br-blue" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8fc2f2"/><stop offset="0.35" stop-color="#2f6fd0"/><stop offset="0.75" stop-color="#1d4c8c"/><stop offset="1" stop-color="#102f57"/></linearGradient><linearGradient id="mi-br-top" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffffff"/><stop offset="0.5" stop-color="#cfd6dd"/><stop offset="1" stop-color="#8b97a5"/></linearGradient></defs><rect x="2.8" y="6" width="7.6" height="15.2" rx="1.5" fill="url(#mi-br-red)" stroke="#222222" stroke-linejoin="round" stroke-width="1.5"/><ellipse cx="6.6" cy="6" rx="3.8" ry="1.45" fill="url(#mi-br-top)" stroke="#222" stroke-width="1.1"/><ellipse cx="6.6" cy="6" rx="2.2" ry=".8" fill="none" stroke="#6d7885" stroke-width=".8"/><rect x="3.9" y="7.4" width="1.3" height="12.6" rx=".65" fill="#fff" opacity=".5"/><path d="M2.8 12q3.8 2.5 7.6 0v3.2q-3.8 2.5-7.6 0z" fill="#fff" opacity=".95"/><path d="M2.8 12q3.8 2.5 7.6 0" fill="none" stroke="#d92b2b" stroke-width="1"/><circle cx="6.6" cy="13.9" r="1.15" fill="#d92b2b"/><rect x="13.6" y="6" width="7.6" height="15.2" rx="1.5" fill="url(#mi-br-blue)" stroke="#222222" stroke-linejoin="round" stroke-width="1.5"/><ellipse cx="17.4" cy="6" rx="3.8" ry="1.45" fill="url(#mi-br-top)" stroke="#222" stroke-width="1.1"/><ellipse cx="17.4" cy="6" rx="2.2" ry=".8" fill="none" stroke="#6d7885" stroke-width=".8"/><rect x="14.7" y="7.4" width="1.3" height="12.6" rx=".65" fill="#fff" opacity=".5"/><path d="M13.6 12q3.8 2.5 7.6 0v3.2q-3.8 2.5-7.6 0z" fill="#fff" opacity=".95"/><path d="M13.6 12q3.8 2.5 7.6 0" fill="none" stroke="#2f6fd0" stroke-width="1"/><circle cx="17.4" cy="13.9" r="1.15" fill="#2f6fd0"/></svg>`,
  wyr: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><linearGradient id="mi-wyr-red" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff8a7a"/><stop offset="1" stop-color="#a81a1a"/></linearGradient><linearGradient id="mi-wyr-blue" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fc2f2"/><stop offset="1" stop-color="#1d4c8c"/></linearGradient></defs><path d="M12 21.5v-6" stroke="#39424c" stroke-width="3.4" stroke-linecap="round"/><path d="M12 21.5v-6" stroke="#cfd6dd" stroke-width="2" stroke-linecap="round"/><path d="M12 15.5Q12 8.2 5.2 6.4" fill="none" stroke="url(#mi-wyr-red)" stroke-width="3.1" stroke-linecap="round"/><path d="M12 15.5q0-7.3 6.8-9.1" fill="none" stroke="url(#mi-wyr-blue)" stroke-width="3.1" stroke-linecap="round"/><path d="M11.3 14.6Q11.1 8.6 5.6 6.9M12.7 14.6q.2-6 5.7-7.7" fill="none" stroke="#fff" stroke-width=".9" opacity=".65" stroke-linecap="round"/><path d="M2.2 3.2 6.2 3.8 5.4 7.8z" fill="url(#mi-wyr-red)" stroke="#222222" stroke-linejoin="round" stroke-width="1.1"/><path d="M21.8 3.2 17.8 3.8l.8 4z" fill="url(#mi-wyr-blue)" stroke="#222222" stroke-linejoin="round" stroke-width="1.1"/><circle cx="12" cy="15.5" r="1.5" fill="#fff" stroke="#222" stroke-width="1"/></svg>`,
  story: "__DRUMSTICK__",
  redflags: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><linearGradient id="mi-rf-flag" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff8a7a"/><stop offset="0.45" stop-color="#d92b2b"/><stop offset="0.75" stop-color="#b81c1c"/><stop offset="1" stop-color="#8f1414"/></linearGradient><linearGradient id="mi-rf-pole" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f2f5f8"/><stop offset="0.5" stop-color="#aeb9c4"/><stop offset="1" stop-color="#5c6773"/></linearGradient></defs><rect x="4.9" y="2.4" width="2.1" height="19.4" rx="1" fill="url(#mi-rf-pole)" stroke="#222222" stroke-linejoin="round" stroke-width="1.1"/><circle cx="5.95" cy="2.4" r="1.35" fill="#cfd6dd" stroke="#222" stroke-width="1"/><path d="M7 3.4q4.8-2.1 9.8-.2l3.4.7q-1.6 1.7-1.6 3.5t1.6 3.5l-3.4.7Q11.8 10 7 11.4z" fill="url(#mi-rf-flag)" stroke="#222222" stroke-linejoin="round" stroke-width="1.5"/><path d="M10.6 3q-.7 3.9 0 7.8M14.6 3.1q-.7 3.8 0 7.6" fill="none" stroke="#8f1414" stroke-width="1" opacity=".6"/><path d="M8.2 4.2q4-1.6 8.2-.3" fill="none" stroke="#ffb3a6" stroke-width="1.1" opacity=".85" stroke-linecap="round"/></svg>`,
  knowme: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><defs><radialGradient id="mi-km-heart" cx="0.34" cy="0.26" r=".85"><stop offset="0" stop-color="#ff9a8a"/><stop offset="0.45" stop-color="#e03434"/><stop offset="1" stop-color="#8f1414"/></radialGradient></defs><path d="M12 20.8S3.2 15.2 3.2 9.2A4.8 4.8 0 0 1 12 5.7a4.8 4.8 0 0 1 8.8 3.5C20.8 15.2 12 20.8 12 20.8z" fill="url(#mi-km-heart)" stroke="#222222" stroke-linejoin="round" stroke-width="1.5"/><ellipse cx="7.7" cy="8.3" rx="2.5" ry="1.5" fill="#fff" opacity=".65" transform="rotate(-28 7.7 8.3)"/><text x="12" y="14.8" font-size="9.5" font-weight="900" text-anchor="middle" fill="#ffffff" stroke="#8f1414" stroke-width=".4" font-family="system-ui,sans-serif">?</text></svg>`,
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
  const edge = "#33200e", gid = broken ? "ds-wood-b" : "ds-wood";
  const defs = `<defs><linearGradient id="${gid}" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="${broken ? "#8a6844" : "#b57e42"}"/><stop offset=".45" stop-color="${broken ? "#b08a5e" : "#e0aa6e"}"/><stop offset="1" stop-color="${broken ? "#d3ac7c" : "#f6cf9a"}"/></linearGradient><radialGradient id="${gid}-bead" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#fbe3bb"/><stop offset=".6" stop-color="${broken ? "#b08a5e" : "#e0aa6e"}"/><stop offset="1" stop-color="#a8743c"/></radialGradient></defs>`;
  const bead = `<ellipse cx="18.4" cy="5.6" rx="3.3" ry="2.1" fill="url(#${gid}-bead)" stroke="${edge}" stroke-width="1.3" transform="rotate(-45 18.4 5.6)"/><ellipse cx="17.3" cy="4.6" rx="1.5" ry=".7" fill="#fff" opacity=".65" transform="rotate(-45 17.3 4.6)"/>`;
  const grain = `<path d="M5.6 19.4 14.6 9.4M4.6 18.2 12.8 9.6" stroke="#a8743c" stroke-width=".65" opacity=".7" stroke-linecap="round"/>`;
  const body = broken
    // two snapped pieces with a jagged break and a clear gap
    ? `<polygon points="2.9,18.9 8.7,13.1 10.3,13.9 9.4,15.2 11,15.5 5.1,21.1" fill="url(#${gid})" stroke="${edge}" stroke-width="1.3" stroke-linejoin="round"/>
       <polygon points="12.2,11.6 13.7,12.1 12.9,10.7 14.4,10.9 16.9,7.9 16,7 13.5,9.6" fill="url(#${gid})" stroke="${edge}" stroke-width="1.3" stroke-linejoin="round"/>${grain}${bead}`
    // one tapered stick: thick butt, thin neck, bead tip
    : `<polygon points="2.9,18.9 16,7 17,7.9 5.1,21.1" fill="url(#${gid})" stroke="${edge}" stroke-width="1.3" stroke-linejoin="round"/>
       <line x1="5.2" y1="19.2" x2="14.8" y2="8.8" stroke="#fff3d6" stroke-width="1.1" stroke-linecap="round" opacity=".9"/>${grain}${bead}`;
  return `<svg width="1.25em" height="1.25em" viewBox="0 0 24 24" style="vertical-align:-0.28em${broken ? ";opacity:.68" : ""}" role="img" aria-label="${broken ? "broken drumstick" : "drumstick"}">${defs}${body}</svg>`;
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
