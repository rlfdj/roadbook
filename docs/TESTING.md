# Testing

Last full run: 23 December 2026. 105 unit tests and 23 browser scenarios passed.

## Executed

**Unit tests** (`npm test`): plan rules for all three levels, including the 10% single-run limit on every run of a year; recovery weeks, spacing, taper and readiness; reassessment and return after breaks; check-in and coach rules; paces against published tables; heat index against the National Weather Service table; dates and time zones; GPS noise, gaps and pauses; parsers for GPX, TCX, FIT, CSV, JSON, ZIP and Apple Health XML; duplicates; encrypted backup; calendar format; every pose of the demonstration figure within reach and above the floor.

**Browser tests** (`npm run e2e`): the production build in Chrome on Linux, served under `/roadbook/` as GitHub Pages would.

| Scenario | Location, sensors and network |
|---|---|
| Setup and a 52-week plan for each level | – |
| A race too soon is flagged and can be deferred | – |
| Manual entry, edit, delete, undo | – |
| Check-in: a red flag blocks training, a low score eases the session | – |
| Warm-up, GPS run, cool-down and saving as one session | Simulated positions |
| Resume after a reload in mid-run | Simulated positions |
| Timers stay correct after the page was frozen | Simulated clock |
| Blocked location falls back to time only | Permission denied |
| Apple Health ZIP: preview, duplicates, route, second import, undo, damaged file | Generated export |
| History survives a rebuild, new training days, a pause and a race | – |
| Encrypted backup, full reset, restore | – |
| Everything opens offline after one visit | Network off |
| Calendar export | – |
| Weather on, best window, offline fallback | Mocked replies |
| Demonstrations move, pause and use no network | – |
| 194 screens visited: every link works, no sideways scrolling, no unnamed controls, automated accessibility rules clean on the sampled screens | – |
| No overflow at 320 × 568, 375 × 667, 430 × 932, 820 × 1180, 1440 × 900 | – |

**By hand:** both themes reviewed from screenshots with 14 weeks of generated training; every demonstration viewed at several moments; live replies from the two Open-Meteo services for Dubai.

## Not executed

- Anything on a physical iPhone, iPad, Android phone or Apple Watch
- Safari or its engine, including installation to the home screen
- A real run with real GPS
- A real Apple Health export, and the Shortcut
- The published site and the GitHub workflow, because there is no repository yet
- VoiceOver and other screen readers

## iPhone checklist, about 20 minutes

Do this once after publishing, before you rely on the app.

1. Add to Home Screen from Safari. Open it from the icon. Set up the plan.
2. Turn on flight mode, close the app, open it again. The plan should appear.
3. Turn flight mode off. Open an exercise and check that the figure moves smoothly.
4. Start **More, Start or record**, allow location, and walk at least 1 km on a route you know. Check that the screen stays on, a split is spoken and the distance is within a few percent.
5. During the walk, switch to another app for a minute and return. The gap should be shown.
6. Lock the phone for a minute and return. The clock should be correct.
7. Finish and save. Look at the route.
8. Import an Apple Health export with **last month** selected. Compare one day's steps and one workout with the Health app.
9. Make a backup and save it to Files.
10. Export the plan to Calendar and check one event's time.
11. Turn on Larger Text and, if you use it, VoiceOver.

If something fails, note the iOS version and the step.
