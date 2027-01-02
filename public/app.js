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

// Custom mode icons (Kevin: custom emojis, not generic ones) — simple SVG,
// bold outlines, readable small on dark tiles and white selected tiles.
const MODE_ICONS = {
  funniest: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><path d="M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" fill="#ffffff" stroke="#222222" stroke-width="1.6" stroke-linejoin="round"/><path d="M6.5 9.5q1.5-1.8 3 0M14.5 9.5q1.5-1.8 3 0" fill="none" stroke="#222222" stroke-width="1.7" stroke-linecap="round"/><path d="M8 12.5q4 3.5 8 0q-.6 3-4 3t-4-3z" fill="#222222"/></svg>`,
  trivia: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><path d="M12 3.5 22 20.5H2z" fill="#ffffff" stroke="#d92b2b" stroke-width="2.2" stroke-linejoin="round"/><text x="12" y="18.5" font-size="11" font-weight="900" text-anchor="middle" fill="#222222" font-family="system-ui,sans-serif">?</text></svg>`,
  trivia_sw: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><line x1="9" y1="15" x2="19.5" y2="4.5" stroke="#4da3ff" stroke-width="4.2" stroke-linecap="round"/><line x1="9" y1="15" x2="19.5" y2="4.5" stroke="#d6ecff" stroke-width="1.6" stroke-linecap="round"/><path d="M4.5 19.5 9 15l2.5 2.5L7 22z" fill="#cfd6dd" stroke="#222222" stroke-width="1.4" stroke-linejoin="round"/><line x1="6" y1="18" x2="8.5" y2="20.5" stroke="#222222" stroke-width="1.3"/></svg>`,
  trivia_hp: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><path d="M12 2.5q1 5 4.5 9.5L18 16H6.5L9 10.5Q11 6 12 2.5z" fill="#4da3ff" stroke="#222222" stroke-width="1.6" stroke-linejoin="round"/><ellipse cx="12" cy="17.5" rx="9.5" ry="2.8" fill="#4da3ff" stroke="#222222" stroke-width="1.6"/><path d="M19.5 3l.7 1.8L22 5.5l-1.8.7L19.5 8l-.7-1.8L17 5.5l1.8-.7z" fill="#ffffff" stroke="#222222" stroke-width="1"/></svg>`,
  trivia_shit: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><path d="M12 3q3.5 2.5 2 5.5q4.5.5 5 4q3 .8 2.8 3.7Q21.5 20 17 20H7Q2.5 20 2.2 16.2Q2 13.3 5 12.5q.5-3.5 5-4Q8.5 5.5 12 3z" fill="#8a5a33" stroke="#222222" stroke-width="1.6" stroke-linejoin="round"/><circle cx="9" cy="15.5" r="1.1" fill="#ffffff"/><circle cx="15" cy="15.5" r="1.1" fill="#ffffff"/><path d="M9.5 18q2.5 1.6 5 0" fill="none" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round"/></svg>`,
  faker: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><path d="M3 6q9-3 18 0q0 7-4.5 9.5Q12 18 7.5 15.5Q3 13 3 6z" fill="#ffffff" stroke="#222222" stroke-width="1.6" stroke-linejoin="round"/><ellipse cx="8" cy="10" rx="2.2" ry="1.5" fill="#222222"/><ellipse cx="16" cy="10" rx="2.2" ry="1.5" fill="#222222"/><circle cx="16.5" cy="16.5" r="4.3" fill="rgba(77,163,255,.25)" stroke="#2f6fd0" stroke-width="2"/><line x1="19.7" y1="19.7" x2="22.5" y2="22.5" stroke="#222222" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  drawing: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18q-2.5 0-2.5-2.5t2-2.5q1.8 0 2.5-1.5.6-1.3 2.2-1.3H19a3 3 0 0 0 3-3Q22 3 12 3z" fill="#e0aa6e" stroke="#222222" stroke-width="1.6" stroke-linejoin="round"/><circle cx="7.5" cy="9" r="1.9" fill="#d92b2b" stroke="#222222"/><circle cx="12" cy="6.8" r="1.9" fill="#2f6fd0" stroke="#222222"/><circle cx="16.5" cy="9.5" r="1.9" fill="#2fae5f" stroke="#222222"/><circle cx="7.8" cy="14.5" r="1.7" fill="#ffffff" stroke="#222222"/></svg>`,
  drawguess: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z" fill="#2f6fd0" stroke="#222222" stroke-width="1.6" stroke-linejoin="round"/><path d="M4 20l1-4 3 3z" fill="#f2c79b" stroke="#222222" stroke-width="1.3" stroke-linejoin="round"/><text x="18.5" y="21.5" font-size="10" font-weight="900" text-anchor="middle" fill="#d92b2b" stroke="#ffffff" stroke-width=".6" font-family="system-ui,sans-serif">?</text></svg>`,
  house: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><path d="M12 3 22 11h-2.5v9h-5v-6h-5v6h-5v-9H2z" fill="#ffffff" stroke="#222222" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 3 22 11h-3.2L12 5.2 5.2 11H2z" fill="#d92b2b"/></svg>`,
  mostlikely: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><circle cx="11" cy="13" r="8.5" fill="#ffffff" stroke="#222222" stroke-width="1.6"/><circle cx="11" cy="13" r="5.5" fill="#d92b2b"/><circle cx="11" cy="13" r="2.6" fill="#ffffff"/><path d="M11 13 20 4" stroke="#222222" stroke-width="2" stroke-linecap="round"/><path d="M20 4l-4.5.5L20 9z" fill="#2f6fd0" stroke="#222222" stroke-width="1.2" stroke-linejoin="round"/></svg>`,
  restaurant: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><path d="M4 10a8 6 0 0 1 16 0z" fill="#e0aa6e" stroke="#222222" stroke-width="1.6" stroke-linejoin="round"/><path d="M3 12.5q3 2.2 6 0t6 0 6 0v1.8q-3 2-6 0t-6 0-6 0z" fill="#2fae5f" stroke="#222222" stroke-width="1.2" stroke-linejoin="round"/><rect x="3.5" y="15.5" width="17" height="3" rx="1.5" fill="#7a4a26" stroke="#222222" stroke-width="1.3"/><path d="M4 19.5h16a8 3.2 0 0 1-16 0z" fill="#e0aa6e" stroke="#222222" stroke-width="1.5" stroke-linejoin="round"/></svg>`,
  brand: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><rect x="3" y="6" width="7.5" height="15" rx="1.5" fill="#d92b2b" stroke="#222222" stroke-width="1.6"/><rect x="13.5" y="6" width="7.5" height="15" rx="1.5" fill="#2f6fd0" stroke="#222222" stroke-width="1.6"/><ellipse cx="6.75" cy="6" rx="3.75" ry="1.4" fill="#cfd6dd" stroke="#222222" stroke-width="1.2"/><ellipse cx="17.25" cy="6" rx="3.75" ry="1.4" fill="#cfd6dd" stroke="#222222" stroke-width="1.2"/><path d="M3 12q3.75 2.4 7.5 0v3q-3.75 2.4-7.5 0zM13.5 12q3.75 2.4 7.5 0v3q-3.75 2.4-7.5 0z" fill="#ffffff"/></svg>`,
  wyr: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><path d="M12 21v-6" stroke="#cfd6dd" stroke-width="2.6" stroke-linecap="round"/><path d="M12 15Q12 8 5.5 6.5" fill="none" stroke="#d92b2b" stroke-width="2.6" stroke-linecap="round"/><path d="M12 15q0-7 6.5-8.5" fill="none" stroke="#2f6fd0" stroke-width="2.6" stroke-linecap="round"/><path d="M2.5 3.5 6 4 5.5 7.5z" fill="#d92b2b" stroke="#222222" stroke-width="1.1" stroke-linejoin="round"/><path d="M21.5 3.5 18 4l.5 3.5z" fill="#2f6fd0" stroke="#222222" stroke-width="1.1" stroke-linejoin="round"/></svg>`,
  story: "__DRUMSTICK__",
  redflags: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><line x1="6" y1="2.5" x2="6" y2="21.5" stroke="#cfd6dd" stroke-width="2.4" stroke-linecap="round"/><path d="M6 3.5q5-2.2 10 0v7q-5-2.2-10 0z" fill="#d92b2b" stroke="#222222" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
  knowme: `<svg width="1em" height="1em" viewBox="0 0 24 24" style="vertical-align:-0.12em" role="img" aria-hidden="true"><path d="M12 20.5S3.5 15 3.5 9.3A4.6 4.6 0 0 1 12 6a4.6 4.6 0 0 1 8.5 3.3C20.5 15 12 20.5 12 20.5z" fill="#d92b2b" stroke="#222222" stroke-width="1.6" stroke-linejoin="round"/><text x="12" y="14.5" font-size="9.5" font-weight="900" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif">?</text></svg>`,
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
  const wood = broken ? "#b08a5e" : "#e0aa6e", edge = "#33200e";
  const bead = `<ellipse cx="18.4" cy="5.6" rx="3.3" ry="2.1" fill="${wood}" stroke="${edge}" stroke-width="1.3" transform="rotate(-45 18.4 5.6)"/>`;
  const body = broken
    // two snapped pieces with a jagged break and a clear gap
    ? `<polygon points="2.9,18.9 8.7,13.1 10.3,13.9 9.4,15.2 11,15.5 5.1,21.1" fill="${wood}" stroke="${edge}" stroke-width="1.3" stroke-linejoin="round"/>
       <polygon points="12.2,11.6 13.7,12.1 12.9,10.7 14.4,10.9 16.9,7.9 16,7 13.5,9.6" fill="${wood}" stroke="${edge}" stroke-width="1.3" stroke-linejoin="round"/>${bead}`
    // one tapered stick: thick butt, thin neck, bead tip
    : `<polygon points="2.9,18.9 16,7 17,7.9 5.1,21.1" fill="${wood}" stroke="${edge}" stroke-width="1.3" stroke-linejoin="round"/>
       <line x1="5.2" y1="19.2" x2="14.8" y2="8.8" stroke="#f6cf9a" stroke-width="1.1" stroke-linecap="round"/>${bead}`;
  return `<svg width="1.25em" height="1.25em" viewBox="0 0 24 24" style="vertical-align:-0.28em${broken ? ";opacity:.5" : ""}" role="img" aria-label="${broken ? "broken drumstick" : "drumstick"}">${body}</svg>`;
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
