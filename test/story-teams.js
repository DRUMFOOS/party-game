// Story Survival: intro phase, two teams, 3 options, 3 drumsticks.
// Run: FAST=1 PORT=3999 node server.js &  then  URL=http://localhost:3999 node test/story-teams.js
const { io } = require("socket.io-client");
const URL = process.env.URL || "http://localhost:3999";
const names = ["Kevin", "Alex", "Sam", "Jo"];
const clients = names.map(() => io(URL));
const tv = io(URL);
let failures = 0;
const assert = (c, m) => { if (!c) { failures++; console.error("FAIL:", m); } else console.log("ok:", m); };
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const last = [null, null, null, null]; let tvState = null;
clients.forEach((c, i) => c.on("state", s => last[i] = s));
tv.on("state", s => tvState = s);
async function waitFor(i, pred, label, timeout = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { if (last[i] && pred(last[i])) return last[i]; await wait(80); }
  throw new Error("timeout: " + label + " last=" + JSON.stringify(last[i] && { phase: last[i].phase, round: last[i].game && last[i].game.round }));
}
(async () => {
  await wait(500);
  clients[0].emit("createRoom", { name: names[0] });
  await waitFor(0, s => s.phase === "lobby" && s.code, "room");
  const code = last[0].code;
  for (let i = 1; i < 4; i++) clients[i].emit("joinRoom", { name: names[i], code });
  tv.emit("joinTV", { code });
  await waitFor(0, s => s.players.length === 4, "4 players");
  clients.forEach(c => c.emit("ready", { ready: true }));
  await wait(200);

  // ---- TEAMS game (old "team" value must also work -> use it) ----
  clients[0].emit("setMode", { mode: "story" });
  clients[0].emit("setOptions", { rounds: 5, storyMode: "team" });
  await wait(200);
  clients[0].emit("startGame", { force: true });
  let s = await waitFor(0, x => x.phase === "intro", "intro phase");
  assert(s.game.storyMode === "teams", "old 'team' value normalized to teams");
  assert(!!s.game.intro && s.game.intro.length > 100, "intro text shown in intro phase");
  assert(!s.game.scenario && s.game.options.length === 0, "no scenario/options during intro");
  assert(tvState && tvState.phase === "intro" && !!tvState.game.intro, "TV sees intro");
  assert(s.game.teams.length === 2 && s.game.teams.every(t => t.sticks === 3), "both teams start with 3 drumsticks");
  // Kevin+Alex -> Team 1, Sam -> Team 2, Jo never picks (auto-assign smaller = Team 2)
  clients[0].emit("action", { type: "storyTeam", value: 1 });
  clients[1].emit("action", { type: "storyTeam", value: 1 });
  clients[2].emit("action", { type: "storyTeam", value: 2 });
  await wait(300);
  assert(last[0].game.myTeam === 1 && last[2].game.myTeam === 2, "team picks recorded");
  assert(last[0].game.teams[0].members.length === 2, "Team 1 shows 2 members pre-begin");
  clients[0].emit("action", { type: "storyBegin" });
  s = await waitFor(0, x => x.phase === "choose", "choose after Begin");
  assert(s.game.intro === null, "intro gone once scenario 1 starts");
  assert(s.game.options.length === 3, "exactly 3 options presented");
  const t1 = s.game.teams[0], t2 = s.game.teams[1];
  assert(t1.members.length === 2 && t2.members.length === 2, "unpicked player auto-assigned to smaller team: " + JSON.stringify(s.game.teams.map(t => t.members)));
  assert(last[3].game.myTeam === 2, "Jo auto-assigned Team 2");

  // Play all 15 scenarios: Team 1 unanimous option 0; Team 2 split 1 vs 2.
  let sawStickLoss = false, sawPerTeam = false;
  for (let round = 1; round <= 15; round++) {
    s = await waitFor(0, x => x.phase === "choose" && x.game.round === round, "choose r" + round);
    assert(s.game.options.length === 3, "3 options r" + round);
    clients[0].emit("action", { type: "storyPick", value: 0 });
    clients[1].emit("action", { type: "storyPick", value: 0 });
    clients[2].emit("action", { type: "storyPick", value: 1 });
    clients[3].emit("action", { type: "storyPick", value: 2 });
    s = await waitFor(0, x => x.phase === "reveal" && x.game.round === round, "reveal r" + round);
    const oc = s.game.outcome;
    if (oc && oc.perTeam && oc.perTeam.length === 2) sawPerTeam = true;
    if (oc && oc.perTeam) {
      assert(oc.perTeam[0].choice === 0 || oc.perTeam[0].ghost, "Team 1 majority choice applied r" + round);
      assert(oc.perTeam[1].choice === 1 || oc.perTeam[1].ghost, "Team 2 tie -> first max (option 1) r" + round);
      if (oc.perTeam.some(o => o.sticks < 3)) sawStickLoss = true;
      assert(oc.perTeam.every(o => o.sticks >= 0 && o.sticks <= 3), "sticks within 0..3 r" + round);
    }
    clients[0].emit("advance");
    await wait(200);
  }
  s = await waitFor(0, x => x.phase === "final", "teams final");
  assert(sawPerTeam, "reveal showed both teams separately");
  assert(sawStickLoss, "drumstick loss occurred during game");
  assert(Array.isArray(s.game.winners) && s.game.winners.length >= 1, "winners computed: " + JSON.stringify(s.game.winners));
  assert(!JSON.stringify(s.game.winners).match(/health|heart/i), "winners say drumsticks, not health/hearts");
  console.log("teams winners:", s.game.winners);
  console.log("final teams:", JSON.stringify(s.game.teams));
  clients[0].emit("backToLobby");
  await waitFor(0, x => x.phase === "lobby", "lobby");

  // ---- SOLO quick check: intro, 3 options, 3 sticks, no-pick breaks 1 ----
  clients.forEach(c => c.emit("ready", { ready: true }));
  clients[0].emit("setOptions", { rounds: 5, storyMode: "solo" });
  await wait(200);
  clients[0].emit("startGame", { force: true });
  s = await waitFor(0, x => x.phase === "intro", "solo intro");
  assert(!!s.game.intro, "solo intro shown");
  clients[0].emit("action", { type: "storyBegin" });
  s = await waitFor(0, x => x.phase === "choose", "solo choose");
  assert(s.game.options.length === 3, "solo 3 options");
  assert(s.game.party.every(p => p.sticks === 3 && p.broken === 0), "solo everyone 3 drumsticks");
  // only Kevin picks; FAST timer (3s) resolves the rest as no-pick
  clients[0].emit("action", { type: "storyPick", value: 0 });
  s = await waitFor(0, x => x.phase === "reveal", "solo reveal (timer)", 10000);
  const alex = s.game.outcome.perPlayer.find(o => o.name === "Alex");
  assert(alex && alex.sticks === 2, "solo no-pick breaks exactly 1 drumstick (Alex sticks=" + (alex && alex.sticks) + ")");
  clients[0].emit("backToLobby");
  await waitFor(0, x => x.phase === "lobby", "lobby2");

  console.log(failures ? `\n${failures} FAILURES` : "\nALL STORY TESTS PASSED");
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
