# Architecture

TypeScript, Preact and Vite. Two runtime dependencies: `preact` (interface) and `@fontsource-variable/overpass` (typeface, served from the app itself).

```
src/
  engine/   Training rules. Pure functions, no browser calls, fully testable.
  data/     Exercises, workout guides, figure movements, fuelling, injury and safety content.
  figure/   The demonstration figure: skeleton, body shape, timing and WebGL drawing.
  store/    IndexedDB, in-memory state, backup and restore.
  io/       File parsers, Apple Health worker, calendar and GPX export, weather, reminders.
  track/    GPS filter, guided-session engine, audio cues.
  ui/       Router, shared components, charts, map, screens.
  styles/   One stylesheet: design tokens, then components.
  sw.js     Offline support. The build fills in the file list.
tests/      Unit tests.      e2e/  Browser tests and screenshot tools.
```

Dependencies run one way: `ui` uses `store`, `track`, `io`; all of them use `engine`; `engine` uses nothing.

## Data

IndexedDB database `roadbook`, schema version 2 with step-by-step migrations in `store/db.ts`. Stores cover workouts, routes, sleep and heart rate, pain entries, shoes, races, imports, and a key-value store for profile, plan and settings. The `checkins` store is no longer used and stays only so that older backups open.

- State is read into memory at start and every change is written through. If a write fails, the change is rolled back and you are told.
- Distances are stored in kilometres, times in seconds, weight in kilograms. Units are converted only for display.
- A workout stores its instant in UTC, the UTC offset where it happened, and its local calendar date. Travel or an import from another time zone therefore never moves a workout to another day.
- Planned sessions are calendar dates without a time zone. Date arithmetic uses UTC days, so clock changes cannot shift them.

## Navigation

Hash routes (`#/plan`), so GitHub Pages needs no redirect rules and any repository subpath works. All assets use relative paths.

## Offline and updates

The build writes `sw.js` with a list of every file and a version hash. After the first visit the whole app works offline. A new version downloads in the background and waits until you accept it; it never reloads during a workout. Updating replaces app files only and does not touch IndexedDB.

## Guided session

`track/live.ts` calculates from the clock, not from timer ticks, so a frozen page catches up correctly. The session is saved continuously and can be resumed or finished after a crash or reload.

`track/gps.ts` rejects fixes less accurate than 35 m and implausible jumps, smooths with a Kalman filter, and counts movement only beyond the noise. A gap over 15 seconds is drawn as a dashed line. Up to 3 minutes it is bridged by a straight line, included in the total and reported as bridged distance; longer gaps add no distance.

## Privacy and security

- A content security policy in `index.html` limits scripts to the app's own files and connections to the hosts below.
- No analytics, cookies, API keys or accounts.
- Text from imported files is shown as text, never as HTML.

| Host | When | What it receives |
|---|---|---|
| `api.open-meteo.com`, `air-quality-api…`, `geocoding-api…` | You turn on weather | The place name you search, then coordinates rounded to about 1 km |
| `tile.openstreetmap.org` | You tap Show street map on a route | The map area around your route |

Everything else stays on the device.
