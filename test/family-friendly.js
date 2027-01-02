// Family Friendly toggle: default on, host toggles, state broadcast,
// games start with toggle on and off.
// Run: FAST=1 PORT=3999 node server.js &  then  URL=http://localhost:3999 node test/family-friendly.js
const { io } = require("socket.io-client");
const URL = process.env.URL || "http://localhost:3999";
const clients = [io(URL), io(URL), io(URL)];
let failures = 0;
const assert = (c, m) => { if (!c) { failures++; console.error("FAIL:", m); } else console.log("ok:", m); };
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const last = [null, null, null];
clients.forEach((c, i) => c.on("state", s => last[i] = s));
async function waitFor(i, pred, label, timeout = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { if (last[i] && pred(last[i])) return last[i]; await wait(80); }
  throw new Error("timeout: " + label + " last=" + JSON.stringify(last[i] && { phase: last[i].phase, mode: last[i].mode, ff: last[i].familyFriendly }));
}
(async () => {
  await wait(500);
  clients[0].emit("createRoom", { name: "Kevin" });
  await waitFor(0, s => s.phase === "lobby" && s.code, "room");
  const code = last[0].code;
  assert(last[0].familyFriendly === true, "familyFriendly defaults ON");
  clients[1].emit("joinRoom", { name: "Alex", code });
  clients[2].emit("joinRoom", { name: "Sam", code });
  await waitFor(0, s => s.players.length === 3, "3 players");
  assert(last[1].familyFriendly === true, "guest sees familyFriendly ON");

  // guest cannot toggle
  clients[1].emit("setFamilyFriendly", { familyFriendly: false });
  await wait(300);
  assert(last[0].familyFriendly === true, "guest toggle ignored (host only)");

  // host turns OFF
  clients[0].emit("setFamilyFriendly", { familyFriendly: false });
  await waitFor(0, s => s.familyFriendly === false, "host toggle off");
  await waitFor(1, s => s.familyFriendly === false, "guest sees OFF");
  assert(true, "host toggle OFF broadcast to all");

  const modes = ["mostlikely", "wyr", "funniest", "redflags", "knowme", "faker", "drawguess", "drawing", "trivia_shit", "restaurant", "brand"];
  for (const ff of [false, true]) {
    clients[0].emit("setFamilyFriendly", { familyFriendly: ff });
    await waitFor(0, s => s.familyFriendly === ff, "ff=" + ff);
    for (const mode of modes) {
      clients[0].emit("backToLobby");
      await waitFor(0, s => s.phase === "lobby", "lobby before " + mode);
      clients[0].emit("setMode", { mode });
      clients[0].emit("setOptions", { rounds: 3 });
      await wait(150);
      clients[0].emit("startGame", { force: true });
      const s = await waitFor(0, x => x.mode === mode && x.phase !== "lobby" && x.phase !== "final", mode + " starts ff=" + ff);
      assert(!!s.game, mode + " started with familyFriendly=" + ff + " phase=" + s.phase);
      assert(s.familyFriendly === ff, mode + " state keeps familyFriendly=" + ff);
    }
  }
  // persists across games / back to lobby
  clients[0].emit("backToLobby");
  await waitFor(0, s => s.phase === "lobby", "final lobby");
  assert(last[0].familyFriendly === true, "toggle persists in room");
  console.log(failures ? failures + " FAILURES" : "ALL PASSED");
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
