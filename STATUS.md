# Status — built 2026-12-31 night

## What works (tested)
Automated simulation (`test/simulate.js`, 4 socket clients + TV,
`FAST=1` timers) played end-to-end and PASSED for:
Trivia Danger (incl. danger doors/ghosts), Would You Rather,
House Vote (photos verified in state, no prices), Funniest Answer
(answer→vote→reveal, no self-vote), Most Likely, Restaurant Vote,
Spot the Faker (faker can't see prompt, accuse→guess), Drawing
Battle (draw→caption→bracket→champion), Story Survival solo
(full 15-scenario adventure to final winners).
Server serves index/app.js/house photos (HTTP 200), /health ok.
One bug found & fixed during testing (drawing battleVotes init).

## Content counts
- Trivia: 150 general (adult difficulty), 85 Star Wars, 87 Harry Potter.
  Random trivia themed sprinkle = 1/100 per question, cap 1/game.
- Funniest prompts 95, Most Likely 92, Faker 70, Would You Rather 170
  (adult-life, balanced), Restaurant sets 36 (close rivals).
- Story: 3 adventures × 15 scenarios, graded outcomes, wounds,
  items/curses/allies with durations, locked requires-options,
  defined final, multi-winner. Team + solo modes.
- Houses: 30 listings with real Unsplash exterior photos loaded from
  stable images.unsplash.com URLs (remote, so the text-only GitHub
  snapshot push works; local public/img jpgs are not in the repo),
  fictional beds/baths/sqft. Standing rules (Kevin, 2026-12-31):
  NO price tags on houses ever; exterior/outsider view only, no
  interiors; name/style must match the photo. All 30 photos visually
  audited 2026-12-31 — 9 replaced (interiors/non-houses/duplicate/
  cropped), rest relabeled to match.
- No sex, no alcohol references (grep-checked content/).

## Features
Host creates room (always host), 4-letter codes, join/rejoin by name,
TV display mode, narrated how-to-play per mode (speech synthesis,
mute toggle), scoreboard after every round + final, taste rankings
for House/Restaurant, host skip/next + back-to-lobby, mode switching
in lobby without rejoining, timers auto-advance.

## Untested / caveats
- Not yet played in a real browser by humans; client rendering was
  syntax-checked and state shapes verified via simulation, but no
  visual/screenshot QA of phone or TV layouts.
- Star Wars/Harry Potter trivia share the tested trivia engine but
  weren't separately simulated; Story team mode not simulated
  (solo was).
- Drawing canvas on real touch devices untested.
- House photos are real exteriors but listing details are fictional;
  photo-to-style labels are approximate (not individually verified
  against each image).
- In-memory rooms: server restart/sleep wipes rooms.
- Free hosting sleeps when idle (~30–60s wake).

## Deploy
See README.md. Needs Kevin to create free Render (and possibly
GitHub) account; nothing has been published. Server is NOT left
running. Start with `npm start` (PORT env respected).

## Full site added 2026-12-31 late
Home/Music/Studio pages migrated from drumfoos website space
(verbatim copy/links, no Beat Lab, no amber). Game moved to
/party-game unchanged. No site decoration images (Kevin 2027-01-01): text/CSS only; only Instagram-sourced images allowed in future. House Vote game photos remain. /party-game has no site nav/footer/socials — game only, tiny corner home link hidden in TV mode.

## Draw & Guess added 2027-01-01
12th mode. Drawer rotates (everyone draws once), privately picks 1 of 3
secret prompts (230 drawable bank in content/prompts.js drawGuess; no
sex/alcohol), 45s live drawing (strokes broadcast live, colors/sizes/
undo/clear/eraser), then host-chosen 30/40/50/60s typing race. Hint:
blanks per letter with ONE letter revealed in its actual position
(e.g. _ A _ _ _), identical on phones + TV; choices/word never sent to
guessers/TV before reveal. Unlimited guesses, private wrong/close
feedback, speed points 200-1000, drawer +250/correct guesser, reveal +
scoreboard each round, late joiners spectate current round.

## Host rejoin fix 2027-01-01
Kevin couldn't rejoin as host from a different browser context (no saved
token/session there; auto-rejoin needs same-browser storage, and a gone
room silently auto-created a new lobby). Fix: explicit "Rejoin as host"
button on join screen — room code reclaims the disconnected host seat
(score/game preserved, typed name wins, no token needed), refused with a
clear message while host is connected. One-tap "Rejoin room XXXX" banner
for saved rooms (host/guest/TV); session/token/name/code persisted in
localStorage + cookie. Room gone (restart/redeploy) now says so plainly
and never silently creates a replacement lobby. Tests: host-rejoin.js
extended (code reclaim no-token/different-name, steal refused, guest
rejoin, room-gone no auto-create) ALL PASSED; simulate ALL PASSED.
