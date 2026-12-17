# myWay V2 — Feature checklist

Written from a four-agent survey of `diet-p` (SwiftUI app "myWay", branch `v2-glass-wip`):
data layer, AI layer, screens/flows, HealthKit + product/design docs.
Each item says what V1 did, and what V2 does instead. `[x]` = seen working on the iPhone 17
simulator (iOS 26.2) or covered by `npm test`; `[ ]` = built but not yet exercised end to end.

Design reference: `diet-p/DietApp/docs/design/v3-glass-r2.png` (the latest board) with the
pending r2 fixes from `docs/session-2026-10-12-summary.md` applied: food is burnt orange
`#C2650A`, food numbers are ink, section headings are SF Pro semibold, serif (New York) only for
titles and big numbers. Circle and Trainer screens are out of scope (they need accounts and a server).

## Status (13 Oct 2026)
Every screen and flow below is built. Checks that pass: `npx tsc --noEmit` clean, `npx expo lint`
clean, `npm test` 32/32, iOS build `0 error(s), 0 warning(s)`.
Screens were driven on the simulator with scripted steps (`src/dev/trigger.ts`, dev builds only) and
screenshotted: Setup, Today (day + week, light + dark), Activity, Meals, Profile, Edit profile, Log,
AI review, live GPS walk (simulated route), workout summary. The simulator can't be tapped from here,
so button presses themselves, a live AI call (needs your API key), Apple Health data, and background
GPS with the phone locked still need a run on your iPhone.

## 1. Food logging
- [x] Log a food entry with calories **and** protein / carbs / fat. *(V1 kept only kcal + protein on the logged meal.)*
- [x] Each entry has a time and a category (breakfast / lunch / dinner / snack), editable. *(V1: AI and manual meals had no category, no rename.)*
- [x] Today shows a single timeline of meals and workouts, sorted by time.
- [ ] Tap any logged meal to edit name, time, category, ingredients (with quantity scaling), or delete it. *(V1 v2: meal detail was a "Coming in v2" placeholder; Diary was read-only.)*
- [ ] Browse any past day (‹ › day navigation, can't go past today) and log onto that day. *(V1 always logged to today; the v1 day picker only changed the chart.)*
- [ ] Every log, edit and delete gives visible feedback (toast with Undo for deletes and quick logs). *(V1 set success messages that were never shown.)*

## 2. Saved meals
- [x] Saved-meals library tab with search, built-in categories and custom categories (create / rename / delete).
- [ ] **One-tap "eat now"** from the library and from the Log sheet: logs a snapshot of the meal at the current time, toast with Undo. *(V1: "+" with no feedback.)*
- [ ] Recent meals in the Log sheet for one-tap re-log, de-duplicated, keeping ingredients and category. *(V1 lost ingredients on re-log and showed duplicates.)*
- [ ] Create a saved meal from an AI result, from a logged meal ("Save as meal"), or from scratch.
- [ ] Edit, duplicate and delete saved meals. *(V1 v2 could not edit or delete saved meals.)*
- [ ] Real favourites (star) pinned to the top. *(V1 "Favorites" was just the top 6 by protein.)*
- [x] Seeded with V1's default meals, with the fudged oil/dressing values corrected (oil had protein and 0 kcal).

## 3. AI meals
- [ ] Describe a meal in text (English or Hebrew; names come back in the input language) → named meal with per-ingredient amount, unit, grams, kcal and macros.
- [ ] Photo of a meal (camera or library), with optional text context. Image resized to 1024 px.
- [x] Review step: rename the meal, change each ingredient's quantity (stepper or typing — kcal and macros rescale proportionally), edit kcal/macros directly, add or remove ingredients, set time and category.
- [x] Editing kcal by hand and *then* changing the quantity scales from the edited value. *(V1 bug: quantity change overwrote manual kcal edits.)*
- [ ] Log it, save it as a saved meal, or both.
- [ ] **Accuracy upgrades over V1** (V1 used Claude Haiku 4.5 single-shot with no context):
  - [x] Claude Sonnet 5.5 by default (model selectable: Opus 5.5 / Sonnet 5.5 / Haiku 5.5).
  - [x] Forced tool call with a JSON schema instead of "please return JSON" + fence stripping.
  - [x] Personal context in every prompt: your saved meals' ingredients as reference values, your food notes ("my bread is 45 kcal/slice"), and your last corrections.
  - [x] Learns from corrections: when you change an AI estimate, the corrected value is remembered and fed into future prompts.
  - [x] Model gives a grams estimate and a confidence per ingredient; low-confidence items are flagged in review.
- [ ] Clear errors (no key, bad key, rate limit, network) with retry; edits are never lost on failure.

## 4. Manual meals (no AI)
- [ ] Quick manual entry: name + kcal (macros optional), time, category → log now and/or save as meal.
- [ ] Build a meal from ingredients by hand (name, amount, unit, kcal, macros).

## 5. Activity (Stepp-style)
- [x] Steps today with a ring against the step goal. Source: Apple Health's cumulative-sum statistics — the same query the Health app uses, so overlapping iPhone + Watch steps are merged by Health's source priority, not added. The iPhone pedometer is used only when Health isn't connected or shares no steps at all; the Activity screen says which source is in use. *(Merge rules unit-tested; "matches the Health app to the step" needs real Health data on your iPhone.)*
- [x] Steps for this week, last week and the last 30 days on the Activity screen (total, daily average, best day, a bar per day against the step goal), and the week's steps on Today › Week. Same Apple Health query as today's count. *(Needs your iPhone to confirm the numbers match the Health app.)*
- [x] "Where today's calories come from": Apple Health active energy split by recording source (Watch, iPhone, other apps), workouts added by myWay, and the walking-only number a step counter shows, side by side. *(Source split only appears with real Health data.)*
- [x] Steps and burned refresh on launch, on returning to the foreground, every minute while open, when Apple Health reports new samples (observer query), and on pull-to-refresh (Today, Activity). A refresh asked for mid-refresh runs right after instead of being dropped. *(Polling and pull-to-refresh seen on the simulator; the Health observer needs a device with Health data.)*
- [x] Calories burned **so far today**: Apple Health active energy up to now **from Apple devices only** (iPhone + Watch, merged by Health; other apps' calorie writes are excluded because they duplicate what the device measured — confirmed on the phone on 13 Oct: Health's all-sources total was 611 with StepsApp's writes, the iPhone's own 311), or ≈ 0.5 kcal per kg per km of steps when Health has no active energy for the day. Logged/recorded workouts add only what that base doesn't already contain — Health's active energy inside the workout's window, or the workout's own steps — and count in proportion to how much of them has happened (a workout logged for later doesn't count yet). The Activity screen shows the breakdown and when it was updated. For information only, never part of the budget. *(Logic unit-tested; the Health-based numbers need your iPhone.)*
- [x] "Calories burned this week" bar chart, today highlighted.
- [ ] Log a workout manually: type grid (Walk, Run, Strength, Cycle, HIIT, Yoga, Swim, Other), time, duration, intensity, distance → kcal from MET × your weight × duration, editable. *(V1: 8 kcal/min cardio, 5 strength, ignored weight.)*
- [x] Optional photo of the machine display (treadmill, bike, rower, app summary): AI reads time, distance, calories, speed, incline, level and heart rate into the form; the machine's gross calories are converted to active calories; the photo is kept with the workout and shown on its detail screen (replace / remove there too). *(Saving, display and the reading parser are checked; picking a real photo and the AI read need your iPhone and API key.)*
- [ ] Apple Health workouts appear in Recent with a "Health" label. *(V1 had the import code but never wired it.)*
- [ ] Recent workouts list; tap for detail; delete.

## 6. Workout tracking with map (Stepp-style)
- [ ] Start Walk / Run / Cycle / Strength from the Activity tab.
- [x] 3-second countdown before a workout starts (3 · 2 · 1 in a ring that runs out, light haptic per number, firmer one at the start). Tap the ring to start now, or Cancel to record nothing. GPS warms up during the countdown, and the clock starts at zero when it ends. *(Seen on the simulator: 2 → 1 → running at 0:04.)*
- [x] Live workout screen: big tabular timer, distance, pace/speed, kcal, steps, live map with your route.
- [ ] Keeps tracking with the phone locked or another app in front, on "While Using" location permission (no "Always" needed). *(Fixed after the first real walk recorded only the 9 minutes myWay was on screen; needs another walk to confirm.)*
- [x] Where GPS has no fix, distance and calories are filled in from steps (stride calibrated on the GPS-covered part); the summary says how much was estimated. Past recorded walks with a short route get a "Fill in from steps" button. *(Logic unit-tested with the real walk's shape.)*
- [ ] Pause / resume; **hold to end** (1.5 s linear fill, snappy release) so a pocket tap can't end it.
- [x] kcal from the ACSM walking/running equations (speed + your weight), MET for cycling/strength — net active calories, comparable with Apple's active energy.
- [x] Summary screen: map with the full route (start/end markers), duration, distance, avg pace, kcal, steps, elevation gain; save or discard.
- [ ] Workout detail screen with the same map and stats for any past tracked workout.

## 7. Calorie intake & budget
- [x] Calorie goal computed from your profile (Mifflin–St Jeor BMR × an everyday-activity factor, not counting workouts − the deficit for your weekly loss target), or a fixed number you type. *(V1: just a typed number, no BMR anywhere.)*
- [x] **kcal left = goal − eaten.** Burned calories (steps, walks, workouts) never change the goal or what's left — they're a separate "Calories burned" figure. *(Changed on request; adding a 300 kcal workout leaves "kcal left" unchanged on the simulator.)*
- [x] Today hero: one ring (eaten vs goal), "kcal left", legend "eaten · goal", protein bar, carbs/fat/steps; a separate glass "Calories burned" card below.
- [ ] Over-budget state that is shown honestly (negative left, not clamped to 0).

## 8. Weekly view
- [x] Day / Week switch on Today. Week = Monday–Sunday with ‹ › navigation.
- [x] Week total eaten vs week budget, daily average, per-day bars against each day's budget.
- [x] **Weight translation:** each logged day's deficit = everyday expenditure (BMR × activity factor) − eaten; burned calories aren't added. The week's sum ÷ 7,700 kcal/kg = estimated kg lost, plus the monthly pace. The week's burned total is shown on its own line.
- [x] Days with nothing logged are excluded and called out, not counted as a full deficit. *(V1 counted empty days as deficit days.)*

## 9. Profile & data
- [x] Profile: name, sex, age, height, weight, goal weight, weekly loss target, everyday activity, protein target, step goal, calorie mode.
- [ ] Weight log (manual + latest from Apple Health) — your newest weight drives BMR.
- [ ] Food notes for the AI; AI model; Anthropic API key (stored in the iOS Keychain).
- [ ] Apple Health connect / status.
- [x] First-launch setup asks for the profile numbers the math needs.
- [ ] All data stored on device (SQLite), survives restarts.

## 10. Design (Emil Kowalski design-engineering rules)
- [x] ~~Glass r2: glass only on navigation~~ — superseded by your Liquid Glass request (section 12): cards, sheets, buttons and the tab bar are all Liquid Glass over a soft colour backdrop.
- [x] Floating glass tab bar: Today · Activity · (+ Log) · Meals · Profile. Tab content doesn't slide; only the glass selection lens moves.
- [ ] Press feedback on every pressable: scale 0.97, ~120 ms, strong ease-out. No `ease-in` anywhere.
- [ ] Sheets are native form sheets; flows are native modals; screen transitions are the platform's.
- [ ] Haptics only at commit moments (log, save, delete, hold-to-end), always paired with a visual.
- [ ] Ring and bar changes animate (ease-out, < 300 ms on change); stagger only on content you asked for.
- [ ] Reduced Motion respected (no ring sweep / scale; fades only).
- [x] Tabular digits for every changing number (timer, kcal, steps).
- [ ] Live-workout pill above the tab bar while a workout is running.
- [x] Dark mode with the r2 roles (deep navy, lighter surfaces instead of shadows).

## 11. Apple Health body data (added on request)
- [x] Asks for Health permission (read-only) for weight, height, date of birth, biological sex, steps, active energy and workouts — the permission sheet appears on the simulator.
- [x] Fills height, age (from date of birth), sex and weight from Health; up to a year of weigh-ins goes into the weight log; BMR and the calorie goal recalculate. *(Shown with sample Health data — the simulator has none of its own.)*
- [x] Fields from Health are labelled "Health"; typing over one makes it yours and later syncs leave it alone; "Use Apple Health values" puts Health back.
- [x] Denied access or no data: missing fields keep what you typed, and Setup says which ones to enter (unit tests cover denied/empty/implausible values).
- [x] Re-syncs on launch and when the app comes back to the foreground (at most every 30 min), so a new scale weigh-in updates the goal by itself.
- [x] HealthKit entitlement + `NSHealthShareUsageDescription` in the build; no write permission requested.
- [ ] Real Health data on your iPhone.

## 12. Liquid Glass (iOS 26, added on request)
- [x] Cards, rows' containers, chips, the composer, start buttons and bottom action bars are native Liquid Glass (`UIGlassEffect` via `expo-glass-effect`); related pieces sit in a glass container (`UIGlassContainerEffect`) so they merge.
- [x] Buttons are SwiftUI `.glassProminent` / `.glass` buttons (`@expo/ui`), including the sheet Cancel/Save buttons and the round + quick-add buttons.
- [x] Day/Week and Food/Workout use the system segmented picker (glass on iOS 26).
- [x] Tab bar: one glass shape with a sliding glass selection lens and a blue glass + that melts into it.
- [x] Animations: numbers roll (SwiftUI numeric text), list rows fade in/out and the rest slide, day stepping slides in its direction, Day↔Week cross-fades, quick-add morphs + → ✓, interactive glass responds to touch; Reduce Motion falls back to fades.
- [x] Light and dark mode; pre-iOS 26 and Android fall back to frosted blur surfaces.

## Not carried over (and why)
- **AI Coach chat** — paused in V1's own plan (tab removed in v3); not in the V2 brief.
- **Circle / Trainer / sharing** — needs accounts and a server; not in the V2 brief.
- **Gym-machine photo scan** — V1 feature not in the V2 brief; manual workout entry covers it.
- **Mic button with EN/HE toggle** — replaced by the iOS keyboard's dictation key (supports Hebrew) on every text field.
