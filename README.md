# drumfoos website + Party Game

Kevin's full site on one link: `/` Home, `/music` (Memories Hurt Me Now + socials; no Covers section),
`/studio` (services + on-site booking form to drumfoos@gmail.com),
`/party-game` (the game; `/game` redirects there). Dark mode, no
purple/yellow/amber/orange, white/black primary, blue accent.
No Beat Lab anywhere (Kevin, 2026-12-31). Socials order everywhere:
Instagram, YouTube, Facebook, TikTok, Snapchat (all drumfoos).

Jackbox-style multiplayer party game. One permanent link, everyone joins
with a 4-letter room code on their phone, host picks the game, TV display
mode for the big screen. 12 modes: Funniest Answer, Trivia Danger,
Star Wars Trivia, Harry Potter Trivia, Spot the Faker, Drawing Battle,
House Vote (real house photos), Most Likely, Restaurant Vote,
Would You Rather, Story Survival, Draw & Guess (drawer secretly picks 1 of 3, draws live, guessers race to type it with positioned hint letter; host picks 30/40/50/60s guess time).

House Vote photos load from stable images.unsplash.com URLs
(remote images; no bundled jpgs needed in the repo).

House Vote standing rules (Kevin, 2026-12-31):
- No price tags on houses — never show a house price anywhere.
- Exterior only — every photo shows the house from an outsider's
  perspective (front/outside view), never an interior.
- The house name/style must match the photo it labels.

## Run locally
```
npm install
npm start          # http://localhost:3000
```

## Deploy free on Render (recommended, ~10 minutes)
1. Put this folder in a GitHub repo (Muse can prepare the files; you
   create the GitHub account/repo if you don't have one).
2. Go to https://render.com and sign up (free, can use GitHub login).
3. Click **New + → Web Service**, connect your GitHub, pick the repo.
4. Settings: Runtime **Node**, Build command `npm install`,
   Start command `npm start`, Instance type **Free**.
   (Or just use the included `render.yaml`: New + → Blueprint.)
5. Click **Create Web Service**. After a couple of minutes you get a
   permanent URL like `https://party-game-xxxx.onrender.com`.
6. That URL is the game link forever. Text it to everyone. You open it,
   tap **Create room**, you're host. Friends open the same link and
   join with the code. TV: open the link on the PC, tap **TV display**,
   enter the code, F11 for fullscreen.

Notes:
- Free Render services sleep after ~15 min idle; first load of the
  night can take ~30–60 seconds to wake up. Open the link a minute
  before game time.
- Rooms live in server memory. If the server restarts/sleeps mid-game,
  rooms reset — finish the game before it idles out.
- Updates: Muse edits the code, you (or Muse, with your go-ahead)
  push to GitHub, Render redeploys automatically. Everyone gets the
  new version on next refresh. No sync button, no separate copies.

Alternatives that also work with zero code changes: Railway, Fly.io,
Glitch — any host that runs `npm start` and sets `PORT`.

## How Muse changes games later
All content is in `content/` (trivia.js, prompts.js, story.js,
houses.js). Game logic is `server.js`, the phone/TV UI is
`public/app.js`. Adding/changing/deleting a mode = edit those files
and redeploy.
