# Kcal Buddy design spec

Playful, warm, calm. iPhone first (375 px wide), single column, max 36rem on larger screens.
Source of truth for tokens: `src/styles/tokens.css`. Everything uses plain CSS custom properties and `rem`.

## 1. Principles

1. **Never shame.** Going over a target is information, not an error: no red, no alarm icons, calm purple (`--over`) and soft wording.
2. **Estimates look like estimates.** AI numbers carry a dashed `.badge-estimate`, are always editable, and show their assumptions.
3. **One thumb, one glance.** Big numbers, 44 px targets, primary action at the bottom, labels always visible on tabs.
4. **Accessible by default.** Contrast >= 4.5:1 for text, >= 3:1 for edges/graphics, visible 3 px focus ring, `prefers-reduced-motion` removes all motion, inputs >= 16 px (no iOS zoom), safe-area insets, light + dark.

## 2. Palette (light / dark)

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--bg` | `#FFF7EC` | `#17110D` | page (warm cream / cocoa) |
| `--surface` / `--surface-2` / `--surface-3` | `#FFF` / `#FFF0DC` / `#FBE3C4` | `#241B15` / `#2F241C` / `#3B2D23` | cards / tints / tracks |
| `--text` / `--text-muted` | `#2B2118` / `#6A5848` | `#FBF1E6` / `#C7B5A3` | text (muted is 6.4:1 on bg) |
| `--primary` (+ `--on-primary`) | `#C2410C` (+ white, 5.2:1) | `#FF9F5A` (+ `#2B1100`) | buttons, active tab |
| `--primary-soft` / `--primary-ink` | `#FFE6D1` / `#9A3412` | `#4A2A15` / `#FFC9A3` | selected chips, tinted cards |
| `--accent` | `#0F766E` | `#4FD1C5` | trend line, secondary highlights |
| `--over` / `--over-soft` / `--over-ink` | `#6D4FC2` / `#ECE6FA` / `#3F2790` | `#B7A2F5` / `#302848` / `#D7CBFF` | above target (calm purple) |
| `--success` `--danger` `--warn-*` `--info-*` | see tokens | see tokens | banners, toasts, badges. `--danger` only for destructive actions and genuine errors (invalid input, failed request) |
| `--macro-protein` / `-carbs` / `-fat` | `#D6456B` / `#D98A00` / `#2F7DC8` | `#FF7A9C` / `#F5B83D` / `#6CB2FF` | macro bars |
| `--ring` / `--ring-track` | `#E8590C` / `#F3E3CC` | `#FF9F5A` / `#3B2D23` | calorie ring |
| `--focus` | `#1D4ED8` | `#8CB4FF` | focus outline |

Radius: `--r-sm` 10 px, `--r-md` 16, `--r-lg` 24, `--r-pill`. Shadows: `--shadow-1` (cards), `--shadow-2` (sheets, toasts).

## 3. Type, spacing, motion

- Font: system rounded (`ui-rounded`, SF Pro Rounded; Thai falls back to Thonburi/Sarabun). On iOS `html { font: -apple-system-body }` so rem follows Dynamic Type.
- Scale (rem): `xs .75`, `sm .875`, `base 1`, `md 1.125`, `lg 1.375`, `xl 1.75`, `2xl 2.25`, `display 2.75`. Weights: 700 body-strong, 800 headings/numbers. Numbers use `tabular-nums`.
- Spacing: `--s-1..7` = .25, .5, .75, 1, 1.5, 2, 3 rem. Page gutter `--s-4`. Card padding `--s-4`. Stack gap `--s-3`.
- Touch target: `--tap` 2.75rem. Small buttons/chips keep a 44 px hit area via a `::before` extension.
- Motion: springy `--ease` for taps/pops (<= 300 ms), ring fill 0.9 s. All of it is disabled under `prefers-reduced-motion`.

## 4. Components (visual rules)

- **Card**: surface, 1 px border, 24 px radius, soft shadow. `.card-tint` for gentle callouts (mascot).
- **Buttons**: pill, 44 px tall, 800 weight. One `.btn-primary` per screen. `.btn-secondary` outlined, `.btn-ghost` text, `.btn-danger` only inside a `ConfirmDialog`.
- **Fields**: label above, 2 px border (`--border-strong`, 3:1), 16 px+ text, hint below, error with icon (`role="alert"`). Units attach as `.input-suffix`.
- **Segmented**: native radios styled as a pill group (sex, goal, meal type, language).
- **Ring**: 12 rem circle, remaining kcal in the middle. Under target = orange; above = purple + "kcal above target / That's okay".
- **Macro bar**: dot + label, `value / target g`, 10 px track. Past target the bar stays full with a subtle stripe (no warning colour).
- **Sheet / modal**: portal, focus trap, Esc, backdrop tap. Sheet for editing, modal for confirmations.
- **Toast**: top of screen (below the notch), 3.5 s, `role="status"`. Mascot bubble lives above the tab bar so they never collide.
- **Tab bar**: Today, Log, **Add** (raised orange circle), Weight, Settings. Active tab has a tinted pill and `aria-current="page"`.

## 5. Screens

Common shell: `<div class="app-shell"><main class="app-main"><div class="page">...</div></main><TabBar/></div>`. Header: `.page-header` with `<h1>`.

### 5.1 Onboarding (no tab bar; use `.page .page-full`)
```
+---------------------------------+
|  (mascot wave, 96px)            |
|  Hi! Let's set your daily goal  |
|  ● ● ○ ○   step dots (.progress)|
|  [Age   ][ years ]              |
|  ( Male | Female )  .segmented  |
|  [Height][ cm ]  [Weight][ kg ] |
|  Activity: select .field        |
|  Goal: ( Lose | Keep | Gain )   |
|  ------------------------------ |
|  .card  Your estimate           |
|   TDEE ~2,150 kcal  [Estimate]  |
|   Target [ 1,850 ] kcal (edit)  |
|   .banner-info "Estimates only" |
|  [ Start tracking ] .btn-block  |
+---------------------------------+
```
Steps may be one scroll or 3 short steps. Always show the TDEE as an estimate with `.badge-estimate`, allow typing a custom target.

### 5.2 Today
```
+---------------------------------+
| Today, Tue 25 Nov     [bell]    |  .page-header
| +-----------------------------+ |
| |        ( ring 12rem )       | |  .card
| |        1,240 kcal left      | |
| |        of 1,800 target      | |
| |  Protein  62 / 110 g  ===-- | |  MacroBar x3
| |  Carbs   150 / 200 g  ====- | |
| |  Fat      70 / 60 g   ===== | |
| +-----------------------------+ |
| (mascot) "Yum, saved!..."       |  MascotCard (.card-tint)
| Quick add            see all >  |  .section-header
| (Rice) (Pad Thai) (Coffee) ...  |  .chip-row-scroll
| Today's meals                   |
|  .list: icon  Breakfast 420 kcal|
|         Lunch      610 kcal     |
|  (empty: .empty-state + mascot) |
+-----------------------------+---+
| Today  Log  (+)  Weight  Set.   |  TabBar
+---------------------------------+
```

### 5.3 Add meal
```
| [<] Add meal                     |
| ( Breakfast|Lunch|Dinner|Snack ) |  .segmented
| [ Camera ]  [ Choose photo ]     |  .btn-secondary x2 (+ manual / quick add chips)
| ---- after photo analysis ---    |
| photo-frame                      |
| .banner-info "Rough estimate. Edit anything."
| Items .list  (each: name, portion, kcal, [Estimate] badge, stepper for servings, edit/trash icon-btn)
| [+ Add item]   Total 640 kcal    |
| Assumptions (collapsible): bullet list from AI
| .banner-warn if uncertainty high: "I'm not sure about the portion. Does this look right?"
| [ Save meal ] .btn-primary .btn-block (sticky bottom)
```
Editing an item opens a `Sheet` with name, portion, kcal, P/C/F fields.

### 5.4 Food log
```
| Log                              |
| [<]   Today, 25 Nov   [>]        |  .date-nav (icon-btn chevrons)
| 1,240 / 1,800 kcal  P 62 C 150 F 70   .stat-row
| Breakfast                         |
|  .list-row  Kai jeow  1 plate  420 kcal  [Estimate]
| Lunch ...                         |
| Tap a row -> Sheet to edit / delete (ConfirmDialog).
| Empty day: .empty-state "Nothing logged yet. That's okay!" + [Add meal]
```

### 5.5 Weight
```
| Weight                [+ Log]    |
| .card  LineChart (raw dots + teal trend line, last point highlighted)
|   range chips: 30d | 90d | All   |  .chip-row
| .stat-row  Latest 69.8 kg | Trend -0.4 kg/wk | Entries 12
| .banner-info "Weight moves up and down daily. Look at the trend, not one day."
| History .list: date, kg, edit/trash
| Log weight: Sheet with .field (kg) + date + note
```
Never colour a weight change red/green; show neutral numbers. With 0 or 1 point `LineChart` shows a friendly empty or single-dot state.

### 5.6 Settings
```
| Settings                         |
| Profile  .card  (summary)  [Edit details] -> /onboarding
| Daily target  1,850 kcal [Edit]  |
| Mascot  [x] Show my buddy        |  .checkbox-row
| Language ( English | ไทย )       |  .segmented
| Reminders .list: Breakfast 08:00 [toggle] ... (permission banner)
| AI photo  notice accepted / access token field
| Data  [Export backup] [Import backup]  .btn-secondary
| Danger zone  [Reset all data] .btn-danger.btn-ghost -> ConfirmDialog
```

## 6. Mascot

Placeholder is an original round-faced kid (mint shirt, chunky brows, hair tuft); the owner's art replaces it via `public/mascot/` (see its README). `<Mascot>` tries `<expression>.png|webp|svg`, then `default.png`, then the built-in SVG. Art files get whole-picture animation (bob, jump, wiggle) per expression. `pulse` retriggers a one-shot bounce. All motion stops under `prefers-reduced-motion`.

Provider behaviour: greets once per session (after onboarding), same event is rate-limited (e.g. meal 2.5 s, streak 30 s, welcome_back 60 s, idle 45 s), never repeats the same line twice in a row, bubble auto-hides after 6.5 s (analysis: 25 s), dismissible, `role="status" aria-live="polite"`, silent when `settings.mascotEnabled` is false. Language follows `settings.language`.

Copy rules: thank, welcome, or notice effort. Never mention being behind, over, a miss, or judge any food or any weigh-in. Weight lines always say single readings are normal. Analysis lines always say it is an estimate.

### Mascot moments and copy (EN / TH)

Source: `src/mascot/lines.ts` (tested by `lines.test.ts`).

**`greeting`**: App opened (once per session, after onboarding). Time-aware: morning 05-11, afternoon 11-17, evening 17-22, night 22-05.

| Expression | EN | TH |
| --- | --- | --- |
| wave | Hi hi! Ready when you are. | สวัสดี! พร้อมเมื่อไหร่ก็บอกนะ |
| wave | Hey there! Nice to see you. | ไงเพื่อน ดีใจที่เจอกันนะ |
| happy | Yay, you're here! Let's have a good day. | เย้ ได้เจอกันแล้ว วันนี้ไปด้วยกันนะ |
| wave | Good morning! A fresh day, a fresh start. | อรุณสวัสดิ์! วันใหม่เริ่มต้นใหม่อีกครั้ง |
| happy | Morning! Breakfast whenever you like. | เช้านี้สดใสจัง กินข้าวเช้าเมื่อพร้อมนะ |
| wave | Good afternoon! How's your day going? | สวัสดีตอนบ่าย! วันนี้เป็นไงบ้าง |
| happy | Afternoon! Remember to sip some water. | บ่ายแล้วนะ อย่าลืมจิบน้ำด้วยนะ |
| wave | Good evening! You made it through the day. | สวัสดีตอนเย็น! ผ่านมาอีกวันแล้วนะ |
| happy | Evening! Dinner is a nice moment to slow down. | ช่วงเย็นแล้ว ค่อยๆ พักและกินมื้อเย็นสบายๆ นะ |
| sleepy | Hello, night owl! Rest well soon. | สวัสดียามดึก! อย่าลืมพักผ่อนนะ |
| sleepy | Still up? A little rest helps tomorrow. | ดึกแล้วนะ พักผ่อนให้เต็มที่เพื่อพรุ่งนี้ |

**`meal_logged`**: Any meal saved. Never comments on content or amount.

| Expression | EN | TH |
| --- | --- | --- |
| eating | Yum, saved! Thanks for logging. | บันทึกเรียบร้อย! ขอบคุณที่จดนะ |
| happy | Logged! Every entry helps you see the bigger picture. | จดแล้ว! ทุกมื้อช่วยให้เห็นภาพรวมนะ |
| eating | Got it! Enjoy your food. | รับทราบ! กินให้อร่อยนะ |
| cheer | Nice one, noted! | เก่งมาก จดไว้แล้ว |
| happy | Saved. Thanks for taking a moment for this. | บันทึกแล้ว ขอบคุณที่สละเวลานะ |

**`weight_logged`**: Any weigh-in saved. Never judges up or down.

| Expression | EN | TH |
| --- | --- | --- |
| happy | Thanks for the weigh-in! One number is just one moment. | ขอบคุณที่ชั่งนะ ตัวเลขเดียวคือแค่ช่วงเวลาหนึ่งเท่านั้น |
| proud | Logged! Weight shifts day to day, and that is totally normal. | บันทึกแล้ว น้ำหนักขึ้นลงได้ทุกวัน เป็นเรื่องปกติเลย |
| happy | Saved. The long-term trend is what counts. | จดแล้ว สิ่งสำคัญคือแนวโน้มระยะยาวนะ |
| love | Got it! Thanks for checking in with yourself. | รับทราบ! ขอบคุณที่ใส่ใจตัวเองนะ |

**`goal_hit_streak`**: Consistent logging streak.

| Expression | EN | TH |
| --- | --- | --- |
| cheer | Look at you, showing up day after day! | ดูสิ มาต่อเนื่องทุกวันเลย! |
| proud | A little streak! Consistency looks great on you. | สตรีคเล็กๆ แล้วนะ ความสม่ำเสมอดูดีมากเลย |
| love | Day after day, you keep going. So proud of you! | ทำต่อเนื่องทุกวัน ภูมิใจมากเลยนะ! |

**`welcome_back`**: Has not logged for a while. Warm, no guilt.

| Expression | EN | TH |
| --- | --- | --- |
| wave | Welcome back! So good to see you. | ยินดีต้อนรับกลับมา! ดีใจที่เจอกันอีกนะ |
| love | Hi again! No rush, we can start right where you are. | สวัสดีอีกครั้ง ไม่ต้องรีบ เริ่มจากตรงนี้ได้เลย |
| happy | Life gets busy. Ready whenever you are! | ชีวิตก็ยุ่งได้เป็นธรรมดา พร้อมเมื่อไหร่ก็บอกนะ |

**`analyzing`**: Photo analysis running (sticky bubble).

| Expression | EN | TH |
| --- | --- | --- |
| thinking | Let me take a look at your meal... | ขอดูอาหารมื้อนี้หน่อยนะ... |
| thinking | Hmm, what's on the plate? Checking it out! | อืม มีอะไรในจานบ้างนะ ขอดูใกล้ๆ |
| thinking | Looking closely. This is a rough estimate, so you can edit it. | กำลังดูอยู่ เป็นแค่การประมาณ แก้ไขได้เสมอนะ |

**`analysis_done`**: Analysis finished. Reminds it is an estimate.

| Expression | EN | TH |
| --- | --- | --- |
| happy | Done! Take a look, and change anything that seems off. | เสร็จแล้ว! ลองดู แล้วแก้ตรงไหนก็ได้นะ |
| cheer | All set! It's just a guess, so tweak it freely. | เรียบร้อย! เป็นแค่การคาดเดา ปรับได้เต็มที่เลย |
| surprised | Ta-da! Check the details and edit as you like. | ได้แล้ว! ตรวจรายละเอียดแล้วแก้ได้ตามใจเลย |

**`idle`**: Occasional gentle presence.

| Expression | EN | TH |
| --- | --- | --- |
| happy | I'm here if you need me. | อยู่ตรงนี้นะ ถ้าต้องการอะไรเรียกได้เลย |
| happy | Water break? A sip is always nice. | พักดื่มน้ำสักหน่อยไหม |
| thinking | Psst... a little stretch could feel nice! | ยืดเส้นยืดสายสักนิดก็ดีนะ |
| sleepy | No pressure. I am just hanging out. | ไม่ต้องรีบ แค่อยู่เป็นเพื่อนเฉยๆ |

## 7. Class name reference

| Class | What it is |
| --- | --- |
| `.app-shell` | Page column (max 36rem, centred), contains `.app-main` + `TabBar` |
| `.app-main` | Scroll area; top safe-area padding; bottom padding for the tab bar |
| `.page` / `.page-full` | Padded vertical stack for a screen / same without tab bar (onboarding) |
| `.page-header`, `.page-subtitle` | Title row (`h1` grows, actions right) / muted line under it |
| `.section-header` | Row: `h2` + link/action |
| `.tabbar`, `.tabbar-item`, `.tabbar-icon`, `.tabbar-label`, `.tabbar-fab`, `.tabbar-fab-icon` | Bottom nav; `[aria-current=page]` is the active state |
| `.card`, `.card-tint`, `.card-flat`, `.card-title`, `.card-header` | Surface container and its title / header row |
| `.btn` + `.btn-primary` `.btn-secondary` `.btn-ghost` `.btn-danger` `.btn-block` `.btn-sm` | Buttons (44 px; `-sm` keeps 44 px hit area) |
| `.icon-btn`, `.icon-btn-filled` | 44 px round icon button (needs `aria-label`) |
| `.field`, `.field-label`, `.field-hint`, `.field-error`, `.has-error` | Label + input/select/textarea; add `.has-error` or `aria-invalid` for errors |
| `.input`, `.input-group`, `.input-suffix` | Bare styled input / input with a unit suffix |
| `.checkbox-row` | Checkbox + label row, 44 px tall |
| `.segmented`, `.segmented-option` | Radio-style segmented control (`<label><input type=radio class=sr-only><span>`) |
| `.chip`, `.chip-row`, `.chip-row-scroll` | Toggle/quick-add chips (`aria-pressed=true` or `.is-selected`) and rows |
| `.badge` + `-primary` `-success` `-warn` `-info` `-over` `-accent` `-estimate` | Small labels; `-estimate` = dashed "Estimate" |
| `.banner` + `-info` `-warn` `-error` `-success`, `.banner-title` | Inline notices (icon + text) |
| `.list`, `.list-row`, `.list-row-main`, `.list-row-title`, `.list-row-sub`, `.list-row-end`, `.list-row-icon` | Rows; use `<button>`/`<a class=list-row>` for tappable |
| `.stat`, `.stat-value`, `.stat-label`, `.stat-lg`, `.stat-row` | Number + caption; 3-up grid |
| `.ring`, `.ring-svg`, `.ring-track`, `.ring-progress`, `.ring-center`, `.ring-value`, `.ring-label`, `.ring-sub`, `.is-over` | Calorie ring (use `<CalorieRing>`) |
| `.macro-bar`, `.macro-bar-head`, `.macro-bar-label`, `.macro-bar-value`, `.macro-bar-track`, `.macro-bar-fill` | Macro bar (use `<MacroBar>`) |
| `.progress`, `.progress-bar`, `.progress-lg` | Generic bar: `<div class=progress role=progressbar><div class=progress-bar style="--pct:40%">` |
| `.backdrop`, `.backdrop-center`, `.sheet`, `.modal`, `.sheet-handle`, `.sheet-header`, `.sheet-title`, `.sheet-body`, `.sheet-footer`, `.modal-actions` | Overlay system (use `<Sheet>`); `body.has-modal` locks scroll |
| `.toast-region`, `.toast`, `.toast-message`, `.toast-success`, `.toast-error` | Toasts (use `useToast`) |
| `.empty-state` | Centered friendly empty message (+ mascot, button) |
| `.skeleton`, `.skeleton-line`, `.skeleton-circle` | Loading shimmer |
| `.stepper`, `.stepper-btn`, `.stepper-value` | Quantity -/+ (use `<Stepper>`) |
| `.date-nav`, `.date-nav-title` | Prev / title / next row |
| `.photo-frame` | 4:3 rounded photo container |
| `.line-chart`, `.lc-*` | Chart styles (use `<LineChart>`) |
| `.mascot`, `.mascot-inner`, `.mascot-img`, `.mascot-bubble(-wrap/-text)`, `.mascot-card(-text)` | Mascot pieces (use `<Mascot>`, `<MascotCard>`) |
| `.divider`, `.sr-only`, `.hidden` | Misc |
| `.row`, `.row-between`, `.row-wrap`, `.stack`, `.stack-sm`, `.stack-lg`, `.grid-2`, `.grid-3`, `.grow`, `.shrink-0` | Layout helpers |
| `.gap-1`..`.gap-6`, `.mt-1`..`.mt-5`, `.mb-2`, `.mb-4` | Spacing helpers |
| `.muted`, `.center`, `.center-x`, `.right`, `.bold`, `.nowrap`, `.truncate`, `.tabular`, `.text-xs/sm/md/lg` | Text helpers |

React components (`src/components/ui`): `Icon`, `CalorieRing`, `MacroBar`, `LineChart`, `Sheet`, `ConfirmDialog`, `ToastProvider`/`useToast`, `Field`, `FieldGroup`, `Segmented`, `Stepper`, `useLang`/`t`. Mascot (`src/mascot`): `Mascot`, `MascotProvider`, `useMascot`, `MascotCard`, `MascotBubble` (rendered by the provider), `pickLine`.
