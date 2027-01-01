// Host disconnect/rejoin: guests+TV stay, game pauses, host reclaims
// seat/score/controls with persistent token (even under a changed name).
// Run: FAST=1 node server.js &  then  node test/host-rejoin.js
const { io } = require("socket.io-client");
const URL = process.env.URL || "http://localhost:3000";
const TOKEN = "test-host-token-123456";
let failures = 0;
const assert = (c, m) => { if (!c) { failures++; console.error("FAIL:", m); } else console.log("ok:", m); };
const wait = (ms) => new Promise(r => setTimeout(r, ms));
function client(label) {
  const c = io(URL, { reconnection: false });
  c._label = label; c._state = null; c._errors = []; c._roomGone = [];
  c.on("state", s => c._state = s);
  c.on("errorMsg", m => c._errors.push(m));
  c.on("roomGone", m => c._roomGone.push(m));
  return c;
}
async function waitFor(c, pred, label, timeout = 10000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { if (c._state && pred(c._state)) return c._state; await wait(80); }
  throw new Error("timeout: " + label + " last=" + JSON.stringify(c._state && { phase: c._state.phase, mode: c._state.mode, players: c._state.players }));
}

(async () => {
  let host = client("host"), g1 = client("g1"), g2 = client("g2"), tv = client("tv");
  await wait(400);
  host.emit("createRoom", { name: "Kevin", hostToken: TOKEN });
  const s0 = await waitFor(host, s => s.phase === "lobby" && s.code, "room created");
  const code = s0.code;
  assert(s0.isHost, "creator is host");
  g1.emit("joinRoom", { name: "Alex", code });
  g2.emit("joinRoom", { name: "Sam", code });
  tv.emit("joinTV", { code });
  await waitFor(host, s => s.players.length === 3, "3 players");
  await waitFor(tv, s => s.isTV && s.players.length === 3, "TV in room");

  host.emit("setMode", { mode: "wyr" });
  host.emit("setOptions", { rounds: 3 });
  await wait(150);
  host.emit("startGame");
  await waitFor(host, s => s.phase === "vote" && s.game.round === 1, "round1 vote");
  host.emit("action", { type: "wyr", value: "a" });
  g1.emit("action", { type: "wyr", value: "a" });
  g2.emit("action", { type: "wyr", value: "b" }); // lone wolf
  await waitFor(host, s => s.phase === "reveal", "round1 reveal");
  const hostScore1 = host._state.scoreboard.find(p => p.name === "Kevin").score;
  assert(hostScore1 === 100, "host scored 100 in round1 (got " + hostScore1 + ")");
  host.emit("advance");
  await waitFor(host, s => s.phase === "vote" && s.game.round === 2, "round2 vote");

  // Host disconnects mid-game.
  host.disconnect();
  await waitFor(g1, s => s.hostConnected === false, "guest sees host disconnected");
  assert(g1._state.players.length === 3, "guests not kicked (3 players remain)");
  assert(g1._state.phase === "vote", "game still in round2 vote");
  await waitFor(tv, s => s.hostConnected === false && s.players.length === 3, "TV unaffected, sees host away");

  // Guests finish the round; reveal must then PAUSE (no auto-advance).
  g1.emit("action", { type: "wyr", value: "a" });
  g2.emit("action", { type: "wyr", value: "a" });
  await waitFor(g1, s => s.phase === "reveal" && s.game.round === 2, "round2 reveal while host away");
  assert(g1._state.paused === true, "state reports paused while host away");
  await wait(3600); // FAST reveal timer is 3s; would have advanced if not paused
  assert(g1._state.phase === "reveal" && g1._state.game.round === 2, "did not auto-advance past reveal while host away");
  assert(g1._state.players.length === 3, "still 3 players after wait");

  // Host rejoins on a brand-new socket, changed name, same token.
  host = client("host2");
  await wait(300);
  host.emit("rejoin", { name: "KevinRenamed", code, wasHost: true, hostToken: TOKEN });
  const hs = await waitFor(host, s => s.code === code, "host rejoined room");
  assert(hs.isHost === true, "rejoined as host via token despite name change");
  assert(hs.hostConnected === true, "hostConnected true after rejoin");
  assert(hs.players.length === 3, "guest count unchanged after host rejoin");
  assert(hs.scoreboard.find(p => p.name === "Kevin").score === hostScore1, "host score preserved");
  await waitFor(g1, s => s.hostConnected === true, "guests see host back");

  // Host controls work again.
  host.emit("advance");
  await waitFor(host, s => s.phase === "vote" && s.game.round === 3, "advance works after rejoin");
  host.emit("action", { type: "wyr", value: "b" });
  g1.emit("action", { type: "wyr", value: "b" });
  g2.emit("action", { type: "wyr", value: "b" });
  await waitFor(host, s => s.phase === "reveal", "round3 reveal");
  host.emit("advance");
  await waitFor(host, s => s.phase === "final", "final after rejoin");
  host.emit("backToLobby");
  await waitFor(host, s => s.phase === "lobby", "backToLobby works after rejoin");
  host.emit("setMode", { mode: "trivia" });
  await waitFor(g1, s => s.mode === "trivia", "setMode works after rejoin, guests see it");

  // Name fallback: host disconnects in lobby, rejoins same name, no token.
  host.disconnect();
  await waitFor(g1, s => s.hostConnected === false, "host away again (lobby)");
  assert(g1._state.players.length === 3, "guests still in lobby");
  host = client("host3");
  await wait(300);
  host.emit("joinRoom", { name: "Kevin", code });
  const hs2 = await waitFor(host, s => s.code === code, "host name-fallback rejoin");
  assert(hs2.isHost === true, "name fallback reclaims host");
  assert(hs2.players.length === 3, "still 3 players");

  // Cannot steal the host seat while the host is connected.
  const thief = client("thief");
  await wait(300);
  thief.emit("reclaimHost", { name: "Mallory", code, hostToken: "some-other-token-999" });
  await wait(600);
  assert(thief._errors.some(m => /already connected/.test(m)), "reclaim refused while host connected: " + thief._errors.join(" | "));
  assert(!thief._state, "thief was not let into the room");
  assert(host._state.isHost === true && host._state.players.length === 3, "real host untouched by steal attempt");
  thief.disconnect();

  // Kevin's bug: brand-new browser context — no token, no session, name
  // typed differently. Explicit reclaim by room code must restore host.
  const hostScoreBefore = host._state.scoreboard.find(p => p.name === "Kevin").score;
  host.disconnect();
  await waitFor(g1, s => s.hostConnected === false, "host away before code reclaim");
  host = client("host-new-browser");
  await wait(300);
  host.emit("reclaimHost", { name: "Kev", code }); // no hostToken at all
  const hs3 = await waitFor(host, s => s.code === code, "code reclaim joins room");
  assert(hs3.isHost === true, "reclaim by code (no token, different name) restores host");
  assert(hs3.players.length === 3, "guests not kicked by code reclaim");
  assert(hs3.scoreboard.find(p => p.name === "Kev").score === hostScoreBefore, "host score preserved through code reclaim (" + hostScoreBefore + ")");
  await waitFor(g1, s => s.hostConnected === true, "guests see host back after code reclaim");
  host.emit("setMode", { mode: "wyr" });
  await waitFor(g1, s => s.mode === "wyr", "host controls work after code reclaim");

  // Guest one-tap rejoin: disconnect, rejoin same name/code, seat+score kept.
  const g1Score = g1._state.scoreboard.find(p => p.name === "Alex").score;
  g1.disconnect();
  await wait(400);
  g1 = client("g1-back");
  await wait(300);
  g1.emit("rejoin", { name: "Alex", code, wasHost: false });
  const gs = await waitFor(g1, s => s.code === code, "guest rejoined");
  assert(gs.isHost === false, "guest rejoins as guest, not host");
  assert(gs.players.length === 3, "guest rejoin keeps 3 players");
  assert(gs.scoreboard.find(p => p.name === "Alex").score === g1Score, "guest score preserved");

  // Room gone (deploy/restart wipe): clear roomGone, NO silent new lobby.
  const lost = client("lost-host");
  await wait(300);
  lost.emit("rejoin", { name: "Kevin", code: "XXXXX", wasHost: true, hostToken: TOKEN });
  await wait(700);
  assert(lost._roomGone.length === 1 && lost._roomGone[0].code === "XXXXX", "room-gone reported with code");
  assert(!lost._state, "no replacement lobby silently created for host");
  lost.emit("reclaimHost", { name: "Kevin", code: "XXXXX" });
  await wait(500);
  assert(lost._errors.some(m => /doesn't exist/.test(m)), "reclaim of gone room explains it doesn't exist");
  lost.disconnect();

  console.log(failures ? "\n" + failures + " FAILURES" : "\nALL HOST-REJOIN TESTS PASSED");
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error("ERROR", e.message); process.exit(1); });
