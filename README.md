# Kcal Buddy 🍙

A private, personal-use calorie tracker for iPhone (a PWA you add to the Home Screen), with a friendly mascot companion and optional AI meal-photo estimates powered by the Gemini Developer API.

- **Onboarding + TDEE estimate** (Mifflin–St Jeor × activity factor), editable daily calorie target, update your details any time.
- **Meal logging** by photo (AI estimate you can edit) or manually; quick-add for foods you eat often; a catalog of familiar Thai foods.
- **Today dashboard** (calories eaten / remaining, protein / carbs / fat), **food log by day** (edit / delete), **weight tracking** with a trend chart.
- **Mascot** with supportive reactions (never guilt about food, missed logs or normal weight swings).
- **Reminders** (iPhone push, plus in-app reminders as a fallback).
- **Your data stays on your phone** (browser storage). Photos are never stored.

> ⚠️ Every calorie / macro number — from the AI *or* from the built-in food list — is a **rough estimate**, not an exact count. A photo can't reveal hidden oil, sugar, sauces or exact portions. The TDEE figure is also an estimate and not medical advice.

---

## 1. Requirements

- Node.js 20+ (built and tested on Node 24)
- A Mac/PC/server to run the small backend (it holds your Gemini key; the key is never sent to the browser)

## 2. Setup

```bash
cd "kcal"            # this folder
npm install
cp .env.example .env # then edit .env (see below)
```

### Create a Gemini API key

1. Go to <https://aistudio.google.com/apikey> and sign in with a Google account.
2. Click **Create API key** and copy it.
3. Put it in `.env`:

   ```
   GEMINI_API_KEY=your-key-here
   ```

4. (Optional) choose a model with `GEMINI_MODEL=`. The default is `gemini-3.8-flash`. Model names and availability change over time — if you see "model not found", check <https://ai.google.dev/gemini-api/docs/models> and set a current vision-capable model.

**About the free tier:** whether a free tier exists, which models it covers, and its rate/daily limits depend on the current model and your account, and Google changes them. See <https://ai.google.dev/gemini-api/docs/pricing> and <https://ai.google.dev/gemini-api/docs/rate-limits>. **On the free tier, Google may use your requests (including the photos) to improve its products** — see <https://ai.google.dev/gemini-api/terms>. The app tells you this before your first photo upload. If that isn't OK for you, use a paid-tier key or log meals manually.

Without a key the app still works fully; photo analysis simply says it isn't set up and offers manual entry.

Never commit `.env` (it's git-ignored). `.env.example` contains placeholders only.

## 3. Run it

**Development** (hot reload; web on :5173, API on :8787):

```bash
npm run dev
```

Open <http://localhost:5173> on your computer.

**Production-style** (one server on :8787 serving the built app + API — use this for your phone):

```bash
npm run build
npm start
```

Open <http://localhost:8787>.

Other scripts: `npm test`, `npm run typecheck`, `npm run icons` (regenerate app icons from `public/icons/icon.svg`), `npm run mascot` (rebuild mascot poses), `npm run vapid` (generate push keys).

## 4. Put it on your iPhone Home Screen

Safari only allows installing a PWA with working service worker + push over **HTTPS** (plain `http://192.168…` on your Wi-Fi will load the page, but offline support and notifications won't work). Pick one way to get an HTTPS URL for the server running on your computer:

- **Tailscale** (private, recommended): install Tailscale on the computer and iPhone, then `tailscale serve --bg 8787` (or `tailscale serve --bg --https=443 http://localhost:8787`). Use the `https://<machine>.<tailnet>.ts.net` URL. Only your devices can reach it.
- **Cloudflare Tunnel** (quick): `cloudflared tunnel --url http://localhost:8787` gives a temporary public `https://….trycloudflare.com` URL. Because that URL is public, **set `APP_ACCESS_TOKEN` in `.env`** (see below).
- **Deploy it** to any Node host that gives you HTTPS (Render, Fly.io, a VPS + Caddy, …): run `npm ci && npm run build`, start with `npm start`, set the env vars from `.env.example` in the host's dashboard, and keep `server/data/` on a persistent disk if you use push reminders.

Then on the iPhone:

1. Open the HTTPS URL in **Safari** (not an in-app browser).
2. Tap **Share** → **Add to Home Screen** → **Add**.
3. Launch Kcal Buddy from the new Home Screen icon.

### Protect the server (recommended if it's reachable from the internet)

Anyone who can reach your server could spend your Gemini quota. Set a shared secret:

```bash
node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"
# put the output in .env as APP_ACCESS_TOKEN=...
```

Then in the app: **Settings → AI & server → Access token**.

## 5. Reminders

Reminders work in two layers:

1. **In-app reminders** — while the app is open, a gentle banner appears at reminder time if you haven't logged yet. No setup needed.
2. **iPhone push notifications** — need all of: iOS/iPadOS **16.4+**, the app **added to the Home Screen**, HTTPS, and a server with VAPID keys:

   ```bash
   npm run vapid          # prints three lines
   # paste them into .env (set VAPID_SUBJECT to mailto:you@example.com), restart the server
   ```

   Then open the app from the Home Screen → **Settings → Reminders → Turn on iPhone notifications**, allow the permission prompt, set your times, and use **Send test notification**.

The server stores only your push subscription, reminder times and time zone — never meals, weight or profile. Push reminders require the server to be running at the reminder time (a laptop that sleeps won't send them; a small always-on host will).

## 5b. Free ($0) always-on reminders

Push reminders only fire if the server is awake at the reminder time. For $0 you combine three free services. **I could not test a real deployment from here, and free-tier terms change — read each service's current terms before relying on it.**

| Piece | Free option | Why |
| --- | --- | --- |
| Host the app + API (HTTPS included) | [Render](https://render.com) free web service (the repo has a `render.yaml`) | gives you the `https://….onrender.com` URL iPhone needs. Free instances sleep when idle and have a disk that is wiped on restart. |
| Remember push subscriptions across restarts | [Upstash Redis](https://upstash.com) free database | stores only the push subscription, reminder times and time zone (a few KB). Without it, a restart forgets your phone and reminders stop until you reopen the app. |
| Wake the server and run the reminder check | [cron-job.org](https://cron-job.org) free cron (or any similar scheduler) | the sleeping host can't run its own timer, so a scheduled request to `/api/push/tick` wakes it and sends whatever is due. |

**Step by step**

1. **Upstash:** create a free Redis database → copy `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` from its REST API section.
2. **Secrets:** run `npm run vapid` (push keys; set `VAPID_SUBJECT=mailto:you@example.com`), make a `CRON_SECRET` and an `APP_ACCESS_TOKEN` (`node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"` twice), and get your `GEMINI_API_KEY`.
3. **Render:** put this folder in a private GitHub repo (`.env` is git-ignored — never commit it) → Render dashboard → **New → Blueprint** → pick the repo. Fill in the env vars listed in `render.yaml` when asked. Build/start commands are already set (`npm ci --include=dev && npm run build`, `npm start`).
4. **cron-job.org:** new cron job → URL `https://YOUR-APP.onrender.com/api/push/tick` → schedule **every 5 minutes** (every minute for tighter timing) → under advanced settings add the header `Authorization: Bearer YOUR_CRON_SECRET` (if your scheduler can't set headers, use `https://YOUR-APP.onrender.com/api/push/tick?secret=YOUR_CRON_SECRET`; the app never logs query strings). A response of `{"ok":true,"sent":0}` means it works. Allow a long timeout (60 s): a sleeping free instance can take a minute to wake.
5. **iPhone:** open the Render URL in Safari → Share → Add to Home Screen → open it from the Home Screen → Settings → enter your access token → Reminders → **Turn on iPhone notifications** → allow → **Send test notification**.

**Will my phone notify me at the time?** Yes, if all of these hold: iOS/iPadOS 16.4+, installed to the Home Screen, notifications allowed for the app, HTTPS, and the cron job is running. The server sends each reminder the first time a check runs at or after your reminder time (and up to 10 minutes late, then it skips that day rather than nag), so with a 5-minute cron expect it within about 0–5 minutes of the time you set. Delivery goes through Apple's push service and is best-effort: Focus / Do Not Disturb, Low Power Mode or a poor connection can delay or silence it.

**Trade-offs of $0:** free hosts can change their limits, and a scheduled ping every few minutes keeps the instance mostly awake (check that your host's free-instance hours allow that; a free web service has a monthly hours allowance). If a free option stops working, the alternatives are the same code on a $5/month VPS, or on your own computer through Tailscale (works only while it is awake).

## 6. Mascot artwork

The mascot uses five poses (idle, meal-logged, thinking, encouragement, sleepy) from `public/mascot/`. To change them, replace the sources in `assets-src/mascot/` and run `npm run mascot` — details in [`public/mascot/README.md`](public/mascot/README.md). (Use artwork you have the right to use.)

## 7. Privacy & data

- Profile, meals, weight history and settings live in your browser's `localStorage` on the phone. **Export a backup regularly** (Settings → Data) — clearing Safari data or deleting the Home Screen app erases it.
- Meal photos are resized in the browser, sent to your server, forwarded to Google Gemini, and then discarded: **not written to disk or logged on the server, and not saved in the app.**
- The Gemini API key lives only in the server's `.env`.

## 8. Project layout

```
shared/        Types + API contract used by both sides
server/        Express API: Gemini provider (behind a provider interface), push scheduler
src/           React PWA (screens, store, design system, mascot)
public/        manifest, service worker, icons, mascot artwork
docs/design.md Design spec & class reference
OWNER.md       Things only the owner can do
```

Adding another AI provider later: implement `MealVisionProvider` (`server/ai/provider.ts`), register it in `server/ai/index.ts`, and select it with `AI_PROVIDER`.

## 9. TDEE method

BMR = Mifflin–St Jeor (10·kg + 6.25·cm − 5·age + 5 for men / −161 for women). TDEE = BMR × activity factor (1.2 / 1.375 / 1.55 / 1.725 / 1.9). Suggested target = TDEE −500 (lose) / +0 (maintain) / +300 (gain), never below 1,200 (women) / 1,500 (men) kcal. These are population averages — treat them as a starting point and adjust based on your own long-term weight trend.
