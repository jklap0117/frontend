# CIPP/US Daily Quiz

A mobile-first static web app for daily CIPP/US exam practice. Every day it
serves 10 questions from a 191-question bank, with instant feedback and
explanations, a completion streak, and no repeats until the whole bank has
been cycled through. All progress lives in the browser's localStorage — no
backend needed.

## Structure

```
site/                  ← the deployable app (this is what Netlify publishes)
  index.html
  app.js               ← all app logic (daily selection, streak, resume)
  styles.css
  questions.js         ← GENERATED question data (191 questions)
  manifest.webmanifest ← PWA manifest (home-screen install)
  sw.js                ← service worker (offline support)
  icon-*.png, apple-touch-icon.png
scripts/
  parse-questions.mjs  ← markdown → questions.js parser
  make-icons.mjs       ← regenerates the PNG icons
question-bank/
  CIPPUS_Question_Bank.md  ← source question bank
netlify.toml           ← tells Netlify to publish site/
```

## Updating the questions

Edit `question-bank/CIPPUS_Question_Bank.md` (keep the same `**Qn** — *Domain*`
/ options / `> **Answer: X.**` format), then regenerate:

```
node scripts/parse-questions.mjs question-bank/CIPPUS_Question_Bank.md site/questions.js
```

Commit the regenerated `site/questions.js` along with the markdown. Also bump
the `CACHE` version string in `site/sw.js` so installed phones pick up the new
data promptly.

## Deploying to Netlify

### Option A — connect the GitHub repo (recommended)

1. Sign up / log in at https://app.netlify.com (free tier).
2. **Add new site → Import an existing project → GitHub**, authorize Netlify,
   and pick this repository.
3. Netlify reads `netlify.toml` automatically: leave the build command empty
   and the publish directory as `site`. Click **Deploy**.
4. Every push to the deployed branch republishes the site automatically —
   ideal for occasional tweaks.

### Option B — drag and drop

1. Log in at https://app.netlify.com.
2. Go to **Sites** and drag the `site/` folder onto the drop zone
   ("Want to deploy a new site without connecting to Git? Drag and drop your
   site output folder here").
3. Done — but every future tweak means re-dragging the folder.

Either way you get a free `https://<name>.netlify.app` URL (rename it under
**Site configuration → Change site name**). HTTPS is automatic, which is
required for the service worker / home-screen install to work.

## Adding to your phone's home screen

**iPhone (Safari):** open the site → tap the Share button → **Add to Home
Screen** → **Add**. It launches full-screen with no browser chrome.

**Android (Chrome):** open the site → tap the ⋮ menu → **Add to Home screen**
(or accept the install prompt) → **Add**.

Progress is stored per-browser via localStorage, so always open it from the
same home-screen icon to keep your streak.
