# Mascot artwork

The app uses **five poses** (transparent PNG, 640×640, same character height so poses swap without "jumping"):

| File            | Pose                    | Shown for                                                          |
| --------------- | ----------------------- | ------------------------------------------------------------------ |
| `idle.png`          | smiling wave            | greetings, everyday look, welcome back, "analysis done"            |
| `meal-logged.png`   | arms-up celebration     | a meal was saved, streaks, "ta-da" moments                         |
| `thinking.png`      | hand on chin            | analysing a meal photo, gentle tips                                |
| `encouragement.png` | thumbs up               | weigh-in saved, "proud" / warm moments                             |
| `sleepy.png`        | yawning                 | late-night greetings, quiet idle moments                           |

The mapping from the app's nine expressions to these poses lives in `src/mascot/assets.ts`.

## Changing the artwork

The original source images are in `assets-src/mascot/` (they are kept out of `public/` so they don't ship to your phone).
To swap or update a pose: replace the matching file in `assets-src/mascot/` (any size, transparent background, character
roughly upright) and run:

```bash
npm run mascot
```

That trims the margins, scales every pose to the same height and rewrites the files above. (`unused-calm-wave.png` in
`assets-src/mascot/` is a sixth image that isn't mapped to any state; rename it to a pose name to replace one.)

After replacing a picture, reload the app twice (or clear site data) because the service worker caches images.

You are responsible for having the right to use any character artwork you add.
