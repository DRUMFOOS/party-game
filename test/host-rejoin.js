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
  c._label = label; c._state = null;
  c.on("state", s => c._state = s);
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

  console.log(failures ? "\n" + failures + " FAILURES" : "\nALL HOST-REJOIN TESTS PASSED");
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error("ERROR", e.message); process.exit(1); });
