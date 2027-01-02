// Kevin's Party Game — standalone server.
// Express + Socket.IO, in-memory rooms, no database, no build step.
const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");
const crypto = require("crypto");

const trivia = require("./content/trivia");
const hardTrivia = require("./content/hard-trivia");
trivia.starWars = trivia.starWars.concat(require("./content/trivia-starwars-extra")); // 500 total, no sequel trilogy
trivia.harryPotter = trivia.harryPotter.concat(require("./content/trivia-harrypotter-extra")); // 500 total
trivia.general = trivia.general.concat(require("./content/trivia-general-extra")); // 500 total
hardTrivia.general = hardTrivia.general.concat(require("./content/hard-trivia-general-extra")); // 300 total
const triviaShit = require("./content/trivia-shit"); // 500, no politics
let hardShit = []; try { hardShit = require("./content/hard-trivia-shit"); } catch (e) {}
const prompts = require("./content/prompts");
prompts.mostLikely = prompts.mostLikely.concat(require("./content/prompts-mostlikely-extra")); // 500
prompts.funniest = prompts.funniest.concat(require("./content/prompts-funniest-extra")); // 500
prompts.faker = prompts.faker.concat(require("./content/prompts-faker-extra")); // 500
prompts.wouldYouRather = prompts.wouldYouRather.concat(require("./content/prompts-wyr-extra")); // 500
prompts.drawGuess = prompts.drawGuess.concat(require("./content/prompts-drawguess-extra")); // 500
prompts.restaurants = prompts.restaurants.concat(require("./content/prompts-restaurants-extra")); // 500 sets
const story = require("./content/story");
let knowme = { mc: [], fill: [] }; try { knowme = require("./content/knowme"); } catch (e) {}
let hungry4 = []; try { hungry4 = require("./content/hungry4"); } catch (e) {}
let brands = []; try { brands = require("./content/brands"); } catch (e) {}
let redflags = []; try { redflags = require("./content/redflags"); } catch (e) {}
try { redflags = redflags.concat(require("./content/redflags-dilemmas")); } catch (e) {}
const houses = require("./content/houses");
// Adult banks: only mixed in when Family Friendly is unchecked.
const adultLoad = (f, fb) => { try { return require("./content/" + f); } catch (e) { return fb; } };
const adult = {
  funniest: adultLoad("adult-funniest", []),
  drawing: adultLoad("adult-drawing", []),
  wyr: adultLoad("adult-wyr", []),
  faker: adultLoad("adult-faker", []),
  drawGuess: adultLoad("adult-drawguess", []),
  redflags: adultLoad("adult-redflags", []),
  knowme: adultLoad("adult-knowme", { mc: [], fill: [] }),
  triviaShit: adultLoad("adult-trivia-shit", []),
  hungry4: adultLoad("adult-hungry4", []),
  brands: adultLoad("adult-brand", []),
  mostLikely: adultLoad("prompts-mostlikely-adult", []),
};

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const page = (f) => (req, res) => { res.setHeader("Cache-Control", "no-cache"); res.sendFile(path.join(__dirname, "public", f)); };
app.get("/", page("index.html"));
app.get("/music", page("music.html"));
app.get("/studio", page("studio.html"));
app.get("/party-game", page("party-game.html"));
app.get("/game", (req, res) => res.redirect(301, "/party-game"));
app.use(express.static(path.join(__dirname, "public"), {
  setHeaders: (res, file) => { if (/\.(html|js|css)$/.test(file)) res.setHeader("Cache-Control", "no-cache"); },
}));
app.get("/robots.txt", (req, res) => res.type("text/plain").send("User-agent: *\nAllow: /\nSitemap: https://drumfoos.onrender.com/sitemap.xml\n"));
app.get("/sitemap.xml", (req, res) => res.type("application/xml").send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${["/", "/music", "/studio", "/party-game"].map(u => `<url><loc>https://drumfoos.onrender.com${u}</loc></url>`).join("")}</urlset>`));
app.get("/health", (req, res) => res.json({ ok: true, rooms: rooms.size }));

const FAST = process.env.FAST === "1";
const T = (sec) => (FAST ? Math.min(sec, 3) : sec) * 1000;

const MODES = {
  trivia: { name: "Trivia Danger", desc: "General random trivia — wrong answers mean danger & ghosts." },
  funniest: { name: "Funniest Answer", desc: "Write the funniest answer, vote for your favorite." },
  trivia_sw: { name: "Star Wars Trivia", desc: "All Star Wars. Wrong answers mean danger & ghosts." },
  trivia_hp: { name: "Harry Potter Trivia", desc: "All Harry Potter. Wrong answers mean danger & ghosts." },
  trivia_shit: { name: "Know You're Shit", desc: "Things a good person would know. Miss and get shamed. Die and get extra shamed." },
  faker: { name: "Spot the Faker", desc: "One player is faking it. Find them." },
  drawing: { name: "Drawing Battle", desc: "Draw it, caption it, battle for champion design." },
  drawguess: { name: "Draw & Guess", desc: "Pick 1 of 3 secret things, draw it, everyone races to type what it is." },
  house: { name: "House Vote", desc: "Rank three real houses best to worst. Best taste wins." },
  mostlikely: { name: "Most Likely", desc: "Vote for the player most likely to…" },
  restaurant: { name: "HUNGRY 4", desc: "Three familiar places. Pick the best and the worst." },
  brand: { name: "Brand Battle", desc: "Three brands, same food. Pick the best and the worst." },
  wyr: { name: "Would You Rather", desc: "Two awful options. Pick one. Majority scores." },
  story: { name: "Story Survival", desc: "Hear the intro, survive the story. 3 drumsticks — wrong choices break them." },
  redflags: { name: "Red Flags", desc: "Red or green — or pick the red flag you would rather deal with." },
  knowme: { name: "Know Me?", desc: "Prove you know each other. 10 questions per person, 4 hearts. Wrong guesses cost a heart." },
};

const rooms = new Map();
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const sample = (a, n) => shuffle(a).slice(0, n);
// Deck for a mode: base bank, plus adult bank when Family Friendly is off.
const bankFor = (room, base, adultBank) => (room.familyFriendly === false && adultBank && adultBank.length) ? base.concat(adultBank) : base;
const deckFor = (room, base, adultBank) => shuffle(bankFor(room, base, adultBank));
function makeCode() {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ";
  let c; do { c = Array.from({ length: 4 }, () => pick(chars.split(""))).join(""); } while (rooms.has(c));
  return c;
}

const cleanToken = (t) => (typeof t === "string" && t.length >= 8 && t.length <= 128 ? t : null);
function newRoom(hostSocket, name, hostToken) {
  const room = {
    code: makeCode(), hostId: hostSocket.id, hostToken: cleanToken(hostToken) || crypto.randomUUID(),
    players: new Map(), tvs: new Set(),
    mode: "trivia", phase: "lobby", game: null, timer: null, deadline: null,
    timerFn: null, timerRemaining: null, paused: false, cleanupTimer: null,
    options: { rounds: 5, storyMode: "solo", guessTime: 40 }, isPublic: true, familyFriendly: true,
  };
  room.players.set(hostSocket.id, { id: hostSocket.id, name, score: 0, connected: true });
  rooms.set(room.code, room);
  return room;
}
const playerList = (room) => [...room.players.values()].map(p => ({ id: p.id, name: p.name, score: p.score, connected: p.connected, ready: !!p.ready, isHost: p.id === room.hostId }));
const alivePlayers = (room) => [...room.players.values()].filter(p => p.connected);

const hostAway = (room) => { const h = room.players.get(room.hostId); return !h || !h.connected; };
// Timers pause while the host is disconnected: player-driven phases may
// still resolve when guests finish, but nothing expires or auto-advances
// until the host rejoins. Host seat/score/state are reserved meanwhile.
function setTimer(room, ms, fn) {
  clearTimeout(room.timer);
  room.timerFn = fn; room.timerRemaining = ms;
  if (hostAway(room) && room.game) { room.paused = true; room.deadline = null; return; }
  room.paused = false;
  room.deadline = Date.now() + ms;
  room.timer = setTimeout(() => { room.deadline = null; room.timerFn = null; fn(); }, ms);
}
function pauseTimer(room) {
  if (room.timerFn && !room.paused) {
    room.timerRemaining = Math.max(0, (room.deadline || Date.now()) - Date.now());
    clearTimeout(room.timer); room.paused = true; room.deadline = null;
  }
}
function resumeTimer(room) {
  if (room.paused && room.timerFn) setTimer(room, room.timerRemaining == null ? 5000 : room.timerRemaining, room.timerFn);
  else room.paused = false;
}
function clearTimer(room) { clearTimeout(room.timer); room.deadline = null; room.timerFn = null; room.timerRemaining = null; room.paused = false; }
// Room lives as long as any guest/TV remains; only an empty room is reaped.
function scheduleCleanup(room) {
  if (room.cleanupTimer) return;
  room.cleanupTimer = setTimeout(() => {
    room.cleanupTimer = null;
    if (alivePlayers(room).length === 0 && room.tvs.size === 0) rooms.delete(room.code);
    else scheduleCleanup(room);
  }, 10 * 60 * 1000);
  if (room.cleanupTimer.unref) room.cleanupTimer.unref();
}
// Remap every game-state reference from an old socket id to the new one:
// answers/votes/rankings/picks/doorPicks keys, vote/accusation target values,
// ghosts/danger sets, fakerId, shuffledAnswers authors+voters, drawing
// authors/captioners/captionAssign/bracket/matchups/champion, playerState,
// roundPts/tastePts/tally keys, etc. Exact-string match only.
function remapDeep(value, oldId, newId, seen = new Set()) {
  if (value === oldId) return newId;
  if (!value || typeof value !== "object" || seen.has(value)) return value;
  seen.add(value);
  if (value instanceof Set) return new Set([...value].map(v => remapDeep(v, oldId, newId, seen)));
  if (Array.isArray(value)) return value.map(v => remapDeep(v, oldId, newId, seen));
  const out = {};
  for (const [k, v] of Object.entries(value)) out[k === oldId ? newId : k] = remapDeep(v, oldId, newId, seen);
  return out;
}
function remapPlayerId(room, oldId, newId) {
  if (room.hostId === oldId) room.hostId = newId;
  if (room.game) room.game = remapDeep(room.game, oldId, newId);
}

function scoreboard(room) {
  return playerList(room).sort((a, b) => b.score - a.score);
}
function addScore(room, id, pts, roundPts) {
  const p = room.players.get(id); if (!p) return;
  p.score += pts; if (roundPts) roundPts[id] = (roundPts[id] || 0) + pts;
}

// ---------- Draw & Guess helpers ----------
const dgNormalize = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const dgCompact = (s) => dgNormalize(s).replace(/ /g, "");
function dgHintBlanks(g) {
  // One letter revealed in its actual position; spaces shown as spaces.
  return g.word.split("").map((ch, i) => {
    if (!/[a-z]/i.test(ch)) return ch === " " ? " " : ch;
    return i === g.hintIndex ? ch.toUpperCase() : "_";
  });
}
const dgHint = (g) => dgHintBlanks(g).join(" ");
function dgEditDistance(a, b) {
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > 2) return 99;
  const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
    dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[m][n];
}
const dgGuessTime = (room) => [30, 40, 50, 60].includes(Number(room.options.guessTime)) ? Number(room.options.guessTime) : 40;

// ---------- state broadcasting (personalized: secrets stay secret) ----------
function publicGame(room, forId) {
  const g = room.game; if (!g) return null;
  const base = { mode: room.mode, phase: room.phase, round: g.round, totalRounds: g.totalRounds, deadline: room.deadline };
  const me = forId;
  switch (room.mode) {
    case "funniest": return { ...base, prompt: g.prompt,
      answers: room.phase === "vote" || room.phase === "reveal" ? g.shuffledAnswers.map(a => ({ id: a.id, text: a.text, author: room.phase === "reveal" ? nameOf(room, a.authorId) : null, votes: room.phase === "reveal" ? a.votes.length : undefined, mine: a.authorId === me })) : [],
      answeredCount: Object.keys(g.answers).length, votedCount: Object.keys(g.votes).length, roundPts: g.roundPts };
    case "trivia": case "trivia_sw": case "trivia_hp": case "trivia_shit": return { ...base,
      shame: (room.phase === "reveal" || room.phase === "danger") && g.q ? (g.q.shame || null) : null,
      question: g.q ? g.q.q : null, choices: g.choices,
      correctIndex: room.phase === "reveal" || room.phase === "danger" ? g.correctIndex : null,
      myAnswer: g.answers[me] ? g.answers[me].choice : null,
      answeredCount: Object.keys(g.answers).length,
      ghosts: [...g.ghosts].map(id => nameOf(room, id)), amGhost: g.ghosts.has(me),
      dangerFor: room.phase === "danger" ? [...g.danger].map(id => nameOf(room, id)) : [],
      iAmInDanger: g.danger.has(me),
      dangerQuestion: g.dangerQ ? g.dangerQ.q : null,
      dangerChoices: g.dangerChoices || [],
      dangerCorrectIndex: room.phase === "reveal" && g.dangerQ ? g.dangerCorrectIndex : null,
      myDangerAnswer: g.dangerAnswers && g.dangerAnswers[me] !== undefined ? g.dangerAnswers[me] : null,

      dangerResults: room.phase === "reveal" && g.dangerResults ? g.dangerResults : [],
      roundPts: g.roundPts,
      results: room.phase === "reveal" ? Object.entries(g.answers).map(([id, a]) => ({ name: nameOf(room, id), correct: a.choice === g.correctIndex, ghost: g.ghosts.has(id), answerText: g.choices[a.choice] })) : [] };
    case "faker": return { ...base, category: g.item.category,
      prompt: me === g.fakerId && room.phase !== "reveal" && room.phase !== "final" ? null : g.item.prompt,
      amFaker: me === g.fakerId,
      responses: ["accuse", "guess", "reveal"].includes(room.phase) ? Object.entries(g.responses).map(([id, text]) => ({ id, name: nameOf(room, id), text })) : [],
      respondedCount: Object.keys(g.responses).length, accusedCount: Object.keys(g.accusations).length,
      fakerName: ["guess", "reveal"].includes(room.phase) ? nameOf(room, g.fakerId) : null,
      guessOptions: room.phase === "guess" && me === g.fakerId ? g.guessOptions : (room.phase === "guess" ? [] : null),
      caught: g.caught, roundPts: g.roundPts };
    case "drawing": return { ...base, prompt: g.prompt,
      myDrawingTarget: null,
      captionTarget: room.phase === "caption" && g.captionAssign[me] ? { drawingId: g.captionAssign[me], img: g.drawings[g.captionAssign[me]] ? g.drawings[g.captionAssign[me]].img : null } : null,
      matchup: room.phase === "battle" && g.matchups[g.matchupIdx] ? matchupView(room, g.matchups[g.matchupIdx]) : null,
      matchupIdx: g.matchupIdx, matchupTotal: g.matchups.length,
      champion: room.phase === "reveal" && g.champion ? designView(room, g.champion) : null,
      drawnCount: Object.keys(g.drawings).length, captionedCount: Object.keys(g.captions).length,
      votedCount: Object.keys(g.battleVotes).length, roundPts: g.roundPts };
    case "drawguess": {
      const reveal = room.phase === "reveal" || room.phase === "final";
      return { ...base,
        drawerId: g.drawerId, drawerName: nameOf(room, g.drawerId), amDrawer: me === g.drawerId,
        // 3 choices are private to the drawer only — never TV/guessers.
        choices: room.phase === "choose" && me === g.drawerId ? g.choices : null,
        // Word only for drawer (after pick) or everyone at reveal.
        word: reveal || (me === g.drawerId && g.word) ? g.word : null,
        // Hint: blanks with the one revealed letter IN ITS ACTUAL POSITION,
        // e.g. ["_","A","_","_","_"] — same for phones and TV.
        hint: g.word ? dgHint(g) : null,
        hintBlanks: g.word ? dgHintBlanks(g) : null,
        letterCount: g.word ? g.word.replace(/[^a-z]/gi, "").length : null,
        strokes: g.strokes || [],
        guessTime: g.guessTime, drawTime: 45,
        eligibleCount: (g.eligible || []).length,
        correctCount: Object.keys(g.correct || {}).length,
        amEligible: (g.eligible || []).includes(me),
        myCorrect: !!(g.correct && g.correct[me]),
        myFeedback: g.feedback && g.feedback[me] ? g.feedback[me] : null,
        correctList: reveal ? Object.entries(g.correct || {}).map(([id, c]) => ({ name: nameOf(room, id), pts: c.pts })).sort((a, b) => b.pts - a.pts) : null,
        roundPts: g.roundPts };
    }
    case "house": case "restaurant": case "brand": return { ...base, items: g.items,
      category: g.category || null, rankedCount: Object.keys(g.rankings).length,
      consensus: room.phase === "reveal" ? g.consensus : null, roundPts: g.roundPts,
      nextVotes: Object.keys(g.nextVotes || {}).length,
      nextNeeded: Math.floor(alivePlayers(room).length / 2) + 1,
      myNextVote: !!(g.nextVotes && me && g.nextVotes[me]),
      taste: room.phase === "final" ? g.taste : null };
    case "mostlikely": return { ...base, prompt: g.prompt, votedCount: Object.keys(g.votes).length,
      tally: room.phase === "reveal" ? Object.entries(g.tally).map(([id, n]) => ({ name: nameOf(room, id), votes: n })).sort((a, b) => b.votes - a.votes) : null,
      voteList: room.phase === "reveal" ? Object.entries(g.votes).map(([voter, target]) => ({ voter: nameOf(room, voter), target: nameOf(room, target) })) : [],
      roundPts: g.roundPts };
    case "wyr": return { ...base, a: g.item.a, b: g.item.b, votedCount: Object.keys(g.votes).length,
      split: room.phase === "reveal" ? g.split : null, roundPts: g.roundPts };
    case "redflags": return { ...base,
      question: g.q ? g.q.q : null, choices: g.q ? g.q.a : [],
      myAnswer: g.answers[me] !== undefined ? g.answers[me] : null,
      answeredCount: Object.keys(g.answers).length,
      twoPlayer: g.twoPlayer,
      results: room.phase === "reveal" ? g.results : [],
      redFlagPerson: room.phase === "final" ? g.redFlagPerson : null,
      roundPts: g.roundPts };
    case "knowme": return { ...base,
      subjectName: nameOf(room, g.subjectId), amSubject: me === g.subjectId,
      qNum: g.qNum, isFill: g.isFill, question: g.question,
      choices: g.choices || [],
      mySubjectAnswer: me === g.subjectId ? g.subjectAnswer : null,
      subjectAnswer: room.phase === "reveal" ? g.subjectAnswerText : null,
      myGuess: g.guesses[me] !== undefined ? g.guesses[me] : null,
      guessedCount: Object.keys(g.guesses).length,
      hearts: Object.entries(g.hearts).map(([id, h]) => ({ name: nameOf(room, id), hearts: h, ghost: h <= 0 })),
      results: room.phase === "reveal" ? g.results : [],
      fillAnswers: room.phase === "judge" ? Object.entries(g.guesses).map(([id, w]) => ({ id, name: nameOf(room, id), word: String(w) })) : [],
      friendRanks: room.phase === "final" ? g.friendRanks : null,
      roundPts: g.roundPts };
    case "story": return { ...base, title: g.adventure.title,
      intro: room.phase === "intro" ? g.adventure.intro : null,
      scenario: room.phase === "intro" ? null : (g.scenario ? g.scenario.text : null),
      options: room.phase === "intro" ? [] : (g.presented || []).map(o => ({ text: o.text, locked: isLocked(room, me, o), requires: o.requires || null })),
      storyMode: g.storyMode, votedCount: Object.keys(g.picks || {}).length,
      myTeam: g.teamOf && me ? (g.teamOf[me] || null) : null,
      teams: storyTeams(room),
      outcome: room.phase === "reveal" ? g.outcome : null,
      party: storyParty(room), winners: room.phase === "final" ? g.winners : null, roundPts: g.roundPts };
  }
  return base;
}
function nameOf(room, id) { const p = room.players.get(id); return p ? p.name : "???"; }
function designView(room, d) { return { img: d.img, caption: d.caption, drawer: nameOf(room, d.drawerId), captioner: nameOf(room, d.captionerId) }; }
function matchupView(room, m) { return { left: designView(room, m.left), right: designView(room, m.right) }; }
const STORY_STICKS = 3; // 3 drumsticks; a lost one is a broken drumstick
const newStoryState = () => ({ sticks: STORY_STICKS, effects: [], correct: 0 });
function isLocked(room, playerId, opt) {
  if (!opt.requires || !playerId) return false;
  const g = room.game;
  const holder = g.storyMode === "teams" ? g.teamState[g.teamOf[playerId]] : g.playerState[playerId];
  if (!holder) return false;
  return !holder.effects.some(e => e.label === opt.requires);
}
function storyTeams(room) {
  const g = room.game;
  if (!g || g.storyMode !== "teams") return [];
  return [1, 2].map(t => {
    const st = g.teamState[t] || newStoryState();
    const members = [...room.players.values()].filter(p => g.teamOf[p.id] === t).map(p => p.name);
    return { team: t, name: "Team " + t, members, sticks: Math.max(0, st.sticks), maxSticks: STORY_STICKS,
      broken: STORY_STICKS - Math.max(0, st.sticks), dead: st.sticks <= 0, correct: st.correct,
      effects: st.effects.map(e => e.label) };
  });
}
function storyParty(room) {
  const g = room.game;
  if (g.storyMode === "teams") return storyTeams(room).map(t => ({ ...t,
    name: t.name + (t.members.length ? " — " + t.members.join(", ") : "") }));
  return alivePlayers(room).map(p => { const st = g.playerState[p.id] || newStoryState();
    return { name: p.name, sticks: Math.max(0, st.sticks), maxSticks: STORY_STICKS,
      broken: STORY_STICKS - Math.max(0, st.sticks), dead: st.sticks <= 0, effects: st.effects.map(e => e.label) }; });
}
// Present exactly 3 of the 4 written options: always the perfect (grade 3)
// one — it may grant an item a later scenario requires — plus a grade-2
// (breaks one drumstick) and a grade-0 (fatal) when available, so stakes
// stay varied. Fill any gap from what's left. Order shuffled.
function storyPresentedOptions(scenario) {
  const opts = scenario.options;
  const chosen = [];
  const take = (pred) => { const o = opts.find(x => !chosen.includes(x) && pred(x)); if (o) chosen.push(o); };
  take(o => o.grade === 3);
  take(o => o.grade === 2);
  take(o => o.grade === 0);
  for (const o of shuffle(opts)) { if (chosen.length >= 3) break; if (!chosen.includes(o)) chosen.push(o); }
  return shuffle(chosen.slice(0, 3));
}
function storyBegin(room) {
  const g = room.game;
  if (!g || room.mode !== "story" || room.phase !== "intro") return;
  if (g.storyMode === "teams") {
    // Anyone who never picked joins the smaller team (host included).
    for (const p of room.players.values()) {
      if (g.teamOf[p.id] === 1 || g.teamOf[p.id] === 2) continue;
      const n1 = Object.values(g.teamOf).filter(t => t === 1).length;
      const n2 = Object.values(g.teamOf).filter(t => t === 2).length;
      g.teamOf[p.id] = n1 <= n2 ? 1 : 2;
    }
  }
  nextRound(room);
}

function broadcast(room) {
  for (const p of room.players.values()) {
    io.to(p.id).emit("state", {
      code: room.code, isHost: p.id === room.hostId, myId: p.id, mode: room.mode,
      hostConnected: !hostAway(room), paused: !!room.paused, isPublic: !!room.isPublic, familyFriendly: room.familyFriendly !== false,
      phase: room.phase, players: playerList(room), modes: MODES, options: room.options,
      game: publicGame(room, p.id), scoreboard: scoreboard(room),
    });
  }
  for (const tvId of room.tvs) {
    io.to(tvId).emit("state", {
      code: room.code, isTV: true, mode: room.mode, phase: room.phase,
      hostConnected: !hostAway(room), paused: !!room.paused, isPublic: !!room.isPublic, familyFriendly: room.familyFriendly !== false,
      players: playerList(room), modes: MODES, options: room.options,
      game: publicGame(room, null), scoreboard: scoreboard(room),
    });
  }
}

// ---------- game setup ----------
function startGame(room) {
  for (const p of room.players.values()) p.score = 0;
  const rounds = room.options.rounds || 5;
  const g = { round: 0, totalRounds: rounds, roundPts: {} };
  room.game = g;
  if (room.mode.startsWith("trivia")) {
    g.ghosts = new Set(); g.danger = new Set();
    let bank;
    if (room.mode === "trivia_sw") bank = sample(trivia.starWars, rounds);
    else if (room.mode === "trivia_hp") bank = sample(trivia.harryPotter, rounds);
    else if (room.mode === "trivia_shit") bank = sample(bankFor(room, triviaShit, adult.triviaShit), rounds);
    else {
      bank = sample(trivia.general, rounds);
      // 1/100 themed sprinkle, capped at 1 per game
      if (Math.random() < rounds / 100) bank[Math.floor(Math.random() * rounds)] = pick(Math.random() < 0.5 ? trivia.starWars : trivia.harryPotter);
    }
    g.bank = bank;
    const hard = room.mode === "trivia_sw" ? hardTrivia.starWars : room.mode === "trivia_hp" ? hardTrivia.harryPotter : room.mode === "trivia_shit" && hardShit.length ? hardShit : hardTrivia.general;
    g.hardBank = sample(hard, Math.min(rounds, hard.length));
    g.hardIdx = 0;
  }
  if (room.mode === "story") {
    g.adventure = pick(story.adventures);
    g.totalRounds = g.adventure.scenarios.length;
    // "team" (old one-big-team value) now means two teams.
    g.storyMode = (room.options.storyMode === "teams" || room.options.storyMode === "team") ? "teams" : "solo";
    g.teamState = { 1: newStoryState(), 2: newStoryState() };
    g.teamOf = {};
    g.playerState = {};
    g.picks = {}; g.outcome = null; g.scenario = null; g.presented = [];
    for (const p of room.players.values()) g.playerState[p.id] = newStoryState();
  }
  if (room.mode === "house") { g.deck = shuffle(houses); g.tastePts = {}; }
  if (room.mode === "restaurant") { g.deck = deckFor(room, hungry4.length ? hungry4 : prompts.restaurants, adult.hungry4); g.tastePts = {}; }
  if (room.mode === "brand") { g.deck = deckFor(room, brands, adult.brands); g.tastePts = {}; }
  if (room.mode === "funniest") g.deck = deckFor(room, prompts.funniest, adult.funniest);
  if (room.mode === "mostlikely") g.deck = deckFor(room, prompts.mostLikely, adult.mostLikely);
  if (room.mode === "wyr") g.deck = deckFor(room, prompts.wouldYouRather, adult.wyr);
  if (room.mode === "faker") g.deck = deckFor(room, prompts.faker, adult.faker);
  if (room.mode === "drawing") { g.deck = deckFor(room, prompts.funniest, adult.funniest.concat(adult.drawing)); g.totalRounds = Math.min(rounds, 3); }
  if (room.mode === "drawguess") {
    g.deck = deckFor(room, prompts.drawGuess, adult.drawGuess);
    // Everyone draws once per game (host can end early via Lobby).
    g.drawerOrder = shuffle(alivePlayers(room).map(p => p.id));
    g.totalRounds = Math.max(1, g.drawerOrder.length);
    g.guessTime = dgGuessTime(room);
  }
  if (room.mode === "redflags") {
    g.deck = deckFor(room, redflags, adult.redflags); g.deckIdx = 0;
    g.twoPlayer = alivePlayers(room).length <= 2;
    if (g.twoPlayer) g.totalRounds = 9999; // indefinite, host ends via Lobby
    g.matchPts = {};
  }
  if (room.mode === "knowme") {
    g.subjectOrder = shuffle(alivePlayers(room).map(p => p.id));
    g.totalRounds = g.subjectOrder.length * 10;
    g.mcDeck = deckFor(room, knowme.mc, adult.knowme.mc); g.fillDeck = deckFor(room, knowme.fill, adult.knowme.fill);
    g.hearts = {}; g.diedStage = {};
    for (const p of alivePlayers(room)) g.hearts[p.id] = 4;
  }
  if (room.mode === "story") {
    // Intro first: title + story context (and team picking in teams mode).
    // Host taps Begin; auto-begin after 60s so nobody is stuck.
    room.phase = "intro";
    setTimer(room, T(60), () => storyBegin(room));
    broadcast(room);
    return;
  }
  nextRound(room);
}

function endGame(room) {
  clearTimer(room);
  for (const p of room.players.values()) p.ready = false;
  room.phase = "final";
  const g = room.game;
  if (room.mode === "redflags") {
    g.deck = deckFor(room, redflags, adult.redflags); g.deckIdx = 0;
    g.twoPlayer = alivePlayers(room).length <= 2;
    if (g.twoPlayer) g.totalRounds = 9999; // indefinite, host ends via Lobby
    g.matchPts = {};
  }
  if (room.mode === "redflags" && !g.twoPlayer) {
    const entries = Object.entries(g.matchPts || {});
    if (entries.length) {
      const lowest = entries.sort((a, b) => a[1] - b[1])[0];
      g.redFlagPerson = nameOf(room, lowest[0]);
    }
  }
  if (room.mode === "knowme") {
    const rankFor = (id) => {
      if (g.hearts[id] > 0) return "🏆 Best friend";
      const st = g.diedStage[id];
      return st === 8 ? "😐 Decent friend" : st === 9 ? "🙂 Good friend" : st === 10 ? "😄 Great friend" : "💩 Bad friend";
    };
    const ids = Object.keys(g.hearts);
    if (ids.length === 2) {
      // 1v1: winner is the better friend, loser is a bad friend.
      const [a, b] = ids;
      const scoreOf = (id) => (room.players.get(id) ? room.players.get(id).score : 0);
      const winner = scoreOf(a) === scoreOf(b) ? (g.hearts[a] >= g.hearts[b] ? a : b) : (scoreOf(a) > scoreOf(b) ? a : b);
      const loser = winner === a ? b : a;
      g.friendRanks = [
        { name: nameOf(room, winner), hearts: Math.max(0, g.hearts[winner]), rank: "🏆 Better friend" },
        { name: nameOf(room, loser), hearts: Math.max(0, g.hearts[loser]), rank: "💩 Bad friend" },
      ];
    } else {
      g.friendRanks = ids.map(id => ({ name: nameOf(room, id), hearts: Math.max(0, g.hearts[id]), rank: rankFor(id) }))
        .sort((a, b) => b.hearts - a.hearts);
    }
  }
  if ((room.mode === "house" || room.mode === "restaurant") && g.tastePts) {
    g.taste = Object.entries(g.tastePts).map(([id, pts]) => ({ name: nameOf(room, id), pts })).sort((a, b) => b.pts - a.pts);
  }
  broadcast(room);
}
function toLobby(room) { clearTimer(room); room.phase = "lobby"; room.game = null; for (const p of room.players.values()) p.ready = false; broadcast(room); }

function nextRound(room) {
  const g = room.game;
  g.round++; g.roundPts = {};
  if (g.round > g.totalRounds) return endGame(room);
  const players = alivePlayers(room);
  switch (room.mode) {
    case "funniest":
      g.prompt = g.deck[(g.round - 1) % g.deck.length]; g.answers = {}; g.votes = {}; g.shuffledAnswers = [];
      room.phase = "answer"; setTimer(room, T(90), () => funniestVote(room)); break;
    case "trivia": case "trivia_sw": case "trivia_hp": case "trivia_shit": {
      g.q = g.bank[g.round - 1]; g.answers = {}; g.danger = new Set();
      g.dangerQ = null; g.dangerChoices = []; g.dangerAnswers = {}; g.dangerResults = [];
      const idx = shuffle([0, 1, 2, 3]);
      g.choices = idx.map(i => g.q.a[i]); g.correctIndex = idx.indexOf(0);
      g.qStart = Date.now();
      room.phase = "answer"; setTimer(room, T(20), () => triviaReveal(room)); break; }
    case "faker":
      g.item = g.deck[(g.round - 1) % g.deck.length];
      g.fakerId = pick(players).id; g.responses = {}; g.accusations = {}; g.caught = null;
      room.phase = "answer"; setTimer(room, T(60), () => { room.phase = "accuse"; setTimer(room, T(45), () => fakerResolve(room)); broadcast(room); }); break;
    case "drawing":
      g.prompt = g.deck[(g.round - 1) % g.deck.length];
      g.drawings = {}; g.captions = {}; g.captionAssign = {}; g.matchups = []; g.matchupIdx = 0; g.champion = null; g.battleVotes = {};
      room.phase = "draw"; setTimer(room, T(90), () => drawingCaption(room)); break;
    case "drawguess": {
      // Skip disconnected drawers in rotation if possible.
      let drawerId = g.drawerOrder[(g.round - 1) % g.drawerOrder.length];
      if (!room.players.get(drawerId) || !room.players.get(drawerId).connected) {
        const alt = alivePlayers(room).find(p => !g.drawerOrder.slice(0, g.round - 1).includes(p.id)) || alivePlayers(room)[0];
        if (alt) drawerId = alt.id;
      }
      g.drawerId = drawerId;
      if (g.deck.length < 3) g.deck = deckFor(room, prompts.drawGuess, adult.drawGuess);
      g.choices = g.deck.splice(0, 3);
      g.word = null; g.hintIndex = null; g.strokes = [];
      g.correct = {}; g.feedback = {}; g.guesses = {};
      g.guessTime = dgGuessTime(room);
      // Late joiners spectate this round; eligible = present non-drawers now.
      g.eligible = alivePlayers(room).map(p => p.id).filter(id => id !== drawerId);
      room.phase = "choose";
      setTimer(room, T(20), () => dgPick(room, 0)); // auto-pick if drawer stalls
      break; }
    case "house": {
      g.items = g.deck.splice(0, 3); if (g.items.length < 3) { g.deck = shuffle(houses); g.items = g.deck.splice(0, 3); }
      g.rankings = {}; room.phase = "rank"; setTimer(room, T(60), () => rankingReveal(room)); break; }
    case "restaurant": case "brand": {
      if (!g.deck.length) g.deck = room.mode === "brand" ? deckFor(room, brands, adult.brands) : deckFor(room, hungry4, adult.hungry4);
      const set = g.deck[(g.round - 1) % g.deck.length];
      g.category = set.category; g.items = set.items.map((it, i) => ({ id: "r" + i, style: it.name, blurb: it.blurb }));
      g.rankings = {}; room.phase = "rank"; setTimer(room, T(60), () => rankingReveal(room)); break; }
    case "mostlikely":
      g.prompt = g.deck[(g.round - 1) % g.deck.length]; g.votes = {}; g.tally = {};
      room.phase = "vote"; setTimer(room, T(30), () => mostLikelyReveal(room)); break;
    case "wyr":
      g.item = g.deck[(g.round - 1) % g.deck.length]; g.votes = {}; g.split = null;
      room.phase = "vote"; setTimer(room, T(30), () => wyrReveal(room)); break;
    case "redflags":
      if (g.deckIdx >= g.deck.length) { g.deck = deckFor(room, redflags, adult.redflags); g.deckIdx = 0; }
      g.q = g.deck[g.deckIdx++]; g.answers = {}; g.results = [];
      room.phase = "answer"; setTimer(room, T(30), () => redflagsReveal(room)); break;
    case "knowme": {
      const subjIdx = Math.floor((g.round - 1) / 10);
      g.qNum = ((g.round - 1) % 10) + 1; // 1-7 MC, 8-10 fill
      g.isFill = g.qNum > 7;
      g.subjectId = g.subjectOrder[subjIdx % g.subjectOrder.length];
      if (!room.players.get(g.subjectId) || !room.players.get(g.subjectId).connected) {
        const alt = alivePlayers(room)[0]; if (alt) g.subjectId = alt.id;
      }
      const subjName = nameOf(room, g.subjectId);
      if (g.isFill) {
        if (!g.fillDeck.length) g.fillDeck = deckFor(room, knowme.fill, adult.knowme.fill);
        const item = g.fillDeck.pop();
        g.question = item.q.replaceAll("{name}", subjName);
        g.choices = [];
      } else {
        if (!g.mcDeck.length) g.mcDeck = deckFor(room, knowme.mc, adult.knowme.mc);
        const item = g.mcDeck.pop();
        g.question = item.q.replaceAll("{name}", subjName);
        g.choices = shuffle(item.a);
      }
      g.subjectAnswer = null; g.subjectAnswerText = null; g.guesses = {}; g.results = [];
      if (g.isFill) { room.phase = "guess"; setTimer(room, T(30), () => knowmeJudgePhase(room)); }
      else { room.phase = "subject"; setTimer(room, T(30), () => knowmeGuessPhase(room)); }
      break; }
    case "story":
      g.scenario = g.adventure.scenarios[g.round - 1];
      g.presented = storyPresentedOptions(g.scenario);
      g.picks = {}; g.outcome = null;
      room.phase = "choose"; setTimer(room, T(60), () => storyResolve(room)); break;
  }
  broadcast(room);
}
function revealThenNext(room, ms = 8000) {
  room.phase = "reveal";
  setTimer(room, T(ms / 1000), () => nextRound(room));
  broadcast(room);
}
const allAnswered = (room, obj) => alivePlayers(room).every(p => obj[p.id] !== undefined);

// ---------- mode resolvers ----------
function funniestVote(room) {
  const g = room.game;
  const entries = Object.entries(g.answers).filter(([, t]) => t && t.trim());
  if (entries.length < 2) { // not enough answers; skip round
    g.shuffledAnswers = entries.map(([authorId, text], i) => ({ id: i, authorId, text, votes: [] }));
    return revealThenNext(room, 5000);
  }
  g.shuffledAnswers = shuffle(entries.map(([authorId, text], i) => ({ id: i, authorId, text, votes: [] })));
  room.phase = "vote"; setTimer(room, T(45), () => funniestReveal(room)); broadcast(room);
}
function funniestReveal(room) {
  const g = room.game; const mult = g.round === g.totalRounds ? 2 : 1;
  for (const [voter, ansId] of Object.entries(g.votes)) {
    const ans = g.shuffledAnswers.find(a => a.id === ansId);
    if (ans) { ans.votes.push(voter); addScore(room, ans.authorId, 100 * mult, g.roundPts); }
  }
  revealThenNext(room);
}
function triviaReveal(room) {
  const g = room.game;
  for (const [id, a] of Object.entries(g.answers)) {
    if (a.choice === g.correctIndex) {
      const speed = Math.max(0, 1 - a.elapsed / 20000);
      addScore(room, id, Math.round(500 + 500 * speed), g.roundPts);
    } else if (!g.ghosts.has(id)) g.danger.add(id);
  }
  for (const p of alivePlayers(room)) if (!g.answers[p.id] && !g.ghosts.has(p.id)) g.danger.add(p.id);
  if (g.danger.size > 0 && g.round < g.totalRounds) {
    // Everyone who got it wrong faces an incredibly difficult death
    // question. Answer correctly to live; wrong or silent = ghost.
    g.dangerQ = g.hardBank[g.hardIdx++ % g.hardBank.length];
    const idx = shuffle([0, 1, 2, 3]);
    g.dangerChoices = idx.map(i => g.dangerQ.a[i]); g.dangerCorrectIndex = idx.indexOf(0);
    g.dangerAnswers = {};
    room.phase = "danger";
    setTimer(room, T(30), () => triviaDangerResolve(room));
    broadcast(room);
  } else revealThenNext(room);
}
function triviaDangerResolve(room) {
  const g = room.game;
  g.dangerResults = [];
  for (const id of g.danger) {
    const survived = g.dangerAnswers[id] === g.dangerCorrectIndex;
    if (!survived) g.ghosts.add(id);
    const extraShames = ["Dead AND a bad person. Incredible combo.","You died not knowing how to be decent. Legacy secured.","Ghost status: earned. Shame status: permanent.","Even the afterlife is disappointed in you.","Died as you lived: confidently wrong about being a good person.","Your tombstone just says 'yikes'.","The ghosts are voting you out of the ghost club.","Rest in peace? No. Rest in shame."];
    g.dangerResults.push({ name: nameOf(room, id), survived, extraShame: !survived && room.mode === "trivia_shit" ? pick(extraShames) : null });
  }
  g.danger = new Set();
  revealThenNext(room);
}
function knowmeGuessPhase(room) {
  const g = room.game;
  if (g.subjectAnswer === null) { // subject stalled: random MC / unknown fill
    g.subjectAnswer = g.isFill ? "unknown" : Math.floor(Math.random() * g.choices.length);
  }
  g.subjectAnswerText = g.isFill ? g.subjectAnswer : g.choices[g.subjectAnswer];
  room.phase = "guess"; setTimer(room, T(30), () => knowmeReveal(room)); broadcast(room);
}
const kmNorm = (v) => String(v || "").toLowerCase().replace(/[^a-z0-9 ]/g, "").trim().split(/\s+/)[0] || "";
function knowmeReveal(room) {
  const g = room.game; g.results = [];
  for (const p of alivePlayers(room)) {
    if (p.id === g.subjectId) continue;
    if (g.hearts[p.id] === undefined) g.hearts[p.id] = 4;
    const guess = g.guesses[p.id];
    const correct = guess !== undefined && (g.isFill ? kmNorm(guess) === kmNorm(g.subjectAnswer) : guess === g.subjectAnswer);
    if (correct) addScore(room, p.id, 500, g.roundPts);
    else if (g.hearts[p.id] > 0) {
      g.hearts[p.id]--;
      if (g.hearts[p.id] <= 0 && g.diedStage[p.id] === undefined) g.diedStage[p.id] = g.qNum;
    }
    g.results.push({ name: p.name, correct, hearts: Math.max(0, g.hearts[p.id]), ghost: g.hearts[p.id] <= 0,
      guessText: guess === undefined ? "(no guess)" : g.isFill ? String(guess) : g.choices[guess] });
  }
  revealThenNext(room, 9000);
}
function knowmeJudgePhase(room) {
  const g = room.game;
  if (!Object.keys(g.guesses).length) return knowmeFillReveal(room, []);
  room.phase = "judge"; setTimer(room, T(60), () => knowmeFillReveal(room, Object.keys(g.guesses))); broadcast(room);
}
function knowmeFillReveal(room, rankedIds) {
  // rankedIds: best -> worst as ranked by the subject (1v1: [id] + g.judgeGood)
  const g = room.game; g.results = [];
  const guessers = alivePlayers(room).filter(p => p.id !== g.subjectId);
  const twoPlayer = alivePlayers(room).length <= 2;
  g.subjectAnswerText = twoPlayer ? (g.judgeGood ? "👍 Good answer" : "👎 Bad answer") : "Ranked by " + nameOf(room, g.subjectId);
  for (const p of guessers) {
    if (g.hearts[p.id] === undefined) g.hearts[p.id] = 4;
    const guess = g.guesses[p.id];
    let correct = false, pts = 0, rank = null;
    if (guess !== undefined) {
      if (twoPlayer) { correct = !!g.judgeGood; pts = correct ? 500 : 0; }
      else {
        rank = rankedIds.indexOf(p.id) + 1;
        if (rank === 1) { correct = true; pts = 500; }
        else if (rank === rankedIds.length && rankedIds.length > 1) { pts = 0; }
        else if (rank > 1) pts = Math.max(100, 500 - (rank - 1) * 100);
      }
    }
    if (pts) addScore(room, p.id, pts, g.roundPts);
    const losesHeart = guess === undefined || (twoPlayer ? !correct : rank === rankedIds.length && rankedIds.length > 1);
    if (losesHeart && g.hearts[p.id] > 0) {
      g.hearts[p.id]--;
      if (g.hearts[p.id] <= 0 && g.diedStage[p.id] === undefined) g.diedStage[p.id] = g.qNum;
    }
    g.results.push({ name: p.name, correct, hearts: Math.max(0, g.hearts[p.id]), ghost: g.hearts[p.id] <= 0,
      guessText: guess === undefined ? "(no answer)" : String(guess) + (rank ? " — #" + rank + " (+" + pts + ")" : pts ? " (+" + pts + ")" : "") });
  }
  revealThenNext(room, 9000);
}
function redflagsReveal(room) {
  const g = room.game;
  const tally = g.q.a.map(() => 0);
  for (const v of Object.values(g.answers)) tally[v]++;
  const top = Math.max(...tally);
  g.results = Object.entries(g.answers).map(([id, v]) => {
    const matched = !g.twoPlayer && tally[v] === top && top > 1;
    if (matched) { addScore(room, id, 100, g.roundPts); g.matchPts[id] = (g.matchPts[id] || 0) + 100; }
    else if (!g.twoPlayer && g.matchPts[id] === undefined) g.matchPts[id] = 0;
    return { name: nameOf(room, id), answer: g.q.a[v], matched };
  });
  revealThenNext(room, 9000);
}
function fakerResolve(room) {
  const g = room.game;
  const tally = {};
  for (const target of Object.values(g.accusations)) tally[target] = (tally[target] || 0) + 1;
  const top = Object.entries(tally).sort((a, b) => b[1] - a[1])[0];
  g.caught = top && top[0] === g.fakerId;
  if (g.caught) {
    const fakerBank = bankFor(room, prompts.faker, adult.faker);
    const decoys = sample(fakerBank.filter(f => f.category === g.item.category && f.prompt !== g.item.prompt), 3);
    while (decoys.length < 3) decoys.push(pick(fakerBank));
    g.guessOptions = shuffle([g.item.prompt, ...decoys.map(d => d.prompt)]);
    room.phase = "guess";
    setTimer(room, T(30), () => fakerReveal(room, false));
    broadcast(room);
  } else fakerReveal(room, false);
}
function fakerReveal(room, guessedRight) {
  const g = room.game;
  if (g.caught && !guessedRight) {
    for (const [voter, target] of Object.entries(g.accusations)) if (target === g.fakerId) addScore(room, voter, 200, g.roundPts);
  } else addScore(room, g.fakerId, 400, g.roundPts);
  g.guessedRight = guessedRight;
  revealThenNext(room);
}
function drawingCaption(room) {
  const g = room.game;
  const ids = Object.keys(g.drawings);
  if (ids.length < 2) return revealThenNext(room, 5000);
  const shuffled = shuffle(ids);
  ids.forEach((id, i) => { let target = shuffled[i]; if (target === id) target = shuffled[(i + 1) % shuffled.length]; g.captionAssign[id] = target; });
  room.phase = "caption"; setTimer(room, T(60), () => drawingBattle(room)); broadcast(room);
}
function drawingBattle(room) {
  const g = room.game;
  const designs = Object.entries(g.captions).map(([captionerId, caption]) => {
    const drawingId = g.captionAssign[captionerId];
    return { img: g.drawings[drawingId].img, caption, drawerId: drawingId, captionerId };
  }).filter(d => d.img);
  if (designs.length < 2) { g.champion = designs[0] || null; return revealThenNext(room); }
  g.bracket = shuffle(designs); g.matchups = []; g.matchupIdx = 0;
  pairUp(room);
}
function pairUp(room) {
  const g = room.game;
  if (g.bracket.length === 1) { g.champion = g.bracket[0];
    addScore(room, g.champion.drawerId, 300, g.roundPts); addScore(room, g.champion.captionerId, 300, g.roundPts);
    return revealThenNext(room); }
  g.matchups = [];
  for (let i = 0; i + 1 < g.bracket.length; i += 2) g.matchups.push({ left: g.bracket[i], right: g.bracket[i + 1] });
  if (g.bracket.length % 2 === 1) g.bye = g.bracket[g.bracket.length - 1]; else g.bye = null;
  g.matchupIdx = 0; g.winners = [];
  battleVote(room);
}
function battleVote(room) {
  const g = room.game; g.battleVotes = {};
  room.phase = "battle";
  setTimer(room, T(30), () => battleResolve(room));
  broadcast(room);
}
function battleResolve(room) {
  const g = room.game; const m = g.matchups[g.matchupIdx];
  let l = 0, r = 0;
  for (const v of Object.values(g.battleVotes)) v === "left" ? l++ : r++;
  const winner = l >= r ? m.left : m.right;
  addScore(room, winner.drawerId, 100, g.roundPts); addScore(room, winner.captionerId, 100, g.roundPts);
  g.winners.push(winner); g.matchupIdx++;
  if (g.matchupIdx < g.matchups.length) battleVote(room);
  else { g.bracket = g.bye ? [...g.winners, g.bye] : g.winners; pairUp(room); }
}
function dgPick(room, idx) {
  const g = room.game;
  if (!g || room.phase !== "choose") return;
  const i = Number.isInteger(idx) && g.choices[idx] ? idx : 0;
  g.word = g.choices[i];
  const letterIdx = g.word.split("").map((c, j) => /[a-z]/i.test(c) ? j : -1).filter(j => j >= 0);
  g.hintIndex = pick(letterIdx);
  g.strokes = [];
  room.phase = "draw";
  setTimer(room, T(45), () => dgGuessPhase(room));
  broadcast(room);
}
function dgGuessPhase(room) {
  const g = room.game;
  if (!g || room.phase !== "draw") return;
  room.phase = "guess";
  g.guessStart = Date.now();
  g.guessTime = dgGuessTime(room);
  setTimer(room, T(g.guessTime), () => dgReveal(room));
  broadcast(room);
}
function dgReveal(room) {
  const g = room.game;
  if (!g || room.phase === "reveal") return;
  revealThenNext(room, 10000);
}
function dgStrokeSync(room, exceptId) {
  const g = room.game;
  for (const p of room.players.values()) if (p.id !== exceptId) io.to(p.id).emit("dgSync", { strokes: g.strokes });
  for (const tvId of room.tvs) io.to(tvId).emit("dgSync", { strokes: g.strokes });
}
function rankingReveal(room) {
  const g = room.game;
  const ids = g.items.map(i => i.id);
  const avg = {}; ids.forEach(id => avg[id] = 0);
  const entries = Object.entries(g.rankings);
  for (const [, ranking] of entries) ranking.forEach((id, idx) => { avg[id] += idx + 1; });
  if (entries.length) ids.forEach(id => avg[id] /= entries.length);
  const consensusOrder = [...ids].sort((a, b) => avg[a] - avg[b]);
  g.consensus = consensusOrder.map(id => ({ item: g.items.find(i => i.id === id), avgRank: Math.round(avg[id] * 10) / 10,
    ranks: entries.map(([pid, r]) => ({ name: nameOf(room, pid), rank: r.indexOf(id) + 1 })) }));
  for (const [pid, ranking] of entries) {
    let dist = 0; ranking.forEach((id, idx) => { dist += Math.abs((idx + 1) - avg[id]); });
    const pts = Math.max(0, Math.round(400 - dist * 60));
    addScore(room, pid, pts, g.roundPts);
    g.tastePts[pid] = (g.tastePts[pid] || 0) + pts;
  }
  g.nextVotes = {};
  // House Vote: a full minute to look at the houses/results. Host can
  // advance anytime (Skip/next); a majority vote also moves on early.
  revealThenNext(room, room.mode === "house" ? 60000 : 10000);
}
function mostLikelyReveal(room) {
  const g = room.game; g.tally = {};
  for (const target of Object.values(g.votes)) g.tally[target] = (g.tally[target] || 0) + 1;
  const top = Object.entries(g.tally).sort((a, b) => b[1] - a[1])[0];
  if (top) {
    addScore(room, top[0], 100 * top[1], g.roundPts);
    for (const [voter, target] of Object.entries(g.votes)) if (target === top[0]) addScore(room, voter, 100, g.roundPts);
  }
  revealThenNext(room);
}
function wyrReveal(room) {
  const g = room.game;
  const aVoters = Object.entries(g.votes).filter(([, v]) => v === "a").map(([id]) => id);
  const bVoters = Object.entries(g.votes).filter(([, v]) => v === "b").map(([id]) => id);
  const total = aVoters.length + bVoters.length || 1;
  g.split = { aPct: Math.round(aVoters.length / total * 100), bPct: Math.round(bVoters.length / total * 100),
    aNames: aVoters.map(id => nameOf(room, id)), bNames: bVoters.map(id => nameOf(room, id)) };
  const majority = aVoters.length === bVoters.length ? [...aVoters, ...bVoters]
    : aVoters.length > bVoters.length ? aVoters : bVoters;
  const minority = aVoters.length === bVoters.length ? [] : aVoters.length > bVoters.length ? bVoters : aVoters;
  for (const id of majority) addScore(room, id, 100, g.roundPts);
  if (minority.length === 1) addScore(room, minority[0], 300, g.roundPts); // lone wolf
  if (minority.length === 0 && majority.length > 1) for (const id of majority) addScore(room, id, 50, g.roundPts); // unanimous bonus
  revealThenNext(room);
}
function applyStoryOutcome(state, opt) {
  // Drumsticks: perfect keeps all 3; grade 2 breaks 1; grade 1 breaks 2;
  // grade 0 breaks them all (dead). Heal restores 1, max 3.
  if (opt.grade === 3) state.correct++;
  else if (opt.grade === 2) state.sticks -= 1;
  else if (opt.grade === 1) state.sticks -= 2;
  else state.sticks = 0;
  if (opt.effect && state.sticks > 0) {
    const e = opt.effect;
    if (e.type === "heal") state.sticks = Math.min(STORY_STICKS, state.sticks + 1);
    else if (!state.effects.some(x => x.label === e.label))
      state.effects.push({ label: e.label, type: e.type, remaining: e.duration == null ? null : e.duration });
  }
  // tick temporary effects
  state.effects = state.effects.filter(e => e.remaining == null || --e.remaining > 0);
}
function storyResolve(room) {
  const g = room.game;
  const opts = g.presented && g.presented.length ? g.presented : g.scenario.options;
  if (g.storyMode === "teams") {
    g.outcome = { perTeam: [] };
    for (const t of [1, 2]) {
      const st = g.teamState[t];
      const members = [...room.players.values()].filter(p => g.teamOf[p.id] === t);
      const memberNames = members.map(p => p.name);
      const tally = opts.map(() => 0);
      for (const p of members) {
        const v = g.picks[p.id];
        if (v !== undefined && opts[v]) {
          tally[v]++;
          if (opts[v].grade === 3) addScore(room, p.id, st.sticks <= 0 ? 50 : 100, g.roundPts);
        }
      }
      const base = { team: t, name: "Team " + t, members: memberNames, tally };
      if (st.sticks <= 0) { // dead team: ghost bragging points only
        g.outcome.perTeam.push({ ...base, ghost: true, grade: null, sticks: 0, dead: true,
          result: "Team " + t + " is already dead — ghost votes only." });
        continue;
      }
      if (!tally.some(n => n > 0)) {
        st.sticks -= 1;
        g.outcome.perTeam.push({ ...base, choice: null, grade: 2, sticks: Math.max(0, st.sticks), dead: st.sticks <= 0,
          result: "Team " + t + " froze up and broke a drumstick." });
        continue;
      }
      const choice = tally.indexOf(Math.max(...tally)); // team majority; tie = first max
      const opt = opts[choice];
      const locked = opt.requires && !st.effects.some(e => e.label === opt.requires);
      if (locked) {
        st.sticks = 0;
        g.outcome.perTeam.push({ ...base, choice, choiceText: opt.text, grade: 0, sticks: 0, dead: true,
          result: "Team " + t + " tried without the " + opt.requires + ". It did not end well." });
      } else {
        applyStoryOutcome(st, opt);
        g.outcome.perTeam.push({ ...base, choice, choiceText: opt.text, grade: opt.grade,
          sticks: Math.max(0, st.sticks), dead: st.sticks <= 0, result: opt.result });
      }
    }
  } else {
    g.outcome = { perPlayer: [] };
    for (const p of alivePlayers(room)) {
      const st = g.playerState[p.id] || (g.playerState[p.id] = newStoryState());
      const choice = g.picks[p.id];
      if (st.sticks <= 0) { // ghost pick: bragging points only
        if (choice !== undefined && opts[choice] && opts[choice].grade === 3) addScore(room, p.id, 50, g.roundPts);
        g.outcome.perPlayer.push({ name: p.name, ghost: true, sticks: 0, grade: choice !== undefined && opts[choice] ? opts[choice].grade : null });
        continue;
      }
      if (choice === undefined || !opts[choice]) {
        st.sticks -= 1;
        g.outcome.perPlayer.push({ name: p.name, grade: 2, sticks: Math.max(0, st.sticks), result: "Froze up and broke a drumstick." });
        continue;
      }
      const opt = opts[choice];
      const locked = opt.requires && !st.effects.some(e => e.label === opt.requires);
      if (locked) { st.sticks = 0; g.outcome.perPlayer.push({ name: p.name, grade: 0, sticks: 0, result: "Tried without the " + opt.requires + ". Fatal." }); continue; }
      applyStoryOutcome(st, opt);
      if (opt.grade === 3) addScore(room, p.id, 100, g.roundPts);
      g.outcome.perPlayer.push({ name: p.name, grade: opt.grade, result: opt.result, sticks: Math.max(0, st.sticks) });
    }
  }
  if (g.round >= g.totalRounds) {
    if (g.storyMode === "teams") {
      const teams = storyTeams(room);
      const alive = teams.filter(t => !t.dead);
      const line = (t, verb) => t.name + " " + verb + (t.members.length ? " — " + t.members.join(", ") : "") +
        " (" + t.sticks + " drumstick" + (t.sticks === 1 ? "" : "s") + " left, " + t.correct + " perfect picks)";
      if (!alive.length) g.winners = ["Neither team survived. Every drumstick is broken."];
      else if (alive.length === 1) g.winners = [line(alive[0], "survived and wins!")];
      else {
        const [a, b] = alive;
        const cmp = (a.sticks - b.sticks) || (a.correct - b.correct);
        g.winners = cmp === 0
          ? [line(a, "survived!"), line(b, "survived!"), "Dead even — both teams win."]
          : [line(cmp > 0 ? a : b, "wins!"), line(cmp > 0 ? b : a, "also survived.")];
      }
    } else {
      const survivors = alivePlayers(room).filter(p => (g.playerState[p.id] || {}).sticks > 0)
        .sort((a, b) => (g.playerState[b.id].sticks - g.playerState[a.id].sticks) || (g.playerState[b.id].correct - g.playerState[a.id].correct));
      g.winners = survivors.length ? survivors.map(p => p.name + " (" + g.playerState[p.id].sticks + " drumstick" +
          (g.playerState[p.id].sticks === 1 ? "" : "s") + " left, " + g.playerState[p.id].correct + " perfect picks)")
        : ["Nobody survived. Every drumstick is broken."];
    }
  }
  revealThenNext(room, 10000);
}

// ---------- sockets ----------
io.on("connection", (socket) => {
  let room = null;
  const err = (m) => socket.emit("errorMsg", m);

  socket.on("listRooms", () => {
    const list = [...rooms.values()]
      .filter(r => r.isPublic && [...r.players.values()].some(p => p.connected))
      .slice(0, 10)
      .map(r => ({ code: r.code, host: nameOf(r, r.hostId), players: [...r.players.values()].filter(p => p.connected).length,
        mode: MODES[r.mode] ? MODES[r.mode].name : r.mode, phase: r.phase }));
    socket.emit("publicRooms", list);
  });
  socket.on("createRoom", ({ name, hostToken }) => {
    if (!name || !name.trim()) return err("Enter your name first.");
    if (room) { room.players.delete(socket.id); room.tvs.delete(socket.id); socket.leave(room.code); }
    room = newRoom(socket, name.trim().slice(0, 20), hostToken);
    socket.join(room.code); broadcast(room);
    socket.emit("hostToken", { hostToken: room.hostToken });
  });
  // Returns true on join, false if the room doesn't exist, or the string
  // "host-connected" if a host reclaim was refused (host still in).
  function doJoin(name, code, isTV, hostToken, claimHost, rename) {
    const r = rooms.get((code || "").trim().toUpperCase());
    if (!r) return false;
    const token = cleanToken(hostToken);
    const tokenMatch = !!(token && r.hostToken && token === r.hostToken);
    // Explicit "Rejoin as host" (room code is the credential — family game).
    // Works from a brand-new browser/phone with no saved token or session,
    // which is exactly where auto-rejoin fails (iOS in-app browser vs
    // Safari have separate storage). But never steal from a connected host.
    if (claimHost && !isTV && !tokenMatch) {
      const h = r.players.get(r.hostId);
      if (h && h.connected && h.id !== socket.id) return "host-connected";
    }
    if (room && room !== r) { room.players.delete(socket.id); room.tvs.delete(socket.id); socket.leave(room.code); }
    room = r;
    if (isTV) { room.tvs.add(socket.id); socket.join(room.code); broadcast(room); return true; }
    // 1) Persistent host token: reclaim the host seat regardless of name,
    //    even if the old socket still looks connected (zombie).
    // 2) Explicit host claim by room code: take the (disconnected) host
    //    seat, whatever name was typed; the typed name wins.
    // 3) Name match fallback: take over that seat (host or guest).
    let existing = null;
    if (tokenMatch || claimHost) existing = room.players.get(room.hostId) || null;
    if (!existing && name && name.trim())
      existing = [...room.players.values()].find(p => p.id !== socket.id && p.name.toLowerCase() === name.trim().toLowerCase()) || null;
    if (existing && existing.id !== socket.id) {
      const oldId = existing.id;
      room.players.delete(oldId); existing.id = socket.id; existing.connected = true;
      if (rename && name && name.trim()) existing.name = name.trim().slice(0, 20);
      room.players.set(socket.id, existing);
      remapPlayerId(room, oldId, socket.id);
      if (socket.id === room.hostId && token) room.hostToken = token;
      const oldSock = io.sockets.sockets.get(oldId);
      if (oldSock) oldSock.disconnect(true);
    } else if (!room.players.has(socket.id)) {
      // Host seat is gone (host had left) but token matches or host was
      // claimed by code: recreate the reserved host seat. Guests/TV/game
      // were never kicked.
      const reclaimHost = tokenMatch || claimHost;
      room.players.set(socket.id, { id: socket.id, name: (name || "Host").trim().slice(0, 20), score: 0, connected: true });
      if (reclaimHost) { room.hostId = socket.id; if (token) room.hostToken = token; }
      if (room.game && room.game.playerState && !room.game.playerState[socket.id])
        room.game.playerState[socket.id] = newStoryState();
    } else {
      room.players.get(socket.id).connected = true;
    }
    socket.join(room.code);
    if (socket.id === room.hostId) {
      resumeTimer(room);
      // Hand the (possibly new) host token back so this browser can
      // auto-rejoin as host next time too.
      socket.emit("hostToken", { hostToken: room.hostToken });
    }
    broadcast(room);
    return true;
  }
  const joinFailed = (res, code) => {
    if (res === "host-connected")
      return err("The host is already connected in room " + (code || "").trim().toUpperCase() + " — the host seat can't be reclaimed while they're in. Join as a player instead.");
    return err("Room " + ((code || "").trim().toUpperCase() || "that code") + " doesn't exist. It may have ended when the server restarted. Check the code, or create a new room.");
  };
  socket.on("joinRoom", ({ name, code, hostToken, claimHost }) => {
    if (!name || !name.trim()) return err("Enter your name first.");
    const res = doJoin(name, code, false, hostToken, !!claimHost, !!claimHost);
    if (res !== true) return joinFailed(res, code);
  });
  // Explicit host reclaim by room code — no saved token/session needed.
  socket.on("reclaimHost", ({ name, code, hostToken }) => {
    if (!name || !name.trim()) return err("Enter your name first.");
    const res = doJoin(name, code, false, hostToken, true, true);
    if (res !== true) return joinFailed(res, code);
  });
  socket.on("joinTV", ({ code }) => {
    const res = doJoin("", code, true);
    if (res !== true) return joinFailed(res, code);
  });
  // Lets the join screen check a saved room before offering one-tap rejoin.
  socket.on("checkRoom", ({ code }) => {
    const r = rooms.get((code || "").trim().toUpperCase());
    socket.emit("roomStatus", r
      ? { code: r.code, exists: true, hostConnected: !hostAway(r), players: alivePlayers(r).length }
      : { code: (code || "").trim().toUpperCase(), exists: false });
  });
  // Auto-rejoin after reconnect/refresh. If the room is gone (server
  // restarted/redeployed wiped in-memory rooms), say so clearly — never
  // silently create a replacement lobby for the host.
  socket.on("rejoin", ({ name, code, isTV, wasHost, hostToken }) => {
    const res = code ? doJoin(name || "", code, !!isTV, hostToken, !!wasHost) : false;
    if (res === true) return;
    if (res === "host-connected") {
      // Likely our own zombie socket from before a refresh; give it a
      // moment to drop, then reclaim. Still connected after that means
      // the host really is in — say so instead of claiming the room died.
      return setTimeout(() => {
        if (doJoin(name || "", code, !!isTV, hostToken, !!wasHost) !== true)
          err("The host is already connected in room " + (code || "").trim().toUpperCase() + " — the host seat can't be reclaimed while they're in.");
      }, 1500);
    }
    socket.emit("roomGone", { code: (code || "").trim().toUpperCase() });
  });
  socket.on("leaveRoom", () => {
    if (!room) return;
    const wasHost = socket.id === room.hostId;
    // Keep the seat (score/game/host) reserved so leaving is never a
    // one-way door: rejoining restores exactly where you were.
    const p = room.players.get(socket.id); if (p) p.connected = false;
    room.tvs.delete(socket.id);
    socket.leave(room.code); const r = room; room = null;
    if (wasHost) pauseTimer(r);
    scheduleCleanup(r);
    socket.emit("leftRoom"); broadcast(r);
  });

  const hostOnly = (fn) => (...args) => {
    if (!room) return socket.emit("roomGone", {});
    if (socket.id !== room.hostId) return err("Only the host can do that. If you are the host, refresh the page to rejoin as host.");
    fn(...args);
  };
  socket.on("setPublic", hostOnly(({ isPublic }) => { room.isPublic = !!isPublic; broadcast(room); }));
  socket.on("setFamilyFriendly", hostOnly(({ familyFriendly }) => { room.familyFriendly = !!familyFriendly; broadcast(room); }));
  socket.on("setMode", hostOnly(({ mode }) => { if (MODES[mode]) { room.mode = mode; broadcast(room); } }));
  socket.on("setOptions", hostOnly((opts) => { Object.assign(room.options, opts || {}); broadcast(room); }));
  socket.on("startGame", hostOnly((data) => {
    const ps = alivePlayers(room);
    if (ps.length >= 1 && (ps.every(p => p.ready) || (data && data.force))) startGame(room);
    else socket.emit("errorMsg", "Everyone has to tap Ready first — or force start.");
  }));
  socket.on("ready", (data) => {
    const p = room.players.get(socket.id); if (!p) return;
    if (room.phase !== "lobby" && room.phase !== "final") return;
    p.ready = data && data.ready !== undefined ? !!data.ready : !p.ready;
    broadcast(room);
  });
  socket.on("backToLobby", hostOnly(() => toLobby(room)));
  socket.on("advance", hostOnly(() => { // host skip: fire current timer now
    if (!room.game) return;
    clearTimer(room);
    const phase = room.phase;
    if (phase === "reveal") return nextRound(room);
    if (room.mode === "funniest" && phase === "answer") return funniestVote(room);
    if (room.mode === "funniest" && phase === "vote") return funniestReveal(room);
    if (room.mode.startsWith("trivia") && phase === "answer") return triviaReveal(room);
    if (room.mode.startsWith("trivia") && phase === "danger") return triviaDangerResolve(room);
    if (room.mode === "faker" && phase === "answer") { room.phase = "accuse"; return broadcast(room); }
    if (room.mode === "faker" && phase === "accuse") return fakerResolve(room);
    if (room.mode === "faker" && phase === "guess") return fakerReveal(room, false);
    if (room.mode === "drawing" && phase === "draw") return drawingCaption(room);
    if (room.mode === "drawing" && phase === "caption") return drawingBattle(room);
    if (room.mode === "drawing" && phase === "battle") return battleResolve(room);
    if (room.mode === "drawguess" && phase === "choose") return dgPick(room, 0);
    if (room.mode === "drawguess" && phase === "draw") return dgGuessPhase(room);
    if (room.mode === "drawguess" && phase === "guess") return dgReveal(room);
    if (["house","restaurant","brand"].includes(room.mode) && phase === "rank") return rankingReveal(room);
    if (room.mode === "mostlikely") return mostLikelyReveal(room);
    if (room.mode === "wyr") return wyrReveal(room);
    if (room.mode === "story" && phase === "intro") return storyBegin(room);
    if (room.mode === "story") return storyResolve(room);
    if (room.mode === "knowme" && phase === "subject") return knowmeGuessPhase(room);
    if (room.mode === "knowme" && phase === "guess") return room.game.isFill ? knowmeJudgePhase(room) : knowmeReveal(room);
    if (room.mode === "knowme" && phase === "judge") return knowmeFillReveal(room, Object.keys(room.game.guesses));
    if (room.mode === "redflags" && phase === "answer") return redflagsReveal(room);
  }));

  // player actions
  socket.on("action", ({ type, value }) => {
    if (!room) return socket.emit("roomGone", {});
    if (!room.game || !room.players.has(socket.id)) return;
    const g = room.game, id = socket.id;
    const done = () => broadcast(room);
    switch (type) {
      case "answer": // funniest text / faker response
        if (room.mode === "funniest" && room.phase === "answer") { g.answers[id] = String(value || "").slice(0, 140); if (allAnswered(room, g.answers)) { clearTimer(room); return funniestVote(room); } }
        if (room.mode === "faker" && room.phase === "answer") { g.responses[id] = String(value || "").slice(0, 80); if (allAnswered(room, g.responses)) { room.phase = "accuse"; setTimer(room, T(45), () => fakerResolve(room)); } }
        break;
      case "voteAnswer":
        if (room.mode === "funniest" && room.phase === "vote") {
          const ans = g.shuffledAnswers.find(a => a.id === value);
          if (ans && ans.authorId !== id) { g.votes[id] = value; if (allAnswered(room, g.votes)) { clearTimer(room); return funniestReveal(room); } }
        } break;
      case "triviaAnswer":
        if (room.mode.startsWith("trivia") && room.phase === "answer" && !g.answers[id]) {
          g.answers[id] = { choice: value, elapsed: Date.now() - g.qStart };
          if (allAnswered(room, g.answers)) { clearTimer(room); return triviaReveal(room); }
        } break;
      case "dangerAnswer":
        if (room.phase === "danger" && g.danger.has(id) && g.dangerAnswers[id] === undefined) { g.dangerAnswers[id] = value;
          if ([...g.danger].every(d => g.dangerAnswers[d] !== undefined)) { clearTimer(room); return triviaDangerResolve(room); } }
        break;
      case "accuse":
        if (room.mode === "faker" && room.phase === "accuse" && value !== id) { g.accusations[id] = value;
          if (allAnswered(room, g.accusations)) { clearTimer(room); return fakerResolve(room); } }
        break;
      case "fakerGuess":
        if (room.mode === "faker" && room.phase === "guess" && id === g.fakerId) {
          clearTimer(room); return fakerReveal(room, value === g.item.prompt); }
        break;
      case "drawing":
        if (room.mode === "drawing" && room.phase === "draw" && typeof value === "string" && value.startsWith("data:image") && value.length < 600000) {
          g.drawings[id] = { img: value }; if (allAnswered(room, g.drawings)) { clearTimer(room); return drawingCaption(room); } }
        break;
      case "caption":
        if (room.mode === "drawing" && room.phase === "caption") { g.captions[id] = String(value || "").slice(0, 80);
          if (allAnswered(room, g.captions)) { clearTimer(room); return drawingBattle(room); } }
        break;
      case "battleVote":
        if (room.mode === "drawing" && room.phase === "battle") { g.battleVotes[id] = value;
          if (allAnswered(room, g.battleVotes)) { clearTimer(room); return battleResolve(room); } }
        break;
      case "dgPick":
        if (room.mode === "drawguess" && room.phase === "choose" && id === g.drawerId) { clearTimer(room); return dgPick(room, Number(value)); }
        break;
      case "dgStroke": {
        if (room.mode !== "drawguess" || room.phase !== "draw" || id !== g.drawerId) break;
        const v = value || {};
        const pts = Array.isArray(v.points) ? v.points.slice(0, 200).map(p => [Math.max(0, Math.min(600, Number(p[0]) || 0)), Math.max(0, Math.min(450, Number(p[1]) || 0))]) : [];
        if (!pts.length || g.strokes.length > 3000) break;
        const stroke = { points: pts, color: /^#[0-9a-f]{6}$/i.test(v.color || "") ? v.color : "#111111",
          width: [3, 6, 12, 24].includes(Number(v.width)) ? Number(v.width) : 6, id: String(v.id || "").slice(0, 40) };
        // Continue an in-progress stroke with same id, else new stroke.
        const last = g.strokes[g.strokes.length - 1];
        if (stroke.id && last && last.id === stroke.id) last.points.push(...pts);
        else g.strokes.push(stroke);
        dgStrokeSync(room, id);
        return; // no full broadcast: would wipe canvases/inputs
      }
      case "dgUndo":
        if (room.mode === "drawguess" && room.phase === "draw" && id === g.drawerId) { g.strokes.pop(); dgStrokeSync(room, id); }
        return;
      case "dgClear":
        if (room.mode === "drawguess" && room.phase === "draw" && id === g.drawerId) { g.strokes = []; dgStrokeSync(room, id); }
        return;
      case "dgDone":
        if (room.mode === "drawguess" && room.phase === "draw" && id === g.drawerId) { clearTimer(room); return dgGuessPhase(room); }
        break;
      case "dgGuess": {
        if (room.mode !== "drawguess" || room.phase !== "guess") break;
        if (id === g.drawerId || !(g.eligible || []).includes(id) || g.correct[id]) break;
        const guess = dgNormalize(value);
        if (!guess) break;
        g.guesses[id] = (g.guesses[id] || 0) + 1;
        let fb;
        if (guess === dgNormalize(g.word) || dgCompact(guess) === dgCompact(g.word)) {
          const elapsed = Date.now() - (g.guessStart || Date.now());
          const frac = FAST ? 0.5 : Math.max(0, Math.min(1, 1 - elapsed / (g.guessTime * 1000)));
          const pts = Math.round(200 + 800 * frac);
          g.correct[id] = { pts, at: Date.now() };
          addScore(room, id, pts, g.roundPts);
          addScore(room, g.drawerId, 250, g.roundPts);
          fb = { kind: "correct", text: "✅ Correct! +" + pts };
          g.feedback[id] = fb; socket.emit("dgFeedback", fb);
          const remaining = (g.eligible || []).filter(e => room.players.get(e) && room.players.get(e).connected && !g.correct[e]);
          if (remaining.length === 0) { clearTimer(room); return dgReveal(room); }
          return done();
        } else if (dgCompact(guess).length >= 4 && dgEditDistance(dgCompact(guess), dgCompact(g.word)) <= 1) {
          fb = { kind: "close", text: "🔥 So close — check your spelling!" };
        } else fb = { kind: "wrong", text: "❌ Nope, keep guessing!" };
        g.feedback[id] = fb; socket.emit("dgFeedback", fb);
        return; // private feedback only; wrong guesses never broadcast
      }
      case "ranking":
        if (["house","restaurant","brand"].includes(room.mode) && room.phase === "rank" && Array.isArray(value)) {
          if (room.mode === "house" && value.length === g.items.length) g.rankings[id] = value;
          else if (room.mode !== "house" && value.length === 2 && value[0] !== value[1]) {
            // Best + worst only; middle is implied.
            const mid = g.items.map(i => i.id).find(x => x !== value[0] && x !== value[1]);
            g.rankings[id] = [value[0], mid, value[1]];
          } else break;
          if (allAnswered(room, g.rankings)) { clearTimer(room); return rankingReveal(room); }
        }
        break;
      case "nextVote":
        if (room.mode === "house" && room.phase === "reveal") {
          g.nextVotes = g.nextVotes || {};
          g.nextVotes[id] = true;
          const needed = Math.floor(alivePlayers(room).length / 2) + 1;
          const votes = alivePlayers(room).filter(p => g.nextVotes[p.id]).length;
          if (votes >= needed) { clearTimer(room); return nextRound(room); }
        }
        break;
      case "votePlayer":
        if (room.mode === "mostlikely" && room.phase === "vote") { g.votes[id] = value;
          if (allAnswered(room, g.votes)) { clearTimer(room); return mostLikelyReveal(room); } }
        break;
      case "wyr":
        if (room.mode === "wyr" && room.phase === "vote") { g.votes[id] = value;
          if (allAnswered(room, g.votes)) { clearTimer(room); return wyrReveal(room); } }
        break;
      case "redflagsAnswer":
        if (room.mode === "redflags" && room.phase === "answer" && g.answers[id] === undefined) {
          g.answers[id] = Number(value);
          if (allAnswered(room, g.answers)) { clearTimer(room); return redflagsReveal(room); }
        } break;
      case "knowmeSubject":
        if (room.mode === "knowme" && room.phase === "subject" && id === g.subjectId) {
          g.subjectAnswer = g.isFill ? kmNorm(value) : Number(value);
          if (g.isFill && !g.subjectAnswer) break;
          clearTimer(room); return knowmeGuessPhase(room);
        } break;
      case "knowmeGuess":
        if (room.mode === "knowme" && room.phase === "guess" && id !== g.subjectId && g.guesses[id] === undefined) {
          g.guesses[id] = g.isFill ? kmNorm(value) : Number(value);
          if (g.isFill && !g.guesses[id]) { delete g.guesses[id]; break; }
          const guessers = alivePlayers(room).filter(p => p.id !== g.subjectId);
          if (guessers.every(p => g.guesses[p.id] !== undefined)) { clearTimer(room); return g.isFill ? knowmeJudgePhase(room) : knowmeReveal(room); }
        } break;
      case "knowmeJudge": // 1v1 fill: subject says good/bad
        if (room.mode === "knowme" && room.phase === "judge" && id === g.subjectId) {
          g.judgeGood = !!value; clearTimer(room); return knowmeFillReveal(room, Object.keys(g.guesses));
        } break;
      case "knowmeRank": // group fill: subject ranks best -> worst
        if (room.mode === "knowme" && room.phase === "judge" && id === g.subjectId && Array.isArray(value)) {
          const valid = value.filter(x => g.guesses[x] !== undefined);
          for (const x of Object.keys(g.guesses)) if (!valid.includes(x)) valid.push(x);
          clearTimer(room); return knowmeFillReveal(room, valid);
        } break;
      case "storyTeam":
        if (room.mode === "story" && room.phase === "intro" && g.storyMode === "teams" && (value === 1 || value === 2))
          g.teamOf[id] = value;
        break;
      case "storyBegin":
        if (room.mode === "story" && room.phase === "intro" && id === room.hostId) { clearTimer(room); return storyBegin(room); }
        break;
      case "storyPick":
        if (room.mode === "story" && room.phase === "choose" && Number.isInteger(value) && g.presented[value]) { g.picks[id] = value;
          if (allAnswered(room, g.picks)) { clearTimer(room); return storyResolve(room); } }
        break;
    }
    done();
  });

  socket.on("disconnect", () => {
    if (!room) return;
    const p = room.players.get(socket.id);
    if (p) p.connected = false;
    room.tvs.delete(socket.id);
    // Host gone: pause timers, reserve host seat/score/state indefinitely
    // while guests/TV remain. Nobody is kicked; room is not deleted.
    if (socket.id === room.hostId) pauseTimer(room);
    scheduleCleanup(room);
    broadcast(room);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log("Party Game listening on port " + PORT));
