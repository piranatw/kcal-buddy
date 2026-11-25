# OWNER.md — things only you can do

Work was done autonomously while you were away. Anything that needed you was **stubbed** so the app still runs.
Items are added as the build progresses. Check the boxes as you finish them.

## Blocking-but-stubbed (needs you)

- [x] **Gemini API key** — without it, photo analysis shows "AI not configured" and the manual-entry fallback works. Create one at https://aistudio.google.com/apikey, then `cp .env.example .env` and set `GEMINI_API_KEY=`.
- [x] **Shin-chan artwork** — done: your five poses are wired in (see `public/mascot/README.md`). One extra image (`assets-src/mascot/unused-calm-wave.png`) is not mapped to any state.
- [ ] **HTTPS for iPhone install + push** — Safari only installs the PWA / allows push over HTTPS. See README "Put it on your iPhone".
- [ ] **VAPID keys for push reminders** — run `npm run vapid` and paste results into `.env`. Without them, reminders fall back to in-app banners only.

## Free ($0) always-on reminders — your steps

Code is done (hosted subscription store + `/api/push/tick`); the accounts are yours to create. Full walkthrough: README → "5b. Free ($0) always-on reminders".

- [ ] Create a free Upstash Redis DB → `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
- [ ] `npm run vapid` → `VAPID_*`; set `VAPID_SUBJECT=mailto:<your email>`
- [ ] Generate `CRON_SECRET` and `APP_ACCESS_TOKEN` (command in README)
- [ ] Push the repo to a **private** GitHub repo (never commit `.env`) and deploy on Render via `render.yaml`
- [ ] Create a cron-job.org job hitting `/api/push/tick` every 5 min with the `CRON_SECRET`
- [ ] On the iPhone: Add to Home Screen → Settings → Reminders → Turn on → Send test notification
- [ ] Check current free-tier terms of Render / Upstash / cron-job.org / Gemini (I couldn't verify them)

## Final status & known gaps (from QA)

Verified here: typecheck, 178 unit/integration tests, production build, live server routes, and a real-browser walk-through (onboarding, meals add/edit/delete/undo, weight, settings, photo path without a key). **Not verified:** a real iPhone, real push delivery, real Gemini responses, Thai UI, light mode.

Known minor gaps (none block use):
- Some API error messages stay English in Thai mode.
- Re-running an AI estimate after you edited its items discards those edits.
- Mascot has five poses/expressions but no outfits yet.
- Offline: the app shell is cached after the second load, not the first.
- Backups (Export) omit your access token on purpose; re-enter it after restoring.

Daily use tip: **Export a backup from Settings → Data now and then** — your data lives only in Safari on the phone.
