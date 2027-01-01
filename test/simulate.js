// End-to-end simulation: 4 socket clients + TV play several modes.
// Run: FAST=1 node server.js &  then  node test/simulate.js
const { io } = require("socket.io-client");
const URL = process.env.URL || "http://localhost:3000";
const names = ["Kevin", "Alex", "Sam", "Jo"];
const clients = names.map(() => io(URL));
const tv = io(URL);
let code = null, failures = 0;
const log = (...a) => console.log(...a);
const assert = (cond, msg) => { if (!cond) { failures++; console.error("FAIL:", msg); } else log("ok:", msg); };
const wait = (ms) => new Promise(r => setTimeout(r, ms));

function onState(i, fn) { clients[i].on("state", fn); }
async function waitFor(i, pred, label, timeout = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const s = lastState[i];
    if (s && pred(s)) return s;
    await wait(100);
  }
  throw new Error("timeout waiting: " + label + " last=" + JSON.stringify(lastState[i] && { phase: lastState[i].phase, mode: lastState[i].mode }));
}
const lastState = [null, null, null, null];
clients.forEach((c, i) => c.on("state", s => lastState[i] = s));
let tvState = null; tv.on("state", s => tvState = s);

async function playMode(mode, rounds, actFn, label) {
  log("\n=== " + label + " ===");
  clients[0].emit("setMode", { mode });
  clients[0].emit("setOptions", { rounds, storyMode: "solo" });
  await wait(150);
  clients[0].emit("startGame");
  for (let round = 1; round <= rounds; round++) {
    await actFn(round);
    // advance through reveal
    await waitFor(0, s => s.phase === "reveal" || s.phase === "final", label + " reveal r" + round);
    const s = lastState[0];
    assert(s.scoreboard.length === 4, label + " scoreboard has 4 players r" + round);
    clients[0].emit("advance");
    await wait(250);
  }
  await waitFor(0, s => s.phase === "final", label + " final");
  log(label, "final scores:", lastState[0].scoreboard.map(p => p.name + "=" + p.score).join(" "));
  clients[0].emit("backToLobby");
  await waitFor(0, s => s.phase === "lobby", label + " back to lobby");
}

(async () => {
  await wait(500);
  clients[0].emit("createRoom", { name: names[0] });
  await waitFor(0, s => s.phase === "lobby" && s.code, "room created");
  code = lastState[0].code;
  log("room code", code);
  for (let i = 1; i < 4; i++) clients[i].emit("joinRoom", { name: names[i], code });
  tv.emit("joinTV", { code });
  await waitFor(0, s => s.players.length === 4, "4 players joined");
  assert(tvState && tvState.isTV, "TV joined");

  // Trivia: everyone answers (mix), danger doors if needed
  await playMode("trivia", 3, async () => {
    await waitFor(0, s => s.phase === "answer", "trivia answer");
    clients.forEach((c, i) => c.emit("action", { type: "triviaAnswer", value: i % 4 }));
    // danger phase may appear
    await wait(400);
    if (lastState[0].phase === "danger") {
      clients.forEach((c, i) => c.emit("action", { type: "door", value: i % 3 }));
    }
  }, "Trivia Danger");

  // Would You Rather
  await playMode("wyr", 3, async () => {
    await waitFor(0, s => s.phase === "vote", "wyr vote");
    clients.forEach((c, i) => c.emit("action", { type: "wyr", value: i < 3 ? "a" : "b" }));
  }, "Would You Rather");

  // House Vote
  await playMode("house", 2, async () => {
    const s = await waitFor(0, s => s.phase === "rank", "house rank");
    const ids = s.game.items.map(i => i.id);
    assert(s.game.items.every(i => i.img && i.style && !("price" in i)), "house items have photos, names, and NO prices");
    clients.forEach((c, i) => c.emit("action", { type: "ranking", value: i % 2 ? [...ids].reverse() : ids }));
  }, "House Vote");

  // Funniest Answer
  await playMode("funniest", 2, async () => {
    await waitFor(0, s => s.phase === "answer", "funniest answer");
    clients.forEach((c, i) => c.emit("action", { type: "answer", value: "answer " + i + " lol" }));
    await waitFor(0, s => s.phase === "vote", "funniest vote");
    // vote for someone else's answer
    for (let i = 0; i < 4; i++) {
      const s = lastState[i];
      const target = s.game.answers.find(a => !a.mine);
      clients[i].emit("action", { type: "voteAnswer", value: target.id });
    }
  }, "Funniest Answer");

  // Most Likely + Restaurant (quick)
  await playMode("mostlikely", 2, async () => {
    const s = await waitFor(0, s => s.phase === "vote", "mostlikely vote");
    const target = s.players[1].id;
    clients.forEach(c => c.emit("action", { type: "votePlayer", value: target }));
  }, "Most Likely");

  await playMode("restaurant", 2, async () => {
    const s = await waitFor(0, s => s.phase === "rank", "restaurant rank");
    const ids = s.game.items.map(i => i.id);
    clients.forEach(c => c.emit("action", { type: "ranking", value: ids }));
  }, "Restaurant Vote");

  // Faker
  log("\n=== Spot the Faker ===");
  clients[0].emit("setMode", { mode: "faker" }); clients[0].emit("setOptions", { rounds: 1 });
  await wait(150); clients[0].emit("startGame");
  await waitFor(0, s => s.phase === "answer", "faker answer");
  const fakerIdx = lastState.findIndex(s => s.game && s.game.amFaker);
  assert(fakerIdx >= 0, "exactly a faker exists (idx " + fakerIdx + ")");
  assert(lastState[fakerIdx].game.prompt === null, "faker cannot see prompt");
  clients.forEach((c, i) => c.emit("action", { type: "answer", value: "resp " + i }));
  await waitFor(0, s => s.phase === "accuse", "faker accuse");
  const fakerId = lastState[0].players[fakerIdx].id;
  clients.forEach((c, i) => { if (i !== fakerIdx) c.emit("action", { type: "accuse", value: fakerId }); else c.emit("action", { type: "accuse", value: lastState[0].players[(i + 1) % 4].id }); });
  await wait(500);
  if (lastState[0].phase === "guess") {
    clients[fakerIdx].emit("action", { type: "fakerGuess", value: lastState[fakerIdx].game.guessOptions[0] });
  }
  await waitFor(0, s => s.phase === "reveal", "faker reveal");
  clients[0].emit("advance"); await waitFor(0, s => s.phase === "final", "faker final");
  clients[0].emit("backToLobby"); await wait(300);

  // Drawing Battle (1 round)
  log("\n=== Drawing Battle ===");
  clients[0].emit("setMode", { mode: "drawing" }); clients[0].emit("setOptions", { rounds: 1 });
  await wait(150); clients[0].emit("startGame");
  await waitFor(0, s => s.phase === "draw", "draw phase");
  const fakeImg = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==";
  clients.forEach(c => c.emit("action", { type: "drawing", value: fakeImg }));
  await waitFor(0, s => s.phase === "caption", "caption phase");
  clients.forEach((c, i) => c.emit("action", { type: "caption", value: "caption " + i }));
  // battle matchups
  for (let m = 0; m < 6; m++) {
    await wait(400);
    if (lastState[0].phase === "battle") clients.forEach(c => c.emit("action", { type: "battleVote", value: "left" }));
    if (lastState[0].phase === "reveal") break;
  }
  await waitFor(0, s => s.phase === "reveal", "drawing reveal");
  assert(!!lastState[0].game.champion, "drawing champion crowned");
  clients[0].emit("advance"); await waitFor(0, s => s.phase === "final", "drawing final");
  clients[0].emit("backToLobby"); await wait(300);

  // Draw & Guess: full game, everyone draws once, guessTime setting 50
  log("\n=== Draw & Guess ===");
  let tvSync = null; tv.on("dgSync", d => tvSync = d);
  const feedback = [null, null, null, null];
  clients.forEach((c, i) => c.on("dgFeedback", f => feedback[i] = f));
  clients[0].emit("setMode", { mode: "drawguess" });
  clients[0].emit("setOptions", { rounds: 5, guessTime: 50 });
  await wait(150); clients[0].emit("startGame");
  const drawersSeen = [];
  for (let round = 1; round <= 4; round++) {
    await waitFor(0, s => s.phase === "choose" && s.game.round === round, "dg choose r" + round);
    assert(lastState[0].game.totalRounds === 4, "dg totalRounds = player count (everyone draws once)");
    assert(lastState[0].game.guessTime === 50, "dg guessTime setting honored (50)");
    const drawerIdx = lastState.findIndex(s => s.game && s.game.amDrawer);
    assert(drawerIdx >= 0, "dg drawer exists r" + round);
    drawersSeen.push(names[drawerIdx]);
    assert(Array.isArray(lastState[drawerIdx].game.choices) && lastState[drawerIdx].game.choices.length === 3, "dg drawer sees exactly 3 private choices");
    assert(lastState.every((s, i) => i === drawerIdx || !s.game.choices), "dg choices hidden from guessers");
    assert(!tvState.game.choices && !tvState.game.word, "dg choices/word hidden from TV");
    clients[drawerIdx].emit("action", { type: "dgPick", value: 1 });
    await waitFor(0, s => s.phase === "draw" && s.game.round === round, "dg draw r" + round);
    const word = lastState[drawerIdx].game.word;
    assert(!!word, "dg drawer sees picked word: " + word);
    const guesserIdx = (drawerIdx + 1) % 4;
    const blanks = lastState[guesserIdx].game.hintBlanks;
    assert(!lastState[guesserIdx].game.word, "dg word hidden from guesser during draw");
    assert(Array.isArray(blanks) && blanks.length === word.length, "dg hint blanks match word length (" + blanks.join(" ") + ")");
    const revealed = blanks.map((c, i) => [c, i]).filter(([c]) => c !== "_" && c !== " ");
    assert(revealed.length === 1 && word[revealed[0][1]].toUpperCase() === revealed[0][0],
      "dg exactly one hint letter revealed IN POSITION: " + blanks.join(" "));
    assert(JSON.stringify(tvState.game.hintBlanks) === JSON.stringify(blanks), "dg TV hint blanks identical (positioned letter)");
    // live strokes
    tvSync = null;
    clients[drawerIdx].emit("action", { type: "dgStroke", value: { id: "t1", color: "#111111", width: 6, points: [[10, 10], [100, 80], [200, 40]] } });
    clients[drawerIdx].emit("action", { type: "dgStroke", value: { id: "t2", color: "#d32f2f", width: 12, points: [[50, 200], [150, 250]] } });
    await wait(350);
    assert(tvSync && tvSync.strokes.length === 2, "dg live strokes broadcast to TV");
    clients[drawerIdx].emit("action", { type: "dgUndo" });
    await wait(250);
    assert(tvSync && tvSync.strokes.length === 1, "dg undo removes last stroke live");
    clients[drawerIdx].emit("action", { type: "dgDone" });
    await waitFor(0, s => s.phase === "guess" && s.game.round === round, "dg guess r" + round);
    const guessers = [0, 1, 2, 3].filter(i => i !== drawerIdx);
    feedback[guessers[0]] = null;
    clients[guessers[0]].emit("action", { type: "dgGuess", value: "zzzzqq" });
    await wait(250);
    assert(feedback[guessers[0]] && feedback[guessers[0]].kind === "wrong", "dg wrong guess gets private feedback");
    feedback[guessers[1]] = null;
    clients[guessers[1]].emit("action", { type: "dgGuess", value: word + "x" });
    await wait(250);
    assert(feedback[guessers[1]] && feedback[guessers[1]].kind === "close", "dg near-miss gets 'close' feedback");
    // everyone guesses correctly (case/punctuation normalized) -> early reveal
    guessers.forEach(i => clients[i].emit("action", { type: "dgGuess", value: "  " + word.toUpperCase() + "!! " }));
    await waitFor(0, s => s.phase === "reveal" && s.game.round === round, "dg reveal r" + round);
    assert(lastState.every(s => s.game.word === word), "dg word revealed to all at reveal");
    assert(lastState[0].game.correctCount === 3, "dg all 3 guessers correct");
    assert(lastState[0].game.roundPts[lastState[0].players[drawerIdx].id] === 750, "dg drawer +250 per correct guesser");
    assert(lastState[0].scoreboard.length === 4, "dg scoreboard after round");
    clients[0].emit("advance"); await wait(300);
  }
  await waitFor(0, s => s.phase === "final", "dg final");
  assert(new Set(drawersSeen).size === 4, "dg every player drew exactly once: " + drawersSeen.join(","));
  log("Draw & Guess final scores:", lastState[0].scoreboard.map(p => p.name + "=" + p.score).join(" "));
  clients[0].emit("backToLobby"); await wait(300);

  // Story Survival solo: play all scenarios picking option 0
  log("\n=== Story Survival ===");
  clients[0].emit("setMode", { mode: "story" }); clients[0].emit("setOptions", { rounds: 5, storyMode: "solo" });
  await wait(150); clients[0].emit("startGame");
  for (let r = 0; r < 80; r++) {
    await wait(300);
    if (lastState[0].phase === "final") break;
    if (lastState[0].phase === "choose") clients.forEach((c, i) => c.emit("action", { type: "storyPick", value: i % 4 }));
    else if (lastState[0].phase === "reveal") clients[0].emit("advance");
  }
  await waitFor(0, s => s.phase === "final", "story final", 20000);
  assert(!!(lastState[0].game && lastState[0].game.winners), "story winners computed: " + JSON.stringify(lastState[0].game.winners));

  log("\n" + (failures ? failures + " FAILURES" : "ALL TESTS PASSED"));
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error("ERROR", e.message); process.exit(1); });
